declare module "@edumapper/nuxt-harness/eslint" {
	import type { Linter } from "eslint";
	export function standalone(options: { root: string }): Promise<Array<Linter.Config>>;
	export function typeAware(root: string): Array<Linter.Config>;
}
