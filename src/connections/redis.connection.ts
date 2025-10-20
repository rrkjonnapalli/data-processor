// src/connections/redis.connection.ts
import _ from "lodash";
import { RedisClient } from "bun";
import type { Injector } from "@loaders/injector";
import { DBClientConfig } from "@interfaces/db.interface";
import { ServerConfig, ServerURLConfig, ServerHostConfig } from "@interfaces/connection.interface";

type RedisClientConfig = {
	clientId: string;
	config: {
		url: string;
	};
};

export default (injector: Injector) => {
	const { log, config, util } = injector;

	const clients: RedisClientConfig[] = Array.isArray(config.redis.clients)
		? config.redis.clients
		: [];

	// Map<clientId, RedisClient>
	const clientMap = new Map<string, RedisClient>();

	// Direct access record
	const redis: Record<string, RedisClient> = {};

	/**
	 * Retrieve or establish a Redis client connection for a given configuration.
	 */
	const getClient = async (cfg: DBClientConfig): Promise<RedisClient> => {
		if (clientMap.has(cfg.clientId)) return clientMap.get(cfg.clientId)!;

		const url = util.connection.getConnectionURL(cfg.config);
		log.info(`Connecting RedisClient [${cfg.clientId}] -> ${url}`);

		const client = new RedisClient(url, { autoReconnect: true, maxRetries: 10 });
		await client.connect();

		clientMap.set(cfg.clientId, client);
		redis[cfg.clientId] = client;

		log.info(`Connected RedisClient [${cfg.clientId}]`);
		return client;
	};

	/**
	 * Initialize all Redis clients defined in config.redis.clients.
	 */
	const initialize = async () => {

		const EXCLUDE_LIST = config.redis.EXCLUDE_LIST?.clients ?? [];

		if (clients.length === 0) {
			log.info("No Redis clients found in config");
			return;
		}

		log.info(`Initializing Redis clients: ${clients.map((c) => c.clientId).join(", ")}`);

		for (const clientCfg of clients) {
			if (EXCLUDE_LIST.includes(clientCfg.clientId)) {
				log.info(`Skipping excluded Redis client: ${clientCfg.clientId}`);
				continue;
			}

			const client = await getClient(clientCfg);

			// Register paths in injector
			_.set(injector, ["redis", clientCfg.clientId], client);
			_.set(injector, [`redis$${clientCfg.clientId}`], client);
			_.set(injector, ["redisclient", clientCfg.clientId], client);
			_.set(injector, [`redisclient$${clientCfg.clientId}`], client);
		}

		// Global references
		_.set(injector, ["clients", "redis"], clientMap);
		_.set(injector, ["clients$redis"], clientMap);

		log.info("Redis clients initialized");
	};

	/**
	 * Close all active Redis clients.
	 */
	const close = async () => {
		for (const client of clientMap.values()) {
			try {
				await client.close();
			} catch (e) {
				log.error("Redis client close error", e);
			}
		}
		clientMap.clear();
		log.info("Redis clients closed");
	};

	return { initialize, close, config: clients };
};