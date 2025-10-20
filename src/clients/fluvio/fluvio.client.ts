// src/clients/fluvio.client.ts
import { randomUUID } from "node:crypto";
import Fluvio, { Offset, Record as FluvioRecord, FluvioAdmin } from "@fluvio/client";
import { RedisClient } from "bun";
import { FluvioClientConfig, FluvioConnectionConfig } from "@apptypes/fluvio.type";
import { Injector } from "@loaders";


export class FluvioClusterClient {
  private clients = new Map<string, Fluvio>();
  private redis: RedisClient;
  private log: any;
  private cfg: Required<FluvioClientConfig>;
  private workerId = randomUUID();
  private heartbeatTimer?: NodeJS.Timeout;
  private rebalanceTimer?: NodeJS.Timeout;
  private activeTopics = new Set<string>();

  constructor(injector: Injector, cfg?: FluvioClientConfig) {
    const { log, redis } = injector;
    this.redis = redis.main;
    this.log = log;
    this.cfg = {
      heartbeatInterval: cfg?.heartbeatInterval ?? 10_000,
      heartbeatTTL: cfg?.heartbeatTTL ?? 30,
      backoff: cfg?.backoff ?? 2_000,
      namespace: cfg?.namespace ?? "fluvio",
      rebalanceInterval: cfg?.rebalanceInterval ?? 30_000,
    };
    // this.registerSignalHandlers();
  }

  private ns(cluster: string, topic: string, key: string) {
    return `${this.cfg.namespace}:${cluster}:${topic}:${key}`;
  }
  private keyWorkers(cluster: string, topic: string) { return this.ns(cluster, topic, "workers"); }
  private hbKey(cluster: string, topic: string, id: string) { return this.ns(cluster, topic, `worker:${id}`); }
  private keyAssignments(cluster: string, topic: string) { return this.ns(cluster, topic, "assignments"); }
  private keyOffsets(cluster: string, topic: string) { return this.ns(cluster, topic, "offsets"); }
  private keyLock(cluster: string, topic: string) { return this.ns(cluster, topic, "rebalance_lock"); }
  private channelRebalance(cluster: string, topic: string) { return this.ns(cluster, topic, "rebalance"); }

  // --------------------------------------------------------------------------
  // Core operations
  // --------------------------------------------------------------------------
  async connect(cfg: FluvioConnectionConfig): Promise<Fluvio> {
    const key = `${cfg.host}:${cfg.port}`;
    if (this.clients.has(key)) return this.clients.get(key)!;
    const client = new Fluvio({ host: cfg.host, port: cfg.port });
    await client.connect();
    this.clients.set(key, client);
    return client;
  }

  async produce(clusterId: string, topic: string, key: string, value: string) {
    const client = this.clients.get(clusterId);
    if (!client) throw new Error(`Cluster ${clusterId} not connected`);
    const producer = await client.topicProducer(topic);
    await producer.send(key, value);
    await producer.flush();
  }

  // --------------------------------------------------------------------------
  // Consumption + Coordination
  // --------------------------------------------------------------------------
  async consume(cluster: FluvioConnectionConfig, topic: string, handler: (rec: FluvioRecord) => Promise<void>) {
    const client = await this.connect(cluster);
    const clusterKey = `${cluster.host}:${cluster.port}`;
    const workerKey = this.keyWorkers(clusterKey, topic);
    this.activeTopics.add(topic);

    await this.cleanupStaleWorkers(clusterKey, topic);
    await this.redis.sadd(workerKey, this.workerId);
    await this.refreshHeartbeat(clusterKey, topic);
    this.startHeartbeat(clusterKey, topic);

    const sub = await this.redis.duplicate();
    await sub.connect();
    sub.onclose = () => setTimeout(() => this.consume(cluster, topic, handler), this.cfg.backoff);

    let debounce = false;
    await sub.subscribe(this.channelRebalance(clusterKey, topic), async (msg) => {
      if (msg === this.workerId) return; // ignore self
      if (debounce) return;
      debounce = true;
      setTimeout(async () => {
        try {
          await this.runRebalance(clusterKey, topic, false); // local only
        } finally {
          debounce = false;
        }
      }, 1500);
    });

    this.startRebalanceMonitor(clusterKey, topic);
    await this.runRebalance(clusterKey, topic, true);
    await this.startConsumption(client, clusterKey, topic, handler);
  }

  private async refreshHeartbeat(cluster: string, topic: string) {
    await this.redis.setex(this.hbKey(cluster, topic, this.workerId), this.cfg.heartbeatTTL, "alive");
  }
  private startHeartbeat(cluster: string, topic: string) {
    this.heartbeatTimer = setInterval(() => this.refreshHeartbeat(cluster, topic).catch((e) => this.log.error("heartbeat", e)), this.cfg.heartbeatInterval);
  }

  private startRebalanceMonitor(cluster: string, topic: string) {
    this.rebalanceTimer = setInterval(async () => {
      try {
        await this.cleanupStaleWorkers(cluster, topic);
        await this.runRebalance(cluster, topic, true);
      } catch (e) { this.log.error("rebalance monitor error", e); }
    }, this.cfg.rebalanceInterval);
  }

