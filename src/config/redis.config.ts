// src/config/redis.config.ts
const REDIS_URL = process.env.REDIS_URL || 'valkey://localhost:6379';
export default {
  clients: [
    {
      clientId: 'main',
      config: {
        url: REDIS_URL
      }
    }
  ]
};
