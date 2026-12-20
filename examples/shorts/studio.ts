import type { unpack, Shot, Asset, linkMovie as link } from "../../src/domain/link-movie.ts";
export interface Cue {
	start: number;
	text: string;
}
export interface Cut {
	captions: Array<Cue>;
	videos: Array<{ id: string; seconds: number; label: string }>;
}
type Track = ReturnType<typeof unpack>;
type Linker = (shots: Array<Shot>, bed: Asset) => ReturnType<typeof link>;
// Only accept the bundled FFmpeg layout and 30 fps. Every block starts with an IDR.
function sourceConfig(description: string) {
	const s = Uint8Array.fromBase64(description);
	const view = new DataView(s.buffer);
	if (view.getUint32(98) !== 0x61_76_63_43) {
		throw new Error("Missing avcC");
	}
	const record = s.slice(102, 94 + view.getUint32(94));
	return { codec: "avc1." + record.slice(1, 4).toHex(), description: record };
}

function outputDescription(original: string, record: AllowSharedBufferSource) {
	// Replace the source codec record with the browser encoder's SPS and PPS.
	const s = new Uint8Array(102 + record.byteLength);
	s.set(Uint8Array.fromBase64(original).subarray(0, 102));
	const view = new DataView(s.buffer);
	view.setUint32(8, s.length - 8);
	view.setUint32(94, record.byteLength + 8);
	s.set(
		ArrayBuffer.isView(record)
			? new Uint8Array(record.buffer, record.byteOffset, record.byteLength)
			: new Uint8Array(record),
		102,
	);
	return s.toBase64();
}

function caption(ctx: CanvasRenderingContext2D, n: number, cue?: Cue) {
	if (!cue) {
		return;
	}
	const t = Math.min(1, (n - cue.start) / 6);
	const y = Math.round(1041 + 14 * (1 - t * t * (3 - 2 * t)));
	const paper = n >= 120 && n < 300;
	ctx.fillStyle = paper ? "#081c31" : "#fff4d8";
	ctx.beginPath();
	ctx.roundRect(40, y - 42, 601, 84, 16);
	ctx.fill();
	ctx.fillStyle = paper ? "#fff4d8" : "#081c31";
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.font = "bold 36px Arial, sans-serif";
	ctx.fillText(cue.text, 341, y + 2, 563);
}

const timestamp = (i: number) => Math.round((i * 1e6) / 30);
async function burn(source: Track, block: number, cues: Array<Cue | undefined>): Promise<Track> {
	const { meta, data } = source;
	const canvas = document.createElement("canvas");
	canvas.width = 720;
	canvas.height = 1280;
	const ctx = context(canvas);
	const chunks: Array<Uint8Array<ArrayBuffer>> = [];
	let description: string | undefined, failure: unknown;
	const error = (e: unknown) => {
		failure = e;
	};
	const encoder = new VideoEncoder({
		error,
		output(chunk, info) {
			if (failure) {
				return;
			}
			if (
				chunk.timestamp !== timestamp(chunks.length) ||
				(!chunks.length && chunk.type !== "key")
			) {
				failure = new Error("Browser skipped or reordered pictures");
				return;
			}
			if (info?.decoderConfig?.description) {
				const next = outputDescription(meta.description, info.decoderConfig.description);
				if (description && description !== next) {
					failure = new Error("Codec changed");
				}
				description = next;
			}
			const bytes = new Uint8Array(chunk.byteLength);
			chunk.copyTo(bytes);
			chunks.push(bytes);
		},
	});
	let count = 0;
	const decoder = new VideoDecoder({
		error,
		output(frame) {
			try {
				if (failure) {
					return;
				}
				const i = count++;
				ctx.drawImage(frame, 0, 0);
				caption(ctx, block * 60 + i, cues[i]);
				const painted = new VideoFrame(canvas, { timestamp: timestamp(i) });
				try {
					encoder.encode(painted, { keyFrame: i === 0 });
				} finally {
					painted.close();
				}
			} catch (error_) {
				error(error_);
			} finally {
				frame.close();
			}
		},
	});
	try {
		encoder.configure({
			codec: "avc1.42001f",
			width: 720,
			height: 1280,
			framerate: 30,
			bitrate: 5_000_000,
			latencyMode: "quality",
			avc: { format: "avc" },
		});
		decoder.configure(sourceConfig(meta.description));
		let offset = 0;
		for (const [i, size] of meta.sizes.entries()) {
			decoder.decode(
				new EncodedVideoChunk({
					timestamp: timestamp(i),
					type: i === 0 ? "key" : "delta",
					data: data.subarray(offset, offset + size),
				}),
			);
			offset += size;
		}
		await decoder.flush();
		if (failure) {
			throw new Error("Video encoding failed", { cause: failure });
		}
		await encoder.flush();
		if (failure) {
			throw new Error("Video encoding failed", { cause: failure });
		}
		if (chunks.length !== 60 || !description) {
			throw new Error("Incomplete AVC output");
		}
		return {
			meta: { ...meta, description, sizes: chunks.map((c) => c.length) },
			data: new Uint8Array(await new Blob(chunks).arrayBuffer()),
		};
	} finally {
		if (decoder.state !== "closed") {
			decoder.close();
		}
		if (encoder.state !== "closed") {
			encoder.close();
		}
	}
}

