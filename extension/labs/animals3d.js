/* The 3D models for Animal bodies 3D: lifelike outsides (a smooth body shaped from cross sections,
   legs, feet, fins, wings, eyes, painted skin) over wet looking organs, lit by a soft room light.
   Loaded only when the browser can draw 3D. Everything is built here: no model files. */
import { stage3d, paintTexture, noise2 } from './three-kit.js';

let roomP = null, gltfP = null;
const gltf = () => gltfP || (gltfP = Promise.all([import('../explore/GLTFLoader.js'), import('../explore/meshopt_decoder.module.js').catch(() => null)]).then(([g, m]) => { const L = new g.GLTFLoader(); if (m) L.setMeshoptDecoder(m.MeshoptDecoder); return L; }).catch((e) => { gltfP = null; throw e; }));
const models = new Map(); // kind -> the loaded model (Blender made, scripts/blender/animals.py)
const model = (k) => models.get(k) || models.set(k, gltf().then((L) => L.loadAsync(new URL(`../models/animal-${k}.glb`, import.meta.url).href)).catch((e) => { models.delete(k); throw e; })).get(k);
const room = () => roomP || (roomP = import('../explore/RoomEnvironment.js').then((m) => m.RoomEnvironment).catch((e) => { roomP = null; throw e; }));

