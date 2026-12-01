import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Colores de marca (aproximados de los logos; sustituir por los del manual de marca)
export const C = {
  yellow: 0xF8D800, stinsa: 0x009890, transargi: 0xF07848, intraser: 0x1F6FD1,
  ink: 0x161616, graphite: 0x2a2b2d, steel: 0x8b8f94, white: 0xf4f4f1, tyre: 0x111111,
};

const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.15, envMapIntensity: 1, ...o });
// Todas las piezas con canto biselado: los cubos perfectos son lo que más delata un render sintético
const geoCache = new Map();
function bevelBox(w, h, d) {
  const r = Math.min(0.07, Math.min(w, h, d) * 0.22);
  const key = [w, h, d].map((v) => v.toFixed(3)).join('x');
  if (!geoCache.has(key)) geoCache.set(key, r < 0.012 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, r));
  return geoCache.get(key);
}
const box = (w, h, d, m) => { const g = new THREE.Mesh(bevelBox(w, h, d), m); g.castShadow = Math.max(w, h, d) > 0.6; g.receiveShadow = true; return g; };

// ruido para texturas sutiles (suelo, asfalto, pintura)
function noiseCanvas(size, base, amp, grain = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
  const img = x.createImageData(size, size); let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < size * size; i++) {
    const n = (rnd() - 0.5) * amp + (rnd() < 0.02 * grain ? -amp : 0);
    img.data[i * 4] = base[0] + n; img.data[i * 4 + 1] = base[1] + n; img.data[i * 4 + 2] = base[2] + n; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c;
}
function canvasTex(c, rx, ry, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------- Contenedor 20' con textura corrugada + logo y puertas articuladas ----------
export const CONT = { L: 6.06, H: 2.59, W: 2.44 };

function corrugatedTexture(logoImg, side = true) {
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 880;
  const x = c.getContext('2d');
  x.fillStyle = '#f1f1ee'; x.fillRect(0, 0, c.width, c.height);
  // 1) logo pintado directamente sobre la chapa
  if (side && logoImg) {
    const k = Math.min(1760 / logoImg.width, 740 / logoImg.height);
    const w = logoImg.width * k, h = logoImg.height * k;
    x.drawImage(logoImg, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }
  // 2) el corrugado por encima: el logo sigue las ondas de la chapa como pintura real
  for (let i = 0; i < c.width; i += 32) {
    const g = x.createLinearGradient(i, 0, i + 32, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.075)'); g.addColorStop(0.45, 'rgba(255,255,255,0.10)'); g.addColorStop(0.55, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(0,0,0,0.085)');
    x.fillStyle = g; x.fillRect(i, 0, 32, c.height);
  }
  // 3) desgaste sutil y carriles superior e inferior
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,80,70,${rnd() * 0.035})`; x.fillRect(rnd() * c.width, rnd() * c.height, 2 + rnd() * 6, 1 + rnd() * 3); }
  x.fillStyle = 'rgba(0,0,0,0.14)'; x.fillRect(0, 0, c.width, 18); x.fillRect(0, c.height - 18, c.width, 18);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function corrugationBump() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 8; const x = c.getContext('2d');
  for (let i = 0; i < 1024; i++) { const v = 128 + 110 * Math.sin((i / 16) * Math.PI * 2); x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, 0, 1, 8); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function makeContainer(logoImg, decal) {
  const g = new THREE.Group();
  const { L, H, W } = CONT;
  const sideTex = corrugatedTexture(decal || logoImg, true);
  const plainTex = corrugatedTexture(null, false);
  const bump = corrugationBump();
  const mSide = new THREE.MeshStandardMaterial({ map: sideTex, bumpMap: bump, bumpScale: 1.3, roughness: 0.55, metalness: 0.25 });
  const mPlain = new THREE.MeshStandardMaterial({ map: plainTex, bumpMap: bump, bumpScale: 2.2, roughness: 0.55, metalness: 0.25 });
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
  const mY = mat(C.yellow, { roughness: 0.38, metalness: 0.25 });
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

  // carro (trolley): rueda SOBRE las vigas, sin interpenetrarlas
  const BEAM_TOP = height + 1.4;
  const trolley = new THREE.Group();
  trolley.position.y = BEAM_TOP;
  const frame = box(3.6, 0.32, depth + 1.6, mD); frame.position.y = 0.36; trolley.add(frame);
  for (const sz of [-1, 1]) {
    const side = box(3.6, 0.5, 0.28, mY); side.position.set(0, 0.52, sz * (depth / 2 + 0.66)); trolley.add(side);
    for (const wx of [-1.25, 1.25]) {
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.3, 16), mat(0x3a3b3d, { metalness: 0.6 }));
      tw.rotation.x = Math.PI / 2; tw.position.set(wx, 0.26, sz * depth / 2); trolley.add(tw);
    }
  }
  const house = new THREE.Mesh(new RoundedBoxGeometry(2.6, 1.3, 3.2, 2, 0.12), mD); house.position.y = 1.2; house.castShadow = true; trolley.add(house);
  const stripe = box(2.62, 0.14, 3.22, mY); stripe.position.y = 1.0; trolley.add(stripe);
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 2.2, 18), mat(0x8b8f94, { metalness: 0.7, roughness: 0.3 }));
  drum.rotation.x = Math.PI / 2; drum.position.set(0, 0.55, 0); trolley.add(drum);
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
    span, height, trolley, spreader, trolleyY: BEAM_TOP,
    setCable(len) { // longitud del cable en metros desde el carro
      spreader.position.y = -len;
      cables.forEach((c) => { c.scale.y = len; c.position.y = -len / 2; });
    },
  };
  g.userData.setCable(4);
  return g;
}

// ---------- Ruedas ----------
const TYRE = new THREE.MeshStandardMaterial({ color: C.tyre, roughness: 0.9 });
const HUB = new THREE.MeshStandardMaterial({ color: 0xb9bcbf, metalness: 0.7, roughness: 0.3 });
const NUT = new THREE.MeshStandardMaterial({ color: 0x333333, roughness: 0.5 });
function wheel(r = 0.5, w = 0.4) {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), TYRE);
  tyre.rotation.x = Math.PI / 2; tyre.castShadow = true; g.add(tyre);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 10), HUB);
  hub.rotation.x = Math.PI / 2; g.add(hub);
  // marca radial en la llanta para que se vea el giro (una sola pieza)
  const spoke = box(r * 0.9, 0.09, w + 0.04, NUT); g.add(spoke);
  g.userData.r = r;
  return g;
}

// ---------- Camión (tractora blanca de techo alto + portacontenedores) ----------
// rearLogo: imagen del logo del grupo para la trasera del deflector (zona visible por encima del contenedor)
function rearPanelTexture(logoImg) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1536; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#f6f6f3'); g.addColorStop(1, '#e9e9e5');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  // costuras de panel
  x.fillStyle = 'rgba(0,0,0,.08)'; [520, 1010].forEach((y) => x.fillRect(0, y, c.width, 4));
  if (logoImg) {
    const k = Math.min(860 / logoImg.width, 300 / logoImg.height); const w = logoImg.width * k, h = logoImg.height * k;
    x.drawImage(logoImg, (c.width - w) / 2, 120, w, h);
  }
  // franja amarilla inferior del deflector
  x.fillStyle = '#F8D800'; x.fillRect(0, 470, c.width, 22);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function makeTruck(rearLogo) {
  const g = new THREE.Group();
  const wheels = [];
  const mW = mat(C.white, { roughness: 0.22, metalness: 0.2 });
  const mDark = mat(C.graphite);
  const mBlack = mat(0x161718, { roughness: 0.7 });
  const chrome = mat(0xd6d9dc, { metalness: 0.95, roughness: 0.15 });
  const glassM = mat(0x17232c, { metalness: 0.7, roughness: 0.08 });
  const CX = 3.25; // centro de la cabina en X (frontal hacia +X)

  // cabina
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.3, 2.55, 2.5, 4, 0.16), mW);
  cab.castShadow = true; cab.position.set(CX, 2.38, 0); g.add(cab);
  // techo alto + deflector aerodinámico (asoma por encima del contenedor)
  const roof = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.35, 2.46, 4, 0.22), mW); roof.castShadow = true; roof.position.set(CX - 0.05, 4.28, 0); g.add(roof);
  const nose = new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.9, 2.3, 3, 0.3), mW); nose.position.set(CX + 0.75, 4.05, 0); nose.rotation.z = -0.5; g.add(nose);
  // parabrisas, ventanillas, visera y barra de luces
  const ws = box(0.05, 1.05, 2.2, glassM); ws.position.set(CX + 1.16, 3.0, 0); ws.rotation.z = 0.06; g.add(ws);
  for (const sz of [-1, 1]) { const sw = box(0.95, 0.85, 0.04, glassM); sw.position.set(CX + 0.55, 3.05, sz * 1.255); g.add(sw); }
  const visor = box(0.35, 0.1, 2.3, mDark); visor.position.set(CX + 1.25, 3.62, 0); g.add(visor);
  const lightBar = box(0.12, 0.12, 1.6, mDark); lightBar.position.set(CX + 1.05, 4.78, 0); g.add(lightBar);
  const amberM = new THREE.MeshStandardMaterial({ color: 0xffb020, emissive: 0xff9a00, emissiveIntensity: 0.5 });
  for (let i = -2; i <= 2; i++) { const l = box(0.06, 0.08, 0.16, amberM); l.position.set(CX + 1.12, 4.78, i * 0.32); g.add(l); }
  // calandra cromada, paragolpes, faros
  const grille = box(0.06, 1.0, 1.7, mBlack); grille.position.set(CX + 1.17, 2.0, 0); g.add(grille);
  for (let i = 0; i < 5; i++) { const sl = box(0.07, 0.05, 1.62, chrome); sl.position.set(CX + 1.19, 1.62 + i * 0.19, 0); g.add(sl); }
  const bumper = box(0.42, 0.5, 2.52, mDark); bumper.position.set(CX + 1.02, 1.08, 0); g.add(bumper);
  const headM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e0, emissiveIntensity: 0.9, roughness: 0.1 });
  for (const sz of [-1, 1]) {
    const hl = box(0.06, 0.2, 0.5, headM); hl.position.set(CX + 1.24, 1.42, sz * 0.92); g.add(hl);
    // retrovisores con brazo
    const arm = box(0.5, 0.06, 0.06, mDark); arm.position.set(CX + 1.05, 3.35, sz * 1.42); g.add(arm);
    const mirror = box(0.12, 0.62, 0.2, mDark); mirror.position.set(CX + 1.3, 3.15, sz * 1.62); g.add(mirror);
    // franja de marca y escalones
    const stripe = box(2.2, 0.1, 0.02, mat(C.yellow)); stripe.position.set(CX, 1.32, sz * 1.262); g.add(stripe);
    for (const sy of [0.75, 1.15]) { const st = box(0.55, 0.06, 0.3, chrome); st.position.set(CX + 0.55, sy, sz * 1.18); g.add(st); }
  }
  // trasera de la cabina con el logo del grupo (mira hacia el contenedor; la parte alta asoma por encima)
  if (rearLogo) {
    const rt = rearPanelTexture(rearLogo);
    const rm = new THREE.MeshStandardMaterial({ map: rt, emissiveMap: rt, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.3, metalness: 0.1 });
    const rp = new THREE.Mesh(new THREE.PlaneGeometry(2.32, 3.48), rm);
    rp.position.set(CX - 1.16, 3.2, 0); rp.rotation.y = -Math.PI / 2; g.add(rp);
  }
  // escape cromado detrás de la cabina
  const exh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 14), chrome); exh.position.set(CX - 1.28, 3.0, -1.12); g.add(exh);
  const exhCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.25, 14), mBlack); exhCap.position.set(CX - 1.28, 4.72, -1.12); g.add(exhCap);

  // chasis, quinta rueda, depósito y faldones
  const chassis = box(12.2, 0.35, 1.1, mDark); chassis.position.set(-1.6, 1.05, 0); g.add(chassis);
  const fifth = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), mBlack); fifth.position.set(0.9, 1.3, 0); g.add(fifth);
  const deck = box(6.4, 0.25, 2.4, mat(0x3a3b3d)); deck.position.set(-3.6, 1.35, 0); g.add(deck);
  for (const sz of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.4, 20), chrome);
    tank.rotation.z = Math.PI / 2; tank.position.set(1.7, 0.9, sz * 0.88); g.add(tank);
    const skirt = box(1.3, 0.5, 0.05, mDark); skirt.position.set(2.0, 0.78, sz * 1.2); g.add(skirt);
    // guardabarros sobre las ruedas traseras de la tractora
    const fender = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.5, 20, 1, true, Math.PI / 2, Math.PI), mBlack);
    fender.rotation.x = Math.PI / 2; fender.position.set(0.25, 0.55, sz * 1.05); g.add(fender);
    // pilotos traseros del remolque
    const tl = box(0.05, 0.14, 0.3, new THREE.MeshStandardMaterial({ color: 0xd0201a, emissive: 0x900000, emissiveIntensity: 0.6 }));
    tl.position.set(-6.82, 1.15, sz * 1.0); g.add(tl);
  }
  for (const x of [CX + 0.35, 0.9, -0.4, -5.2, -6.4]) for (const sz of [-1, 1]) {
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
  const gt = concreteTexture(); gt.repeat.set(extent / 8, 400 / 8);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(extent, 400), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.92 }));
  ground.rotation.x = -Math.PI / 2; ground.position.x = extent / 2 - 60; ground.receiveShadow = true; g.add(ground);
  return g;
}

export function makeRoad(x0, x1, z) {
  const g = new THREE.Group();
  const L = x1 - x0;
  const at = canvasTex(noiseCanvas(256, [54, 55, 57], 22, 3), L / 6, 9 / 6);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(L, 9), new THREE.MeshStandardMaterial({ map: at, roughness: 0.9 }));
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
  const bt = canvasTex(noiseCanvas(128, [170, 163, 152], 60, 6), L / 3, 4.4 / 3);
  const bal = new THREE.Mesh(new THREE.PlaneGeometry(L, 4.4), new THREE.MeshStandardMaterial({ map: bt, roughness: 1 }));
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

// ---------- Primera oficina de Vila-real (muelle de mercancías junto a la estación) ----------
// Modelada a partir de la vista de Street View de 2011: nave alargada con tejado de teja árabe,
// alero sobre pilares de madera y cuerpo de piedra de dos alturas en el extremo.
function tileTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#b4623e'; x.fillRect(0, 0, 512, 256);
  for (let r = 0; r < 16; r++) {
    for (let k = 0; k < 32; k++) {
      const off = (r % 2) * 8, px = k * 16 + off, py = r * 16;
      const g = x.createLinearGradient(px, 0, px + 16, 0);
      const tone = 0.9 + ((k * 7 + r * 3) % 5) * 0.03;
      g.addColorStop(0, `rgba(0,0,0,${0.22})`); g.addColorStop(0.5, `rgba(255,220,190,${0.12 * tone})`); g.addColorStop(1, 'rgba(0,0,0,0.25)');
      x.fillStyle = g; x.fillRect(px, py, 16, 16);
    }
    x.fillStyle = 'rgba(40,15,5,.35)'; x.fillRect(0, r * 16 + 14, 512, 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function stoneTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#cbbb9c'; x.fillRect(0, 0, 256, 256);
  let seed = 7; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let y = 0; y < 256; y += 22) for (let px = -(y % 44 ? 18 : 0); px < 256; px += 36 + rnd() * 10) {
    const l = 150 + rnd() * 60; x.fillStyle = `rgb(${l + 30},${l + 18},${l - 8})`; x.fillRect(px + 1, y + 1, 34, 20);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function makeVilarealOffice() {
  // Fiel a las fotos originales: nave de mercancías con tejado de teja y gran alero, hastial de tablones
  // de madera con el cartel de STINSA, anexo de piedra con puerta acristalada y, al lado, el edificio ocre de la estación.
  const g = new THREE.Group();
  const L = 38, D = 10, WALL = 4.6;
  const plaster = mat(0xd9cfbd, { roughness: 0.95 });
  const wood = mat(0x5a3d29, { roughness: 0.85 });
  const winM = mat(0x2c343b, { roughness: 0.25, metalness: 0.4 });
  const tiles = tileTexture();
  const plank = woodPlankTexture();

  // andén y nave
  const dock = box(L + 2, 0.8, D + 5, mat(0xa9a59c, { roughness: 1 })); dock.position.set(0, 0.4, 0.8); g.add(dock);
  const back = box(L, WALL, 0.35, plaster); back.position.set(0, 0.8 + WALL / 2, -D / 2); g.add(back);
  const pt = plank.clone(); pt.needsUpdate = true; pt.repeat.set(L / 6, 1);
  const front = box(L - 0.4, WALL, 0.3, new THREE.MeshStandardMaterial({ map: pt, roughness: 0.85 })); front.position.set(0, 0.8 + WALL / 2, D / 2 - 0.4); g.add(front);
  // huecos/ventanas a lo largo del frente (como en la foto)
  for (let x = -L / 2 + 3; x <= L / 2 - 3; x += 3.6) { const w = box(1.3, 2.2, 0.1, winM); w.position.set(x, 0.8 + 2.2, D / 2 - 0.22); g.add(w); }
  // pilares de madera y alero profundo
  const eaveZ = D / 2 + 2.8;
  for (let x = -L / 2 + 1; x <= L / 2 - 1; x += 4.2) {
    const p = box(0.3, WALL + 0.5, 0.3, wood); p.position.set(x, 0.8 + (WALL + 0.5) / 2, eaveZ - 0.3); g.add(p);
    const br = box(0.18, 1.8, 0.18, wood); br.position.set(x, 0.8 + WALL - 0.4, eaveZ - 1.2); br.rotation.x = 0.75; g.add(br);
  }
  // tejado a dos aguas de teja con alero grande
  const rise = 3.4, half = D / 2 + 3.2;
  const slope = Math.atan2(rise, half), roofLen = Math.hypot(half, rise) + 0.2;
  const ridgeY = 0.8 + WALL + rise;
  for (const sz of [-1, 1]) {
    const tex = tiles.clone(); tex.needsUpdate = true; tex.repeat.set(L / 4, roofLen / 2);
    const r = new THREE.Mesh(new THREE.BoxGeometry(L + 2.4, 0.22, roofLen), new THREE.MeshStandardMaterial({ map: tex, color: 0xb9988a, roughness: 0.9 }));
    r.position.set(0, ridgeY - Math.sin(slope) * roofLen / 2, sz * Math.cos(slope) * roofLen / 2); r.rotation.x = sz * slope; g.add(r);
    const soffit = box(L + 2.2, 0.06, roofLen * 0.96, wood); soffit.position.copy(r.position); soffit.position.y -= 0.17; soffit.rotation.x = sz * slope; g.add(soffit);
  }
  const ridge = box(L + 2.5, 0.28, 0.4, mat(0x7d5040)); ridge.position.set(0, ridgeY + 0.05, 0); g.add(ridge);
  // hastiales de tablones de madera oscura (los dos extremos)
  const gable = new THREE.Shape(); gable.moveTo(-D / 2, 0); gable.lineTo(D / 2, 0); gable.lineTo(D / 2, WALL); gable.lineTo(0, WALL + rise); gable.lineTo(-D / 2, WALL); gable.lineTo(-D / 2, 0);
  const gt = plank.clone(); gt.needsUpdate = true; gt.repeat.set(0.12, 0.12);
  const gableM = new THREE.MeshStandardMaterial({ map: gt, roughness: 0.85 });
  for (const sx of [-1, 1]) {
    const gm = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }), gableM);
    gm.rotation.y = Math.PI / 2; gm.position.set(sx * L / 2 - 0.15, 0.8, 0); gm.castShadow = true; g.add(gm);
  }
  // cartel original: "Servicios de Tráficos Intermodales, S.A. · STINSA"
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.7), new THREE.MeshStandardMaterial({ map: stinsaSignTexture(), roughness: 0.5 }));
  sign.position.set(-L / 2 - 0.35, 0.8 + WALL + 0.9, 1.6); sign.rotation.y = -Math.PI / 2; g.add(sign);

  // anexo de piedra en el hastial, con puerta acristalada blanca, escalones y franja roja
  const st = stoneTexture(); st.repeat.set(2.2, 1.2);
  const stoneM = new THREE.MeshStandardMaterial({ map: st, roughness: 0.95 });
  const AW = 3.4, AD = 7, AH = 3.6;
  const annex = box(AW, AH, AD, stoneM); annex.position.set(-L / 2 - AW / 2, 0.8 + AH / 2, 0.8); g.add(annex);
  const aroof = box(AW + 0.3, 0.25, AD + 0.3, mat(0x9a9a96)); aroof.position.set(-L / 2 - AW / 2, 0.8 + AH + 0.12, 0.8); g.add(aroof);
  const band = box(0.12, 0.28, 3.2, mat(0x9b2a22)); band.position.set(-L / 2 - AW - 0.06, 0.8 + AH - 0.5, 0.2); g.add(band);
  const doorF = box(0.08, 2.5, 1.9, mat(0xf4f4f1, { roughness: 0.4 })); doorF.position.set(-L / 2 - AW - 0.04, 0.8 + 1.3, 0.2); g.add(doorF);
  for (const dz of [-0.45, 0.45]) { const gl = box(0.09, 2.2, 0.78, winM); gl.position.set(-L / 2 - AW - 0.05, 0.8 + 1.3, 0.2 + dz); g.add(gl); }
  for (let i = 0; i < 3; i++) { const step = box(0.5, 0.25, 2.6, mat(0xb8b2a6)); step.position.set(-L / 2 - AW - 0.3 - i * 0.45, 0.8 - 0.12 - i * 0.25, 0.2); g.add(step); }
  const green = box(0.08, 1.0, 0.8, mat(0x1f6a46)); green.position.set(-L / 2 - AW - 0.06, 0.8 + 2.3, 2.6); g.add(green);

  // edificio antiguo de la estación: dos alturas, ocre, tejado plano con cornisa y vanos en arco
  const ow = ochreWallTexture(); ow.repeat.set(3, 2);
  const ochreM = new THREE.MeshStandardMaterial({ map: ow, roughness: 0.95 });
  const SW = 14, SH = 8.6, SD = 11;
  const sx0 = -L / 2 - AW - SW / 2 - 2.5, sz0 = -11;
  const station = box(SW, SH, SD, ochreM); station.position.set(sx0, SH / 2, sz0); g.add(station);
  const cornice = box(SW + 0.6, 0.5, SD + 0.6, mat(0xcbb08f)); cornice.position.set(sx0, SH + 0.05, sz0); g.add(cornice);
  const parapet = box(SW + 0.2, 0.7, SD + 0.2, ochreM); parapet.position.set(sx0, SH + 0.6, sz0); g.add(parapet);
  const arch = new THREE.Shape(); arch.moveTo(-0.7, 0); arch.lineTo(0.7, 0); arch.lineTo(0.7, 1.6); arch.absarc(0, 1.6, 0.7, 0, Math.PI, false); arch.lineTo(-0.7, 0);
  const archGeo = new THREE.ShapeGeometry(arch);
  const archM = new THREE.MeshStandardMaterial({ color: 0x3a3532, roughness: 0.6, side: THREE.DoubleSide });
  for (const fy of [1.0, 5.0]) for (let i = 0; i < 4; i++) {
    const a = new THREE.Mesh(archGeo, archM); a.position.set(sx0 - SW / 2 + 2 + i * 3.3, fy, sz0 + SD / 2 + 0.02); g.add(a);
  }
  const balcony = box(4.2, 0.18, 0.9, mat(0xcbb08f)); balcony.position.set(sx0 + 2, 4.7, sz0 + SD / 2 + 0.45); g.add(balcony);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

// ---------- Ambiente realista: cielo, montañas, vegetación mediterránea y farolas ----------
export function makeSky() {
  const geo = new THREE.SphereGeometry(800, 32, 16);
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color(0x6f9fd0) }, mid: { value: new THREE.Color(0xb7d0e8) }, horizon: { value: new THREE.Color(0xeae4d6) } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 horizon; varying vec3 vP;
      void main(){ float h = clamp(vP.y, -0.1, 1.0);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.12, h));
        c = mix(c, top, smoothstep(0.12, 0.6, h));
        gl_FragColor = vec4(c, 1.0); }`,
  });
  const s = new THREE.Mesh(geo, m); s.renderOrder = -1; s.frustumCulled = false;
  return s;
}



