interface StudioAuth {
	fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext): Promise<Response>;
}

// Static builds do not emit Nitro. Account builds also test its actual Worker.
declare module "*/auth/.output/server/index.mjs" {
	const auth: StudioAuth;
	export default auth;
}
