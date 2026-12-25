// node scripts/benchmark.mjs <output folder> <run name> [absolute playwright package path]
import { build, preview } from 'vite';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
const dir = resolve(process.argv[2]),
  name = process.argv[3];
const { chromium } = createRequire(import.meta.url)(process.argv[4] || 'playwright');
mkdirSync(dir, { recursive: true });
const options = {
  configLoader: 'native',
  cacheDir: join(dir, 'vite-cache'),
  logLevel: 'error',
  build: { outDir: join(dir, 'build-' + name), emptyOutDir: false },
  preview: { host: '127.0.0.1', port: 5192 },
};
if (!process.argv.includes('--reuse'))
  await build({
    ...options,
    plugins: [
      {
        name: 'instrument-viewer',
        enforce: 'pre',
        transform(code, id) {
          if (id.endsWith('/src/scene.js'))
            return code
              .replace(/this\.host\s*=\s*host;/, 'window.model=this; this.host=host;')
              .replace(
                /this\.renderer\.render\(this\.scene,\s*this\.camera\);/,
                'this.renderer.render(this.scene,this.camera); window.firstDraw ??= performance.now();',
              );
        },
      },
    ],
  });
const server = await preview(options),
  url = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  channel: 'chrome',
  args: process.argv.includes('--software') ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : [],
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  page.on('pageerror', (e) => console.log('error', e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('ERR_FAILED')) console.log(m.text());
  });
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
  await page.goto(url, { timeout: 90000 });
  await page.waitForFunction(() => window.firstDraw && document.querySelector('[data-ready=ready]'), null, {
    timeout: 90000,
  });
  const data = await page.evaluate(async () => {
    const s = window.model,
      r = s.renderer,
      gl = r.getContext(),
      box = s.host.getBoundingClientRect();
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    sync();
    const ready = performance.now();
    await new Promise((res) => setTimeout(res, 900));
    sync();
    const frame = r.info.render.frame,
      t0 = performance.now();
    await new Promise((res) => setTimeout(res, 3000));
    const idleMs = performance.now() - t0;
    const idleFrames = r.info.render.frame - frame;
    cancelAnimationFrame(s.frame);
    s.frame = null;
    const grid = Array.from({ length: 240 }, (_, i) => ({
      clientX: box.x + box.width * (0.08 + 0.034 * (i % 24)),
      clientY: box.y + box.height * (0.2 + 0.064 * Math.floor(i / 24)),
    }));
    const pick = () => {
      let t = performance.now(),
        hits = grid.map((pt) => s.pick(pt) || '-');
      return [performance.now() - t, hits];
    };
    pick();
    let picks = Array.from({ length: 5 }, pick);
    const pos = s.camera.position.clone(),
      target = s.controls.target.clone(),
      axis = pos.clone().set(0, 1, 0);
    const times = [];
    for (let i = -2; i < 10; i++) {
      const t = performance.now();
      s.camera.position
        .copy(pos)
        .sub(target)
        .applyAxisAngle(axis, i * 0.035)
        .add(target);
      s.camera.lookAt(target);
      r.render(s.scene, s.camera);
      sync();
      if (i >= 0) times.push(performance.now() - t);
    }
    const render = { ...r.info.render },
      mem = { ...r.info.memory };
    const tex = new Set();
    s.root.traverse((o) => {
      if (o.material) for (const x of Object.values(o.material)) if (x?.isTexture) tex.add(x);
    });
    const rgbaMipBytes = [...tex].reduce(
      (n, t) => n + t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1),
      0,
    );
    const bytes = performance
      .getEntriesByType('resource')
      .filter((x) => x.name.startsWith(location.origin))
      .reduce((n, x) => n + x.encodedBodySize, 0);
    return {
      firstDraw,
      ready,
      bytes,
      viewport: [box.width, box.height],
      idleFrames,
      idleMs,
      pickMs: picks.map((x) => x[0]),
      hits: picks[0][1],
      times,
      render,
      mem,
      rgbaMipBytes,
      renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
    };
  });
  data.browser = browser.version();
  writeFileSync(join(dir, name + (process.env.RUN_SUFFIX || '') + '.json'), JSON.stringify(data, null, 2));
  console.log({ ...data, hits: new Set(data.hits).size });
} finally {
  await browser.close();
  await server.close();
}
