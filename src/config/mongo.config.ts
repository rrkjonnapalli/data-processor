// src/config/mongo.config.ts
const env = process.env.DB_ENV || 'qa';
const DB_URL = process.env.DB_URL || 'mongodb://localhost:27017';
const LOCAL_DB_URL = process.env.LOCAL_DB_URL || 'mongodb://localhost:27017';
const INCLUDE_LIST = [
	// "operation",
	// "transaction",
	// "security",
	// "log",
	// "master",
	'local'
];

export default {
	env,
	DB_URL,
	EXCLUDE_LIST: {
		clients: [ 'remote' ]
	},
	clients: [
		{
			clientId: 'remote',
			config: {
				url: process.env.DB_URL ?? DB_URL,
			},
			connections: [
				{
					id: 'operation',
					name: process.env.OPERATION_DB_NAME || `hg_operation_${env}`
				},
				{
					id: 'transaction',
					name: process.env.TRANSACTION_DB_NAME || `hg_transaction_${env}`
				},
				{
					id: 'security',
					name: process.env.SECURITY_DB_NAME || `hg_security_${env}`
				},
				{
					id: 'log',
					name: process.env.LOG_DB_NAME || `hg_log_${env}`
				},
				{
					id: 'master',
					name: process.env.MASTER_DB_NAME || `hg_master_${env}`
				}
			]
		},
		{
			clientId: 'local',
			config: {
				url: process.env.LOCAL_DB_URL ?? LOCAL_DB_URL,
			},
			connections: [
				{
					id: 'local',
					name: process.env.LOCAL_DB_NAME || `hg_operation_local`
				}
			]
		},
	]
};