const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixC = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// a smooth body from cross sections [x, y, height, width] along a spine in the side plane.
// The texture runs u: tail to head, v: belly, right side, back, left side, belly.
function loft(THREE, secs, { seg = 96, around = 40, belly = 0 } = {}) {
  const V = THREE.Vector3;
  const spine = new THREE.CatmullRomCurve3(secs.map((s) => new V(s[0], s[1], 0)));
  const rad = new THREE.CatmullRomCurve3(secs.map((s) => new V(s[2], s[3], 0)));
  const n = (seg + 1) * (around + 1), pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
  const P = new V(), T = new V(), N = new V(), r = new V(), Z = new V(0, 0, 1);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; spine.getPoint(t, P); spine.getTangent(t, T); N.crossVectors(Z, T).normalize(); rad.getPoint(t, r);
    const ry = Math.max(r.x, 0.002), rz = Math.max(r.y, 0.002);
    for (let j = 0; j <= around; j++) {
      const a = (j / around) * Math.PI * 2 - Math.PI / 2; let s = Math.sin(a); const c = Math.cos(a);
      if (s < 0) s *= 1 - belly;
      const k = i * (around + 1) + j;
      pos[k * 3] = P.x + N.x * ry * s; pos[k * 3 + 1] = P.y + N.y * ry * s; pos[k * 3 + 2] = rz * c;
      uv[k * 2] = t; uv[k * 2 + 1] = j / around;
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < around; j++) { const a = i * (around + 1) + j, b = a + around + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  const nm = g.attributes.normal; // (join the seam along the belly)
  for (let i = 0; i <= seg; i++) { const a = i * (around + 1), b = a + around; const x = nm.getX(a) + nm.getX(b), y = nm.getY(a) + nm.getY(b), z = nm.getZ(a) + nm.getZ(b), l = Math.hypot(x, y, z) || 1; nm.setXYZ(a, x / l, y / l, z / l); nm.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
// how far out the body's side is at (x, y): for placing eyes, wings and gill covers on the surface
function surfZ(secs, x, y) {
  let i = 0; while (i < secs.length - 2 && secs[i + 1][0] < x) i++;
  const a = secs[i], b = secs[i + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1)));
  const yc = mix(a[1], b[1], t), ry = mix(a[2], b[2], t), rz = mix(a[3], b[3], t), q = (y - yc) / (ry || 1);
  return rz * Math.sqrt(Math.max(0, 1 - q * q));
}

async function animal3d(stage, onPick, { ANIMALS, PULL, calm }) {
  const [S, Room] = await Promise.all([stage3d(stage, { background: 0x0b0d12, fov: 40 }), room().catch(() => null)]);
  const { THREE, scene, camera, controls, renderer } = S;
  const V = THREE.Vector3, v3 = (p) => new V(p[0], p[1], p[2]);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
  if (Room) { const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new Room(), 0.04).texture; scene.environmentIntensity = 0.55; pm.dispose(); }
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2e24, 0.7));
  const key = new THREE.DirectionalLight(0xfff1de, 2.0); key.position.set(3, 6, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 1.1); rim.position.set(-4, 2.5, -3); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(-2, -1, 4); scene.add(fill);

  const SPH = new THREE.SphereGeometry(1, 36, 24);
  const tex = (w, h, paint, rep) => { const t = paintTexture(THREE, w, h, paint); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t; };
  // a soft bumpy look for organs (shared by every animal)
  const bump = tex(256, 256, (ctx, w, h) => { const n = noise2(7), img = ctx.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const g = 255 * n(x / 18, y / 18, 4), k = (y * w + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = g; img.data[k + 3] = 255; } ctx.putImageData(img, 0, 0); }, true);
  bump.colorSpace = THREE.NoColorSpace; bump.repeat.set(3, 3);
  const shadowTex = tex(128, 128, (ctx, w, h) => { const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(0.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); });

  let root = null, parts = [], beat = null, kind = '', kindBefore = '', skins = [], see = true, made = [];
  const keep = (x) => { made.push(x); return x; };
  // skin you can see through: clear in the middle, stronger at the edges (like a glass model)
  function skinMat(opts, wet = 0.4) {
    const m = keep(new THREE.MeshPhysicalMaterial({ roughness: 0.55, clearcoat: wet, clearcoatRoughness: 0.3, transparent: true, opacity: 0.16, depthWrite: false, ...opts }));
    const u = { value: see ? 1 : 0 };
    m.userData.see = u;
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uSee = u;
      sh.fragmentShader = 'uniform float uSee;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n  float rimA = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);\n  gl_FragColor.a = mix(1.0, clamp(gl_FragColor.a + rimA * 0.62, 0.0, 1.0), uSee);');
    };
    m.customProgramCacheKey = () => 'animal-skin';
    skins.push(m); setSee(m);
    return m;
  }
  function setSee(m) { const o = m.userData.see; if (!o) return; o.value = see ? 1 : 0; const want = !see || !!m.userData.always; if (m.transparent === want) { m.transparent = !want; m.depthWrite = want; m.needsUpdate = true; } }
  const solid = (color, o = {}) => keep(new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, clearcoat: 0.5, clearcoatRoughness: 0.25, ...o }));
  const mesh = (g, m, at, sc) => { const x = new THREE.Mesh(g, m); if (at) x.position.copy(v3(at)); if (sc) x.scale.copy(Array.isArray(sc) ? v3(sc) : new V(sc, sc, sc)); return x; };
  // a leg or toe that tapers from r0 to r1, with rounded ends
  function limb(pts, r0, r1, m, seg = 18) {
    const curve = new THREE.CatmullRomCurve3(pts.map(v3)), rs = 12;
    const g = new THREE.TubeGeometry(curve, seg, 1, rs, false), pos = g.attributes.position, P = new V(), q = new V();
    for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, P); const r = mix(r0, r1, i / seg); for (let j = 0; j <= rs; j++) { const k = i * (rs + 1) + j; q.fromBufferAttribute(pos, k).sub(P).multiplyScalar(r).add(P); pos.setXYZ(k, q.x, q.y, q.z); } }
    const grp = new THREE.Group(); grp.add(new THREE.Mesh(g, m), mesh(SPH, m, pts[0], r0), mesh(SPH, m, pts[pts.length - 1], r1));
    return grp;
  }
  // a flat piece (a fin, a web, a feather) from an outline, with its texture stretched over it
  function sheet(outline, { depth = 0, bevel = 0 } = {}) {
    const sh = new THREE.Shape(); sh.moveTo(outline[0][0], outline[0][1]); sh.splineThru(outline.slice(1).map((p) => new THREE.Vector2(p[0], p[1]))); sh.closePath();
    const g = depth ? new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 24 }) : new THREE.ShapeGeometry(sh, 24);
    g.computeBoundingBox(); const bb = g.boundingBox, pos = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
    if (depth) g.translate(0, 0, -depth / 2);
    return g;
  }
  // an eye: a glossy ball with a pupil, turned to look out along dir
  function eye(at, r, dir, iris, pupil = [0.55, 0.55]) {
    const g = new THREE.Group(); g.position.copy(v3(at));
    g.add(mesh(SPH, solid(iris, { roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }), null, r));
    g.add(mesh(SPH, solid('#050505', { roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02 }), [0, 0, r * 0.82], [r * pupil[0], r * pupil[1], r * 0.22]));
    g.lookAt(v3(at).add(v3(dir)));
    return g;
  }
  // a skin painted pixel by pixel: f(u, v, back) gives the colour; back is 0 on the belly and 1 on the back
  const paintSkin = (w, h, f) => tex(w, h, (ctx) => { const img = ctx.createImageData(w, h); for (let y = 0; y < h; y++) { const v = y / h, back = (1 - Math.cos(v * Math.PI * 2)) / 2; for (let x = 0; x < w; x++) { const c = f(x / w, v, back), k = (y * w + x) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255; } } ctx.putImageData(img, 0, 0); });
  // fin rays: thin lines fanning out from (ox, oy), across angles a0..a1 (in the picture's own space)
  const rays = (col, line, ox, oy, a0, a1, n = 14) => tex(256, 256, (ctx, w, h) => { ctx.fillStyle = col; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = line; ctx.lineWidth = 2; for (let i = 0; i <= n; i++) { const a = mix(a0, a1, i / n); ctx.beginPath(); ctx.moveTo(ox * w, (1 - oy) * h); ctx.lineTo(ox * w + Math.cos(a) * w * 2, (1 - oy) * h - Math.sin(a) * h * 2); ctx.stroke(); } });

  /* ---------- the outsides ---------- */
  const SHELL = {
    frog(G) {
      const secs = [[-1.48, 0.5, 0.02, 0.03], [-1.32, 0.5, 0.36, 0.5], [-0.9, 0.52, 0.56, 0.86], [-0.2, 0.53, 0.62, 0.96], [0.5, 0.56, 0.55, 0.9], [1.0, 0.6, 0.45, 0.8], [1.45, 0.62, 0.36, 0.64], [1.8, 0.58, 0.26, 0.44], [1.96, 0.55, 0.15, 0.28], [2.03, 0.54, 0.02, 0.04]];
      const n = noise2(3), n2 = noise2(11);
      const map = paintSkin(512, 256, (u, v, back) => {
        let c = mixC([228, 222, 176], [96, 150, 70], smooth(0.32, 0.6, back));
        const m = 0.82 + 0.36 * n(u * 22, v * 10);
        c = c.map((x) => x * m);
        if (back > 0.45 && n2(u * 16, v * 8) > 0.62) c = mixC(c, [38, 70, 32], 0.8);
        if (Math.abs(v - 0.36) < 0.01 || Math.abs(v - 0.64) < 0.01) c = mixC(c, [214, 196, 120], 0.65 * smooth(0.1, 0.9, u));
        return c;
      });
      const legMap = paintSkin(256, 64, (u, v, back) => { let c = mixC([200, 196, 140], [92, 146, 66], smooth(0.08, 0.32, back)); if (back > 0.45 && Math.sin(u * Math.PI * 10) > 0.6) c = mixC(c, [52, 88, 42], 0.5); return c.map((x) => x * (0.85 + 0.3 * n(u * 30, v * 8))); });
      const skin = skinMat({ map, roughness: 0.42 }, 0.9), legSkin = skinMat({ map: legMap, roughness: 0.42 }, 0.9);
      G.add(new THREE.Mesh(loft(THREE, secs, { belly: 0.35 }), skin));
      [1, -1].forEach((s) => {
        const Z = (p) => [p[0], p[1], p[2] * s];
        // back legs, folded under the body
        G.add(limb([[-0.85, 0.42, 0.55], [-0.45, 0.32, 0.95], [-0.12, 0.2, 1.18]].map(Z), 0.24, 0.14, legSkin));
        G.add(limb([[-0.12, 0.2, 1.18], [-0.6, 0.1, 1.22], [-1.08, 0.02, 1.12]].map(Z), 0.13, 0.08, legSkin));
        G.add(limb([[-1.08, 0.02, 1.12], [-0.8, -0.07, 1.25], [-0.5, -0.1, 1.38]].map(Z), 0.08, 0.05, legSkin));
        const base = [-0.5, -0.1, 1.38], tips = [];
        [-0.75, -0.38, 0, 0.36, 0.7].forEach((a, i) => { const L = [0.32, 0.42, 0.5, 0.42, 0.32][i], t = [base[0] + Math.cos(a) * L, -0.12, base[2] + Math.sin(a) * L]; tips.push(t); G.add(limb([base, [mix(base[0], t[0], 0.5), -0.1, mix(base[2], t[2], 0.5)], t].map(Z), 0.035, 0.022, legSkin, 8)); G.add(mesh(SPH, legSkin, Z(t), 0.035)); });
        // the webbing between the toes
        const wp = []; tips.forEach((t, i) => { if (!i) return; const a = tips[i - 1]; [base, [mix(base[0], a[0], 0.8), -0.115, mix(base[2], a[2], 0.8)], [mix(base[0], t[0], 0.8), -0.115, mix(base[2], t[2], 0.8)]].forEach((p) => wp.push(...Z(p))); });
        const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.computeVertexNormals();
        G.add(new THREE.Mesh(wg, keep(new THREE.MeshPhysicalMaterial({ color: '#7fa866', roughness: 0.5, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }))));
        // front legs
        G.add(limb([[0.75, 0.32, 0.6], [0.68, 0.1, 0.8], [0.98, -0.08, 0.84]].map(Z), 0.11, 0.06, legSkin));
        [-0.5, -0.15, 0.2, 0.55].forEach((a) => { const t = [0.98 + Math.cos(a) * 0.2, -0.12, 0.84 + Math.sin(a) * 0.2]; G.add(limb([[0.98, -0.09, 0.84], t].map(Z), 0.03, 0.02, legSkin, 6)); G.add(mesh(SPH, legSkin, Z(t), 0.032)); });
        // eyes on top of the head, with a gold iris and a sideways pupil
        G.add(eye(Z([1.45, 0.98, 0.42]), 0.17, Z([0.25, 0.55, 0.8]), '#b88a2a', [0.62, 0.32]));
        G.add(mesh(SPH, skin, Z([1.45, 0.9, 0.42]), [0.2, 0.12, 0.2])); // (the bump the eye sits in)
        const ty = surfZ(secs, 1.18, 0.74); // the eardrum behind the eye
        const ear = mesh(SPH, solid('#5c6a3a', { roughness: 0.35 }), Z([1.18, 0.74, ty - 0.01]), [0.075, 0.075, 0.015]); ear.lookAt(v3(Z([1.18, 0.74, ty + 1]))); G.add(ear);
        G.add(mesh(SPH, solid('#1a1a14'), Z([1.9, 0.66, 0.1]), 0.022)); // nostril
        const mouth = [1.98, 1.85, 1.6, 1.3].map((x) => [x, 0.47 + (2 - x) * 0.03, surfZ(secs, x, 0.47 + (2 - x) * 0.03) * 0.99]);
        G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mouth.map(Z).map(v3)), 24, 0.012, 6, false), solid('#2d3a22')));
      });
    },
    fish(G) {
      const secs = [[-2.05, 0.5, 0.13, 0.05], [-1.7, 0.5, 0.28, 0.12], [-1.0, 0.5, 0.6, 0.3], [0, 0.5, 0.82, 0.45], [1.0, 0.52, 0.75, 0.42], [1.7, 0.55, 0.55, 0.34], [2.15, 0.55, 0.3, 0.2], [2.36, 0.52, 0.08, 0.07], [2.41, 0.52, 0.01, 0.01]];
      const n = noise2(5), n2 = noise2(9);
      const map = tex(1024, 512, (ctx, w, h) => {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) { const v = y / h, back = (1 - Math.cos(v * Math.PI * 2)) / 2; for (let x = 0; x < w; x++) { const u = x / w; let c = back > 0.5 ? mixC([178, 194, 204], [44, 80, 96], smooth(0.55, 0.85, back)) : mixC([240, 242, 238], [178, 194, 204], smooth(0.1, 0.45, back)); const m = 0.88 + 0.24 * n(u * 30, v * 12); c = c.map((q) => q * m); if (back > 0.7 && u < 0.78 && n2(u * 90, v * 45) > 0.8) c = mixC(c, [24, 40, 48], 0.5); const k = (y * w + x) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255; } }
        ctx.putImageData(img, 0, 0);
        ctx.lineWidth = 1.2;
        for (let row = 0, y = 0; y < h + 8; row++, y += 7) for (let x = (row % 2) * 6; x < w * 0.78; x += 12) { ctx.strokeStyle = 'rgba(16,32,40,.22)'; ctx.beginPath(); ctx.arc(x, y, 7, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.beginPath(); ctx.arc(x, y - 1.5, 6, 0.25 * Math.PI, 0.75 * Math.PI); ctx.stroke(); }
      });
      const skin = skinMat({ map, roughness: 0.32, metalness: 0.15 }, 0.8);
      G.add(new THREE.Mesh(loft(THREE, secs), skin));
      const finMat = (map) => { const m = skinMat({ map, roughness: 0.45, side: THREE.DoubleSide }, 0.2); m.opacity = 0.5; m.userData.always = false; return m; };
      // tail, forked
      const tail = new THREE.Mesh(sheet([[-1.92, 0.64], [-2.45, 0.95], [-2.92, 1.32], [-2.72, 0.82], [-2.55, 0.52], [-2.72, 0.2], [-2.92, -0.28], [-2.45, 0.08], [-1.92, 0.38]]), finMat(rays('#8ea6b8', 'rgba(30,50,64,.45)', 0.02, 0.5, -1.1, 1.1, 22)));
      G.add(tail);
      G.add(new THREE.Mesh(sheet([[0.6, 1.2], [0.25, 1.62], [0.05, 1.8], [-0.3, 1.58], [-0.62, 1.34], [-0.82, 1.08]]), finMat(rays('#7f98ab', 'rgba(30,50,64,.45)', 0.85, 0, 1.4, 2.6, 14)))); // back fin
      G.add(new THREE.Mesh(sheet([[-0.85, 0.02], [-1.15, -0.38], [-1.38, -0.4], [-1.55, 0.18]]), finMat(rays('#a8bccb', 'rgba(30,50,64,.4)', 0.8, 1, -2.4, -1.4, 10)))); // anal fin
      [1, -1].forEach((s) => {
        const pec = new THREE.Mesh(sheet([[0, 0], [-0.3, 0.16], [-0.62, 0.08], [-0.66, -0.02], [-0.35, -0.12]]), finMat(rays('#a9bccb', 'rgba(30,50,64,.4)', 1, 0.45, 2.8, 3.5, 10)));
        pec.position.set(1.32, 0.26, 0.34 * s); pec.rotation.set(s * -0.5, s * 0.55, -0.2); G.add(pec);
        const pel = new THREE.Mesh(sheet([[0, 0], [-0.22, -0.1], [-0.46, -0.2], [-0.42, -0.06], [-0.2, 0.04]]), finMat(rays('#b5c6d2', 'rgba(30,50,64,.4)', 1, 0.8, 3.1, 3.7, 8)));
        pel.position.set(0.55, -0.16, 0.16 * s); pel.rotation.set(s * 0.7, s * 0.3, 0); G.add(pel);
        G.add(eye([1.86, 0.74, 0.22 * s], 0.12, [0.15, 0.05, s], '#c9c2a0', [0.62, 0.62]));
        const gc = [[1.52, 0.08], [1.4, 0.3], [1.36, 0.55], [1.42, 0.82], [1.55, 0.98]].map(([x, y]) => new V(x, y, s * (surfZ(secs, x, y) + 0.004)));
        G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gc), 30, 0.014, 6, false), solid('#3a4d58', { roughness: 0.4 })));
        G.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[2.4, 0.5, 0], [2.3, 0.45, 0.07 * s], [2.15, 0.44, 0.11 * s]].map(v3)), 12, 0.01, 6, false), solid('#3a2a2a')));
      });
    },
    bird(G) {
      const secs = [[-1.18, 1.0, 0.03, 0.03], [-0.98, 0.98, 0.22, 0.26], [-0.65, 0.93, 0.52, 0.52], [-0.15, 0.88, 0.74, 0.64], [0.35, 0.94, 0.7, 0.6], [0.72, 1.16, 0.52, 0.46], [0.92, 1.48, 0.36, 0.32], [1.04, 1.76, 0.3, 0.27], [1.14, 1.97, 0.3, 0.27], [1.34, 2.0, 0.22, 0.2], [1.5, 1.96, 0.05, 0.05]];
      const n = noise2(4), n2 = noise2(13);
      const map = tex(1024, 512, (ctx, w, h) => {
        const img = ctx.createImageData(w, h);
        for (let y = 0; y < h; y++) { const v = y / h, back = (1 - Math.cos(v * Math.PI * 2)) / 2; for (let x = 0; x < w; x++) { const u = x / w; let c = mixC([232, 216, 186], [150, 104, 62], smooth(0.4, 0.72, back)); if (u > 0.8) c = mixC(mixC([226, 222, 212], [118, 110, 104], smooth(0.45, 0.7, back)), c, smooth(0.86, 0.8, u)); if (back > 0.6 && u < 0.66 && n2(u * 60, v * 8) > 0.66) c = mixC(c, [52, 36, 24], 0.75); if (back < 0.4 && u > 0.35 && u < 0.75 && n2(u * 50, v * 30) > 0.74) c = mixC(c, [140, 110, 80], 0.5); c = c.map((q) => q * (0.86 + 0.26 * n(u * 40, v * 20))); const k = (y * w + x) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255; } }
        ctx.putImageData(img, 0, 0);
        ctx.lineWidth = 1;
        for (let row = 0, y = 0; y < h + 10; row++, y += 9) for (let x = (row % 2) * 7; x < w; x += 14) { ctx.strokeStyle = 'rgba(40,24,12,.18)'; ctx.beginPath(); ctx.arc(x, y, 8, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke(); }
      });
      const skin = skinMat({ map, roughness: 0.85, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color('#d8c0a0') }, 0);
      G.add(new THREE.Mesh(loft(THREE, secs, { belly: 0.05 }), skin));
      const wingMap = tex(512, 256, (ctx, w, h) => {
        ctx.fillStyle = '#8a5e36'; ctx.fillRect(0, 0, w, h);
        for (let i = 0; i < 11; i++) { const y = (i / 10) * h; ctx.fillStyle = i % 2 ? '#3e2a1a' : '#5a3c24'; ctx.beginPath(); ctx.ellipse(w * 0.22, y, w * 0.3, h * 0.06, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(230,210,180,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); }
        ctx.fillStyle = 'rgba(240,232,214,.9)'; ctx.fillRect(w * 0.5, 0, w * 0.03, h);
        for (let row = 0; row < 8; row++) for (let i = 0; i < 9; i++) { const x = w * (0.56 + row * 0.055), y = (i + (row % 2) * 0.5) * (h / 8); ctx.fillStyle = row % 2 ? '#6e4a2a' : '#7a5232'; ctx.beginPath(); ctx.ellipse(x, y, w * 0.035, h * 0.07, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(30,18,8,.5)'; ctx.lineWidth = 1; ctx.stroke(); }
      });
      const wingSkin = skinMat({ map: wingMap, roughness: 0.8 }, 0);
      [1, -1].forEach((s) => {
        const g = sheet([[0.62, 1.38], [0.72, 1.05], [0.4, 0.7], [-0.3, 0.66], [-0.95, 0.82], [-1.42, 1.02], [-0.85, 1.12], [-0.1, 1.3]], { depth: 0.05, bevel: 0.02 });
        const pos = g.attributes.position;
        for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i); const z = Math.max(0.12, surfZ(secs, Math.max(-1.1, x), Math.min(1.5, y)) * 0.97) + 0.03 + pos.getZ(i); pos.setZ(i, z * s); }
        g.computeVertexNormals(); G.add(new THREE.Mesh(g, wingSkin));
        G.add(eye([1.27, 2.05, 0.19 * s], 0.06, [0.2, 0.1, s], '#2a1a10', [0.7, 0.7]));
        G.add(mesh(SPH, solid('#d8b27a', { roughness: 0.4 }), [1.265, 2.05, 0.185 * s], [0.07, 0.07, 0.03]));
        // legs and feet: three toes forward, one back
        const legM = solid('#b88468', { roughness: 0.55 }), hip = [0.12, 0.28, 0.24 * s], ank = [0.16, -0.44, 0.25 * s];
        G.add(limb([[0.1, 0.4, 0.24 * s], [0.12, 0.0, 0.25 * s], ank], 0.07, 0.04, legM));
        [-0.4, 0, 0.4, Math.PI].forEach((a) => { const L = a === Math.PI ? 0.18 : 0.3, t = [ank[0] + Math.cos(a) * L, -0.5, ank[2] + Math.sin(a) * L * s]; G.add(limb([ank, t], 0.03, 0.018, legM, 6)); G.add(mesh(SPH, solid('#2a201a'), [t[0] + Math.cos(a) * 0.02, -0.5, t[2]], 0.018)); });
        void hip;
      });
      const beakM = solid('#c9a050', { roughness: 0.3, clearcoat: 0.8 });
      const up = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.34, 20), beakM); up.rotation.z = -Math.PI / 2; up.position.set(1.62, 1.98, 0); up.scale.set(1, 1, 0.8); G.add(up);
      const lo = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 20), beakM); lo.rotation.z = -Math.PI / 2 - 0.12; lo.position.set(1.57, 1.92, 0); lo.scale.set(1, 1, 0.8); G.add(lo);
      const tailMap = tex(256, 64, (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#d9c4a0'); g.addColorStop(0.18, '#5a3c24'); g.addColorStop(0.82, '#5a3c24'); g.addColorStop(1, '#d9c4a0'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#c8b090'; ctx.fillRect(0, h / 2 - 1, w, 2); for (let x = 6; x < w; x += 8) { ctx.strokeStyle = 'rgba(20,10,4,.3)'; ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x - 4, h / 2); ctx.lineTo(x, h - 4); ctx.stroke(); } });
      const tailSkin = skinMat({ map: tailMap, roughness: 0.8, side: THREE.DoubleSide }, 0);
      [-0.32, -0.16, 0, 0.16, 0.32].forEach((a, i) => { const f = new THREE.Mesh(sheet([[0, 0.06], [0.5, 0.08], [0.95, 0.05], [1.0, 0], [0.95, -0.05], [0.5, -0.08], [0, -0.06]]), tailSkin); f.rotation.set(-Math.PI / 2, 0, 0); const p = new THREE.Group(); p.add(f); p.position.set(-0.85, 1.02 + i * 0.004, 0); p.rotation.set(0, Math.PI + a, 0.12); G.add(p); });
    },
    rat(G) {
      const secs = [[-1.62, 0.55, 0.03, 0.03], [-1.5, 0.56, 0.38, 0.4], [-1.1, 0.6, 0.55, 0.6], [-0.4, 0.62, 0.56, 0.6], [0.4, 0.62, 0.5, 0.52], [1.0, 0.66, 0.38, 0.38], [1.45, 0.72, 0.3, 0.3], [1.85, 0.66, 0.2, 0.2], [2.15, 0.6, 0.09, 0.09], [2.26, 0.58, 0.02, 0.02]];
      const n = noise2(6), n2 = noise2(8);
      const map = paintSkin(1024, 256, (u, v, back) => { const c = mixC([206, 196, 182], [112, 100, 90], smooth(0.3, 0.6, back)); const f = 0.78 + 0.3 * n2(u * 30, v * 120, 2) + 0.14 * n(u * 20, v * 8); return c.map((q) => q * f); });
      const skin = skinMat({ map, roughness: 0.9, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color('#b8aa98') }, 0);
      const pink = skinMat({ color: '#dca29a', roughness: 0.55 }, 0.3);
      const furLeg = skinMat({ color: '#8f8276', roughness: 0.9, sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color('#c8baa8') }, 0);
      const tailMap = tex(512, 16, (ctx, w, h) => { ctx.fillStyle = '#c9a49a'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = 'rgba(90,60,55,.35)'; for (let x = 0; x < w; x += 6) ctx.fillRect(x, 0, 1.5, h); });
      const tailM = skinMat({ map: tailMap, roughness: 0.6 }, 0.2);
      G.add(new THREE.Mesh(loft(THREE, secs, { belly: 0.15 }), skin));
      G.add(limb([[-1.55, 0.5, 0], [-2.3, 0.3, 0.15], [-2.9, 0.14, 0.6], [-3.25, 0.08, 1.2], [-3.3, 0.06, 1.8]], 0.08, 0.015, tailM, 48));
      G.add(mesh(SPH, solid('#d98e8e', { roughness: 0.35, clearcoat: 0.8 }), [2.25, 0.6, 0], [0.05, 0.04, 0.05])); // nose
      [1, -1].forEach((s) => {
        const Z = (p) => [p[0], p[1], p[2] * s];
        G.add(limb([[-1.0, 0.42, 0.42], [-0.78, 0.16, 0.5], [-1.02, 0.03, 0.5]].map(Z), 0.17, 0.07, furLeg));
        G.add(limb([[-1.02, 0.03, 0.5], [-0.62, -0.01, 0.52]].map(Z), 0.05, 0.035, pink));
        [-0.6, -0.3, 0, 0.3, 0.6].forEach((a) => G.add(limb([[-0.62, -0.01, 0.52], [-0.62 + Math.cos(a) * 0.12, -0.02, 0.52 + Math.sin(a) * 0.12]].map(Z), 0.022, 0.014, pink, 4)));
        G.add(limb([[0.75, 0.32, 0.3], [0.85, 0.08, 0.36], [0.98, 0.02, 0.36]].map(Z), 0.11, 0.05, furLeg));
        G.add(limb([[0.98, 0.02, 0.36], [1.1, 0.0, 0.37]].map(Z), 0.04, 0.03, pink));
        [-0.5, -0.15, 0.2, 0.55].forEach((a) => G.add(limb([[1.1, 0.0, 0.37], [1.1 + Math.cos(a) * 0.09, -0.01, 0.37 + Math.sin(a) * 0.09]].map(Z), 0.018, 0.012, pink, 4)));
        const ear = mesh(SPH, solid('#c79a92', { roughness: 0.6, sheen: 0.5, sheenColor: new THREE.Color('#ffffff') }), Z([1.38, 1.02, 0.2]), [0.04, 0.17, 0.15]); ear.rotation.y = -s * 0.5; ear.rotation.x = s * 0.25; G.add(ear);
        G.add(eye(Z([1.72, 0.8, surfZ(secs, 1.72, 0.8) - 0.012]), 0.055, Z([0.35, 0.2, 1]), '#0a0606', [0.7, 0.7]));
        const wm = solid('#f2eee8', { roughness: 0.4 });
        [[0.25, 0.1], [0.12, 0.05], [0, 0], [-0.12, -0.04], [-0.25, -0.08]].forEach(([dy, dx]) => G.add(limb([[2.1, 0.57, 0.08], [2.0 + dx, 0.57 + dy * 0.7, 0.4], [1.9 + dx, 0.55 + dy, 0.62]].map(Z), 0.006, 0.002, wm, 8)));
      });
    },
    cow(G) {
      const secs = [[-2.0, 2.2, 0.05, 0.05], [-1.85, 2.2, 0.6, 0.5], [-1.4, 2.1, 0.85, 0.72], [-0.3, 2.02, 0.9, 0.78], [0.8, 2.06, 0.85, 0.72], [1.45, 2.25, 0.62, 0.5], [1.95, 2.45, 0.42, 0.32], [2.35, 2.4, 0.36, 0.28], [2.7, 2.15, 0.3, 0.24], [2.95, 1.9, 0.24, 0.2], [3.05, 1.82, 0.05, 0.05]];
      const n = noise2(21), n2 = noise2(4);
      const map = paintSkin(1024, 512, (u, v) => { const p = n(u * 7, v * 5, 3) + 0.12 * n2(u * 30, v * 20, 2); let c = mixC([238, 234, 226], [32, 30, 30], smooth(0.56, 0.6, p)); if (u > 0.95) c = mixC(c, [214, 170, 160], smooth(0.95, 0.99, u)); return c.map((q) => q * (0.9 + 0.12 * n2(u * 60, v * 200, 2))); });
      const skin = skinMat({ map, roughness: 0.8, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffffff') }, 0);
      const leg = skinMat({ color: '#ece8e0', roughness: 0.8, sheen: 0.4, sheenColor: new THREE.Color('#ffffff') }, 0);
      const pinkM = skinMat({ color: '#e8b0a4', roughness: 0.5 }, 0.3);
      const dark = solid('#2a2626', { roughness: 0.6 }), hoof = solid('#2b2420', { roughness: 0.35, clearcoat: 0.4 });
      G.add(new THREE.Mesh(loft(THREE, secs, { belly: 0.1 }), skin));
      const hoofG = new THREE.CylinderGeometry(0.1, 0.13, 0.14, 18);
      [1, -1].forEach((s) => {
        const Z = (p) => [p[0], p[1], p[2] * s];
        G.add(limb([[1.15, 1.6, 0.42], [1.18, 0.95, 0.4], [1.2, 0.45, 0.4], [1.22, 0.14, 0.4]].map(Z), 0.22, 0.1, leg, 30));
        G.add(limb([[-1.35, 1.85, 0.45], [-1.55, 1.2, 0.44], [-1.7, 0.8, 0.42], [-1.55, 0.4, 0.4], [-1.5, 0.14, 0.4]].map(Z), 0.36, 0.1, leg, 30));
        G.add(mesh(hoofG, hoof, Z([1.23, 0.07, 0.4])), mesh(hoofG, hoof, Z([-1.5, 0.07, 0.4])));
        const ear = mesh(SPH, dark, Z([2.35, 2.6, 0.4]), [0.08, 0.1, 0.22]); ear.rotation.x = s * 0.35; G.add(ear);
        G.add(limb([[2.3, 2.7, 0.18], [2.3, 2.84, 0.3], [2.38, 2.92, 0.36]].map(Z), 0.05, 0.02, solid('#e8dcc0', { roughness: 0.4 }), 8));
        G.add(eye(Z([2.6, 2.42, surfZ(secs, 2.6, 2.42) - 0.03]), 0.07, Z([0.3, 0.1, 1]), '#1a120c', [0.7, 0.7]));
        G.add(mesh(SPH, dark, Z([3.05, 1.9, 0.08]), 0.03));
        [-1.15, -0.85].forEach((x) => G.add(limb([[x, 1.0, 0.14 * s], [x, 0.8, 0.14 * s]], 0.045, 0.03, pinkM, 6)));
      });
      G.add(mesh(SPH, pinkM, [-1.0, 1.18, 0], [0.38, 0.25, 0.32])); // udder
      G.add(mesh(SPH, solid('#d8a8a0', { roughness: 0.4, clearcoat: 0.8 }), [2.98, 1.86, 0], [0.1, 0.13, 0.2])); // muzzle
      G.add(limb([[-1.98, 2.45, 0], [-2.1, 1.9, 0.03], [-2.15, 1.2, 0.05]], 0.06, 0.03, leg, 20));
      G.add(mesh(SPH, solid('#2a2626', { roughness: 0.9 }), [-2.16, 1.05, 0.05], [0.08, 0.2, 0.08])); // the tuft
    },
    worm(G) {
      const secs = [];
      for (let x = -3.0; x <= 3.001; x += 0.04) {
        let r = 0.27;
        if (x < -2.5) r *= Math.sqrt(Math.max(0.02, (x + 3.02) / 0.52));
        if (x > 2.55) r *= Math.sqrt(Math.max(0.01, (3.02 - x) / 0.47));
        r *= 1 + 0.022 * Math.cos((x / 0.12) * Math.PI * 2);
        r += 0.07 * smooth(0.95, 1.1, x) * smooth(1.65, 1.5, x);
        secs.push([x, 0.3 + 0.03 * Math.sin(x * 1.3), r * 0.94, r]);
      }
      const n = noise2(2);
      const map = paintSkin(2048, 128, (u, v, back) => {
        const x = -3 + u * 6, cl = smooth(0.95, 1.1, x) * smooth(1.65, 1.5, x);
        let c = mixC([214, 150, 146], [150, 82, 96], smooth(0.35, 0.8, back));
        if (back > 0.9) c = mixC(c, [120, 50, 70], 0.4);
        c = mixC(c, [210, 128, 108], cl);
        const ring = Math.abs(((x / 0.12) % 1 + 1) % 1 - 0.5);
        if (ring > 0.44) c = mixC(c, [100, 50, 58], 0.45 * (1 - cl));
        return c.map((q) => q * (0.9 + 0.2 * n(u * 200, v * 10)));
      });
      const skin = skinMat({ map, roughness: 0.35 }, 1);
      G.add(new THREE.Mesh(loft(THREE, secs, { seg: 600, around: 28, belly: 0.25 }), skin));
    },
  };

  /* ---------- the organs, shaped a little better than plain eggs ---------- */
  const heartGeo = (() => { const pts = []; for (let k = 0; k <= 24; k++) { const t = k / 24, r = Math.pow(Math.sin(Math.PI * t), 0.75) * (0.55 + 0.45 * t); pts.push(new THREE.Vector2(Math.max(r, 0.001), -1 + 2 * t)); } return new THREE.LatheGeometry(pts, 32); })();
  function organ(p, mat, A) {
    const g = new THREE.Group();
    const blobs = p.blobs || [];
    if (/heart/.test(p.id) && A !== 'worm') {
      blobs.forEach((b) => { const h = new THREE.Group(); h.position.copy(v3(b.c)); h.scale.copy(v3(b.s)); h.rotation.z = -0.45; h.add(new THREE.Mesh(heartGeo, mat)); h.add(mesh(SPH, mat, [-0.1, 0.72, 0.42], [0.42, 0.36, 0.4]), mesh(SPH, mat, [-0.1, 0.72, -0.42], [0.42, 0.36, 0.4])); g.add(h); });
    } else if (p.id === 'gills') {
      const fil = new THREE.CylinderGeometry(0.004, 0.013, 1, 5);
      const [x0, dx, na, y0, y1, zi, zo] = p.arches || [1.5, -0.11, 4, 0.14, 0.77, 0.18, 0.28];
      [1, -1].forEach((s) => Array.from({ length: na }, (_, i) => i).forEach((i) => {
        const x = x0 + dx * i, arch = new THREE.CatmullRomCurve3([[x + 0.03, y0, zi * s], [x - 0.02, (y0 + y1) / 2, zo * s], [x + 0.03, y1, zi * s]].map(v3));
        g.add(new THREE.Mesh(new THREE.TubeGeometry(arch, 20, 0.018, 6, false), mat));
        for (let k = 0; k <= 16; k++) { const P = arch.getPoint(k / 16), d = new V(-0.17, 0, 0.03 * s).normalize(), m = new THREE.Mesh(fil, mat); m.scale.y = 0.15 + 0.05 * Math.sin((k / 16) * Math.PI); m.position.copy(P).addScaledVector(d, m.scale.y / 2); m.quaternion.setFromUnitVectors(new V(0, -1, 0), d); g.add(m); }
      }));
    } else if (p.id === 'liver') {
      blobs.forEach((b) => [1, -1].forEach((s) => { const m = mesh(SPH, mat, [b.c[0] - 0.05 * s, b.c[1], b.c[2] + b.s[2] * 0.42 * s], [b.s[0] * (s > 0 ? 1 : 0.85), b.s[1], b.s[2] * 0.62]); m.rotation.y = 0.25 * s; g.add(m); }));
    } else blobs.forEach((b) => g.add(mesh(SPH, mat, b.c, b.s)));
    if (p.tube) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.tube.map(v3)), Math.max(32, p.tube.length * 12), p.r, 14, false), mat));
    return g;
  }

  /* ---------- the Blender made outsides: their materials made see-through, with fine detail ---------- */
  const details = {};
  function detail(k) {
    const type = { rat: 'fur', cow: 'fur', horse: 'fur', dog: 'fur', cat: 'fur', rabbit: 'fur', goat: 'fur', sheep: 'warts', fish: 'scales', snake: 'scales', shark: 'fine', bird: 'feather', chicken: 'feather', frog: 'warts', worm: 'fine' }[k] || 'fine';
    if (details[type]) return details[type];
    const n = noise2(17), W = 256;
    const t = tex(W, W, (ctx, w, h) => {
      const img = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let g;
        if (type === 'fur') g = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 2 * 40 + 6 * n(x / 30, y / 6, 3)) * n(x / 8, y / 40, 2);
        else if (type === 'scales') { const r = 16, row = Math.floor(y / (r * 0.75)), cx = ((x + (row % 2) * r / 2) % r) - r / 2, cy = (y % (r * 0.75)) - r * 0.2; g = Math.max(0, 1 - Math.hypot(cx, cy) / (r * 0.62)); }
        else if (type === 'warts') g = Math.max(0, n(x / 9, y / 9, 2) - 0.45) * 3;
        else if (type === 'feather') g = 0.5 + 0.5 * Math.sin((x / w) * Math.PI * 2 * 24 + 3 * n(x / 20, y / 20, 2));
        else g = n(x / 6, y / 6, 3);
        const k4 = (y * w + x) * 4; img.data[k4] = img.data[k4 + 1] = img.data[k4 + 2] = Math.max(0, Math.min(255, g * 255)); img.data[k4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }, true);
    t.colorSpace = THREE.NoColorSpace;
    const size = { fur: 0.12, scales: 0.12, fine: 0.2, feather: 0.25, warts: 0.35 }[type]; // (texture width in model units)
    t.repeat.set(1 / size, 1 / size);
    return (details[type] = { t, scale: { fur: 0.6, scales: 1.2, fine: 0.5, feather: 0.6, warts: 1.5 }[type] });
  }
  function dress(k, scene3) {
    const D = detail(k), out = scene3.clone(true);
    out.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material, nm = (m.name || '').toLowerCase();
      const base = { vertexColors: !!o.geometry.attributes.color, roughness: m.roughness ?? 0.6, sheen: m.sheen || 0, sheenRoughness: 0.5, sheenColor: m.sheenColor ? m.sheenColor.clone() : new THREE.Color(0xffffff) };
      if (nm.startsWith('skin')) o.material = skinMat({ ...base, bumpMap: D.t, bumpScale: D.scale }, m.clearcoat || 0);
      else if (nm.startsWith('fin')) o.material = skinMat({ ...base, side: THREE.DoubleSide }, m.clearcoat || 0);
      else keep(m);
    });
    return out;
  }

  let shadow = null;
  const pv = (sys) => PULL[sys].map((q) => q * (ANIMALS[kind].pull || 1)); // (bigger animals pull further apart)
  // a soft shadow on the ground under the animal
  function ground(body) {
    const bb = new THREE.Box3().setFromObject(body), sz = bb.getSize(new V()), c = bb.getCenter(new V());
    if (shadow) shadow.parent?.remove(shadow);
    shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), keep(new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(c.x, bb.min.y - 0.01, c.z); shadow.scale.set(sz.x * 1.15, Math.max(sz.z, 1) * 1.5, 1); root.add(shadow);
    shadow.visible = pull < 0.5;
  }
  function build(k) {
    kind = k;
    if (root) { scene.remove(root); root.traverse((o) => { if (o.geometry && o.geometry !== SPH && o.geometry !== heartGeo) o.geometry.dispose(); }); }
    made.forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); }); made = []; skins = [];
    S.clearLabels();
    const A = ANIMALS[k];
    root = new THREE.Group(); scene.add(root);
    const body = new THREE.Group(); root.add(body);
    const mine = root;
    model(k).then((g) => { if (root !== mine) return; body.add(dress(k, g.scene)); ground(body); vis(); fit(true, pullTo > 0); })
      .catch(() => { if (root !== mine || !SHELL[k]) return; SHELL[k](body); ground(body); vis(); fit(true, pullTo > 0); }); // (drawn here if the model can't load)
    parts = A.parts.map((p) => {
      if (p.id === 'skin') { // (the worm's breathing skin is its own skin: a glow over it)
        const m = keep(new THREE.MeshPhysicalMaterial({ color: p.col, transparent: true, opacity: 0.12, depthWrite: false, roughness: 0.3, emissive: 0x000000 }));
        const g = new THREE.Group(); g.userData.id = p.id; g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.tube.map(v3)), 80, 0.29, 20, false), m));
        return finish(p, g, m);
      }
      const mat = keep(new THREE.MeshPhysicalMaterial({ color: p.col, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.28, bumpMap: bump, bumpScale: 1.2, emissive: 0x000000, transparent: !!p.see, opacity: p.see || 1, depthWrite: !p.see }));
      return finish(p, organ(p, mat, k), mat);
    });
    function finish(p, g, mat) {
      g.userData.id = p.id; root.add(g);
      const box = new THREE.Box3().setFromObject(g), mid = box.getCenter(new V());
      const anchor = new THREE.Object3D(); anchor.position.copy(mid); g.add(anchor); // (the name tag sits on the part's middle)
      const pick = () => onPick(p.id), open = () => g.visible;
      S.pickable(g, pick, open);
      S.label(anchor, p.name, { className: 'small', onTap: pick, show: () => open() && (!focusId || focusId === p.id) });
      return { p, g, mat };
    }
    root.userData.body = body;
    beat = parts.find((x) => /heart/.test(x.p.id));
    pull = 0; pullTo = 0; // (a new animal starts put together; pullApart() below pulls it again if asked)
    fit(!!kindBefore); // (a fly, so it also replaces a camera move still under way)
    kindBefore = k;
  }
  // frame everything that shows (the whole animal, or its systems pulled apart), from the front and a little above
  function fit(fly, pulledOut) {
    const box = new THREE.Box3();
    parts.forEach((x) => { if (x.g.visible) { const b = new THREE.Box3().setFromObject(x.g); if (pulledOut) b.translate(new V(...pv(x.p.sys)).sub(x.g.position)); box.union(b); } });
    if (!pulledOut) box.union(new THREE.Box3().setFromObject(root.userData.body));
    if (box.isEmpty()) return;
    const mid = box.getCenter(new V()), size = box.getSize(new V());
    const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * camera.aspect);
    const dist = Math.max((size.x * 0.55) / Math.tan(hf), (size.y * 0.62) / Math.tan(vf)) + size.z * 0.6;
    const dir = new V(0.3, 0.45, 1).normalize();
    if (fly) S.flyTo(mid, dist, { dir, dur: 0.9 });
    else { controls.target.copy(mid); camera.position.copy(mid).add(dir.multiplyScalar(dist)); controls.update(); }
    S.wake(1200);
  }
  let pull = 0, pullTo = 0, beatT = 0, sysOn = { dig: 1, air: 1, blood: 1, nerve: 1 };
  // (v400) a tapped name tag or organ, as in Cassie's drawings: the camera moves in on it, the rest fades,
  // and a card on the picture says what it does. Show all (or a tap on it again) puts everything back.
  let focusId = null;
  const card = document.createElement('div'); card.className = 'an3-card'; card.hidden = true; card.setAttribute('role', 'status');
  stage.appendChild(card);
  function fadeAll(id) {
    parts.forEach((x) => {
      const m = x.mat; if (!m.userData.o0) m.userData.o0 = { t: m.transparent, o: m.opacity, d: m.depthWrite };
      const o = m.userData.o0, f = !!id && x.p.id !== id;
      m.transparent = f || o.t; m.opacity = f ? 0.12 : o.o; m.depthWrite = f ? false : o.d; m.needsUpdate = true;
    });
  }
  function unfocus(back) {
    if (!focusId) return;
    focusId = null; card.hidden = true; fadeAll(null);
    parts.forEach((x) => x.mat.emissive.setHex(0x000000));
    if (back) fit(true, pullTo > 0);
    S.wake();
  }
  function focusOn(id) {
    const x = parts.find((q) => q.p.id === id); if (!x || !x.g.visible) return;
    focusId = id; fadeAll(id);
    parts.forEach((q) => q.mat.emissive.setHex(q.p.id === id ? 0x331a00 : 0x000000));
    const box = new THREE.Box3().setFromObject(x.g), mid = box.getCenter(new V()), sz = box.getSize(new V());
    S.flyTo(mid, Math.max(sz.x, sz.y, sz.z) * 2.4 + 1.6, { dur: 0.8 });
    card.replaceChildren();
    const h = document.createElement('strong'); h.textContent = x.p.name;
    const t = document.createElement('p'); t.textContent = x.p.fact || '';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-btn'; b.textContent = 'Show all';
    b.addEventListener('click', () => unfocus(true));
    card.append(h, t, b); card.hidden = false;
    S.wake(1400);
  }
  const vis = () => { parts.forEach((x) => { x.g.visible = !!sysOn[x.p.sys] && (see || pullTo > 0); }); S.wake(); };
  S.onFrame((dt) => {
    if (!root) return;
    if (pull !== pullTo) { pull = calm() ? pullTo : pull + Math.sign(pullTo - pull) * Math.min(Math.abs(pullTo - pull), dt * 1.6); parts.forEach((x) => { const o = pv(x.p.sys); x.g.position.set(o[0] * pull, o[1] * pull, o[2] * pull); }); root.userData.body.visible = pull < 0.5; if (shadow) shadow.visible = pull < 0.5; }
    if (beat && beat.g.visible && !calm()) { beatT += dt; const k = 1 + 0.08 * Math.max(0, Math.sin(beatT * 7)); beat.g.children.forEach((m) => { if (!m.userData.s0) m.userData.s0 = m.scale.clone(); m.scale.copy(m.userData.s0).multiplyScalar(k); }); }
  });
  return {
    show(k) { if (k !== kind) { unfocus(false); build(k); } },
    systems(on) { sysOn = { ...on }; vis(); if (focusId && !sysOn[(parts.find((x) => x.p.id === focusId) || { p: {} }).p.sys]) unfocus(true); },
    pullApart(v) { if (pullTo === (v ? 1 : 0)) return; unfocus(false); pullTo = v ? 1 : 0; vis(); fit(true, !!v); S.wake(2500); },
    skin(v) { see = !!v; skins.forEach(setSee); vis(); if (!see && pullTo === 0) unfocus(true); },
    pick(id) { if (!id || id === focusId) unfocus(true); else focusOn(id); },
    destroy: () => S.destroy(),
  };
}
export { animal3d };
