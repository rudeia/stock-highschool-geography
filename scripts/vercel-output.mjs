// Vercel Build Output API v3. The production chunk contains the public
// project settings, so its exact CSP hash is calculated at build time.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? 'dist');
const out = resolve(process.argv[3] ?? '.vercel/output');
const headers = JSON.parse(readFileSync(new URL('./classroom-headers.json', import.meta.url), 'utf8'));
const html = readFileSync(resolve(dir, 'join.html'), 'utf8');
const scripts = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1) throw new Error('Expected a single QR script');
const digest = createHash('sha256').update(scripts[0][1]).digest('base64');
const policy = "script-src 'sha256-" + digest + "'; worker-src 'self'";
const csp = 'Content-Security-Policy';
if (!html.includes('content="' + policy + '"') || !headers[csp].includes("script-src 'self'")) {
  throw new Error('Inconsistent QR script policy');
}

const shell = readFileSync(resolve(dir, 'index.html'), 'utf8');
if (!shell.includes(scripts[0][0])) throw new Error('Desktop script does not match QR policy');
const desktop = { ...headers, [csp]: headers[csp].replace("script-src 'self'", policy) };
const routes = [
  {
    src: '^/join\\.html$',
    headers: {
      ...headers,
      [csp]: headers[csp].replace("script-src 'self'", policy),
      'Cache-Control': 'public, max-age=900, must-revalidate',
    },
    continue: true,
  },
  { src: '^/(?!join\\.html$).*$', headers: desktop, continue: true },
  { src: '^/assets/.*$', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
  { handle: 'filesystem' },
  { src: '/(.*)', dest: '/index.html' },
];

mkdirSync(out, { recursive: true });
cpSync(dir, resolve(out, 'static'), { recursive: true });
writeFileSync(resolve(out, 'config.json'), JSON.stringify({ version: 3, routes }, null, 2));
