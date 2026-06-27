const Redis = require('ioredis');

// Inicializa cliente Redis com a URL do .env
const client = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

client.on('connect', () => console.log('[Redis] Conectado com sucesso'));
client.on('error', (err) => console.error('[Redis] Erro de conexão:', err));

// TTL de 48 horas em segundos
const TTL_48H = 48 * 60 * 60;

/**
 * Retorna o histórico de mensagens de um número de telefone.
 * O histórico é armazenado como JSON no Redis.
 */
async function getHistory(phone) {
  try {
    const data = await client.get(`history:${phone}`);
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.error(`[Redis] Erro ao buscar histórico de ${maskPhone(phone)}:`, err);
    return [];
  }
}

/**
 * Salva o histórico de mensagens com TTL de 48 horas.
 * Mantém apenas os últimos 20 turnos para controle de contexto.
 */
async function saveHistory(phone, history) {
  try {
    // Mantém apenas os últimos 20 turnos (40 mensagens: 20 user + 20 assistant)
    const trimmed = history.slice(-40);
    await client.set(`history:${phone}`, JSON.stringify(trimmed), 'EX', TTL_48H);
  } catch (err) {
    console.error(`[Redis] Erro ao salvar histórico de ${maskPhone(phone)}:`, err);
  }
}

/**
 * Retorna a etapa atual do funil de vendas para o número.
 * Retorna 1 (abertura) se não houver etapa salva.
 */
async function getStage(phone) {
  try {
    const stage = await client.get(`stage:${phone}`);
    return stage ? parseInt(stage, 10) : 1;
  } catch (err) {
    console.error(`[Redis] Erro ao buscar etapa de ${maskPhone(phone)}:`, err);
    return 1;
  }
}

/**
 * Define a etapa atual do funil de vendas para o número.
 */
async function setStage(phone, stage) {
  try {
    await client.set(`stage:${phone}`, String(stage), 'EX', TTL_48H);
  } catch (err) {
    console.error(`[Redis] Erro ao salvar etapa de ${maskPhone(phone)}:`, err);
  }
}

/**
 * Verifica e atualiza o contador de mensagens negativas consecutivas.
 * Retorna o total atual de negatividades.
 */
async function incrementNegativeCount(phone) {
  try {
    const key = `negative:${phone}`;
    const count = await client.incr(key);
    // Reseta TTL a cada atualização
    await client.expire(key, TTL_48H);
    return count;
  } catch (err) {
    console.error(`[Redis] Erro ao incrementar negatividade de ${maskPhone(phone)}:`, err);
    return 0;
  }
}

/**
 * Reseta o contador de mensagens negativas consecutivas.
 */
async function resetNegativeCount(phone) {
  try {
    await client.del(`negative:${phone}`);
  } catch (err) {
    console.error(`[Redis] Erro ao resetar negatividade de ${maskPhone(phone)}:`, err);
  }
}

// Mascara o número de telefone para logs (ex: 5511****9999)
function maskPhone(phone) {
  if (!phone || phone.length < 8) return '****';
  return phone.slice(0, 4) + '****' + phone.slice(-4);
}

module.exports = {
  getHistory,
  saveHistory,
  getStage,
  setStage,
  incrementNegativeCount,
  resetNegativeCount,
  maskPhone,
  client
};
