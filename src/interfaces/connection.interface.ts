// src/interfaces/connection.interface.ts
export type ServerURLConfig = {
  url: string;
};
export type ServerHostConfig = {
  protocol?: string;
  host: string;
  port: number;
};
export type ServerConfig = ServerURLConfig | ServerHostConfig;

export interface ConnectionInterface {
  initialize: () => Promise<any>;
  close: () => Promise<void>;
}