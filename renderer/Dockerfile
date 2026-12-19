FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pil ffmpeg fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY sardine.config.json ./
WORKDIR /app/renderer
COPY renderer/*.py ./
USER nobody
EXPOSE 8080
CMD ["python3", "-u", "server.py"]
