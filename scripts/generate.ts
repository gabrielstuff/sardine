import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function generate(path: string, input: string) {
	const source = execFileSync("vp", ["fmt", "--stdin-filepath", path], { input, encoding: "utf8" });
	if (process.argv.includes("--check")) {
		if (readFileSync(path, "utf8") !== source) {
			throw new Error("Generated file is stale. Run npm run generate for " + path);
		}
	} else {
		writeFileSync(path, source);
	}
}

const declarations = execFileSync(
	"cargo",
	[
		"run",
		"--quiet",
		"--locked",
		"--manifest-path",
		"renderer/Cargo.toml",
		"--features",
		"bindings",
		"--bin",
		"bindings",
	],
	{ encoding: "utf8" },
);
generate("lab/domain/contracts.ts", declarations);

const dir = mkdtempSync(join(tmpdir(), "sardine-kernel-"));
try {
	const output = join(dir, "pixel.wasm");
	execFileSync("rustc", [
		"--edition=2024",
		"--target=wasm32-unknown-unknown",
		"--crate-type=cdylib",
		"-Copt-level=3",
		"-Cstrip=symbols",
		"-Cpanic=abort",
		"-o",
		output,
		"renderer/src/pixel.rs",
	]);
	const bytes = readFileSync(output);
	generate(
		"lab/domain/pixel-wasm.ts",
		'// Generated from renderer/src/pixel.rs. Run npm run generate.\nexport const pixelWasm = "' +
			bytes.toString("base64") +
			'";\n',
	);
} finally {
	rmSync(dir, { recursive: true, force: true });
}
