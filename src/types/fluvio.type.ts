// fluvio.type.ts
export type FluvioTopicConfig = {
  topic: string;
  publisher?: boolean;
  subscriber?: boolean;
}
export type FluvioConnectionConfig = {
  id: string;
  host: string;
  port: number;
  topics: FluvioTopicConfig[];
};

export type FluvioClientConfig = {
  heartbeatInterval?: number;
  heartbeatTTL?: number;
  backoff?: number;
  namespace?: string;
  rebalanceInterval?: number;
};