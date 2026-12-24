import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: { include: ['test/**/*.spec.ts'] },
	plugins: [
		cloudflareTest({
			miniflare: { bindings: { MIGRATIONS: await readD1Migrations('./migrations') } },
			wrangler: { configPath: './wrangler.jsonc' },
		}),
	],
});
