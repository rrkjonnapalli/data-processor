import { randomUUIDv7 } from "bun";

export default {
	PORT: process.env.PORT || 3000,
	WORKER_ID: process.env.WORKER_ID || randomUUIDv7(),
};
