import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Colores de marca (aproximados de los logos; sustituir por los del manual de marca)
export const C = {
  yellow: 0xF8D800, stinsa: 0x009890, transargi: 0xF07848, intraser: 0x1F6FD1,
  ink: 0x161616, graphite: 0x2a2b2d, steel: 0x8b8f94, white: 0xf4f4f1, tyre: 0x111111,
};

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.1, ...o });
const box = (w, h, d, m) => { const g = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); g.castShadow = true; g.receiveShadow = true; return g; };

// ---------- Contenedor 20' con textura corrugada + logo y puertas articuladas ----------
export const CONT = { L: 6.06, H: 2.59, W: 2.44 };

function corrugatedTexture(logoImg, side = true) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 440;
  const x = c.getContext('2d');
  x.fillStyle = '#f2f2ef'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < c.width; i += 16) {
    const g = x.createLinearGradient(i, 0, i + 16, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.00)'); g.addColorStop(0.5, 'rgba(0,0,0,0.07)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
    x.fillStyle = g; x.fillRect(i, 0, 16, c.height);
  }
  x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(0, 0, c.width, 10); x.fillRect(0, c.height - 10, c.width, 10);
  if (side && logoImg) {
    const h = 170, w = h * (logoImg.width / logoImg.height);
    x.drawImage(logoImg, (c.width - w) / 2, c.height / 2 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function makeContainer(logoImg) {
  const g = new THREE.Group();
  const { L, H, W } = CONT;
  const sideTex = corrugatedTexture(logoImg, true);
  const plainTex = corrugatedTexture(null, false);
  const mSide = new THREE.MeshStandardMaterial({ map: sideTex, roughness: 0.6, metalness: 0.15 });
  const mPlain = new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.6, metalness: 0.15 });
  const mInside = new THREE.MeshStandardMaterial({ color: 0x0b0b0b, roughness: 1, side: THREE.BackSide });
  // caja abierta por detrás (-X): 5 caras
  const shell = new THREE.Group();
  const t = 0.04;
  const top = box(L, t, W, mPlain); top.position.y = H / 2; shell.add(top);
  const bot = box(L, t, W, mPlain); bot.position.y = -H / 2; shell.add(bot);
  const s1 = box(L, H, t, mSide); s1.position.z = W / 2; shell.add(s1);
  const s2 = box(L, H, t, mSide); s2.position.z = -W / 2; s2.rotation.y = Math.PI; shell.add(s2);
  const front = box(t, H, W, mPlain); front.position.x = L / 2; shell.add(front);
  const inner = new THREE.Mesh(new THREE.BoxGeometry(L - 0.1, H - 0.1, W - 0.1), mInside); shell.add(inner);
  g.add(shell);
  // esquineros
  const mCorner = mat(0x9a9a96, { metalness: 0.4 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const k = box(0.18, 0.16, 0.18, mCorner); k.position.set(sx * (L / 2 - 0.09), sy * (H / 2 - 0.08), sz * (W / 2 - 0.09)); g.add(k);
  }
  // puertas traseras (bisagras en los laterales)
  const doorMat = new THREE.MeshStandardMaterial({ map: plainTex, roughness: 0.6, metalness: 0.15 });
  const doors = [];
  for (const sz of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(-L / 2, 0, sz * W / 2);
    const d = box(0.05, H - 0.06, W / 2 - 0.01, doorMat);
    d.position.z = -sz * (W / 4);
    // barras de cierre
    for (const bz of [0.25, 0.75]) {
      const bar = box(0.07, H - 0.3, 0.04, mat(0x6d6d6a, { metalness: 0.6 }));
      bar.position.set(-0.04, 0, -sz * (W / 2) * bz);
      d.add(bar);
    }
    pivot.add(d);
    pivot.userData.sign = sz;
    g.add(pivot);
    doors.push(pivot);
  }
  g.userData.doors = doors;
  g.userData.openDoors = (a) => { doors.forEach((p) => { p.rotation.y = p.userData.sign * a; }); };
  return g;
}

// ---------- Grúa pórtico (como la que operaba STINSA en 1983) ----------
export function makeGantry() {
  const g = new THREE.Group();
  const span = 22, height = 18, depth = 9;
  const mY = mat(C.yellow, { roughness: 0.45 });
  const mD = mat(C.graphite);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const leg = box(0.9, height, 0.9, mY); leg.position.set(sx * span / 2, height / 2, sz * depth / 2); g.add(leg);
    }
    const sill = box(1.2, 1, depth + 2, mD); sill.position.set(sx * span / 2, 0.5, 0); g.add(sill);
    const tie = box(0.6, 0.6, depth, mY); tie.position.set(sx * span / 2, height * 0.55, 0); g.add(tie);
    for (const sz of [-1, 1]) {
      const br = box(0.35, height * 0.62, 0.35, mY);
      br.position.set(sx * span / 2, height * 0.27, sz * depth / 4);
      br.rotation.x = sz * Math.atan((depth / 2) / (height * 0.55)) * 0.9; g.add(br);
    }
    for (const sz of [-1, 1]) for (const wx of [-0.4, 0.4]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.5, 20), mat(C.tyre));
      w.rotation.x = Math.PI / 2; w.position.set(sx * span / 2 + wx, 0.45, sz * (depth / 2 + 0.9)); g.add(w);
    }
  }
  for (const sz of [-1, 1]) {
    const beam = box(span + 4, 1.4, 1, mY); beam.position.set(0, height + 0.7, sz * depth / 2); g.add(beam);
  }
  const cab = box(2.2, 1.8, 2, mat(C.white)); cab.position.set(span / 2 + 0.6, height - 1.2, depth / 2 + 1.4); g.add(cab);
  const glass = box(0.05, 1.1, 1.7, mat(0x1b2a35, { metalness: 0.6, roughness: 0.15 })); glass.position.set(span / 2 - 0.52, height - 1.1, depth / 2 + 1.4); g.add(glass);

  // carro (trolley) + cable + spreader
  const trolley = new THREE.Group();
  const tb = box(3.2, 1.2, depth + 1, mD); trolley.add(tb);
  trolley.position.y = height + 0.2;
  g.add(trolley);
  const cableMat = mat(0x222222, { metalness: 0.6 });
  const cables = [];
  for (const cz of [-0.9, 0.9]) for (const cx of [-1.2, 1.2]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), cableMat);
    c.position.set(cx, 0, cz); trolley.add(c); cables.push(c);
  }
  const spreader = new THREE.Group();
  const sp = box(CONT.L, 0.35, 0.5, mY); spreader.add(sp);
  const sp2 = box(0.5, 0.35, CONT.W, mY); sp2.position.x = -CONT.L / 2 + 0.25; spreader.add(sp2);
  const sp3 = sp2.clone(); sp3.position.x = CONT.L / 2 - 0.25; spreader.add(sp3);
  const hook = box(1.2, 0.6, 1.2, mD); hook.position.y = 0.45; spreader.add(hook);
  trolley.add(spreader);

  g.userData = {
    span, height, trolley, spreader,
    setCable(len) { // longitud del cable en metros desde el carro
      spreader.position.y = -len;
      cables.forEach((c) => { c.scale.y = len; c.position.y = -len / 2; });
    },
  };
  g.userData.setCable(4);
  return g;
}

