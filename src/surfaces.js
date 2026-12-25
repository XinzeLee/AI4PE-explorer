import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A neutral studio HDR panorama with rectangular softboxes. Retain linear
// intensities above 1 so metal edges reflect the key light at grazing angles.
export function studio() {
  const w = 256,
    h = 128,
    d = new Float32Array(w * h * 4);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      let a = (i / w - 0.5) * 2 * Math.PI,
        e = (j / h - 0.5) * Math.PI;
      let x = Math.cos(a) * Math.cos(e),
        y = Math.sin(e);
      let soft = (u, v, p, q) => Math.exp(-Math.pow((a - u) / p, 8) - Math.pow((e - v) / q, 8));
      let energy =
        0.08 +
        0.18 * (y + 1) +
        0.28 * Math.max(0, x) +
        0.5 * Math.max(0, y) +
        4.9 * soft(2.38, 0.65, 0.61, 0.37) +
        2.9 * soft(-0.45, 0.46, 0.27, 0.62) +
        2.7 * soft(0.47, 0.38, 0.12, 0.66) +
        2.6 * soft(1.86, -0.22, 0.27, 0.48) +
        1.6 * soft(-1.7, -0.14, 0.41, 0.25) +
        1.6 * soft(1.25, 1.14, 1.9, 0.16);
      d.set([energy * 0.96, energy, energy * 1.06, 1], (j * w + i) * 4);
    }
  let env = new T.DataTexture(d, w, h, T.RGBAFormat, T.FloatType);
  env.mapping = T.EquirectangularReflectionMapping;
  env.needsUpdate = true;

  return env;
}
function canvas(w, h) {
  let c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d');
}
function texture(ctx, color = true) {
  let t = new T.CanvasTexture(ctx.canvas);
  if (color) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// This mask belongs to the board. Reuse its storage across visibility changes.
export function updateContacts(s) {
  const m = s.root.getObjectByName('Clean solder mask and silkscreen').material;
  const ctx = m.aoMap?.image.getContext('2d') ?? canvas(512, 320);
  ctx.save();
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 1024, 640);
  ctx.translate(512, 320);
  ctx.scale(1024 / 11.3, 640 / 7);
  function shade(x, z, w, d, blur, opacity, round = false) {
    ctx.save();
    ctx.filter = 'blur(' + blur * 0.5 + 'px)';
    ctx.fillStyle = 'rgba(0,0,0,' + opacity + ')';
    ctx.beginPath();
    if (round) ctx.ellipse(x, z, w / 2, d / 2, 0, 0, Math.PI * 2);
    else ctx.rect(x - w / 2, z - d / 2, w, d);
    ctx.fill();
    ctx.restore();
  }
  for (let [id, p] of s.parts) {
    if (!p.group.visible || s.extracted.has(id)) continue;
    let { x, z } = p.home;
    if (/^C\d/.test(id)) {
      let v = id === 'C1' || id === 'C2' ? 0.98 : 0.9;
      shade(x, z, v, v, 22, 0.74, true);
      shade(x, z, v, v, 5, 0.94, true);
    }
    if (id === 'T1') {
      shade(x, z, 2.5, 1.55, 26, 0.89);
      for (let a of [-1, 1]) for (let b of [-1, 1]) shade(x + a * 1.12, z + b * 0.98, 0.26, 0.29, 6, 0.76);
    }
    if (id === 'L1' || id === 'LCM1') shade(x, z, 1.48, 0.66, 12, 0.83);
    if (id === 'CTRL1') shade(x, z, 3.45, 0.47, 16, 0.85);
    if (/^(GD|J|CX)/.test(id)) shade(x, z, 1, 0.9, 11, 0.77);
    if (id.startsWith('BB')) shade(x, z + 0.2, 0.26, 2.76, 6, 0.81);
  }

  ctx.restore();
  m.aoMap ??= texture(ctx, false);
  m.aoMap.needsUpdate = true;
}
function finShade(root) {
  let fins = root.getObjectByName('Anchored heatsink fins'),
    metal = fins.children[0].material.clone();
  metal.vertexColors = true;
  fins.children.forEach((o, k) => {
    o.material = metal;
    let g = o.geometry,
      attr = g.attributes.position,
      n = g.attributes.normal,
      colors = [];
    for (let i = 0; i < attr.count; i++) {
      let y = attr.getY(i) + 0.52,
        side = n.getX(i),
        end = Math.abs(attr.getZ(i)) / 3.64;
      let occ =
        (k === 0 && side < 0) || (k === 30 && side > 0)
          ? 1
          : 1 - 0.93 * Math.abs(side) * (0.36 + 0.64 * y) * (1 - 0.47 * Math.pow(end, 6));
      let b = occ * (1 - 0.28 * y);
      colors.push(b, b, b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  });
}
export function floorShadow() {
  let floor = canvas(1024, 800);
  for (let [blur, alpha, margin] of [
    [46, 0.29, 0],
    [13, 0.32, 9],
    [6, 0.2, 18],
  ]) {
    floor.filter = 'blur(' + blur + 'px)';
    floor.fillStyle = 'rgba(19,29,39,' + alpha + ')';
    floor.fillRect(151 + margin, 170 + margin, 721 - 2 * margin, 466 - 2 * margin);
  }

  const mesh = new T.Mesh(
    new T.PlaneGeometry(16, 12.5),
    new T.MeshBasicMaterial({ map: texture(floor), transparent: true, depthWrite: false, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}
function silkscreen(root, parts) {
  let m = root.getObjectByName('Clean solder mask and silkscreen').material;
  let ctx = m.map.image.getContext('2d');
  ctx.save();
  ctx.translate(1024, 640);
  ctx.scale(2048 / 11.3, 1280 / 7);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = '#bdd4c2';
  ctx.fillStyle = '#e6efe8';
  ctx.font = 'bold .145px monospace';
  ctx.textAlign = 'center';
  function box(x, z, w, d) {
    ctx.strokeRect(x - w / 2, z - d / 2, w, d);
  }
  for (let [id, p] of parts) {
    let { x, z } = p.home;
    if (/^C\d/.test(id)) {
      let v = /C[12]/.test(id) ? 0.54 : 0.5;
      ctx.beginPath();
      ctx.arc(x, z, v, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(id, x, z + v + 0.19);
    }
    if (id === 'T1') {
      box(x, z, 2.68, 2.37);
      ctx.fillText('T1', x, z + 1.4);
      for (let a of [-1, 1]) for (let b of [-1, 1]) box(x + a * 1.12, z + b * 0.98, 0.32, 0.35);
    }
    if (id === 'L1') {
      box(x, z, 1.58, 0.75);
      ctx.fillText(id, x, z + 0.58);
    }
    if (id === 'CTRL1') box(x, z, 3.56, 0.52);
    if (/^GD/.test(id)) {
      box(x, z, 1.18, 0.93);
      ctx.fillText(id, x, z - 0.55);
    }
    if (id === 'J2' || id === 'J1') {
      box(x, z, 0.84, 1.02);
      ctx.fillText(id, x, z - 0.62);
    }
  }
  // Copper lands are centered on the drilled lead positions, with no fictitious traces.
  for (const {
    data,
    home: { x, z },
  } of parts.values()) {
    const land = (dx, dz, r) => {
      ctx.beginPath();
      ctx.arc(x + dx, z + dz, r, 0, Math.PI * 2);
      ctx.strokeStyle = '#d4b87e';
      ctx.lineWidth = 0.034;
      ctx.stroke();
    };
    if (data.type === 'mosfet') for (const dx of [-0.17, 0, 0.17]) land(dx, -0.725, 0.058);
    if (data.type === 'capacitor') for (const dx of [-0.16, 0.16]) land(dx, 0, 0.061);
    if (data.type === 'transformer')
      for (const dx of [-1.12, 1.12]) for (const dz of [-0.98, 0.98]) land(dx, dz, 0.072);
    if (data.type === 'driver') for (let i = 0; i < 5; i++) land(-0.4 + i * 0.2, 0.3, 0.05);
    if (data.type === 'terminal') for (const dz of [-0.24, 0.24]) land(0, dz, 0.09);
  }
  ctx.restore();
  m.map.needsUpdate = true;
}
export function sleeve(id) {
  let t = canvas(384, 192);
  t.scale(0.375, 0.375);
  t.fillStyle = '#142f55';
  t.fillRect(0, 0, 1024, 512);
  t.fillStyle = '#adc3d7';
  t.fillRect(812, 0, 60, 512);
  t.fillStyle = '#203954';
  for (let y = 38; y < 512; y += 86) t.fillRect(827, y, 30, 7);
  t.textAlign = 'center';
  t.fillStyle = '#f0f4fd';
  t.font = 'bold 82px monospace';
  for (let x of [48, 1072]) {
    t.font = 'bold 82px monospace';
    t.fillText(id, x, 230);
    t.font = 'bold 38px monospace';
    t.fillText('DC LINK', x, 294);
    t.fillRect(x - 75, 321, 150, 3);
  }

  const map = texture(t);
  map.wrapS = T.RepeatWrapping;
  return new T.MeshStandardMaterial({ map, metalness: 0, roughness: 0.27 });
}
function grain(root) {
  let seed = 315;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let noise = canvas(256, 256),
    img = noise.createImageData(256, 256),
    d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    let v = 92 + random() * 73;
    d.set([v, v, v, 255], i);
  }
  noise.putImageData(img, 0, 0);
  let map = texture(noise, false);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  let brush = canvas(512, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 512; ) {
      let w = 20 + random() * 300;
      let v = 150 + Math.floor(36 * random());
      brush.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      brush.fillRect(x, y, w + 1, 1);
      x += w;
    }
  let br = texture(brush, false);
  br.wrapS = br.wrapT = T.RepeatWrapping;
  let speck = map.clone();
  speck.repeat.set(5, 3);
  speck.needsUpdate = true;
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (
      o.name.includes('ferrite') ||
      o.name === 'Semiconductor package' ||
      o.material.name === 'Molded resin' ||
      o.name.includes('toroidal core')
    ) {
      let m = o.material;
      m.bumpMap = map;
      m.bumpScale = 0.00085;
      m.roughnessMap = map;
      m.roughness = 0.91;
      m.needsUpdate = true;
    } else if (o.name === 'Clean solder mask and silkscreen') {
      let m = o.material;
      m.bumpMap = speck;
      m.bumpScale = 0.00036;
      m.needsUpdate = true;
    } else if (
      o.name === 'Front thermal shelf' ||
      o.name.includes('mounting rail') ||
      o.name === 'Scored aluminum vent'
    ) {
      let m = (o.material = o.material.clone());
      m.roughnessMap = br;
      m.roughness = 0.51;
      m.bumpMap = br;
      m.bumpScale = 0.00013;
      m.needsUpdate = true;
    }
  });
}

// Merge only opaque siblings with matching shader inputs, never across
// movable component or preview roots. Preserve the outer fins as AI anchors.
function batch(group) {
  const buckets = new Map();
  for (const child of group.children) {
    if (!child.isMesh) {
      batch(child);
      continue;
    }
    if (child.material.transparent || child.material.map || child.children.length) continue;
    const key = [child.material.uuid, child.castShadow, child.receiveShadow].join('/');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(child);
  }
  for (const objects of buckets.values()) {
    if (objects.length < 2) continue;
    const list = group.name === 'Anchored heatsink fins' ? objects.slice(1, -1) : objects;
    const pieces = list.map((o) => {
      o.updateMatrix();
      const g = o.geometry.clone().applyMatrix4(o.matrix);
      if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
      return g;
    });
    const geometry = mergeGeometries(pieces);
    if (!geometry) continue;
    const mesh = new T.Mesh(geometry, list[0].material);
    mesh.name = list[0].name || 'Hardware';
    mesh.castShadow = list[0].castShadow;
    mesh.receiveShadow = list[0].receiveShadow;
    group.remove(...list);
    group.add(mesh);
    if (group.name === 'Anchored heatsink fins') group.children.splice(1, 2, mesh, objects.at(-1));
  }
}
export function finishAssembly(root, parts) {
  silkscreen(root, parts);
  finShade(root);
  grain(root);
  batch(root);
}
