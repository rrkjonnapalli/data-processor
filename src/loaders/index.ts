import { initalize as core } from './core.loader';

export { getInjector, type Injector } from './injector';
export { import_order } from './loader.config';
export const initalize = async () => {
	const loaders = [core];
	for (const loader of loaders) {
		await loader();
	}
};
