const axios = require('axios');

// Configurações da Evolution API carregadas do ambiente
const BASE_URL = process.env.EVOLUTION_API_URL;
const API_KEY = process.env.EVOLUTION_API_KEY;
const INSTANCE = process.env.EVOLUTION_INSTANCE;

// Headers padrão para todas as requisições à Evolution API
const headers = () => ({
  'Content-Type': 'application/json',
  'apikey': API_KEY
});

/**
 * Envia uma mensagem de texto para um número via WhatsApp.
 * @param {string} phone - Número no formato internacional (ex: 5511999998888)
 * @param {string} message - Texto da mensagem
 */
async function sendText(phone, message) {
  try {
    const url = `${BASE_URL}/message/sendText/${INSTANCE}`;
    const payload = {
      number: phone,
      text: message
    };

    const response = await axios.post(url, payload, { headers: headers() });
    console.log(`[Evolution] Mensagem enviada para ${phone.slice(0, 4)}****${phone.slice(-4)}`);
    return response.data;
  } catch (err) {
    console.error('[Evolution] Erro ao enviar texto:', err?.response?.data || err.message);
    throw err;
  }
}

/**
 * Envia uma mídia (imagem, áudio, vídeo) para um número via WhatsApp.
 * @param {string} phone - Número no formato internacional
 * @param {string} mediaUrl - URL pública da mídia
 * @param {string} caption - Legenda opcional
 */
async function sendMedia(phone, mediaUrl, caption = '') {
  try {
    const url = `${BASE_URL}/message/sendMedia/${INSTANCE}`;
    const payload = {
      number: phone,
      mediatype: 'image',
      media: mediaUrl,
      caption: caption
    };

    const response = await axios.post(url, payload, { headers: headers() });
    console.log(`[Evolution] Mídia enviada para ${phone.slice(0, 4)}****${phone.slice(-4)}`);
    return response.data;
  } catch (err) {
    console.error('[Evolution] Erro ao enviar mídia:', err?.response?.data || err.message);
    throw err;
  }
}

module.exports = { sendText, sendMedia };
