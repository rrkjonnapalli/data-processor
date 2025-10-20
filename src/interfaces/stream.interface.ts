// src/interfaces/stream.interface.ts
import { ConnectionInterface, ServerConfig } from "./connection.interface";

export type TopicConfig = {
  id: string;
  name: string;
  publisher?: boolean;
  subscriber?: boolean;
};

export type StreamClientConfig = {
  clientId: string;
  config: ServerConfig;
  connections: TopicConfig[];
  heartbeatInterval?: number;
  heartbeatTTL?: number;
  backoff?: number;
  rebalanceInterval?: number;
};

export type AppFluvioClient = {
  publish: (message: any, options?: any) => Promise<void>;
  subscribe: (handler: (message: any) => void, options?: any) => Promise<void>;
  unsubscribe: () => Promise<void>;
}

export interface StreamClient extends ConnectionInterface {
  // clients: {
  //   [topicId: string]: AppFluvioClient;
  // };
}
