import { render } from "./client.mjs";

const [recipe = "examples/sardine.json", output = "sardine.mp4"] = process.argv.slice(2);
process.stdout.write(JSON.stringify(await render(recipe, output), null, 2) + "\n");