// ---------- Ruedas ----------
function wheel(r = 0.5, w = 0.4) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28), mat(C.tyre, { roughness: 0.9 }));
  tyre.rotation.x = Math.PI / 2; tyre.castShadow = true; g.add(tyre);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), mat(0xb9bcbf, { metalness: 0.7, roughness: 0.3 }));
  hub.rotation.x = Math.PI / 2; g.add(hub);
  for (let i = 0; i < 5; i++) { // tuercas para que se vea el giro
    const n = box(0.08, 0.08, w + 0.04, mat(0x333333)); const a = (i / 5) * Math.PI * 2;
    n.position.set(Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, 0); g.add(n);
  }
  g.userData.r = r;
  return g;
}

// ---------- Camión (tractora blanca tipo flota + portacontenedores) ----------
export function makeTruck() {
  const g = new THREE.Group();
  const wheels = [];
  const mW = mat(C.white, { roughness: 0.35 });
  const mDark = mat(C.graphite);
  // cabina (frontal hacia +X)
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.3, 2.9, 2.5, 4, 0.18), mW);
  cab.castShadow = true; cab.position.set(3.25, 2.55, 0); g.add(cab);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.7, 2.4, 3, 0.15), mW); roof.position.set(3.0, 4.2, 0); g.add(roof);
  const glass = box(0.05, 1.05, 2.2, mat(0x17232c, { metalness: 0.7, roughness: 0.12 })); glass.position.set(4.41, 3.2, 0); g.add(glass);
  const sideGlass = box(0.9, 0.8, 2.52, mat(0x17232c, { metalness: 0.7, roughness: 0.12 })); sideGlass.position.set(3.8, 3.25, 0); g.add(sideGlass);
  const grille = box(0.06, 1.0, 1.7, mDark); grille.position.set(4.42, 2.1, 0); g.add(grille);
  for (let i = 0; i < 4; i++) { const sl = box(0.07, 0.06, 1.6, mat(0x8d9196, { metalness: 0.8 })); sl.position.set(4.44, 1.75 + i * 0.22, 0); g.add(sl); }
  const bumper = box(0.4, 0.45, 2.5, mDark); bumper.position.set(4.25, 1.15, 0); g.add(bumper);
  for (const sz of [-1, 1]) {
    const l = box(0.06, 0.18, 0.45, mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.6 })); l.position.set(4.46, 1.42, sz * 0.95); g.add(l);
    const mirror = box(0.12, 0.6, 0.12, mDark); mirror.position.set(4.2, 3.2, sz * 1.45); g.add(mirror);
  }
  // franja de marca
  for (const sz of [-1, 1]) { const s = box(2.2, 0.12, 0.02, mat(C.yellow)); s.position.set(3.25, 1.6, sz * 1.26); g.add(s); }
  // chasis
  const chassis = box(12.2, 0.35, 1.1, mDark); chassis.position.set(-1.6, 1.05, 0); g.add(chassis);
  const deck = box(6.4, 0.25, 2.4, mat(0x3a3b3d)); deck.position.set(-3.6, 1.35, 0); g.add(deck);
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.3, 16), mat(0xb9bcbf, { metalness: 0.8, roughness: 0.25 }));
  tank.rotation.z = Math.PI / 2; tank.position.set(1.5, 0.9, 0.85); g.add(tank);
  for (const x of [3.6, 0.9, -0.4, -5.2, -6.4]) for (const sz of [-1, 1]) {
    const w = wheel(0.52, 0.42); w.position.set(x, 0.52, sz * 1.05); g.add(w); wheels.push(w);
  }
  g.userData = { wheels, deckY: 1.48, deckX: -3.6 };
  return g;
}

