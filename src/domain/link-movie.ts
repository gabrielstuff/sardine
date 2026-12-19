// Progressive MP4. Only metadata passes through the linker.
// This pure module is also embedded in the offline editor.
export type MovieFormat = {
	rate: number;
	ticks: number;
	maxShots: number;
	maxMovieSeconds: number;
};
const samplesPerPacket = 1024;
const priming = samplesPerPacket;
type Bytes = Uint8Array<ArrayBuffer>;

export type Asset = {
	key: string;
	kind: "video" | "audio";
	description: string; // Base64 stsd payload from the pinned encoder
	sizes: Array<number>;
	duration: number; // video frames or audio samples after priming
};

export type Part = { key: string; offset: number; length: number };
export type Shot = { asset: Asset; frames: number };
export class InvalidMovie extends Error {
	status: number;
	constructor(message: string, status = 400) {
		super(message);
		this.status = status;
	}
}

function validIndex(meta: unknown): meta is Omit<Asset, "key"> {
	return (
		typeof meta === "object" &&
		meta !== null &&
		"kind" in meta &&
		(meta.kind === "video" || meta.kind === "audio") &&
		"description" in meta &&
		typeof meta.description === "string" &&
		"duration" in meta &&
		typeof meta.duration === "number" &&
		Number.isSafeInteger(meta.duration) &&
		meta.duration > 0 &&
		"sizes" in meta &&
		Array.isArray(meta.sizes) &&
		meta.sizes.length > 0 &&
		meta.sizes.length ===
			(meta.kind === "video" ? meta.duration : Math.ceil(meta.duration / samplesPerPacket) + 1) &&
		meta.sizes.every((n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n > 0)
	);
}

export function unpack(bytes: Bytes) {
	const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.length).getUint32(0);
	const meta: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + size)));
	const data = bytes.subarray(4 + size);
	if (!validIndex(meta) || !data.length || sum(meta.sizes) !== data.length) {
		throw new Error("Broken renderer output");
	}
	return { meta, data };
}

function join(...arrays: Array<Bytes>): Bytes {
	const bytes = new Uint8Array(sum(arrays.map((a) => a.length)));
	let cursor = 0;
	for (const array of arrays) {
		bytes.set(array, cursor);
		cursor += array.length;
	}
	return bytes;
}

function sum(values: Array<number>) {
	return values.reduce((a, b) => a + b, 0);
}

function words(values: Array<number>) {
	const bytes = new Uint8Array(values.length * 4);
	const view = new DataView(bytes.buffer);
	values.forEach((value, i) => view.setUint32(i * 4, value));
	return bytes;
}

function text(value: string) {
	return new TextEncoder().encode(value);
}

function box(tag: string, ...children: Array<Bytes>) {
	const length = 8 + sum(children.map((c) => c.length));
	return join(words([length]), text(tag), ...children);
}

const identity = [65_536, 0, 0, 0, 65_536, 0, 0, 0, 1 << 30];

function runs(values: Array<number>) {
	const result: Array<number> = [];
	for (const value of values) {
		if (result.at(-1) === value) {
			result[result.length - 2]++;
		} else {
			result.push(1, value);
		}
	}
	return result;
}

type Track = {
	description: string;
	deltas: Array<number>;
	sizes: Array<number>;
	offsets: Array<number>;
	counts: Array<number>;
	sync: Array<number>;
};

function track(rate: number, t: Track, audio: boolean, duration: number, base: number) {
	const description = Uint8Array.fromBase64(t.description);
	// Our encoder writes one avc1 entry. Copy its coded size to tkhd so
	// players display locally encoded portrait tracks at their native ratio.
	let width = 0;
	let height = 0;
	if (!audio) {
		const view = new DataView(description.buffer);
		if (
			description.length < 44 ||
			view.getUint32(4) !== 1 ||
			view.getUint32(12) !== 0x61_76_63_31
		) {
			throw new InvalidMovie("Expected one AVC video description");
		}
		width = view.getUint16(40);
		height = view.getUint16(42);
		if (!width || !height) {
			throw new InvalidMovie("Invalid video dimensions");
		}
	}
	const header = box(
		"tkhd",
		words([
			7,
			0,
			0,
			audio ? 2 : 1,
			0,
			duration,
			0,
			0,
			0,
			audio ? 0x01_00_00_00 : 0,
			...identity,
			width << 16,
			height << 16,
		]),
	);
	const edit = audio
		? box("edts", box("elst", words([0, 1, duration, priming, 65_536])))
		: new Uint8Array();
	const media = box("mdhd", words([0, 0, 0, rate, sum(t.deltas), 0x55_c4_00_00]));
	const handler = box(
		"hdlr",
		words([0, 0]),
		text(audio ? "soun" : "vide"),
		words([0, 0, 0]),
		text("Sardine\0"),
	);
	const info = audio ? box("smhd", words([0, 0])) : box("vmhd", words([1, 0, 0]));
	const data = box("dinf", box("dref", words([0, 1]), box("url ", words([1]))));
	const times = runs(t.deltas);
	const table = box(
		"stbl",
		box("stsd", description),
		box("stts", words([0, times.length / 2, ...times])),
		box("stsc", words([0, t.counts.length, ...t.counts.flatMap((count, i) => [i + 1, count, 1])])),
		box("stsz", words([0, 0, t.sizes.length, ...t.sizes])),
		box("stco", words([0, t.offsets.length, ...t.offsets.map((n) => base + n)])),
		...(audio ? [] : [box("stss", words([0, t.sync.length, ...t.sync]))]),
	);
	return box("trak", header, edit, box("mdia", media, handler, box("minf", info, data, table)));
}

