//! Extract an index from single-track MP4s written by our own FFmpeg process.
use anyhow::{Context, Result, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use sardine_renderer::{MediaKind, SampleIndex};

fn word(data: &[u8], offset: usize) -> Result<u32> {
    Ok(u32::from_be_bytes(
        data.get(offset..offset + 4)
            .context("truncated MP4 word")?
            .try_into()?,
    ))
}

fn find<'a>(mut data: &'a [u8], path: &str) -> Result<&'a [u8]> {
    for name in path.split('/') {
        loop {
            let size = word(data, 0)? as usize;
            ensure!((8..=data.len()).contains(&size), "invalid box length");
            if &data[4..8] == name.as_bytes() {
                data = &data[8..size];
                break;
            }
            data = &data[size..];
        }
    }
    Ok(data)
}

pub fn package(data: &[u8], audio: bool, max_frames: u32) -> Result<Vec<u8>> {
    let samples = find(data, "mdat")?;
    let table = find(data, "moov/trak/mdia/minf/stbl")?;
    let sizes = find(table, "stsz")?;
    let fixed = word(sizes, 4)?;
    let count = word(sizes, 8)?;
    ensure!(
        count > 0 && count as usize <= samples.len() && (audio || count <= max_frames),
        "invalid sample count"
    );
    let sizes = if fixed > 0 {
        ensure!(
            u64::from(fixed) * u64::from(count) == samples.len() as u64,
            "invalid fixed sample size"
        );
        vec![fixed; count as usize]
    } else {
        ensure!(
            sizes.len() == 12 + count as usize * 4,
            "truncated sample table"
        );
        (0..count as usize)
            .map(|i| word(sizes, 12 + 4 * i))
            .collect::<Result<Vec<_>>>()?
    };
    ensure!(
        !sizes.contains(&0)
            && sizes.iter().map(|&n| u64::from(n)).sum::<u64>() == samples.len() as u64,
        "invalid sample lengths"
    );
    let duration = if audio {
        let edit = find(data, "moov/trak/edts/elst")?;
        ensure!(
            edit.first() == Some(&0) && word(edit, 12)? == 1024,
            "wrong AAC priming"
        );
        let duration = word(find(data, "moov/trak/mdia/mdhd")?, 16)?
            .checked_sub(1024)
            .context("short AAC stream")?;
        ensure!(
            duration > 0 && duration.div_ceil(1024) + 1 == count,
            "wrong AAC sample count"
        );
        duration
    } else {
        count
    };
    let index = SampleIndex {
        kind: if audio {
            MediaKind::Audio
        } else {
            MediaKind::Video
        },
        description: STANDARD.encode(find(table, "stsd")?),
        sizes,
        duration,
    };
    let meta = serde_json::to_vec(&index)?;
    let mut output = Vec::with_capacity(4 + meta.len() + samples.len());
    output.extend(u32::try_from(meta.len())?.to_be_bytes());
    output.extend_from_slice(&meta);
    output.extend_from_slice(samples);
    Ok(output)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rejects_empty_truncated_and_oversized_boxes() {
        for data in [
            b"".as_slice(),
            b"\x00\x00\x00\x00mdat",
            b"\x00\x00\x00\x10mdat",
        ] {
            assert!(find(data, "mdat").is_err());
        }
    }
    #[test]
    fn finds_nested_payload_after_sibling() {
        let data = b"\x00\x00\x00\x08free\x00\x00\x00\x12moov\x00\x00\x00\x0amdatOK";
        assert_eq!(find(data, "moov/mdat").unwrap(), b"OK");
        assert!(find(data, "moov/stsd").is_err());
    }
}
