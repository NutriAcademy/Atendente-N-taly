# NutriAcademy Bot — Atendente de Vendas Nátaly

Bot de vendas para WhatsApp que representa a NutriAcademy, guiando nutricionistas pelo funil de 6 etapas até a conversão.

---

## Pré-requisitos

- Node.js 18+
- Redis (local ou serviço como Upstash, Railway, Redis Cloud)
- Conta na [Anthropic](https://console.anthropic.com) com chave de API
- Evolution API instalada e instância do WhatsApp conectada
- Conta no Make (Integromat) para receber escaladas

---

## Instalação

```bash
# 1. Clone ou copie o projeto
cd nutriacademy-bot

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente
cp .env.example .env
# Edite o arquivo .env com suas credenciais
```

---

## Variáveis de Ambiente

Edite o arquivo `.env` com os valores corretos:

| Variável | Descrição |
|---|---|
| `PORT` | Porta do servidor (padrão: 3000) |
| `ANTHROPIC_API_KEY` | Chave da API Anthropic (console.anthropic.com) |
| `REDIS_URL` | URL de conexão do Redis (ex: `redis://localhost:6379`) |
| `EVOLUTION_API_URL` | URL base da sua Evolution API (ex: `https://evo.seudominio.com`) |
| `EVOLUTION_API_KEY` | Chave global da Evolution API |
| `EVOLUTION_INSTANCE` | Nome da instância criada na Evolution API |
| `MAKE_WEBHOOK_URL` | URL do webhook do cenário de escalada no Make |

---

## Como iniciar

```bash
# Produção
npm start

# Desenvolvimento (com auto-reload)
npm run dev
```

---

## Configurar o Webhook na Evolution API

1. Acesse o painel da sua Evolution API
2. Vá em **Instâncias** → selecione sua instância
3. Clique em **Webhooks** ou **Configurações**
4. Adicione um novo webhook:
   - **URL**: `https://seudominio.com/webhook` (ou IP público + porta)
   - **Eventos**: marque `messages.upsert`
5. Salve e ative o webhook

> Para testes locais, use o [ngrok](https://ngrok.com): `ngrok http 3000`  
> A URL gerada (ex: `https://abc123.ngrok.io`) será usada no campo URL do webhook.

---

## Configurar o Webhook no Make (Escalada)

1. Acesse [make.com](https://make.com) e crie um novo **Cenário**
2. Adicione o módulo **Webhooks → Custom Webhook** como trigger
3. Copie a URL gerada pelo Make
4. Cole essa URL na variável `MAKE_WEBHOOK_URL` do seu `.env`
5. Configure as próximas etapas do cenário (ex: notificar no Slack, enviar e-mail, criar card no Trello)
6. O payload recebido terá o formato:
   ```json
   {
     "phone": "5511999998888",
     "lastMessage": "Quero falar com uma pessoa",
     "timestamp": "2025-01-01T12:00:00.000Z",
     "source": "nutriacademy-bot"
   }
   ```

---

## Configurar os links de pagamento

Edite o arquivo `src/config/products.js` e substitua os placeholders:

```js
linkPagamento: "INSERIR_LINK_ESCOLA_AQUI"   // → link real da Escola NutriAcademy
linkPagamento: "INSERIR_LINK_PRO_AQUI"      // → link real do NutriAcademy PRO | ACELERA
```

---

## Como testar localmente

### 1. Suba o Redis localmente

```bash
# Com Docker
docker run -d -p 6379:6379 redis:alpine

# Ou instale e inicie o Redis nativamente
redis-server
```

### 2. Inicie o bot

```bash
npm run dev
```

### 3. Exponha para a internet com ngrok

```bash
ngrok http 3000
# Copie a URL HTTPS gerada
```

### 4. Configure o webhook na Evolution API com a URL do ngrok

### 5. Simule uma mensagem

Envie uma mensagem para o número conectado na sua instância do WhatsApp. O bot responderá como Nátaly.

### 6. Verifique o health check

```bash
curl http://localhost:3000/health
```

---

## Fluxo de uma conversa

```
Lead envia mensagem
        ↓
Evolution API → POST /webhook
        ↓
Busca histórico e etapa no Redis
        ↓
Claude API gera resposta (Nátaly)
        ↓
Contém [ESCALAR] ou 2+ negatividades?
    ↙ Sim                  ↘ Não
Notifica Make           Envia resposta
Mensagem de escalada    Salva histórico
                        Atualiza etapa
```

---

## Próximos passos após o deploy

1. **Conectar WhatsApp**: abra o QR Code na Evolution API e escaneie com o número de atendimento
2. **Ativar webhook**: configurar a URL pública no painel da Evolution API
3. **Configurar Make**: criar cenário com as etapas de notificação da equipe de vendas
4. **Adicionar links reais**: substituir os placeholders em `src/config/products.js`
5. **Testar funil completo**: enviar mensagem de teste e verificar cada etapa no console
6. **Monitorar logs**: acompanhar `timestamp`, número mascarado e etapas no terminal