export function makeLampPosts(x0, x1, z, step = 22) {
  const n = Math.floor((x1 - x0) / step) + 1;
  const g = new THREE.Group();
  const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0x8c9095, metalness: 0.6, roughness: 0.4 }), n);
  const arm = new THREE.InstancedMesh(new THREE.BoxGeometry(1.6, 0.1, 0.12), pole.material, n);
  const head = new THREE.InstancedMesh(new THREE.BoxGeometry(0.6, 0.14, 0.3), new THREE.MeshStandardMaterial({ color: 0x2a2b2d, roughness: 0.5 }), n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const x = x0 + i * step;
    m.makeTranslation(x, 4, z); pole.setMatrixAt(i, m);
    m.makeTranslation(x, 7.9, z + 0.7); arm.setMatrixAt(i, m);
    m.makeTranslation(x, 7.85, z + 1.4); head.setMatrixAt(i, m);
  }
  [pole, arm, head].forEach((im) => { im.castShadow = true; g.add(im); });
  return g;
}

// hormigón de patio con juntas
export function concreteTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  const img = x.createImageData(512, 512); let seed = 99; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 512 * 512; i++) { const n = (rnd() - 0.5) * 18; img.data[i * 4] = 178 + n; img.data[i * 4 + 1] = 175 + n; img.data[i * 4 + 2] = 168 + n; img.data[i * 4 + 3] = 255; }
  x.putImageData(img, 0, 0);
  for (let i = 0; i < 70; i++) { x.fillStyle = `rgba(70,62,52,${rnd() * 0.09})`; x.beginPath(); x.ellipse(rnd() * 512, rnd() * 512, 20 + rnd() * 60, 10 + rnd() * 40, rnd() * 3, 0, Math.PI * 2); x.fill(); }
  x.fillStyle = 'rgba(60,58,54,.22)'; x.fillRect(0, 0, 512, 2); x.fillRect(0, 0, 2, 512);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- Horizonte industrial y portuario (Grao de Castelló): naves, cerámicas, chimeneas, silos y grúas de puerto ----------
