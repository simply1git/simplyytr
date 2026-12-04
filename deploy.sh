#!/usr/bin/env bash
set -euo pipefail

# 24/7 Cloud VPS / Oracle ARM / Ubuntu Deployment Script for SIMPLYYTR
echo "🚀 Starting SIMPLYYTR 24/7 Cloud Deployment..."

if ! command -v docker >/dev/null 2>&1; then
  echo "🐳 Installing Docker..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "🐙 Installing Docker Compose plugin..."
  sudo apt-get update && sudo apt-get install -y docker-compose-plugin
fi

if [ ! -f .env ]; then
  echo "📝 Creating .env from .env.example with a fresh cryptographic PIPELINE_SECRET..."
  cp .env.example .env
  RAND_SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))" 2>/dev/null || openssl rand -hex 32)
  sed -i "s|PIPELINE_SECRET=.*|PIPELINE_SECRET=\"${RAND_SECRET}\"|" .env
  echo "⚠️  Review .env to add external PostgreSQL/R2/YouTube OAuth keys if desired."
fi

echo "🏗️ Building SIMPLYYTR production images (Web + 24/7 Worker + PostgreSQL)..."
docker compose build

echo "🗄️ Starting PostgreSQL and pushing Prisma schema..."
docker compose up -d postgres
sleep 4
docker compose run --rm web sh -c "npx prisma db push --schema=packages/database/prisma/schema.prisma"

echo "🟢 Launching Web Studio + 24/7 Cloud Daemon..."
docker compose up -d

echo "🩺 Checking /api/health..."
sleep 5
curl -fsS http://127.0.0.1:3000/api/health && echo ""
echo "✅ SIMPLYYTR is running 24/7 (independent of laptop) at port 3000."
