import { localBackend } from "./local.mjs";
import { runJob, localStatusStore } from "./jobs.mjs";
const backend = localBackend();
const status = localStatusStore(backend.store);
await runJob(backend, await status.load(process.argv[2]), status.save);
