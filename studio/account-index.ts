import type { snapshot } from "../agent/domain/library.mjs";
import { librarySettings } from "../lab/domain/library.mjs";
import { activeItem, itemPattern, summary } from "../agent/domain/library.mjs";

// An empty library needs no row.
const schema = [
	"CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY, owner TEXT NOT NULL, reserved INTEGER NOT NULL, expires INTEGER NOT NULL)",
	"CREATE INDEX IF NOT EXISTS snapshots_by_owner ON snapshots(owner,id)",
];
let initialized = false;
async function initialize(database: D1Database) {
	if (!initialized) {
		await database.batch(schema.map((sql) => database.prepare(sql)));
		initialized = true;
	}
}

// D1 serializes the quota check and reservation in a single statement.
// Reserve the maximum possible bytes until the snapshot or upload expires.
export async function reserve(
	database: D1Database,
	owner: string,
	entry: ReturnType<typeof snapshot>,
) {
	const { accountStorageBytes, totalStorageBytes, maxPhotoBytes, maxVideoBytes } = librarySettings;
	const bytes =
		131_072 + entry.project.photoCount * maxPhotoBytes + (entry.video ? maxVideoBytes : 0);
	await initialize(database);
	const result = await database
		.prepare(`INSERT INTO snapshots(id,owner,reserved,expires)
 SELECT ?1,?2,?3,?4 WHERE
  (SELECT COALESCE(SUM(reserved),0) FROM snapshots WHERE owner=?2)+?3<=?5 AND
  (SELECT COALESCE(SUM(reserved),0) FROM snapshots)+?3<=?6`)
		.bind(entry.id, owner, bytes, entry.expiresAt, accountStorageBytes, totalStorageBytes)
		.run();
	return result.meta.changes === 1;
}
export async function releaseSnapshot(database: D1Database, id: string) {
	await initialize(database);
	await database.prepare("DELETE FROM snapshots WHERE id=?").bind(id).run();
}
export async function owns(database: D1Database, owner: string, id: string) {
	if (!itemPattern.test(id)) {
		return false;
	}
	await initialize(database);
	return Boolean(
		await database
			.prepare("SELECT 1 FROM snapshots WHERE owner=? AND id=? AND expires>?")
			.bind(owner, id, Date.now())
			.first(),
	);
}
export async function listOwned(
	database: D1Database,
	owner: string,
	bucket: R2Bucket,
	cursor = "",
) {
	await initialize(database);
	const { pageSize } = librarySettings;
	const { results } = await database
		.prepare("SELECT id FROM snapshots WHERE owner=? AND id>? AND expires>? ORDER BY id LIMIT ?")
		.bind(owner, cursor, Date.now(), pageSize + 1)
		.all<{ id: string }>();
	const rows = results.slice(0, pageSize);
	// Only committed snapshots have an R2 manifest.
	const entries = await Promise.all(rows.map(({ id }) => activeItem(bucket, id)));
	return {
		items: entries.filter((entry) => entry !== null).map(summary),
		...(results.length > pageSize ? { cursor: rows.at(-1)?.id } : null),
	};
}
