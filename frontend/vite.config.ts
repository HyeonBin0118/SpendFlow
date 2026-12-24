import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { homeIcons } from './src/homeIcons.ts';

// Safari can request the page head independently of a signed-in session.
const entryPages = [...homeIcons, { path: '/desktop/', image: '/touch-1.png' }];
function withIcon(html: string, { path, image }: { path: string; image: string }) {
	const page = html
		.replace('/apple-touch-icon.png', image)
		.replace('sizes="48x48" href="/spendflow.png"', 'sizes="180x180" href="' + image + '"');
	return path === '/desktop/'
		? page.replace('</head>', '<link rel="manifest" href="/desktop.webmanifest" /></head>')
		: page;
}

export default defineConfig({
	build: {
		rolldownOptions: {
			output: {
				codeSplitting: {
					groups: [{ name: 'charts', test: /node_modules[\\/](recharts|d3-|victory-vendor)/ }],
				},
			},
		},
	},
	plugins: [
		react(),
		{
			name: 'spendflow-home-icons',
			enforce: 'post',
			transformIndexHtml(html, context) {
				const icon = entryPages.find((item) => item.path === context.originalUrl?.split('?')[0]);
				return icon ? withIcon(html, icon) : html;
			},
			generateBundle: {
				order: 'post',
				handler(_, bundle) {
					const index = bundle['index.html'];
					if (index?.type !== 'asset' || typeof index.source !== 'string') this.error('Missing index.html');
					for (const icon of entryPages) {
						this.emitFile({
							type: 'asset',
							fileName: icon.path.slice(1) + 'index.html',
							source: withIcon(index.source, icon),
						});
					}
				},
			},
		},
	],
	server: {
		port: 5173,
		proxy: {
			'/api': {
				target: 'http://localhost:8787',
				changeOrigin: false,
			},

			'/logout': {
				target: 'http://localhost:8787',
				changeOrigin: false,
			},
		},
	},
});
