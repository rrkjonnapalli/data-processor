// src/loaders/core.loader.ts
import { readdir } from 'node:fs/promises';
import * as path from 'node:path';
import _ from 'lodash';
import { functionTypes, injector, staticTypes } from './injector';
import { import_order } from './loader.config';

/**
 * --------------------------------------------------------------------------
 * Loader System
 * --------------------------------------------------------------------------
 * Dynamically discovers, imports, and initializes modules under /src.
 * 
 * Each file follows the convention: <name>.<type>.ts
 * Example: redis.connection.ts, log.loader.ts, mongo.connection.ts
 * 
 * Types:
 *   - staticTypes: modules exported as plain objects (no initialization needed)
 *   - functionTypes: modules exported as functions or classes requiring injector
 * 
 * This loader:
 *   1. Scans all .ts files recursively (ignores dist, node_modules, index.ts)
 *   2. Groups them by type (e.g., "connection", "loader", "enum")
 *   3. Loads static modules first
 *   4. Caches function-based modules
 *   5. Initializes them in import_order to ensure dependency correctness
 * --------------------------------------------------------------------------
 */

const ignore = ['node_modules', 'dist', 'index.ts'];
const validate = (file: string): boolean => {
	const ext = path.extname(file);
	if (file === 'index.ts') return false;
	if (ext !== '.ts') return false;
	return true;
};

/**
 * Main initializer entrypoint.
 * Executes all loader phases sequentially.
 */
export const initalize = async () => {
	const rootpath = path.resolve(__dirname, '..');

	//----------------------------------------------------------------------
	// Phase 1: Discover all .ts files under /src (recursively)
	//----------------------------------------------------------------------
	const files = await readdir(rootpath, { withFileTypes: true, recursive: true });

	const filteredFiles = files
		.filter((entry) => {
			if (ignore.includes(entry.name)) return false;
			if (!entry.isFile()) return false;
			if (!validate(entry.name)) return false;
			return true;
		})
		.map((entry) => ({
			name: entry.name,
			path: entry.path,
			type: entry.isDirectory() ? 'directory' : 'file',
		}));

	// Group files by type suffix (e.g., connection, loader)
	const groupedFiles = _.groupBy(filteredFiles, (file) => {
		const [, type] = file.name.split('.');
		return type;
	});

	//----------------------------------------------------------------------
	// Utility helpers
	//----------------------------------------------------------------------
	const isInImportOrder = (key: string, importOrder?: string[]) => {
		if (!importOrder) return true;
		return importOrder.includes(key);
	};

	const initializationState = new Map<string, 'pending' | 'completed'>();
	const moduleCache = new Map<string, any>();

	//----------------------------------------------------------------------
	// Phase 2: Load all static modules first (they don’t depend on injector)
	//----------------------------------------------------------------------
	const loadStatic = async (files: any[], visited: Set<string>, importOrder?: string[]) => {
		for (const file of files) {
			const [key, type] = file.name.split('.');
			if (!isInImportOrder(key, importOrder)) continue;
			if (visited.has(key)) continue;

			console.log(`Registering static ${type}: ${file.path}/${file.name}`);
			const { default: df, ...rest } = await import(`${file.path}/${file.name}`);

			if (_.get(injector, [type, key], null))
				throw new Error(`Duplicate static entity '${key}' for type '${type}'`);

			const dep = { ...df, ...rest };
			visited.add(key);

			if (type === 'loader') continue; // skip loader meta modules
			_.set(injector, [type, key], dep);
		}
	};

	for (const loaderType of staticTypes) {
		const importOrder = _.get(import_order, loaderType, []);
		const visited = new Set<string>();
		const files = groupedFiles[loaderType] ?? [];
		console.log(`Loading static type: ${loaderType}`);
		await loadStatic(files, visited, importOrder);
		await loadStatic(files, visited); // load remaining
		console.log(`Loaded static type: ${loaderType}`);
	}

	//----------------------------------------------------------------------
	// Phase 3: Pre-import all function-based modules into cache
	//          (Do not initialize yet)
	//----------------------------------------------------------------------
	for (const loaderType of functionTypes) {
		const files = groupedFiles[loaderType] ?? [];
		for (const file of files) {
			const [key, type] = file.name.split('.');
			const moduleKey = `${type}.${key}`;
			if (_.get(injector, [type, key], null))
				throw new Error(`Duplicate entity '${key}' for type '${type}'`);
			const { default: df, ...rest } = await import(`${file.path}/${file.name}`);
			moduleCache.set(moduleKey, { df, rest, file, key, type });
		}
	}

	//----------------------------------------------------------------------
	// Phase 4: Type-based post-initialization hooks
	//----------------------------------------------------------------------
	const initalizeType = async (type: string, instance: any) => {
		if (type === 'connection') {
			// console.log(`Initializing connection module - ${instance?.name}`);
			await instance?.initialize?.();
		}
	};

	//----------------------------------------------------------------------
	// Phase 5: Initialize a specific module (with dependency checks)
	//----------------------------------------------------------------------
	const initializeModule = async (moduleKey: string) => {
		const state = initializationState.get(moduleKey);
		if (state === 'completed') return;
		if (state === 'pending') throw new Error(`Circular dependency detected: ${moduleKey}`);

		initializationState.set(moduleKey, 'pending');

		const cached = moduleCache.get(moduleKey);
		if (!cached) throw new Error(`Module not found: ${moduleKey}`);
		const { df, rest, file, key, type } = cached;

		console.log(`Initializing ${type}: ${file.path}/${file.name}`);

		let instance;
		if (typeof df === 'function') {
			// Standard factory pattern — expects injector argument
			instance = await df(injector);
			await initalizeType(type, instance);
		} else if (typeof df?.__init__ === 'function') {
			// New structured pattern with __init__ hook
			instance = await df.__init__(injector);
		} else {
			instance = df;
		}

		_.set(injector, [type, key], { ...instance, ...rest });
		initializationState.set(moduleKey, 'completed');
	};

	//----------------------------------------------------------------------
	// Phase 6: Initialize all function-based modules in import order
	//----------------------------------------------------------------------
	const loadCore = async (
		fileMap: Record<string, any>,
		visited: Set<string>,
		importOrder?: string[]
	) => {
		// Order-respecting iteration
		const orderedFiles = importOrder
			? importOrder.map((key) => fileMap[key]).filter(Boolean)
			: Object.values(fileMap);

		for (const file of orderedFiles) {
			const [key, type] = file.name.split('.');
			if (!isInImportOrder(key, importOrder)) continue;
			if (visited.has(key)) continue;
			visited.add(key);
			const moduleKey = `${type}.${key}`;
			console.log(`Registering ${type}: ${file.path}/${file.name}`);
			await initializeModule(moduleKey);
		}
	};

	for (const loaderType of functionTypes) {
		const files = _.get(groupedFiles, loaderType, []);
		const fileMap = files.reduce((acc, file) => {
			const [key] = file.name.split('.');
			if (acc[key]) throw new Error(`Duplicate entity '${key}' for type '${loaderType}'`);
			acc[key] = file;
			return acc;
		}, {} as Record<string, any>);

		const importOrder = _.get(import_order, loaderType, []);
		const visited = new Set<string>();

		console.log(`Loading function type: ${loaderType}`);
		await loadCore(fileMap, visited, importOrder);
		await loadCore(fileMap, visited);
		console.log(`Loaded function type: ${loaderType}`);
	}

	//----------------------------------------------------------------------
	// Final logging
	//----------------------------------------------------------------------
	console.log('All loaders initialized successfully.');
	console.log('Registered injector keys:', JSON.stringify(Object.keys(injector)));
};