// ---------- Tren: locomotora + plataforma ----------
export function makeTrain() {
  const g = new THREE.Group();
  const wheels = [];
  const loco = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(16, 3.6, 2.9, 3, 0.25), mat(0x1f2326, { roughness: 0.4 }));
  body.position.y = 2.95; body.castShadow = true; loco.add(body);
  for (const sz of [-1, 1]) {
    const band = box(16.02, 0.45, 0.02, mat(C.stinsa)); band.position.set(0, 2.2, sz * 1.46); loco.add(band);
    const band2 = box(16.02, 0.1, 0.02, mat(C.yellow)); band2.position.set(0, 2.55, sz * 1.46); loco.add(band2);
  }
  const nose = box(0.06, 1.1, 2.3, mat(0x17232c, { metalness: 0.7, roughness: 0.12 })); nose.position.set(8.02, 3.6, 0); loco.add(nose);
  const nose2 = nose.clone(); nose2.position.x = -8.02; loco.add(nose2);
  for (const bx of [-5, 5]) { const bog = box(3.2, 0.6, 2.2, mat(C.graphite)); bog.position.set(bx, 0.9, 0); loco.add(bog);
    for (const wx of [-1, 1]) for (const sz of [-1, 1]) { const w = wheel(0.5, 0.18); w.position.set(bx + wx * 1, 0.5, sz * 0.75); loco.add(w); wheels.push(w); } }
  loco.position.x = 13.5;
  g.add(loco);
  // vagón plataforma (Sgns)
  const wagon = new THREE.Group();
  const deck = box(14, 0.35, 2.7, mat(0x5a4a3c)); deck.position.y = 1.4; wagon.add(deck);
  const beam = box(14, 0.5, 0.5, mat(C.graphite)); beam.position.y = 1.0; wagon.add(beam);
  for (const bx of [-5.2, 5.2]) { const bog = box(3, 0.5, 2.2, mat(C.graphite)); bog.position.set(bx, 0.85, 0); wagon.add(bog);
    for (const wx of [-0.9, 0.9]) for (const sz of [-1, 1]) { const w = wheel(0.46, 0.16); w.position.set(bx + wx, 0.46, sz * 0.75); wagon.add(w); wheels.push(w); } }
  // otro contenedor ya cargado en la parte delantera (color Stinsa)
  const other = box(CONT.L, CONT.H, CONT.W, mat(C.stinsa, { roughness: 0.6 })); other.position.set(3.3, 1.58 + CONT.H / 2, 0); wagon.add(other);
  g.add(wagon);
  g.userData = { wheels, deckY: 1.58, slotX: -3.3 };
  return g;
}

