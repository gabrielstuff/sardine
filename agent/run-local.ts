import { localBackend } from "./local.ts";
import { runJob, localStatusStore } from "./jobs.ts";
const backend = localBackend();
const status = localStatusStore(backend.store);
await runJob(backend, await status.load(process.argv[2]), status.save);
