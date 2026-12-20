FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit --ignore-scripts \
    && node -e "require('@napi-rs/canvas').createCanvas(1,1)"
COPY sardine.config.json ./
COPY agent/engine/canvas.ts ./agent/engine/
COPY lab/domain/ ./lab/domain/
COPY lab/scenes/ ./lab/scenes/
COPY lab/films.ts lab/native.ts lab/ffmpeg.ts ./lab/
USER nobody
EXPOSE 8080
CMD ["node", "lab/native.ts", "--listen"]
