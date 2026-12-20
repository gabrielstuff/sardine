FROM rust:1.91.1-slim-trixie AS build
WORKDIR /app
COPY sardine.config.json ./
COPY renderer/Cargo.toml renderer/Cargo.lock ./renderer/
COPY renderer/src/ ./renderer/src/
RUN cargo build --manifest-path renderer/Cargo.toml --release --locked --bin sardine-renderer

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    coreutils ffmpeg fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/renderer/target/release/sardine-renderer /usr/local/bin/
USER nobody
EXPOSE 8080
CMD ["sardine-renderer"]
