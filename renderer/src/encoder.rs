use crate::{
    cards::{Fonts, write_frames},
    samples,
};
use anyhow::{Context, Result, ensure};
use sardine_renderer::TitleCard;
use serde::Deserialize;
use std::{
    env, fs,
    io::Read,
    path::Path,
    process::{Command, Stdio},
};
use tiny_http::{Method, Request, Response, Server};

#[derive(Deserialize)]
struct Settings {
    media: Media,
    landscape: Limits,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Media {
    frames_per_second: u32,
    audio_sample_rate: u32,
}
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Limits {
    width: u32,
    height: u32,
    max_asset_bytes: usize,
    max_movie_seconds: u32,
    max_import_seconds: u32,
    max_motion_frames: u32,
    max_text_length: usize,
}

fn encode(kind: &str, body: &[u8], settings: &Settings, fonts: &Fonts) -> Result<Vec<u8>> {
    let dir = tempfile::tempdir()?;
    let encoded = dir.path().join("encoded.mp4");
    let source = dir.path().join("source");
    let limits = &settings.landscape;
    let fps = settings.media.frames_per_second;
    let max_frames = fps * limits.max_import_seconds;
    let (width, height) = (limits.width, limits.height);
    let mut ffmpeg = Command::new("timeout");
    ffmpeg
        .args([
            "--kill-after=3s",
            "60s",
            "ffmpeg",
            "-nostdin",
            "-v",
            "error",
            "-threads",
            "2",
            "-filter_threads",
            "1",
        ])
        .stderr(Stdio::null())
        .stdout(Stdio::null());
    let card = if kind == "card" {
        let card: TitleCard = serde_json::from_slice(body)?;
        ensure!(
            (1..=limits.max_motion_frames).contains(&card.motion),
            "invalid motion"
        );
        for text in [&card.label, &card.title] {
            ensure!(
                !text.trim().is_empty() && text.encode_utf16().count() <= limits.max_text_length,
                "invalid title text"
            );
        }
        ffmpeg
            .args([
                "-f",
                "rawvideo",
                "-pixel_format",
                "rgba",
                "-video_size",
                "1280x720",
                "-framerate",
                &fps.to_string(),
                "-i",
                "pipe:0",
            ])
            .stdin(Stdio::piped());
        Some(card)
    } else {
        fs::write(&source, body)?;
        ffmpeg
            .args([
                "-protocol_whitelist",
                "file",
                "-f",
                if kind == "audio" { "wav" } else { "mov" },
                "-i",
            ])
            .arg(source)
            .stdin(Stdio::null());
        None
    };
    if kind == "audio" {
        ffmpeg.args([
            "-map",
            "0:a:0",
            "-t",
            &(limits.max_movie_seconds + 1).to_string(),
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-ar",
            &settings.media.audio_sample_rate.to_string(),
            "-ac",
            "2",
        ]);
    } else {
        let scale = format!(
            "fps={fps},scale={width}:{height}:force_original_aspect_ratio=decrease,pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p"
        );
        ffmpeg.args([
            "-map",
            "0:v:0",
            "-frames:v",
            &(max_frames + 1).to_string(),
            "-vf",
            &scale,
            "-c:v",
            "libx264",
            "-threads",
            "2",
            "-preset",
            "veryfast",
            "-crf",
            "19",
            "-g",
            &max_frames.to_string(),
            "-bf",
            "0",
            "-sc_threshold",
            "0",
            "-profile:v",
            "high",
            "-level:v",
            "3.1",
            "-color_range",
            "tv",
            "-colorspace",
            "bt709",
            "-color_primaries",
            "bt709",
            "-color_trc",
            "bt709",
        ]);
    }
    ffmpeg
        .args([
            "-map_metadata",
            "-1",
            "-write_btrt",
            "0",
            "-fs",
            &(limits.max_asset_bytes + 65536).to_string(),
        ])
        .arg(&encoded);
    let mut process = ffmpeg.spawn()?;
    let input = if let Some(spec) = card {
        process
            .stdin
            .take()
            .context("missing input pipe")
            .and_then(|pipe| write_frames(&spec, fonts, pipe))
    } else {
        Ok(())
    };
    let status = process.wait()?;
    input?;
    ensure!(status.success(), "encoder failure");
    ensure!(
        encoded.metadata()?.len() <= limits.max_asset_bytes as u64,
        "asset too large"
    );
    samples::package(&fs::read(encoded)?, kind == "audio", max_frames)
}

fn handle(mut request: Request, settings: &Settings, fonts: &Fonts) -> std::io::Result<()> {
    let size = request.body_length().unwrap_or_default();
    let kind = request.url().trim_matches('/').to_owned();
    if request.method() != &Method::Post
        || !matches!(kind.as_str(), "card" | "video" | "audio")
        || !(1..=settings.landscape.max_asset_bytes).contains(&size)
    {
        return request.respond(Response::empty(400));
    }
    let mut body = Vec::with_capacity(size);
    request
        .as_reader()
        .take(size as u64)
        .read_to_end(&mut body)?;
    if body.len() != size {
        return request.respond(Response::empty(400));
    }
    match encode(&kind, &body, settings, fonts) {
        Ok(bytes) => request.respond(Response::from_data(bytes)),
        Err(_) => {
            eprintln!("{{\"operation\":\"{kind}\",\"status\":422}}");
            request.respond(Response::empty(422))
        }
    }
}

pub fn serve() -> Result<()> {
    let settings: Settings = serde_json::from_str(include_str!("../../sardine.config.json"))?;
    let fonts = Fonts::load(Path::new(
        &env::var("FONT_DIR").unwrap_or_else(|_| "/usr/share/fonts/truetype/dejavu".into()),
    ))?;
    let server = Server::http(env::var("BIND_ADDRESS").unwrap_or_else(|_| "0.0.0.0:8080".into()))
        .map_err(anyhow::Error::from_boxed)?;
    // The calling Durable Object serializes jobs per lane.
    for request in server.incoming_requests() {
        if handle(request, &settings, &fonts).is_err() {
            eprintln!("{{\"operation\":\"transfer\",\"status\":500}}");
        }
    }
    Ok(())
}