function download(blob: Blob, name: string) {
	const a = document.createElement("a");
	a.href = URL.createObjectURL(blob);
	a.download = name;
	a.click();
	setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function stamp(n: number) {
	return "00:00:" + (n / 30).toFixed(3).padStart(6, "0");
}
export function subtitleText(cues: Array<Cue>) {
	const rows = cues.map(({ start, text }, i) => {
		const end = cues[i + 1]?.start ?? 540;
		const safe = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
		return stamp(start) + " --> " + stamp(end) + "\n" + safe + "\n";
	});
	return "WEBVTT\n\n" + rows.join("\n");
}

function $<T extends HTMLElement = HTMLElement>(selector: string): T {
	const node = document.querySelector<T>(selector);
	if (!node) {
		throw new Error("Missing " + selector);
	}
	return node;
}
function context(canvas: HTMLCanvasElement) {
	const pen = canvas.getContext("2d", { alpha: false });
	if (!pen) {
		throw new Error("Canvas unavailable");
	}
	return pen;
}
function hasCues(input: unknown): input is Pick<Cut, "captions"> {
	return (
		typeof input === "object" &&
		input !== null &&
		"captions" in input &&
		Array.isArray(input.captions) &&
		input.captions.every(
			(v: unknown) =>
				typeof v === "object" &&
				v !== null &&
				"text" in v &&
				typeof v.text === "string" &&
				"start" in v &&
				Number.isSafeInteger(v.start),
		)
	);
}
export function createStudio(
	input: { cut: string; parts: Array<string> },
	linkMovie: Linker,
	readPart: typeof unpack,
) {
	const video = $<HTMLVideoElement>("video");
	const overlay = $<HTMLCanvasElement>("canvas").getContext("2d");
	const state = $("#state");
	const cut: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.fromBase64(input.cut)));
	if (!hasCues(cut)) {
		throw new Error("Invalid caption data");
	}
	const cues = cut.captions;
	const originals = cues.map((c) => c.text);
	const sources = input.parts.map((b) => readPart(Uint8Array.fromBase64(b)));
	const bed = sources.pop();
	if (!bed || !overlay) {
		throw new Error("Missing audio bed or caption layer");
	}
	const cache = new Map<number, { key: string; output: Track }>();
	const canExport = !!(window.VideoEncoder && window.VideoDecoder);
	const at = (n: number) => cues.findLast((c) => c.start <= n);
	const blockCues = (b: number) => Array.from({ length: 60 }, (_, i) => at(b * 60 + i));
	const blocks = sources.map(() => {
		const el = document.createElement("i");
		$(".track").append(el);
		return el;
	});
	function mux(pictures: Array<Track>) {
		if (!bed) {
			throw new Error("Missing audio bed");
		}
		const inputs = [...pictures, bed];
		const { header, parts } = linkMovie(
			pictures.map(({ meta }, key) => ({
				frames: 60,
				asset: { ...meta, key: String(key) },
			})),
			{ ...bed.meta, key: String(pictures.length) },
		);
		return new Blob(
			[
				header,
				...parts.map(({ key, offset, length }) =>
					inputs[Number(key)].data.subarray(offset, offset + length),
				),
			],
			{ type: "video/mp4" },
		);
	}
	function valid() {
		return cues.every((cue) => cue.text.trim() && !/\p{C}/u.test(cue.text));
	}
	function update(message?: string) {
		let missing = 0;
		for (const [i, el] of blocks.entries()) {
			const hit = cache.get(i)?.key === JSON.stringify(blockCues(i));
			el.classList.toggle("ready", hit);
			if (!hit) {
				missing++;
			}
		}
		$("#count").textContent = 9 - missing + " / 9 cached";
		$<HTMLButtonElement>("#render").disabled = !canExport || !valid();
		$<HTMLButtonElement>("#json").disabled = $<HTMLButtonElement>("#vtt").disabled = !valid();
		state.textContent = !valid()
			? "Enter text for each caption."
			: !canExport
				? "Use Chrome for MP4 export."
				: (message ??
					(missing
						? missing + (missing === 1 ? " block" : " blocks") + " to render"
						: "Ready to save"));
	}
	function paint(n: number) {
		if (!overlay) {
			throw new Error("Missing captions");
		}
		const cue = at(n);
		overlay.clearRect(0, 0, 720, 1280);
		caption(overlay, n, cue);
		for (const [i, row] of Array.from($("#cues").children).entries()) {
			row.classList.toggle("active", cues[i] === cue);
		}
		$<HTMLInputElement>("#seek").value = String(n);
		$("output").textContent = "0:" + String(Math.floor(n / 30)).padStart(2, "0") + " / 0:18";
	}
	function seek(n: number) {
		video.pause();
		video.currentTime = (n + 0.1) / 30;
		paint(n);
	}
	for (const [i, cue] of cues.entries()) {
		const row = document.createElement("div");
		const btn = document.createElement("button");
		btn.className = "stamp";
		btn.textContent = (cue.start / 30).toFixed(2).padStart(5, "0") + "s";
		btn.ariaLabel = "Go to " + btn.textContent;
		btn.onclick = () => seek(cue.start);
		const field = document.createElement("input");
		field.required = true;
		field.maxLength = 38;
		field.value = cue.text;
		field.ariaLabel = "Caption " + (i + 1);
		field.onfocus = () => seek(cue.start);
		field.oninput = () => {
			cue.text = field.value;
			seek(cue.start);
			update();
		};
		row.append(btn, field);
		$("#cues").append(row);
	}
	$("#reset").onclick = () => {
		for (const [i, field] of Array.from(
			document.querySelectorAll<HTMLInputElement>("#cues input"),
		).entries()) {
			field.value = cues[i].text = originals[i];
		}
		seek(0);
		update();
	};
	video.src = URL.createObjectURL(mux(sources));
	function playing() {
		if (video.paused) {
			return;
		}
		paint(Math.min(539, Math.floor(video.currentTime * 30)));
		requestAnimationFrame(playing);
	}
	video.onplay = () => {
		$("#play").textContent = "Ⅱ";
		$("#play").ariaLabel = "Pause";
		playing();
	};
	video.onpause = () => {
		$("#play").textContent = "▶";
		$("#play").ariaLabel = "Play";
	};
	$("#play").onclick = () => (video.paused ? video.play() : video.pause());
	const cursor = $<HTMLInputElement>("#seek");
	cursor.oninput = () => seek(cursor.valueAsNumber);
	$<HTMLButtonElement>("#json").onclick = () =>
		download(new Blob([JSON.stringify(cut, null, 2)], { type: "application/json" }), "cut.json");
	$<HTMLButtonElement>("#vtt").onclick = () =>
		download(new Blob([subtitleText(cues)], { type: "text/vtt" }), "ten-shorts.vtt");
	$<HTMLButtonElement>("#render").onclick = async () => {
		video.pause();
		const started = performance.now();
		const pictures = [];
		const editor = $("#cues").parentElement;
		if (!editor) {
			throw new Error("Missing editor");
		}
		editor.inert = true;
		let done = 0;
		try {
			for (const [i, source] of sources.entries()) {
				const local = blockCues(i);
				const key = JSON.stringify(local);
				if (cache.get(i)?.key !== key) {
					update("Rendering block " + (i + 1) + " of 9…");
					const output = await burn(source, i, local);
					cache.set(i, { key, output });
					done++;
				}
				const cached = cache.get(i);
				if (!cached) {
					throw new Error("Missing block");
				}
				pictures.push(cached.output);
			}
			const movie = mux(pictures);
			download(movie, "ten-shorts.mp4");
			update(
				"Saved · " +
					done +
					" rendered · " +
					((performance.now() - started) / 1000).toFixed(2) +
					"s",
			);
		} catch (error) {
			cache.clear();
			update("MP4 unavailable. Save JSON or VTT.");
			state.title = error instanceof Error ? error.message : "Export failed";
		} finally {
			editor.inert = false;
		}
	};
	paint(0);
	update();
}
