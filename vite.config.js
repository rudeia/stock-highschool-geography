import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Keep the QR page static and independent of room data. The module stays
// external so the existing script-src 'self' protection remains intact.
export default defineConfig({
  plugins: [{
    name: 'classroom-qr-document',
    apply: 'build',
    enforce: 'post',
    writeBundle({dir}) {
      const html = readFileSync(resolve(dir, 'index.html'), 'utf8');
      let styles = 0;
      const qr = html.replace(/<link rel="stylesheet"[^>]* href="\/(assets\/[\w.-]+\.css)"[^>]*>/g, (_, file) => {
        const css = readFileSync(resolve(dir, file), 'utf8');
        if (/<\/style/i.test(css)) throw new Error('Unexpected style tag in student stylesheet');
        styles++;
        return '<style>' + css + '</style>';
      }).replace('<div id="root"></div>', `<div id="root">
        <main class="auth-screen"><section class="auth-card">
          <h1>학생 입장</h1>
          <p role="status">수업 화면을 불러오고 있어요. 잠시 기다려 주세요.</p>
          <p>연결이 오래 걸리면 교실 화면의 PIN을 확인하고 <a href="/">첫 화면에서 입장</a>하세요.</p>
        </section></main>
      </div>`);
      if (!styles || !qr.includes('src="/assets/index-') || qr.includes('rel="stylesheet"')) {
        throw new Error('QR document must use the current entry module and bundled styles');
      }
      writeFileSync(resolve(dir, 'join.html'), qr);
    },
  }],
});