function emptyTrack(asset: Asset): Track {
	return {
		description: asset.description,
		deltas: [],
		sizes: [],
		offsets: [],
		counts: [],
		sync: [],
	};
}

export function linkMovie(
	{ ticks, rate, maxShots, maxMovieSeconds }: MovieFormat,
	shots: Array<Shot>,
	bed?: Asset,
) {
	if (!shots.length || shots.length > maxShots) {
		throw new InvalidMovie("Use 1 to " + maxShots + " shots");
	}
	const duration = sum(shots.map((s) => s.frames)) * ticks;
	if (duration > maxMovieSeconds * rate) {
		throw new InvalidMovie("Maximum duration is " + maxMovieSeconds + " seconds");
	}
	if (bed && (bed.kind !== "audio" || bed.duration < duration)) {
		throw new InvalidMovie("Soundtrack must cover the entire movie");
	}

	const video = emptyTrack(shots[0].asset);
	const audio = bed && emptyTrack(bed);
	const parts: Array<Part> = [];
	let length = 0;
	let time = 0;
	let audioOffset = 0;
	function append(t: Track, key: string, offset: number, sizes: Array<number>) {
		const bytes = sum(sizes);
		t.offsets.push(length);
		t.counts.push(sizes.length);
		t.sizes.push(...sizes);
		parts.push({ key, offset, length: bytes });
		length += bytes;
		return bytes;
	}
	for (const { asset, frames } of shots) {
		if (asset.kind !== "video" || asset.description !== video.description) {
			throw new InvalidMovie("Incompatible video. Import all shots with the same renderer");
		}
		if (!Number.isInteger(frames) || frames < 1) {
			throw new InvalidMovie("Invalid frame count");
		}
		// Clips start with an IDR and have no B-frames. A short cut can drop
		// the tail. A long hold extends the final sample without copying it.
		const sizes = asset.sizes.slice(0, frames);
		video.sync.push(video.sizes.length + 1);
		append(video, asset.key, 0, sizes);
		for (let i = 1; i < sizes.length; i++) {
			video.deltas.push(ticks);
		}
		video.deltas.push((frames - sizes.length + 1) * ticks);
		time += frames * ticks;

		if (audio && bed) {
			// Never restart AAC at a cut. Round cumulative time once to the
			// next packet and account for encoder delay only at movie start.
			const end = Math.ceil((time + priming) / samplesPerPacket);
			const packets = bed.sizes.slice(audio.sizes.length, end);
			if (packets.length + audio.sizes.length !== end) {
				throw new InvalidMovie("Incomplete audio");
			}
			audioOffset += append(audio, bed.key, audioOffset, packets);
			for (const _ of packets) {
				audio.deltas.push(samplesPerPacket);
			}
		}
	}
	if (length >= 0xff_f0_00_00) {
		throw new InvalidMovie("Movie needs 64-bit offsets");
	}
	if (audio) {
		audio.deltas[audio.deltas.length - 1] =
			duration + priming - (audio.deltas.length - 1) * samplesPerPacket;
	}
	const ftyp = box("ftyp", text("isom"), words([512]), text("isomiso2avc1mp41"));
	const mvhd = box(
		"mvhd",
		words([
			0,
			0,
			0,
			rate,
			duration,
			65_536,
			0x01_00_00_00,
			0,
			0,
			...identity,
			0,
			0,
			0,
			0,
			0,
			0,
			audio ? 3 : 2,
		]),
	);
	function moov(base: number) {
		return box(
			"moov",
			mvhd,
			track(rate, video, false, duration, base),
			...(audio ? [track(rate, audio, true, duration, base)] : []),
		);
	}
	const base = ftyp.length + moov(0).length + 8;
	const header = join(ftyp, moov(base), words([length + 8]), text("mdat"));
	return {
		header,
		parts,
		bytes: base + length,
		frames: duration / ticks,
		samples: video.sizes.length,
	};
}
