// Run against instrumented production builds created by benchmark.mjs.
import { preview } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
const dir = resolve(process.argv[2]);
const { chromium } = createRequire(import.meta.url)(process.argv[3] || 'playwright');
const output = [];
for (const name of process.argv.slice(4)) {
  const options = {
    configLoader: 'native',
    cacheDir: join(dir, 'cache'),
    logLevel: 'error',
    build: { outDir: join(dir, 'build-' + name) },
    preview: { host: '127.0.0.1', port: 5193 },
  };
  const server = await preview(options),
    url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'no-preference',
    });
    await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));
    await page.goto(url);
    await page.waitForFunction(() => window.firstDraw);
    await page.waitForTimeout(1200);
    if (!output.some((x) => x.name === name)) await page.screenshot({ path: join(dir, name + '-app.png') });
    await page.locator('[title="Auto rotate"]').click();
    await page.waitForFunction(() => model.controls.autoRotate);
    await page.waitForTimeout(500);
    const result = await page.evaluate(async () => {
      const m = window.model,
        renderer = m.renderer,
        gl = renderer.getContext(),
        pos = m.camera.position.clone();
      const t = performance.now(),
        frame = renderer.info.render.frame;
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const elapsed = performance.now() - t,
        count = renderer.info.render.frame - frame;
      if (!count || pos.distanceTo(m.camera.position) < 0.01) throw Error('Camera stationary');
      return {
        elapsed,
        count,
        fps: (1000 * count) / elapsed,
        gpu: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
      };
    });
    console.log(name, result.fps);
    output.push({ name, ...result });
    await page.locator('[title="Auto rotate"]').click();
    await page.waitForFunction(() => !model.controls.autoRotate);
    if (name === 'final') await page.waitForFunction(() => model.frame == null);
  } finally {
    await browser.close();
    await server.close();
  }
}
writeFileSync(join(dir, 'orbit.json'), JSON.stringify(output, null, 2));
