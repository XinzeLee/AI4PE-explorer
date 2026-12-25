// Export the browser's actual assembled scene without the UI or selection helpers.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.argv[2] || 'playwright');
const server = await createServer({
  configLoader: 'native',
  server: { host: '127.0.0.1', hmr: false, port: 5194 },
});
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.text().slice(0, 180));
  });
  await page.route(url + 'export', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<title>Assembly export</title>' }),
  );
  await page.goto(url + 'export');
  const data = await page.evaluate(async () => {
    const { buildAssembly } = await import('/src/geometry.js');
    const { GLTFLoader } = await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
    const { GLTFExporter } = await import('/node_modules/three/examples/jsm/exporters/GLTFExporter.js');
    const assets = await new GLTFLoader().loadAsync('/hardware/ic.glb');
    const { root, parts } = buildAssembly(assets.scene);
    if (parts.size !== 31 || !root.getObjectByName('LQFP48')) throw Error('Missing component');
    root.updateMatrixWorld(true);
    const bytes = new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true, trs: true }));
    return await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result.split(',')[1]);
      r.onerror = reject;
      r.readAsDataURL(new Blob([bytes]));
    });
  });
  writeFileSync('assets/DAB.glb', Buffer.from(data, 'base64'));
} finally {
  await browser.close();
  await server.close();
}
