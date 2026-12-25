# SIMPLYYTR 5.2 — 5-Minute Go-Live Guide (Cloudflare Free + Telegram Mini App)

## 1. Create Free Cloudflare D1 Database & R2 Bucket
```bash
cd cloudflare-tg-app
npx wrangler login
npx wrangler d1 create simplyytr-studio-db
# Copy the returned database_id into wrangler.toml (REPLACE_WITH_D1_DATABASE_ID)
npx wrangler d1 execute simplyytr-studio-db --remote --file=./schema.sql
npx wrangler r2 bucket create simplyytr-media
```

## 2. Set Your Secrets (Never Committed to Git)
```bash
npx wrangler secret put TELEGRAM_BOT_TOKEN
npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
npx wrangler secret put TELEGRAM_OPERATOR_CHAT_ID
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put PIPELINE_SECRET
# Optional (if using Modal L4 GPU):
npx wrangler secret put MODAL_WEBHOOK_URL
```

## 3. Deploy the Cloudflare Worker (24/7 Bot + API + Cron)
```bash
npx wrangler deploy
# Note your live Worker URL: https://simplyytr-tg-studio.<your-subdomain>.workers.dev
```

## 4. Deploy the Telegram Mini App to Cloudflare Pages (Free)
Set `window.SIMPLYYTR_API_URL` in `miniapp/index.html` to your Worker URL, then deploy:
```bash
npx wrangler pages deploy ./miniapp --project-name=simplyytr-tma
# Note your live Mini App URL: https://simplyytr-tma.pages.dev
```

## 5. Connect to Telegram (`@BotFather`)
1. Register your bot webhook (replace `<BOT_TOKEN>`, `<WORKER_URL>`, and `<WEBHOOK_SECRET>`):
```bash
curl -X POST "https://api.telegram.org/bot<BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{"url":"<WORKER_URL>/telegram/webhook","secret_token":"<WEBHOOK_SECRET>"}'
```
2. In **`@BotFather`**:
   - Run `/newapp` → select your bot → paste `https://simplyytr-tma.pages.dev` as the Web App URL.
   - Send `/start` to your bot in Telegram → tap **Open Creator Studio**.
