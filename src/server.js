require('dotenv').config();

const express = require('express');
const rateLimit = require('express-rate-limit');
const { handleWebhook } = require('./controllers/webhook');

const app = express();
const PORT = process.env.PORT || 3000;

// Necessário para funcionar atrás de proxies como ngrok e Railway
app.set('trust proxy', 1);

// Parse JSON em todas as requisições
app.use(express.json());

// Rate limiting global: máximo de 100 requisições por minuto por IP
// Protege contra floods vindos da própria Evolution API ou de terceiros
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Tente novamente em breve.' }
});
app.use(globalLimiter);

// Rota de saúde — usada para verificar se o servidor está online
app.get('/health', (req, res) => {
  res.json({ status: 'online', timestamp: new Date().toISOString() });
});

// Rota principal do webhook da Evolution API
// A Evolution API faz POST nesta rota a cada mensagem recebida
app.post('/webhook', handleWebhook);

// Inicia o servidor
app.listen(PORT, () => {
  console.log(`\n🤖 NutriAcademy Bot iniciado`);
  console.log(`📡 Servidor rodando na porta ${PORT}`);
  console.log(`🔗 Webhook disponível em: http://localhost:${PORT}/webhook`);
  console.log(`❤️  Health check em: http://localhost:${PORT}/health\n`);
});

module.exports = app;
