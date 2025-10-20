import { getInjector, import_order, initalize as loaders } from '@loaders';

const initializers = [loaders];

export const initialize = async () => {
	try {
		for (const initializer of initializers) {
			await initializer();
		}
		const { log } = getInjector();
		log.info('Initialization complete.');
	} catch (error) {
		console.error('Error initializing:', error);
		process.exit(1);
	}
};

const closedSet = new Set<string>();
const closeConnection = async (connectionType: string, connection: any) => {
	if (closedSet.has(connectionType)) return;
	const { log } = getInjector();
	if (connection) {
		try {
			await connection.close();
			log.info(`All ${connectionType} clients closed`);
		} catch (error) {
			log.error(`Error closing ${connectionType} clients`, error);
		}
	} else {
		log.warn(`No connection found for type: ${connectionType}`);
	}
	closedSet.add(connectionType);
};

const closeConnections = async ({ signal, error }: { signal?: string, error?: Error }) => {
	const { connection: connections, log, config } = getInjector();
	if (signal) {
		log.info(`Received ${signal}, cleaning up worker ${config.WORKER_ID}`);
	}
	if (error) {
		console.error(`Received unknown error, cleaning up worker ${config.WORKER_ID}`, error);
	}
	const order = import_order.connection.reverse() || [];
	for (let connectionType of order) {
		await closeConnection(connectionType, connections[connectionType]);
	}
	for (let [connectionType, connection] of Object.entries(connections)) {
		if (closedSet.has(connectionType)) continue;
		await closeConnection(connectionType, connection);
	}
	process.exit(error ? 1 : 0);
};


export const shutdownHandler = async (signal: string) => {
	await closeConnections({ signal });
	process.exit(0);
};
export const unknownHandler = async (error: Error) => {
	await closeConnections({ error });
};