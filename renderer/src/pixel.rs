//! The shader and CPU renderer use the same nearest-colour table.
const CODES: usize = 1 << 18;

fn lookup(palette: &[u32]) -> Vec<u32> {
    (0..CODES as i32)
        .map(|i| {
            let r = ((i & 63) << 2) + 2;
            let g = (((i >> 6) & 63) << 2) + 2;
            let b = ((i >> 12) << 2) + 2;
            let mut best = i32::MAX;
            let mut ink = 0;
            for &color in palette {
                let dr = r - ((color >> 16) & 255) as i32;
                let dg = g - ((color >> 8) & 255) as i32;
                let db = b - (color & 255) as i32;
                let distance = 2 * dr * dr + 3 * dg * dg + 2 * db * db;
                if distance < best {
                    best = distance;
                    ink = color;
                }
            }
            let [_, red, green, blue] = ink.to_be_bytes();
            u32::from_le_bytes([red, green, blue, 255])
        })
        .collect()
}

fn grade(rgba: &mut [u32], width: usize, table: &[u32], matrix: &[i32; 16], grain: bool) {
    for (y, row) in rgba.chunks_mut(width).enumerate() {
        for (x, pixel) in row.iter_mut().enumerate() {
            let shift = if grain {
                matrix[(y % 4) * 4 + x % 4]
            } else {
                0
            };
            let channel = |byte: u8| ((i32::from(byte) + shift).clamp(0, 255) >> 2) as usize;
            let [r, g, b, _] = pixel.to_le_bytes();
            *pixel = table[channel(r) | (channel(g) << 6) | (channel(b) << 12)];
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    use std::cell::RefCell;

    #[derive(Default)]
    struct Kernel {
        pixels: Vec<u32>,
        table: Vec<u32>,
        matrix: [i32; 16],
    }

    thread_local! { static STATE:RefCell<Kernel> = RefCell::default(); }

    // Only the calling module owns these views. Reacquire them after resizing.
    #[unsafe(no_mangle)]
    pub extern "C" fn reserve(count: usize) -> *mut u32 {
        STATE.with_borrow_mut(|state| {
            state.pixels.resize(count, 0);
            state.pixels.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn initialize() -> *const u32 {
        STATE.with_borrow_mut(|state| {
            for (dst, src) in state.matrix.iter_mut().zip(&state.pixels) {
                *dst = *src as i32;
            }
            state.table = lookup(&state.pixels[16..]);
            state.table.as_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn apply(width: usize, grain: bool) {
        STATE.with_borrow_mut(|state| {
            grade(&mut state.pixels, width, &state.table, &state.matrix, grain)
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn clamps_components_and_preserves_rgba_channel_order() {
        let table = lookup(&[0x010203, 0xff0000, 0xffffff]);
        let mut data = [0, 0xff, 0xffffff];
        grade(&mut data, 3, &table, &[-4; 16], true);
        assert_eq!(data, [0xff030201, 0xff0000ff, 0xffffffff]);
    }
    #[test]
    fn grain_resets_on_row_boundaries() {
        let table = lookup(&[0, 0xffffff]);
        let mut pixels = [0x808080; 6];
        let mut matrix = [0; 16];
        matrix[4] = -10;
        grade(&mut pixels, 3, &table, &matrix, true);
        assert_eq!(pixels[0], 0xffffffff);
        assert_eq!(pixels[3], 0xff000000);
    }
}
