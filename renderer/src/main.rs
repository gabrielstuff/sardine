mod cards;
mod encoder;
mod samples;

use anyhow::{Result, bail};
use std::{
    env, fs,
    io::{self, Write},
};

fn main() -> Result<()> {
    let args: Vec<_> = env::args().skip(1).collect();
    match args.as_slice() {
        [] => encoder::serve(),
        [command, kind, frames, path]
            if command == "package" && matches!(kind.as_str(), "audio" | "video") =>
        {
            let packed = samples::package(&fs::read(path)?, kind == "audio", frames.parse()?)?;
            io::stdout().lock().write_all(&packed)?;
            Ok(())
        }
        _ => bail!("Usage: sardine-renderer [package audio|video MAX_FRAMES PATH]"),
    }
}