export function makeIndustrialSkyline() {
  const g = new THREE.Group();
  let seed = 21; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wallCols = [0xd9d5cc, 0xc9c6bf, 0xb9bcbf, 0xd2cbbd, 0xa9aeb3];
  const roofCols = [0x8f9499, 0x7f858b, 0x9a9690];
  const walls = wallCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  const roofs = roofCols.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.2 }));
  const unit = new THREE.BoxGeometry(1, 1, 1);
  // naves en dos líneas de profundidad
  for (let row = 0; row < 2; row++) for (let i = 0; i < 18; i++) {
    const w = 30 + rnd() * 60, h = 9 + rnd() * 10 + row * 4, d = 25 + rnd() * 25;
    const x = -320 + i * 52 + rnd() * 20, z = -120 - row * 75 - rnd() * 25;
    const b = new THREE.Mesh(unit, walls[(i + row) % walls.length]); b.scale.set(w, h, d); b.position.set(x, h / 2, z); g.add(b);
    const r = new THREE.Mesh(unit, roofs[i % roofs.length]); r.scale.set(w + 0.6, 0.8, d + 0.6); r.position.set(x, h + 0.4, z); g.add(r);
    if (rnd() < 0.45) { // franja de color en fachada (naves logísticas)
      const band = new THREE.Mesh(unit, new THREE.MeshStandardMaterial({ color: [0x2d5d8a, 0x8a2f2a, 0x3b6b4a, 0x6b6f75][i % 4], roughness: 0.8 }));
      band.scale.set(w + 0.1, 1.2, d + 0.1); band.position.set(x, h - 1.6, z); g.add(band);
    }
  }
  // fábricas cerámicas: chimeneas con franjas rojas y blancas
  const chimW = new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.8 });
  const chimR = new THREE.MeshStandardMaterial({ color: 0xb53a2c, roughness: 0.8 });
  for (let i = 0; i < 6; i++) {
    const x = -260 + i * 110 + rnd() * 40, z = -150 - rnd() * 60, H = 40 + rnd() * 25;
    for (let k = 0; k < 6; k++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(1.5 - k * 0.08, 1.6 - k * 0.08, H / 6, 14), k % 2 ? chimR : chimW);
      seg.position.set(x, H / 12 + k * H / 6, z); g.add(seg);
    }
  }
  // silos
  const siloM = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, metalness: 0.5, roughness: 0.35 });
  for (let i = 0; i < 5; i++) {
    const x = 60 + i * 9, z = -112;
    const c = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 24, 20), siloM); c.position.set(x, 12, z); g.add(c);
    const top = new THREE.Mesh(new THREE.ConeGeometry(4.2, 3, 20), siloM); top.position.set(x, 25.5, z); g.add(top);
  }
  // grúas portuarias (STS) a la derecha, hacia el puerto
  const craneM = new THREE.MeshStandardMaterial({ color: 0xd2d6da, roughness: 0.5, metalness: 0.3 });
  const craneR = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Group(); const x = 190 + i * 34, z = -170;
    for (const sx of [-6, 6]) for (const sz of [-5, 5]) { const leg = new THREE.Mesh(unit, i % 2 ? craneR : craneM); leg.scale.set(1.2, 34, 1.2); leg.position.set(sx, 17, sz); c.add(leg); }
    const beam = new THREE.Mesh(unit, i % 2 ? craneR : craneM); beam.scale.set(1.6, 2, 62); beam.position.set(0, 36, 12); c.add(beam);
    const mach = new THREE.Mesh(unit, craneM); mach.scale.set(8, 5, 9); mach.position.set(0, 39, -2); c.add(mach);
    const boomUp = new THREE.Mesh(unit, i % 2 ? craneR : craneM); boomUp.scale.set(1.2, 1.2, 30); boomUp.position.set(0, 48, -10); boomUp.rotation.x = -0.45; c.add(boomUp);
    c.position.set(x, 0, z); g.add(c);
  }
  return g;
}

