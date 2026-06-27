const Anthropic = require('@anthropic-ai/sdk');
const systemPrompt = require('../prompts/system');

// Inicializa o cliente Anthropic com a chave do ambiente
const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Modelo definido conforme especificação do projeto
const MODEL = 'claude-sonnet-4-6';

/**
 * Envia o histórico da conversa para a Claude API e retorna a resposta da Nátaly.
 *
 * @param {Array} history - Array de mensagens no formato [{role, content}]
 * @param {string} userMessage - Nova mensagem do usuário
 * @returns {string} Texto da resposta gerada pela Claude
 */
async function chat(history, userMessage) {
  // Monta o array de mensagens: histórico + nova mensagem do usuário
  const messages = [
    ...history,
    { role: 'user', content: userMessage }
  ];

  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: systemPrompt,
    messages
  });

  // Extrai o texto da primeira resposta (tipo text)
  const text = response.content.find(block => block.type === 'text')?.text || '';
  return text;
}

module.exports = { chat };
