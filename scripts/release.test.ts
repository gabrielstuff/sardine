import { expect, it, vi } from "vitest";
import { deployment } from "./deployment-settings.ts";
import { pushAndDeploy, verifyDestinations } from "./release.ts";

function inventory(subdomain: string) {
	return [deployment.agentWorker, deployment.labWorker, deployment.publicLabWorker].map((name) => ({
		name,
		subdomain: { enabled: true, url: "https://" + name + "." + subdomain + ".workers.dev" },
	}));
}

it("checks all three Workers against the selected subdomain", () => {
	const workers = inventory("example");
	expect(() => verifyDestinations(workers, "example")).not.toThrow();
	expect(() => verifyDestinations(inventory("another"), "another")).not.toThrow();
	expect(() => verifyDestinations(workers, "another")).toThrow();
	expect(() => verifyDestinations(workers, "")).toThrow();
	expect(() => verifyDestinations(workers.slice(1), "example")).toThrow();
	workers[2].subdomain.enabled = false;
	expect(() => verifyDestinations(workers, "example")).toThrow();
	workers[2].subdomain.enabled = true;
	workers[2].subdomain.url += ".invalid";
	expect(() => verifyDestinations(workers, "example")).toThrow();
});

const branch = "codex/example";
const ref = "refs/heads/" + branch;
const commit = "1".repeat(40);
it("deploys only after the remote reports the prepared commit", () => {
	const runGit = vi
		.fn()
		.mockReturnValueOnce("")
		.mockReturnValueOnce(commit + "\t" + ref);
	const deploy = vi.fn();
	pushAndDeploy({ branch, commit, runGit, deploy });
	expect(runGit).toHaveBeenNthCalledWith(1, "push", "--set-upstream", "origin", ref + ":" + ref);
	expect(runGit).toHaveBeenNthCalledWith(2, "ls-remote", "--exit-code", "origin", ref);
	expect(deploy).toHaveBeenCalledOnce();
	expect(runGit.mock.invocationCallOrder[1]).toBeLessThan(deploy.mock.invocationCallOrder[0]);
});

it("stops on push failure or a mismatched remote revision", () => {
	const deploy = vi.fn();
	const runGit = vi
		.fn()
		.mockImplementationOnce(() => {
			throw new Error("push rejected");
		})
		.mockReturnValue("another\t" + ref);
	expect(() => pushAndDeploy({ branch, commit, runGit, deploy })).toThrow("push rejected");
	expect(() => pushAndDeploy({ branch, commit, runGit, deploy })).toThrow("Remote branch");
	expect(deploy).not.toHaveBeenCalled();
});