// ---------- Grúa pórtico histórica de Vila-real (según la foto original) ----------
// Pórtico amarillo ocre sobre la vía, patas en trapecio arriostradas, caseta con barandillas y cabina colgada.
// Misma interfaz que makeGantry: trolley, spreader, setCable(len), trolleyY.
function beamBetween(a, b, t, m) {
  const d = new THREE.Vector3().subVectors(b, a); const len = d.length();
  const mesh = box(t, len, t, m);
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}
export function makeHistoricGantry({ span = 20, height = 15, depth = 16, hookZ = 0 } = {}) {
  const g = new THREE.Group();
  const OCHRE = 0xe2b02a;
  const mY = mat(OCHRE, { roughness: 0.55, metalness: 0.2 });
  const mD = mat(0x3a3a38, { roughness: 0.7 });
  const topD = depth - 4;           // las patas se abren hacia abajo (trapecio)
  const H = height;
  for (const sx of [-1, 1]) {
    const x = sx * span / 2;
    for (const sz of [-1, 1]) {
      g.add(beamBetween(new THREE.Vector3(x, 0.6, sz * depth / 2), new THREE.Vector3(x, H, sz * topD / 2), 0.75, mY));
      // bogie de rodadura sobre carril
      const bog = box(2.2, 0.9, 1.1, mD); bog.position.set(x, 0.45, sz * depth / 2); g.add(bog);
    }
    // travesaños y cruz de San Andrés del pórtico
    const tie = box(0.5, 0.5, topD + 1.2, mY); tie.position.set(x, H * 0.62, 0); g.add(tie);
    g.add(beamBetween(new THREE.Vector3(x, 1.2, -depth / 2 + 0.6), new THREE.Vector3(x, H * 0.62, 0.2), 0.3, mY));
    g.add(beamBetween(new THREE.Vector3(x, 1.2, depth / 2 - 0.6), new THREE.Vector3(x, H * 0.62, -0.2), 0.3, mY));
    const head = box(1.4, 1.2, topD + 1.6, mY); head.position.set(x, H + 0.2, 0); g.add(head);
    // carril en el suelo
    const rail = box(0.25, 0.18, depth + 6, mat(0x8f949a, { metalness: 0.8, roughness: 0.3 })); rail.position.set(x, 0.09, 0); g.add(rail);
  }
  // vigas principales
  for (const sz of [-1, 1]) {
    const beam = box(span + 3, 1.5, 0.9, mY); beam.position.set(0, H + 1.1, sz * topD / 2); g.add(beam);
    // barandilla sobre la viga
    const rail = box(span + 3, 0.06, 0.06, mY); rail.position.set(0, H + 2.85, sz * (topD / 2 + 0.3)); g.add(rail);
    for (let i = 0; i <= 8; i++) { const p = box(0.06, 1, 0.06, mY); p.position.set(-span / 2 - 1.5 + i * (span + 3) / 8, H + 2.35, sz * (topD / 2 + 0.3)); g.add(p); }
  }
  // cabina del operador colgada bajo la viga, junto a una pata
  const cab = new THREE.Mesh(new RoundedBoxGeometry(2.2, 2.0, 2.2, 2, 0.1), mat(0xe9e6df)); cab.position.set(span / 2 - 2.4, H - 1.2, topD / 2 - 1.4); cab.castShadow = true; g.add(cab);
  const cg = box(0.05, 1.0, 1.8, mat(0x1d2a33, { metalness: 0.6, roughness: 0.1 })); cg.position.set(span / 2 - 3.52, H - 1.0, topD / 2 - 1.4); g.add(cg);

  // carro con caseta de maquinaria y barandillas
  const BEAM_TOP = H + 1.85;
  const trolley = new THREE.Group(); trolley.position.y = BEAM_TOP;
  const frame = box(4.2, 0.35, topD + 1.2, mD); frame.position.y = 0.2; trolley.add(frame);
  const house = new THREE.Mesh(new RoundedBoxGeometry(3.6, 1.8, 3.4, 2, 0.08), mat(OCHRE, { roughness: 0.6 })); house.position.set(0, 1.3, hookZ); house.castShadow = true; trolley.add(house);
  const roof = box(3.9, 0.15, 3.7, mD); roof.position.set(0, 2.28, hookZ); trolley.add(roof);
  for (const sx of [-1, 1]) { const hr = box(0.05, 0.05, topD + 1.2, mY); hr.position.set(sx * 2.05, 1.25, 0); trolley.add(hr);
    for (let i = -2; i <= 2; i++) { const p = box(0.05, 0.9, 0.05, mY); p.position.set(sx * 2.05, 0.8, i * (topD / 5)); trolley.add(p); } }
  g.add(trolley);
  const cableMat = mat(0x222222, { metalness: 0.6 });
  const cables = [];
  for (const cz of [-0.9, 0.9]) for (const cx of [-1.2, 1.2]) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), cableMat);
    c.position.set(cx, 0, hookZ + cz); trolley.add(c); cables.push(c);
  }
  const spreader = new THREE.Group();
  const sp = box(CONT.L, 0.35, 0.5, mY); spreader.add(sp);
  const sp2 = box(0.5, 0.35, CONT.W, mY); sp2.position.x = -CONT.L / 2 + 0.25; spreader.add(sp2);
  const sp3 = sp2.clone(); sp3.position.x = CONT.L / 2 - 0.25; spreader.add(sp3);
  const hk = box(1.2, 0.6, 1.2, mD); hk.position.y = 0.45; spreader.add(hk);
  spreader.position.z = hookZ;
  trolley.add(spreader);
  g.userData = {
    span, height: H, trolley, spreader, trolleyY: BEAM_TOP,
    setCable(len) { spreader.position.y = -len; cables.forEach((c) => { c.scale.y = len; c.position.y = -len / 2; }); },
  };
  g.userData.setCable(4);
  return g;
}

