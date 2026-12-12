import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// A class scans together. Bundle the student screen as a single cacheable
// response, with no per-room state. Include teacher art before class starts.
export default defineConfig({
  plugins: [{
    name: 'classroom-qr-document',
    apply: 'build',
    enforce: 'post',
    writeBundle({ dir }) {
      const read = file => readFileSync(resolve(dir, file), 'utf8');
      const html = read('index.html');
      const entry = html.match(/<script type="module"[^>]* src="\/(assets\/index-[\w-]+\.js)"[^>]*><\/script>/);
      if (!entry) throw new Error('Missing QR entry module');
      const script = read(entry[1]).replace(/\r\n?/g, '\n');
      if (/<\/script|<!--/i.test(script)) throw new Error('Unsafe HTML sequence in QR module');
      const hash = createHash('sha256').update(script).digest('base64');
      const version = createHash('sha256').update(html).digest('hex').slice(0, 16);
      const shell = html.replace(/<link rel="stylesheet"[^>]* href="\/(assets\/[\w.-]+\.css)"[^>]*>/g, (_, file) => {
        const css = read(file).replace(/\/(assets\/[\w.-]+\.webp)/g, (_, path) =>
          'data:image/webp;base64,' + readFileSync(resolve(dir, path)).toString('base64'));
        if (/<\/style/i.test(css)) throw new Error('Unexpected style tag in QR stylesheet');
        return '<style>' + css + '</style>';
      }).replace(entry[0], () =>
        `<meta http-equiv="Content-Security-Policy" content="script-src 'sha256-${hash}'; worker-src 'self'">\n` +
        `<meta name="classroom-version" content="${version}">\n` +
        `<script type="module">${script}</script>`
      );
      const qr = shell.replace('<div id="root"></div>', `<div id="root">
        <main class="auth-screen"><section class="auth-card">
          <h1>학생 입장</h1>
          <p role="status">수업 화면을 불러오고 있어요. 잠시 기다려 주세요.</p>
          <p>연결이 오래 걸리면 교실 화면의 PIN을 확인하고 <a href="/">첫 화면에서 입장</a>하세요.</p>
        </section></main>
      </div>`);
      if (!qr.includes('<style>') || /<link rel="stylesheet"|<script [^>]*src=|url\(["']?\/assets\//.test(qr)) {
        throw new Error('Student entry must render without external scripts, styles or art');
      }
      writeFileSync(resolve(dir, 'join.html'), qr);
      writeFileSync(resolve(dir, 'index.html'), shell);
      const worker = readFileSync(new URL('./scripts/classroom-shell.js', import.meta.url), 'utf8');
      writeFileSync(resolve(dir, 'classroom-shell.js'), worker.replace('__VERSION__', version));
    },
  }],
});
