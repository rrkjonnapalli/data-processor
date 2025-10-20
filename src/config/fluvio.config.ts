// src/config/fluvio.config.ts
export default {
  // EXCLUDE_LIST: {
  //   clients: ['main']
  // },
  clients: [
    {
      clientId: 'main',
      config: {
        host: process.env.FLUVIO_HOST || 'localhost',
        port: process.env.FLUVIO_PORT ? parseInt(process.env.FLUVIO_PORT) : 9003,
      },
      connections: [
        {
          id: 'quickstartv1',
          name: process.env.FLUVIO_MAIN_TOPIC || 'quickstart-topic-v1',
          publisher: true,
          subscriber: true
        },
        {
          id: 'test',
          name: process.env.FLUVIO_TEST_TOPIC || 'test-topic',
          publisher: true,
          subscriber: false
        }
      ],
      heartbeatInterval: parseInt(process.env.FLUVIO_HEARTBEAT_INTERVAL || '10000'),
      heartbeatTTL: parseInt(process.env.FLUVIO_HEARTBEAT_TTL || '30'),
      backoff: parseInt(process.env.FLUVIO_BACKOFF || '2000'),
      rebalanceInterval: parseInt(process.env.FLUVIO_REBALANCE_INTERVAL || '30000')
    }
  ],
  connections: [
    {
      id: 'main',
      type: "fluvio",
      host: "localhost",
      dependency: {
        redis: "main"
      },
      port: 9003,
      topics: [
        {
          id: 'quickstart_topic_v1',
          topic: 'quickstart-topic-v1',
          publisher: true,
          subscriber: true
        },
        {
          id: 'test_topic',
          topic: 'test-topic',
          publisher: true,
          subscriber: true
        }
      ]
    },
  ],
};