// ---------- texturas de la oficina original ----------
function woodPlankTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const x = c.getContext('2d');
  let seed = 31; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 512; i += 16) {
    const l = 70 + rnd() * 22; x.fillStyle = `rgb(${l + 18},${l},${l - 14})`; x.fillRect(i, 0, 16, 512);
    for (let k = 0; k < 30; k++) { x.fillStyle = `rgba(30,18,10,${rnd() * 0.15})`; x.fillRect(i + rnd() * 14, rnd() * 512, 1, 20 + rnd() * 80); }
    x.fillStyle = 'rgba(15,8,4,.55)'; x.fillRect(i + 15, 0, 1.5, 512);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function stinsaSignTexture() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 320; const x = c.getContext('2d');
  x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 640, 320);
  x.strokeStyle = '#999'; x.lineWidth = 6; x.strokeRect(3, 3, 634, 314);
  x.fillStyle = '#1d2a55'; x.textAlign = 'center';
  x.font = '600 30px Arial, sans-serif'; x.fillText('SERVICIOS DE TRÁFICOS', 320, 62); x.fillText('INTERMODALES, S.A.', 320, 102);
  x.font = '800 92px Arial, sans-serif'; x.fillText('STINSA', 320, 200);
  x.fillStyle = '#1d2a55'; for (let i = 0; i < 6; i++) { x.fillRect(150 + i * 30, 238, 18, 6); }
  x.fillRect(380, 236, 90, 5); x.beginPath(); x.moveTo(470, 230); x.lineTo(486, 238); x.lineTo(470, 246); x.fill();
  x.fillRect(380, 268, 90, 5); x.beginPath(); x.moveTo(380, 262); x.lineTo(364, 270); x.lineTo(380, 278); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function ochreWallTexture() {
  const c = noiseCanvas(256, [196, 150, 112], 18, 4);
  const x = c.getContext('2d');
  let seed = 77; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(90,60,40,${rnd() * 0.12})`; x.fillRect(rnd() * 256, rnd() * 256, 10 + rnd() * 50, 4 + rnd() * 30); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
