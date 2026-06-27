const redisService = require('../services/redis');
const claudeService = require('../services/claude');
const evolutionService = require('../services/evolution');
const makeService = require('../services/make');

// Mapa em memória para rate limiting simples (1 req/s por número)
const lastRequestTime = new Map();

// Mensagem de fallback caso a Claude API falhe
const FALLBACK_MESSAGE = 'Desculpe, tive uma instabilidade aqui. Pode repetir sua mensagem?';

// Palavras-chave negativas que podem indicar frustração do lead
const NEGATIVE_KEYWORDS = [
  'não quero', 'deixa pra lá', 'chega', 'para de me mandar', 'me tira',
  'descadastrar', 'não me interessa', 'irritante', 'cansativa', 'absurdo'
];

/**
 * Processa o webhook recebido da Evolution API.
 * Cada mensagem de WhatsApp passa por este fluxo:
 * 1. Valida e extrai os dados da mensagem
 * 2. Aplica rate limiting por número
 * 3. Busca histórico e etapa no Redis
 * 4. Chama a Claude API
 * 5. Detecta necessidade de escalada
 * 6. Envia resposta ou aciona escalada
 */
async function handleWebhook(req, res) {
  // Responde imediatamente ao webhook para evitar timeout
  res.status(200).json({ status: 'ok' });

  try {
    const body = req.body;

    // Log do payload bruto para diagnóstico
    console.log('[Webhook] Payload recebido:', JSON.stringify(body).slice(0, 300));

    // Ignora eventos que não são mensagens recebidas de usuários
    if (!isValidMessage(body)) {
      console.log('[Webhook] Ignorado — evento:', body?.event, '| fromMe:', body?.data?.key?.fromMe);
      return;
    }

    const phone = extractPhone(body);
    const userMessage = extractMessage(body);

    if (!phone || !userMessage) return;

    const maskedPhone = redisService.maskPhone(phone);
    const stage = await redisService.getStage(phone);

    // Log com timestamp, número mascarado e etapa atual
    const timestamp = new Date().toISOString();
    console.log(`\n[${timestamp}] Mensagem recebida | Número: ${maskedPhone} | Etapa: ${stage}`);
    console.log(`[${timestamp}] Conteúdo: "${userMessage.slice(0, 60)}${userMessage.length > 60 ? '...' : ''}"`);

    // Rate limiting: máximo de 1 requisição por segundo por número
    const now = Date.now();
    const last = lastRequestTime.get(phone) || 0;
    if (now - last < 1000) {
      console.log(`[${timestamp}] Rate limit atingido para ${maskedPhone} — mensagem ignorada`);
      return;
    }
    lastRequestTime.set(phone, now);

    // Verifica se a mensagem contém palavras negativas para controle de frustração
    const isNegative = NEGATIVE_KEYWORDS.some(kw => userMessage.toLowerCase().includes(kw));
    let negativeCount = 0;

    if (isNegative) {
      negativeCount = await redisService.incrementNegativeCount(phone);
      console.log(`[${timestamp}] Mensagem negativa detectada para ${maskedPhone} (total: ${negativeCount})`);
    } else {
      // Reseta contador se a mensagem não for negativa
      await redisService.resetNegativeCount(phone);
    }

    // Busca histórico da conversa (últimos 20 turnos)
    const history = await redisService.getHistory(phone);

    // Chama a Claude API com tratamento de falha
    let assistantReply;
    try {
      assistantReply = await claudeService.chat(history, userMessage);
    } catch (claudeErr) {
      console.error(`[${timestamp}] Erro na Claude API para ${maskedPhone}:`, claudeErr.message);
      await evolutionService.sendText(phone, FALLBACK_MESSAGE);
      return;
    }

    // Detecta se a resposta da Claude sinaliza necessidade de escalada
    const shouldEscalate =
      assistantReply.includes('[ESCALAR]') ||
      negativeCount >= 2;

    // Remove a tag [ESCALAR] do texto antes de enviar ao usuário
    const cleanReply = assistantReply.replace('[ESCALAR]', '').trim();

    if (shouldEscalate) {
      console.log(`[${timestamp}] ESCALADA acionada para ${maskedPhone}`);

      // Notifica o Make com os dados do lead
      await makeService.notifyHuman(phone, userMessage);

      // Envia mensagem informando que a equipe vai entrar em contato
      const escaladeMessage = cleanReply ||
        'Vou acionar nossa equipe agora para te atender pessoalmente. Em breve alguém vai entrar em contato com você! 😊';
      await evolutionService.sendText(phone, escaladeMessage);

      // Atualiza histórico mesmo em caso de escalada
      const updatedHistory = [
        ...history,
        { role: 'user', content: userMessage },
        { role: 'assistant', content: cleanReply }
      ];
      await redisService.saveHistory(phone, updatedHistory);
      return;
    }

    // Envia a resposta normal ao usuário
    await evolutionService.sendText(phone, cleanReply);

    // Atualiza o histórico no Redis com os novos turnos
    const updatedHistory = [
      ...history,
      { role: 'user', content: userMessage },
      { role: 'assistant', content: cleanReply }
    ];
    await redisService.saveHistory(phone, updatedHistory);

    // Atualiza a etapa com base no progresso da conversa
    const newStage = detectStage(cleanReply, stage);
    if (newStage !== stage) {
      await redisService.setStage(phone, newStage);
      console.log(`[${timestamp}] Etapa atualizada para ${maskedPhone}: ${stage} → ${newStage}`);
    }

  } catch (err) {
    console.error('[Webhook] Erro inesperado no processamento:', err);
  }
}

