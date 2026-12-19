FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN npm install --no-fund --no-audit --ignore-scripts --no-save @napi-rs/canvas@1.2.1 \
    && node -e "require('@napi-rs/canvas').createCanvas(1,1)"
COPY sardine.config.json ./
COPY lab/domain/ ./lab/domain/
COPY lab/scenes/ ./lab/scenes/
COPY lab/films.mjs lab/native.mjs lab/ffmpeg.mjs ./lab/
USER nobody
EXPOSE 8080
CMD ["node", "lab/native.mjs", "--listen"]
