// The auth Worker has API routes only. Vite still requires an SSR entry.
export default {
	fetch() {
		return new Response(null, { status: 404 });
	},
};
