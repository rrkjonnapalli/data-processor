// src/connections/mongo.connection.ts
import _ from 'lodash';
import { MongoClient, type Db } from 'mongodb';
import type { Injector } from '../loaders/injector';
import type { DBClientConfig } from '../interfaces/db.interface';
import { ServerConfig } from '@interfaces/connection.interface';

export default (injector: Injector) => {
	const { log, config, util } = injector;
		const clients: DBClientConfig[] = Array.isArray(config.mongo.clients) ? config.mongo.clients : [];

	// Map<connectionURL, MongoClient>
	const clientMap = new Map<string, MongoClient>();

	// Nested map: { [clientId]: { [dbId]: Db } }
	const mongo: Record<string, Record<string, Db>> = {};

	/**
	 * Retrieve or establish a MongoClient connection for a given DB client configuration.
	 */
	const getClient = async (cfg: DBClientConfig): Promise<MongoClient> => {
		const url = util.connection.getConnectionURL(cfg.config);
		if (clientMap.has(cfg.clientId)) return clientMap.get(cfg.clientId)!;

		log.info(`Connecting MongoClient [${cfg.clientId}] -> ${url}`);
		const client = new MongoClient(url, { maxPoolSize: 5, minPoolSize: 1 });
		await client.connect();
		clientMap.set(cfg.clientId, client);
		log.info(`Connected MongoClient [${cfg.clientId}]`);
		return client;
	};

	/**
	 * Initialize all clients and databases defined in config.mongo.clients.
	 * Applies INCLUDE_LIST filtering to selectively include DBs.
	 */
	const initialize = async () => {
		const EXCLUDE_LIST = config.mongo.EXCLUDE_LIST?.clients ?? [];

		console.log('Initializing Mongo clients...', clients.map(c => c.clientId));

		for (const clientCfg of clients) {
			if (EXCLUDE_LIST.includes(clientCfg.clientId)) {
				log.info(`Skipping excluded Mongo client: ${clientCfg.clientId}`);
				continue;
			}
			console.log(`Setting up Mongo client: ${clientCfg.clientId}`);
			const client = await getClient(clientCfg);
			const dbGroup: Record<string, Db> = {};

			for (const dbCfg of clientCfg.connections ?? []) {
				const db = client.db(dbCfg.name);
				dbGroup[dbCfg.id] = db;

				_.set(injector, ['mongo', dbCfg.id], db);
				_.set(injector, [`mongo$${dbCfg.id}`], db);
			}

			mongo[clientCfg.clientId] = dbGroup;

			_.set(injector, ['mongoclient', clientCfg.clientId], client);
			_.set(injector, [`mongoclient$${clientCfg.clientId}`], client);
		}

		_.set(injector, ['clients', 'mongo'], clientMap);
		_.set(injector, ['clients$mongo'], clientMap);

		log.info('Mongo clients initialized');
	};

	/**
	 * Close all active Mongo clients.
	 */
	const close = async () => {
		for (const client of clientMap.values()) {
			try {
				await client.close();
			} catch (err) {
				log.error('Mongo client close error', err);
			}
		}
		clientMap.clear();
		log.info('Mongo clients closed');
	};

	return { initialize, close, config: clients };
};