// ---------- Barco portacontenedores ----------
export function makeShip() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const L = 70, B = 11;
  shape.moveTo(-L / 2, 0); shape.lineTo(L / 2 - 8, 0); shape.quadraticCurveTo(L / 2 + 2, 0.5, L / 2 + 3, 7);
  shape.lineTo(-L / 2, 7); shape.lineTo(-L / 2, 0);
  const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: B, bevelEnabled: false }), mat(0x1c2733, { roughness: 0.5 }));
  hull.position.set(0, -3.2, -B / 2); hull.castShadow = true; hull.receiveShadow = true; g.add(hull);
  const water = box(L + 3.1, 1.3, B + 0.05, mat(0x8a2a22)); water.position.set(0.5, -2.6, 0); g.add(water);
  const bridge = new THREE.Mesh(new RoundedBoxGeometry(6, 8, 10, 2, 0.2), mat(C.white)); bridge.position.set(-L / 2 + 5, 7.8, 0); bridge.castShadow = true; g.add(bridge);
  const bw = box(6.05, 0.8, 10.05, mat(0x17232c, { metalness: 0.7, roughness: 0.15 })); bw.position.set(-L / 2 + 5, 10.6, 0); g.add(bw);
  const funnel = box(2, 3.4, 2.4, mat(C.yellow)); funnel.position.set(-L / 2 + 3.2, 13.2, 0); g.add(funnel);
  // pila de contenedores con los colores del grupo
  const cols = [C.yellow, C.stinsa, C.transargi, C.white, C.intraser, C.graphite];
  const geo = new THREE.BoxGeometry(CONT.L * 0.98, CONT.H * 0.98, CONT.W * 0.98);
  const mats = cols.map((c) => mat(c, { roughness: 0.65 }));
  let k = 0;
  for (let bx = -24; bx <= 12; bx += 6.3) {
    const tiers = 2 + ((bx * 7 + 3) % 3 + 3) % 3;
    for (let row = -1; row <= 1; row++) for (let tier = 0; tier < tiers; tier++) {
      const m = new THREE.Mesh(geo, mats[(k++ * 7 + tier * 3 + row) % mats.length]);
      m.position.set(bx, 3.8 + CONT.H / 2 + tier * CONT.H, row * CONT.W * 1.02); m.castShadow = true; g.add(m);
    }
  }
  g.userData = { slot: new THREE.Vector3(27, 3.8, 0) };
  return g;
}

// ---------- Escenario: carretera, vías, muelle y mar ----------
export function makeGround(extent) {
  const g = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(extent, 400), mat(0xe9e7e1, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.x = extent / 2 - 60; ground.receiveShadow = true; g.add(ground);
  return g;
}

export function makeRoad(x0, x1, z) {
  const g = new THREE.Group();
  const L = x1 - x0;
  const road = new THREE.Mesh(new THREE.PlaneGeometry(L, 9), mat(0x3b3c3e, { roughness: 0.95 }));
  road.rotation.x = -Math.PI / 2; road.position.set(x0 + L / 2, 0.01, z); road.receiveShadow = true; g.add(road);
  const dashGeo = new THREE.PlaneGeometry(3, 0.18); const dashMat = new THREE.MeshBasicMaterial({ color: 0xf2f2f2 });
  const n = Math.floor(L / 8);
  const inst = new THREE.InstancedMesh(dashGeo, dashMat, n); const m = new THREE.Matrix4(); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  for (let i = 0; i < n; i++) { m.compose(new THREE.Vector3(x0 + i * 8, 0.02, z), q, new THREE.Vector3(1, 1, 1)); inst.setMatrixAt(i, m); }
  g.add(inst);
  for (const sz of [-1, 1]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(L, 0.15), dashMat); e.rotation.x = -Math.PI / 2; e.position.set(x0 + L / 2, 0.02, z + sz * 4.2); g.add(e); }
  return g;
}

