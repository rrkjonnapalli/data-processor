import type { Injector } from '@loaders/injector';
import { Elysia } from 'elysia';

export default ({ config }: Injector) => {
	const init = () => {
		const app = new Elysia()
			.get('/', () => 'Hello Elysia')
			.listen(config.base.PORT);
		console.log(
			`Elysia is running at ${app.server?.hostname}:${app.server?.port}`
		);
		return app;
	};
	return init();
};
