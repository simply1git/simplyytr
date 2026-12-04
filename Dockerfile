FROM node:20-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHON_BIN=/opt/venv/bin/python \
    NODE_ENV=production \
    PORT=3000

# Core media & Python runtime: FFmpeg, fonts, curl, Python 3.11 venv
RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    curl \
    ca-certificates \
    python3 \
    python3-venv \
    python3-pip \
    fonts-liberation \
    fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

# Isolated Python media venv for Whisper, yt-dlp, B-roll & framing engines
RUN python3 -m venv /opt/venv \
  && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
  && /opt/venv/bin/pip install --no-cache-dir yt-dlp faster-whisper Pillow numpy scipy

WORKDIR /app

# Install Node workspaces cleanly
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/web/package.json apps/web/
COPY packages/database/package.json packages/database/

RUN npm ci --include=dev || npm install

# Copy application source & pipeline scripts
COPY . .

# Generate PostgreSQL Prisma Client & compile Next.js production bundle
RUN npx prisma generate --schema=packages/database/prisma/schema.prisma \
  && npm run build --workspace=web

# Ensure persistent runtime directories exist cleanly for volume mounts
RUN mkdir -p /app/storage/processed \
  /app/scratch/shorts-pipeline/downloads \
  /app/scratch/shorts-pipeline/episodes \
  /app/scratch/shorts-pipeline/output/long_clips \
  /app/scratch/shorts-pipeline/output_10outof10

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=8s --start-period=25s --retries=3 \
  CMD curl -fsS http://127.0.0.1:3000/api/health || exit 1

CMD ["sh", "-c", "cd apps/web && npx next start -H 0.0.0.0 -p ${PORT:-3000}"]
