import { cp, writeFile } from 'node:fs/promises';

const api = new URL(process.env.ALPINEFILM_API_URL ?? '');
if (api.protocol !== 'https:' || api.pathname.replace(/\/$/, '') !== '/api/v1' ||
    api.username || api.password || api.search || api.hash) {
  throw new Error('ALPINEFILM_API_URL debe ser una URL HTTPS que termine en /api/v1.');
}
await cp('public', 'dist', { recursive: true });
await writeFile('dist/config.js', `export const apiBase = ${JSON.stringify(api.href.replace(/\/$/, ''))};\n`);
