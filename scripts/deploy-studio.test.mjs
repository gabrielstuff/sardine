import { it, expect, vi } from "vitest";
import { studioTarget, checkStudioTarget } from "./deploy-studio.mjs";
import { workerInventory } from "./studio-site.mjs";

it("permits offline static builds and requires an explicit destination for publication", () => {
	expect(studioTarget([]).publish).toBeFalsy();
	for (const name of ["../private", "_env", "name.host", "-option", "mixedCase", "x".repeat(64)]) {
		expect(() => studioTarget(["--name", name])).toThrow();
	}
	expect(() => studioTarget(["--publish", "--name", "test"])).toThrow(/profile/);
	expect(() => studioTarget(["--publish", "--profile", "test"])).toThrow(/name/);
	expect(studioTarget(["--publish", "--profile", "personal", "--name", "my-studio"]).publish).toBe(
		true,
	);
});
it("checks existing deployments across pages and rejects accidental replacements", () => {
	const updateURL = "https://my-site.example.workers.dev";
	const name = "my-site";
	const query = vi
		.fn()
		.mockReturnValueOnce(Array.from({ length: 100 }, (_, i) => ({ name: "project-" + i })))
		.mockReturnValueOnce([{ name, subdomain: { enabled: true, url: updateURL } }]);
	const workers = workerInventory(query);
	expect(query).toHaveBeenCalledTimes(2);
	expect(() => checkStudioTarget({ name }, workers)).toThrow(/unused/);
	expect(() => checkStudioTarget({ name, updateURL: updateURL + ".invalid" }, workers)).toThrow();
	expect(() => checkStudioTarget({ name, updateURL }, workers)).not.toThrow();
	expect(() => checkStudioTarget({ name, updateURL }, [])).toThrow();
	expect(() => checkStudioTarget({ name }, [])).not.toThrow();
});
