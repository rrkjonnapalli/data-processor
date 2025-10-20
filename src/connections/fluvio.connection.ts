// src/connections/fluvio.connection.ts
import _ from "lodash";
import { FluvioClusterClient } from "@clients/fluvio/fluvio.client";
import type { Injector } from "../loaders/injector";
import Fluvio from "@fluvio/client";
import { FluvioConnectionConfig } from "@apptypes/fluvio.type";



export default (injector: Injector) => {
  const { log, config } = injector as Injector;

  // console.log('redis in fluvio connection', redis);

  const clients = new Map<string, FluvioClusterClient>();
  const fluvio = new Map<string, Fluvio>();

  const getClient = async (cfg: FluvioConnectionConfig): Promise<FluvioClusterClient> => {
    const key = `${cfg.host}:${cfg.port}`;
    if (clients.has(key)) return clients.get(key)!;

    const client = new FluvioClusterClient(injector, {
      namespace: "fluvio",
    });

    // Connect to cluster
    const connection = await client.connect(cfg);

    // Gather cluster metadata
    const admin = await connection.admin();
    const partitionString = await admin.listPartitions();
    let partitions: any[] = [];
    try {
      partitions = JSON.parse(partitionString);
    } catch (error) {
      log.error("Error parsing partition info", error);
    }

    log.info(
      `Connected to Fluvio cluster '${cfg.id}' (${cfg.host}:${cfg.port}) with ${partitions.length} partitions`
    );

    for (const topic of cfg.topics) {
      try {
        const partInfo = await admin.findPartition(topic.topic);
        log.debug(
          `Topic ${topic.topic} details: ${JSON.stringify(partInfo)}`
        );
      } catch (err) {
        log.error(`Error fetching partition info for ${topic.topic}`, err);
      }
    }

    clients.set(key, client);
    fluvio.set(cfg.id, connection);

    return client;
  };

  const close = async () => {
    for (const client of clients.values()) {
      try {
        await client.shutdown();
      } catch (e) {
        log.error("Error shutting down Fluvio client", e);
      }
    }
    clients.clear();
  };

  const initialize = async () => {
    if (!config?.fluvio?.connections?.length) {
      log.info("No Fluvio connections found in config");
      return;
    }

    for (const connection of config.fluvio.connections) {
      const clusterClient = await getClient(connection);
      log.info(`Initialized Fluvio cluster: ${connection.id}`);

      // Store cluster topics
      for (const cfg of connection.topics) {
        _.set(injector, ["fluvio", connection.id, cfg.topic], cfg);
        clusterClient.consume(connection, cfg.topic, async (rec: any) => {
          log.debug(`Received message on topic ${cfg.topic}:`, rec);
          // Handle message processing here
        });
      }

      // Optionally preload producers or consumers later
      _.set(injector, ["fluvio", connection.id, "$client"], clusterClient);
    }

    _.set(injector, ["clients", "fluvio"], clients);
    _.set(injector, ["clients$fluvio"], fluvio);
  };

  return { initialize, close, getClient, clients, fluvio };
}