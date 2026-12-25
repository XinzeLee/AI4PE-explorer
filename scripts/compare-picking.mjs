// Run after benchmark.mjs creates build-final. Both paths use the same loaded scene.
import { preview } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';

const dir = resolve(process.argv[2]);
const { chromium } = createRequire(import.meta.url)(process.argv[3] || 'playwright');
const server = await preview({
  configLoader: 'native',
  cacheDir: join(dir, 'cache'),
  logLevel: 'error',
  build: { outDir: join(dir, 'build-final') },
  preview: { host: '127.0.0.1', port: 5195 },
});
const url = server.resolvedUrls.local[0];
const results = [];
try {
  for (let run = 0; run < 6; run++) {
    const browser = await chromium.launch({ channel: 'chrome' });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
      await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
      await page.goto(url);
      await page.waitForFunction(() => window.firstDraw && window.model?.frame == null &&
        document.querySelector('[data-ready=ready]'));
      const result = await page.evaluate((run) => {
        const scene = window.model;
        if (scene.explosion || scene.designActive || scene.parts.size !== 31)
          throw Error('Expected the assembled view');
        // Run the reference raycast on the same geometry and camera. Both
        // implementations use the viewer's pointer-to-ray conversion.
        const direct = Object.create(scene);
        direct.pickPart = () => {
          const visible = [...scene.parts.values()].filter(p => p.group.visible).map(p => p.group);
          let hit = scene.ray.intersectObjects(visible, true)[0]?.object;
          while (hit && !hit.userData.componentId) hit = hit.parent;
          return hit?.userData.componentId;
        };
        const box = scene.host.getBoundingClientRect();
        const grid = Array.from({ length: 240 }, (_, i) => ({
          clientX: box.x + box.width * (0.08 + 0.034 * (i % 24)),
          clientY: box.y + box.height * (0.2 + 0.064 * Math.floor(i / 24)),
        }));
        const test = (target) => {
          const t = performance.now();
          const hits = grid.map((p) => target.pick(p) || '-');
          return { ms: performance.now() - t, hits };
        };
        const reference = test(direct).hits;
        const matches = (sample) => sample.hits.every((id, i) => id === reference[i]);
        if (!matches(test(scene))) throw Error('Warmup disagreement');
        const batches = [];
        for (let i = 0; i < 5; i++) {
          const directFirst = (run + i) % 2 === 0;
          const a = test(directFirst ? direct : scene);
          const b = test(directFirst ? scene : direct);
          if (!matches(a) || !matches(b)) throw Error('Selection disagreement');
          batches.push({ directFirst, directMs: directFirst ? a.ms : b.ms, indexedMs: directFirst ? b.ms : a.ms });
        }
        const gl = scene.renderer.getContext();
        return {
          renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
          viewport: [box.width, box.height], hits: reference, batches,
        };
      }, run);
      if (results.length && results[0].hits.join() !== result.hits.join()) throw Error('Scene changed');
      results.push({ browser: browser.version(), ...result });
      console.log('Session', run + 1, result.batches.map((b) => [b.directMs.toFixed(2), b.indexedMs.toFixed(2)]));
    } finally {
      await browser.close();
    }
  }
  const output = { hits: results[0].hits, sessions: results.map(({ hits, ...rest }) => rest) };
  writeFileSync(join(dir, 'picking.json'), JSON.stringify(output, null, 2));
} finally {
  await server.close();
}
