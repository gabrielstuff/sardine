use anyhow::{Context, Result, ensure};
use fontdue::Font;
use sardine_renderer::TitleCard;
use std::{f32::consts::PI, fs, io::Write, path::Path};
use tiny_skia::{Color, FillRule, Paint, PathBuilder, Pixmap, Rect, Transform};

pub struct Fonts {
    label: Font,
    title: Font,
}
impl Fonts {
    pub fn load(dir: &Path) -> Result<Self> {
        fn read(path: std::path::PathBuf) -> Result<Font> {
            Font::from_bytes(fs::read(path)?, Default::default()).map_err(anyhow::Error::msg)
        }
        Ok(Self {
            label: read(dir.join("DejaVuSansMono.ttf"))?,
            title: read(dir.join("DejaVuSans-Bold.ttf"))?,
        })
    }
}

fn rgb(input: &str) -> Result<[u8; 3]> {
    let hex = input.strip_prefix('#').context("missing color prefix")?;
    ensure!(
        hex.len() == 6 && hex.bytes().all(|b| b.is_ascii_hexdigit()),
        "invalid color"
    );
    let [_, r, g, b] = u32::from_str_radix(hex, 16)?.to_be_bytes();
    Ok([r, g, b])
}

fn text(
    canvas: &mut Pixmap,
    font: &Font,
    line: &str,
    position: (f32, i32),
    size: f32,
    color: [u8; 3],
) {
    let (mut x, baseline) = position;
    let width = canvas.width() as usize;
    for ch in line.chars() {
        let (metrics, alpha) = font.rasterize(ch, size);
        let x0 = x.round() as i32 + metrics.xmin;
        let y0 = baseline - metrics.ymin - metrics.height as i32;
        for (i, &opacity) in alpha.iter().enumerate() {
            let px = x0 + (i % metrics.width) as i32;
            let py = y0 + (i / metrics.width) as i32;
            if px < 0 || py < 0 || px >= width as i32 || py >= canvas.height() as i32 {
                continue;
            }
            let offset = (py as usize * width + px as usize) * 4;
            for (dst, src) in canvas.data_mut()[offset..offset + 3].iter_mut().zip(color) {
                *dst = ((u16::from(*dst) * u16::from(255 - opacity)
                    + u16::from(src) * u16::from(opacity)
                    + 127)
                    / 255) as u8;
            }
        }
        x += metrics.advance_width;
    }
}

fn draw(canvas: &mut Pixmap, shape: PathBuilder, [r, g, b]: [u8; 3]) -> Result<()> {
    let mut paint = Paint::default();
    paint.set_color_rgba8(r, g, b, 255);
    canvas.fill_path(
        &shape.finish().context("missing shape")?,
        &paint,
        FillRule::Winding,
        Transform::identity(),
        None,
    );
    Ok(())
}

pub fn write_frames(spec: &TitleCard, fonts: &Fonts, mut stream: impl Write) -> Result<()> {
    // All artwork uses a 1280 × 720 design grid. FFmpeg scales to the configured output.
    let [bg, ink, accent, tint] = spec.colors.each_ref().map(|color| rgb(color));
    let ([r, g, b], ink, accent, tint) = (bg?, ink?, accent?, tint?);
    let mut base = Pixmap::new(1280, 720).context("cannot allocate title canvas")?;
    base.fill(Color::from_rgba8(r, g, b, 255));
    let mut rule = PathBuilder::new();
    rule.push_rect(Rect::from_xywh(70., 104., 1140., 2.).unwrap());
    draw(&mut base, rule, ink)?;
    let mut dot = PathBuilder::new();
    dot.push_circle(1195., 70., 15.);
    draw(&mut base, dot, accent)?;
    text(&mut base, &fonts.label, &spec.label, (70., 82), 25., ink);
    let length = spec
        .title
        .chars()
        .map(|ch| fonts.title.metrics(ch, 100.).advance_width)
        .sum::<f32>();
    let size = (112000. / length.max(1.)).min(178.).floor();
    for index in 0..spec.motion {
        let mut canvas = base.clone();
        let phase = 2. * PI * index as f32 / spec.motion as f32;
        for row in 0..5 {
            let mut fish = PathBuilder::new();
            let mut eyes = PathBuilder::new();
            for col in 0..12 {
                let x = ((col * 136 + row * 53) as f32 + phase * 136. / PI) % 1632. - 176.;
                let y =
                    462. + row as f32 * 48. + 28. * ((x + row as f32 * 48.) / 179. + phase).sin();
                let width = 64. + 14. * (x / 120. + phase).cos();
                fish.move_to(x - 18., y - 10.);
                fish.line_to(x + 8., y);
                fish.line_to(x - 18., y + 10.);
                fish.close();
                fish.push_oval(Rect::from_xywh(x, y - 9., width, 18.).context("invalid ellipse")?);
                eyes.push_circle(x + width - 11.5, y - 1.5, 2.5);
            }
            draw(&mut canvas, fish, if row == 2 { accent } else { tint })?;
            draw(&mut canvas, eyes, [r, g, b])?;
        }
        text(
            &mut canvas,
            &fonts.title,
            &spec.title,
            (64., (261. + size * 0.36 + 7. * phase.sin()).round() as i32),
            size,
            ink,
        );
        stream.write_all(canvas.data())?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn palette_is_exact_rgb() {
        assert_eq!(rgb("#Ff0800").unwrap(), [255, 8, 0]);
        for bad in ["abcd", "#abcdef00", "#12zz34", "#123"] {
            assert!(rgb(bad).is_err());
        }
    }
}