  // --------------------------------------------------------------------------
  // Rebalance logic
  // --------------------------------------------------------------------------
  private async cleanupStaleWorkers(cluster: string, topic: string) {
    const setKey = this.keyWorkers(cluster, topic);
    const members = await this.redis.smembers(setKey);
    for (const id of members) {
      const alive = await this.redis.exists(this.hbKey(cluster, topic, id));
      if (!alive) {
        await this.redis.srem(setKey, id);
        this.log.debug(`[cleanup:${topic}] removed stale worker ${id}`);
      }
    }
  }

  private async runRebalance(cluster: string, topic: string, allowPublish: boolean) {
    const lockKey = this.keyLock(cluster, topic);
    const acquired = await this.redis.setnx(lockKey, this.workerId);
    if (!acquired) return;
    await this.redis.expire(lockKey, 5);

    try {
      const client = this.clients.get(cluster)!;
      const admin = await client.admin();
      const partitions = await this.getPartitions(admin);
      const topicPartitions = partitions.filter((p: any) => p.name.startsWith(`${topic}-`));
      if (topicPartitions.length === 0) return;

      const workers = await this.redis.smembers(this.keyWorkers(cluster, topic));
      if (workers.length === 0) return;

      const assignments: Record<string, string> = {};
      topicPartitions.forEach((p: any, i: number) => {
        const pid = p.name.split("-").pop();
        assignments[pid!] = workers[i % workers.length];
      });

      await this.redis.hset(this.keyAssignments(cluster, topic), assignments);

      // Only lock holder broadcasts ONCE
      if (allowPublish) {
        await this.redis.publish(this.channelRebalance(cluster, topic), this.workerId);
      }

      this.emitEvent("rebalance", { topic, workers: workers.length, partitions: topicPartitions.length });
      this.log.info(`[${topic}] rebalanced ${topicPartitions.length} partitions across ${workers.length} active workers`);
    } catch (e) {
      this.log.error("rebalance error", e);
    } finally {
      await this.redis.del(lockKey);
    }
  }

  private async getPartitions(admin: FluvioAdmin) {
    try { return JSON.parse(await admin.listPartitions()); }
    catch { return []; }
  }

  // --------------------------------------------------------------------------
  // Partition consumption
  // --------------------------------------------------------------------------
  private async startConsumption(client: Fluvio, cluster: string, topic: string, handler: (rec: FluvioRecord) => Promise<void>) {
    const admin = await client.admin();
    const partitions = await this.getPartitions(admin);
    const topicPartitions = partitions.filter((p: any) => p.name.startsWith(`${topic}-`));

    for (const p of topicPartitions) {
      const pid = Number(p.name.split("-").pop());
      const assigned = await this.redis.hget(this.keyAssignments(cluster, topic), String(pid));
      if (assigned !== this.workerId) continue;

      const consumer = await client.partitionConsumer(topic, pid);
      const savedOffset = await this.restoreOffset(cluster, topic, pid);
      const startOffset = savedOffset ? new Offset({ index: savedOffset + 1 }) : Offset.FromBeginning();
      let currentOffset = savedOffset ?? 0;

      this.log.info(`[${topic}] consuming partition ${pid} from offset ${currentOffset}`);
      consumer.stream(startOffset, async (record) => {
        currentOffset += 1;
        const msgId = `${topic}:${pid}:${currentOffset}`;
        if (await this.isProcessed(msgId)) return;
        try {
          await handler(record);
          await this.persistOffset(cluster, topic, pid, currentOffset);
          await this.markProcessed(msgId);
        } catch (e) { this.log.error(`handler error ${msgId}`, e); }
      });
    }
  }

  private async persistOffset(cluster: string, topic: string, partition: number, offset: number) {
    await this.redis.hset(this.keyOffsets(cluster, topic), String(partition), String(offset));
  }
  private async restoreOffset(cluster: string, topic: string, partition: number) {
    const v = await this.redis.hget(this.keyOffsets(cluster, topic), String(partition));
    return v ? Number(v) : undefined;
  }

  // --------------------------------------------------------------------------
  // Idempotency
  // --------------------------------------------------------------------------
  private async isProcessed(id: string) {
    return await this.redis.sismember(`${this.cfg.namespace}:processed`, id);
  }
  private async markProcessed(id: string) {
    const key = `${this.cfg.namespace}:processed`;
    await this.redis.sadd(key, id);
    await this.redis.expire(key, 3600);
  }

  private emitEvent(event: string, data: Record<string, any>) {
    this.log.info(`event:${event}`, JSON.stringify(data));
  }

  async shutdown() {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.rebalanceTimer) clearInterval(this.rebalanceTimer);

    for (const key of this.clients.keys()) {
      const [host, port] = key.split(":");
      const cluster = `${host}:${port}`;
      for (const topic of this.activeTopics) {
        await this.redis.srem(this.keyWorkers(cluster, topic), this.workerId);
        await this.redis.del(this.hbKey(cluster, topic, this.workerId));
        await this.redis.publish(this.channelRebalance(cluster, topic), this.workerId);
      }
    }

    for (const client of this.clients.values()) {
      try { await (client as any).close?.(); } catch { }
    }

    this.clients.clear();
    this.log.info("Shutdown complete");
  }
}