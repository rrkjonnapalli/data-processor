import { ServerConfig } from "@interfaces/connection.interface";
import { Injector } from "@loaders";

export default (injector: Injector) => {
  function isUrlConfig(cfg: ServerConfig): cfg is { url: string } {
    return typeof (cfg as any).url === 'string';
  }
  function isHostConfig(cfg: ServerConfig): cfg is { host: string; port: number } {
    return typeof (cfg as any).host === 'string' && typeof (cfg as any).port === 'number';
  }
  const getConnectionURL = (cfg: ServerConfig): string => {
    if (isUrlConfig(cfg)) return cfg.url;
    if (isHostConfig(cfg)) return `${cfg.protocol || "redis"}://${cfg.host}:${cfg.port}`;
    throw new Error("Invalid server configuration");
  }

  return {
    getConnectionURL
  };
}
