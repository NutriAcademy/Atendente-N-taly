const axios = require('axios');

/**
 * Notifica o Make/Integromat que um lead precisa de atendimento humano.
 * Envia o número do telefone e a última mensagem recebida para o webhook configurado.
 *
 * @param {string} phone - Número do lead no formato internacional
 * @param {string} lastMessage - Última mensagem enviada pelo lead
 */
async function notifyHuman(phone, lastMessage) {
  const webhookUrl = process.env.MAKE_WEBHOOK_URL;

  if (!webhookUrl) {
    console.warn('[Make] MAKE_WEBHOOK_URL não configurada — escalada não enviada');
    return;
  }

  try {
    const payload = {
      phone,
      lastMessage,
      timestamp: new Date().toISOString(),
      source: 'nutriacademy-bot'
    };

    await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' }
    });

    console.log(`[Make] Escalada enviada para o número ${phone.slice(0, 4)}****${phone.slice(-4)}`);
  } catch (err) {
    console.error('[Make] Erro ao enviar escalada:', err?.response?.data || err.message);
    // Não relança o erro para não interromper o fluxo principal
  }
}

module.exports = { notifyHuman };
