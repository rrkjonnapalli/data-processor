// src/loaders/loader.config.ts
export const import_order = {
  connection: [
    'redis',
    'mongo',
    'fluvio'
  ]
};