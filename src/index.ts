import { initialize, shutdownHandler, unknownHandler } from "@core/init";

process.on("SIGINT", () => shutdownHandler("SIGINT"));
process.on("SIGTERM", () => shutdownHandler("SIGTERM"));
process.on('uncaughtException', unknownHandler);
process.on('unhandledRejection', unknownHandler);

initialize().catch((error) => {
	console.error('Unhandled initialization error:', error);
	process.exit(1);
});