/**
 * Valida se o body do webhook é uma mensagem de texto recebida de um usuário.
 * Ignora mensagens enviadas pelo próprio bot, status, grupos etc.
 */
function isValidMessage(body) {
  // Estrutura esperada da Evolution API v2
  if (!body || !body.data) return false;

  const { event, data } = body;

  // Aceita eventos de mensagem recebida (Evolution API v2 usa MESSAGES_UPSERT)
  const validEvents = ['messages.upsert', 'MESSAGES_UPSERT'];
  if (!validEvents.includes(event)) return false;

  // Ignora mensagens enviadas pelo próprio número (fromMe)
  if (data?.key?.fromMe) return false;

  // Ignora mensagens de grupos
  if (data?.key?.remoteJid?.includes('@g.us')) return false;

  return true;
}

/**
 * Extrai o número de telefone limpo do payload da Evolution API.
 */
function extractPhone(body) {
  const jid = body?.data?.key?.remoteJid || '';
  // Remove o sufixo @s.whatsapp.net e mantém apenas os dígitos
  return jid.replace('@s.whatsapp.net', '').replace(/\D/g, '');
}

/**
 * Extrai o texto da mensagem do payload da Evolution API.
 * Suporta mensagens de texto simples e texto com botões/listas.
 */
function extractMessage(body) {
  const message = body?.data?.message;
  if (!message) return null;

  return (
    message.conversation ||
    message.extendedTextMessage?.text ||
    message.buttonsResponseMessage?.selectedDisplayText ||
    message.listResponseMessage?.title ||
    null
  );
}

/**
 * Detecta a etapa atual do funil com base nas palavras-chave da resposta.
 * Avança a etapa somente para frente, nunca retrocede.
 */
function detectStage(reply, currentStage) {
  const lower = reply.toLowerCase();

  // Heurísticas simples de avanço de etapa
  if (currentStage === 1 && (lower.includes('como posso te chamar') || lower.includes('qual é o seu nome'))) return 2;
  if (currentStage === 2 && (lower.includes('você já atende') || lower.includes('maior desafio'))) return 3;
  if (currentStage === 3 && (lower.includes('escola nutriacademy') || lower.includes('nutriacademy pro'))) return 4;
  if (currentStage === 4 && (lower.includes('retorno') || lower.includes('conteúdo é gravado') || lower.includes('aplicação prática'))) return 5;
  if (currentStage === 5 && (lower.includes('alunas que') || lower.includes('resultado'))) return 6;

  return currentStage;
}

module.exports = { handleWebhook };
