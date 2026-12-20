declare module "#auth-utils" {
	interface User {
		email: string;
		login: string;
		owner?: string;
		sub?: string;
	}
}
export {};
