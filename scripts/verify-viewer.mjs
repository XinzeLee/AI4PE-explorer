import { createRequire } from 'node:module';

import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
const base = resolve(process.argv[2]) + '/';
mkdirSync(base, { recursive: true });
const { chromium } = createRequire(import.meta.url)(process.argv[3] || 'playwright');
const { createServer } = await import(pathToFileURL(process.cwd() + '/node_modules/vite/dist/node/index.js'));
const server = await createServer({
  configLoader: 'native',
  cacheDir: base + 'cache',
  plugins: [
    {
      name: 'verify',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/src/scene.js'))
          return code.replace(/this\.host\s*=\s*host;/, 'window.s=this;this.host=host;');
      },
    },
  ],
  server: { host: '127.0.0.1', port: 5186, open: false, hmr: false },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: process.argv.includes('--software')
      ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
      : [],
  });
  console.log(browser.version());
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 500));
  });
  const url = server.resolvedUrls.local[0];
  console.log(url);
  await page.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.abort()));

  page.setDefaultTimeout(90000);
  const snap = async (n) => {
    await page.waitForFunction(() => s?.frame == null);
    await page.screenshot({ path: base + 'web-' + n + '.png' });
    console.log('checked', n);
  };
  const click = async (q) => {
    await page.locator(q).first().click();
    await page.waitForFunction(() => s.frame == null);
  };
  await page.goto(url);
  await page.waitForSelector('[data-ready=ready]');
  console.log(await page.title(), await page.locator('vite-error-overlay').count());
  await snap('start');
  const canvas = page.locator('.webgl-host canvas'),
    area = await canvas.boundingBox();
  const before = await page.evaluate(() => s.captureView().position);
  await page.mouse.move(area.x + area.width * 0.44, area.y + area.height * 0.57);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.5, area.y + area.height * 0.57, { steps: 4 });
  await page.mouse.up();
  await page.waitForFunction(() => s.frame == null);
  if (JSON.stringify(before) === JSON.stringify(await page.evaluate(() => s.captureView().position)))
    throw Error('Orbit did not wake the viewer');
  await page.mouse.wheel(0, -150);
  await page.waitForFunction(() => s.frame == null);
  await click('.reset-button');

  const checks = await page.evaluate(async () => {
    const T = await import(
      (await (await fetch('/src/scene.js')).text()).match(/from "([^"]*three\.js[^"]*)"/)[1]
    );
    const r = new T.Raycaster(),
      p = new T.Vector2(),
      rect = s.host.getBoundingClientRect();
    let mismatches = [];
    let groups = [...s.parts.values()].map((p) => p.group);
    for (let i = 0; i < 440; i++) {
      p.set((i % 22) / 11 - 0.96, Math.floor(i / 22) / 10 - 0.94);
      r.setFromCamera(p, s.camera);
      let obj = r.intersectObjects(groups, true)[0]?.object;
      while (obj && !obj.userData.componentId) obj = obj.parent;
      let fast = s.pickPart(r.ray),
        truth = obj?.userData.componentId;
      if (fast !== truth) mismatches.push([i, truth, fast]);
    }
    let misses = [];
    for (const [id, { group }] of s.parts) {
      const bounds = new T.Box3().setFromObject(group, true),
        center = bounds.getCenter(new T.Vector3());
      for (const g of groups) g.visible = g === group;
      s.pickPart.refit();
      let ok = false;
      group.traverse((o) => {
        if (ok || !o.isMesh) return;
        const a = o.geometry.attributes.position,
          ix = o.geometry.index;
        for (let k = 0; k < Math.min(ix?.count || a.count, 60); k += 3) {
          const pt = new T.Vector3();
          for (let j = k; j < k + 3; j++) pt.add(new T.Vector3().fromBufferAttribute(a, ix ? ix.getX(j) : j));
          pt.divideScalar(3).applyMatrix4(o.matrixWorld);
          r.set(s.camera.position, pt.sub(s.camera.position).normalize());
          if (s.pickPart(r.ray) === id) {
            ok = true;
            break;
          }
        }
      });
      if (!ok) misses.push(id);
    }
    for (const g of groups) g.visible = true;
    s.pickPart.refit();
    const chip = s.root.getObjectByName('LQFP48'),
      bb = new T.Box3().setFromObject(chip, true);
    return {
      size: s.parts.size,
      mismatches,
      misses,
      chip: [bb.min.toArray(), bb.max.toArray()],
      ic: s.root.getObjectsByProperty('name', 'SOIC8').length,
    };
  });
  console.log(checks);
  if (
    checks.mismatches.length ||
    checks.misses.length ||
    checks.size !== 31 ||
    checks.ic !== 8 ||
    Math.abs(checks.chip[0][2] + 2.8) > 0.001
  )
    throw Error('Geometry or picking regression');
  await click('.explosion-control button:last-child');
  await snap('explode');
  if (
    !(await page.evaluate(
      () => s.boardSurface.aoMapIntensity === 0 && s.parts.get('T1').group.position.y > 3,
    ))
  )
    throw Error('Exploded positions or shadow incorrect');
  await click('.reset-button');
  for (const id of ['C5', 'C6']) {
    await page.getByPlaceholder('Find a component').fill(id);
    await click('.part-row');
    await click('.inspector-actions button:last-child');
  }
  await snap('hidden');
  if (
    !(await page.evaluate(() => {
      const m = s.boardSurface.aoMap.image;
      return ['C5', 'C6'].every((id) => {
        const { home, group } = s.parts.get(id);
        return (
          !group.visible &&
          m
            .getContext('2d')
            .getImageData((home.x / 11.3 + 0.5) * m.width, (home.z / 7 + 0.5) * m.height, 1, 1).data[0] > 225
        );
      });
    }))
  )
    throw Error('Contact shadow remained after hiding capacitors');
  await page.getByPlaceholder('Find a component').fill('');
  await click('.reset-button');
  await click('.extract-button');
  await snap('extract');
  if (
    !(await page.evaluate(() => s.extracted.has(s.selected) && s.parts.get(s.selected).group.position.y > 3))
  )
    throw Error('Extraction failed');
  await click('.extract-button');
  await click('.inspector-actions .primary');
  await snap('isolate');
  if (!(await page.evaluate(() => [...s.parts.values()].filter((p) => p.group.visible).length === 1)))
    throw Error('Isolation failed');
  await click('.reset-button');
  await click('.view-presets button:nth-child(2)');
  await snap('top');
  await click('.reset-button');
  await click('footer [role=tab]:nth-child(2)');
  await click('.path-stages button:nth-child(3)');
  await snap('flow');
  await click('footer [role=tab]:first-child');
  await click('.reset-button');
  for (const type of ['design', 'control', 'maintenance']) {
    await click('.nav-' + type);
    await snap(type);
    await click('.' + type + '-nn-link');
    await page.waitForSelector('main[class*="lab"] h1');
    await page.waitForSelector(
      { design: '.design-prediction', control: '.nn-prediction-block', maintenance: '.rul-inspection' }[type],
    );
    console.log(
      type,
      await page.locator('main[class*="lab"] h1').innerText(),
      await page.locator('[role="alert"]').count(),
    );
    if (await page.locator('[role="alert"]').count()) throw Error(type + ' model did not load');
    await snap(type + '-lab');
    await page.goBack();
    await page.waitForFunction(() => !s.suspended);
    await click('.nav-explorer');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(900);
  await snap('mobile');
  if (!(await page.evaluate(() => s.wasMobile && Math.abs(s.controls.target.x) < 0.001)))
    throw Error('Camera failed to refit on mobile');
  if (
    await page.evaluate(
      () =>
        document.querySelector('.canvas-heading p').getBoundingClientRect().bottom >
        document.querySelector('.scene-status').getBoundingClientRect().top,
    )
  )
    throw Error('Mobile text overlap');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await click('.explosion-control button:last-child');
  await snap('mobile-exploded');
  if (errors.length) throw Error(errors.join('; '));
  console.log('mobile width', await page.evaluate(() => document.body.scrollWidth));
} finally {
  await browser?.close();
  await server.close();
}