export function makeRails(x0, x1, z) {
  const g = new THREE.Group();
  const L = x1 - x0;
  const bal = new THREE.Mesh(new THREE.PlaneGeometry(L, 4.4), mat(0xb7b1a6, { roughness: 1 }));
  bal.rotation.x = -Math.PI / 2; bal.position.set(x0 + L / 2, 0.015, z); bal.receiveShadow = true; g.add(bal);
  const n = Math.floor(L / 0.9);
  const sl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.14, 2.7), mat(0x6b5a48), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) { m.makeTranslation(x0 + i * 0.9, 0.07, z); sl.setMatrixAt(i, m); }
  sl.receiveShadow = true; g.add(sl);
  for (const sz of [-1, 1]) { const r = box(L, 0.16, 0.08, mat(0x9ea3a8, { metalness: 0.8, roughness: 0.3 })); r.position.set(x0 + L / 2, 0.2, z + sz * 0.75); g.add(r); }
  return g;
}

export function makeQuay(x0, x1, zEdge) {
  const g = new THREE.Group();
  const L = x1 - x0;
  const quay = box(L, 1.2, 200, mat(0xcfcac0, { roughness: 1 })); quay.position.set(x0 + L / 2, -0.6, zEdge + 100); quay.castShadow = false; g.add(quay);
  const edge = box(L, 0.3, 0.6, mat(C.yellow)); edge.position.set(x0 + L / 2, 0.15, zEdge + 0.3); g.add(edge);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(L + 600, 300), new THREE.MeshStandardMaterial({ color: 0x2b5876, roughness: 0.25, metalness: 0.2 }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(x0 + L / 2 + 200, -1.4, zEdge - 150); sea.receiveShadow = true; g.add(sea);
  g.userData.sea = sea;
  return g;
}

// pila decorativa de contenedores (terminal)
export function makeStack(x, z, nx, ny, seed = 1) {
  const g = new THREE.Group();
  const cols = [C.yellow, C.stinsa, C.transargi, C.white, C.intraser, 0x8c8f93];
  const geo = new THREE.BoxGeometry(CONT.L * 0.98, CONT.H * 0.98, CONT.W * 0.98);
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const h = 1 + ((i * 3 + j * 5 + seed) % 3);
    for (let k = 0; k < h; k++) {
      const m = new THREE.Mesh(geo, mat(cols[(i + j * 2 + k + seed) % cols.length], { roughness: 0.7 }));
      m.position.set(x + i * (CONT.L + 0.4), CONT.H / 2 + k * CONT.H, z - j * (CONT.W + 0.3)); m.castShadow = true; m.receiveShadow = true; g.add(m);
    }
  }
  return g;
}

// nave logística simple
export function makeWarehouse(x, z, w = 60, d = 30, h = 11) {
  const g = new THREE.Group();
  const body = box(w, h, d, mat(0xd8d6d0, { roughness: 0.9 })); body.position.set(x, h / 2, z); g.add(body);
  const roofG = new THREE.Mesh(new THREE.CylinderGeometry(d * 0.62, d * 0.62, w, 3, 1), mat(0xc2c0ba, { roughness: 0.8 }));
  roofG.rotation.z = Math.PI / 2; roofG.rotation.x = Math.PI / 6; roofG.scale.set(1, 1, 0.22); roofG.position.set(x, h, z); g.add(roofG);
  for (let i = 0; i < 6; i++) { const door = box(3.2, 4, 0.1, mat(0x5d6064)); door.position.set(x - w / 2 + 6 + i * 9, 2.2, z + d / 2 + 0.05); g.add(door); }
  const band = box(w + 0.1, 0.8, d + 0.1, mat(C.yellow)); band.position.set(x, h - 1.2, z); g.add(band);
  return g;
}
