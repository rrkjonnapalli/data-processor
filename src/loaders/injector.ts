// src/loaders/injector.ts
export const staticTypes = ['config', 'enum', 'type', 'interface', 'schema'];

// Phase 2: Load and initialize function-based types
export const functionTypes = [
	'loader',
	'util',
	'connection',
	'core',
	'query',
	'action',
	'service',
	'processor',
	'subscriber',
	'publisher',
	'middleware',
	'controller',
	'api',
	'route',
	'task',
	'plugin',
	'server'
];
export interface Injector {
	config: Record<string, any>;
	enum: Record<string, any>;
	schema: Record<string, any>;
	interface: Record<string, any>;
	util: Record<string, any>;
	core: Record<string, any>;
	service: Record<string, any>;
	middleware: Record<string, any>;
	controller: Record<string, any>;
	api: Record<string, any>;
	subscriber: Record<string, any>;
	publisher: Record<string, any>;
	task: Record<string, any>;
	route: Record<string, any>;
	server: Record<string, any>;
	loader: Record<string, any>;
	mongo: Record<string, any>;
	redis: Record<string, any>;
	fluvio: Record<string, any>;
	client: any;
	clients: Record<string, Record<string, any>>;
	connection: Record<string, any>;
	log: any;
}

export const injector: Partial<Injector> = {
	log: {
		info: console.info,
		debug: console.debug,
		trace: console.trace,
		warn: console.warn,
		error: console.error
	}
};

export const getInjector = (): Injector => {
	return injector as Injector;
};
