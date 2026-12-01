import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Une en un solo objeto todas las piezas estáticas de un grupo que comparten material:
// pasa de cientos de llamadas de dibujo a unas pocas (clave para que vaya fluido en cualquier ordenador)
function mergeStatic(group, keep = new Set()) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map(); const toRemove = [];
  group.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o === group) return;
    for (let p = o; p && p !== group; p = p.parent) if (keep.has(p)) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) return;
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    const key = o.material.uuid + (o.castShadow ? 's' : '');
    if (!buckets.has(key)) buckets.set(key, { mat: o.material, cast: o.castShadow, geos: [] });
    buckets.get(key).geos.push(g); toRemove.push(o);
  });
  toRemove.forEach((o) => o.parent.remove(o));
  for (const { mat, cast, geos } of buckets.values()) {
    const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
    m.castShadow = cast; m.receiveShadow = true; group.add(m);
  }
  return group;
}
import {
  CONT, makeContainer, makeGantry, makeTruck, makeTrain, makeShip,
  makeGround, makeRoad, makeRails, makeQuay, makeStack, makeWarehouse, makeVilarealOffice,
  makeSky, makeLampPosts, makeIndustrialSkyline, makeHistoricGantry,
} from './models.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (p, a, b) => clamp((p - a) / (b - a));           // progreso local de un tramo
const ease = (t) => t * t * (3 - 2 * t);                      // smoothstep
const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Disposición del mundo (eje X = sentido de la marcha)
const Z_ROAD = 0, Z_RAIL = -8, Z_QUAY = -18, Z_SHIP = -24.5;
const TRUCK_X0 = 3.6;                // camión aparcado bajo la grúa (plataforma centrada en x = 0)
const TRAIN_X0 = 150, TRAIN_X1 = 380;
const SLOT_WAGON = -3.3;             // hueco del contenedor en el vagón (local)
const TRUCK_STOP = TRAIN_X0 + SLOT_WAGON + 3.6; // el camión para con la plataforma alineada con el vagón
const SHIP_SLOT_X = 30;
const SHIP_X0 = TRAIN_X1 + SLOT_WAGON - SHIP_SLOT_X;
const SHIP_RUN = 150;

export function createWorld(canvas, { logoImg, truckDecal, isMobile }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: false, powerPreference: 'high-performance' });
  // calidad adaptativa: empieza en media y se ajusta según los FPS reales del equipo
  const DPR = window.devicePixelRatio || 1;
  const LEVELS = [
    { dpr: Math.min(DPR, 2), shadow: 2048, shadows: true },     // alta
    { dpr: Math.min(DPR, 1.5), shadow: 2048, shadows: true },   // media
    { dpr: 1, shadow: 1024, shadows: true },                    // básica (nunca por debajo de 1: siempre nítido)
    { dpr: 1, shadow: 1024, shadows: false },                   // mínima
  ];
  const qs = new URLSearchParams(location.search);
  const lockQ = qs.get('q'); const always = qs.has('always'); // parámetros de prueba (no afectan a los visitantes)
  let level = lockQ != null ? +lockQ : (isMobile ? 2 : 1);
  renderer.setPixelRatio(LEVELS[level].dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // corrección de color neutra (Khronos PBR Neutral): respeta los colores de marca sin saturarlos
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = LEVELS[level].shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const BG = new THREE.Color(0xF3F2EE);
  const scene = new THREE.Scene();
  // cielo real con bruma en el horizonte (la niebla toma el color del horizonte)
  const HAZE = new THREE.Color(0xe6e1d4);
  scene.background = HAZE;
  scene.fog = new THREE.Fog(HAZE, 110, 480);
  const sky = makeSky(); scene.add(sky);

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);

  // iluminación de entorno: reflejos reales en pintura, metal y cristal
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.38;
  scene.add(new THREE.HemisphereLight(0xbcd3ec, 0xb3a58c, 0.62));
  // sol de tarde: más bajo y cálido, sombras largas
  const sun = new THREE.DirectionalLight(0xffe9cc, 2.7);
  sun.position.set(-38, 34, 30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(LEVELS[level].shadow, LEVELS[level].shadow);
  sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 160 });
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  // ---- Escenario ----
  scene.add(makeGround(SHIP_X0 + 20));
  // horizonte industrial y portuario (sin campo): naves, cerámicas, silos y grúas de puerto
  scene.add(mergeStatic(makeIndustrialSkyline()));
  scene.add(makeLampPosts(24, TRUCK_STOP + 40, -5.4));
  scene.add(makeRoad(-80, TRUCK_STOP + 60, Z_ROAD));
  scene.add(makeRails(TRAIN_X0 - 40, TRAIN_X1 + 40, Z_RAIL));
  const quay = makeQuay(SHIP_X0 - 40, SHIP_X0 + SHIP_RUN + 140, Z_QUAY);
  scene.add(quay);
  // primera oficina de Vila-real, detrás de la grúa, con su tramo de vía delante
  const office = mergeStatic(makeVilarealOffice()); office.position.set(44, 0, -25); scene.add(office);
  scene.add(makeRails(-80, TRAIN_X0 - 40, Z_RAIL));
  scene.add(mergeStatic(makeStack(110, -16, 3, 2, 1)));
  scene.add(mergeStatic(makeStack(220, -16, 4, 2, 2)));
  scene.add(mergeStatic(makeStack(TRAIN_X1 - 50, 14, 5, 3, 3)));

  // ---- Grúa pórtico principal (hero) ----
  // grúa pórtico histórica sobre la vía y la carretera, delante de la oficina (el gancho cae sobre la carretera)
  // la grúa cruza la vía y la carretera (como una grúa pórtico real) y rueda sobre carriles paralelos a la vía
  const GZ = -4;
  const gantry = makeHistoricGantry({ span: 20, height: 15, depth: 14 });
  gantry.rotation.y = Math.PI / 2; gantry.position.set(0, 0, GZ);
  gantry.userData.spreader.rotation.y = Math.PI / 2;
  mergeStatic(gantry, new Set([gantry.userData.trolley]));
  scene.add(gantry);
  const G = gantry.userData;

  // ---- Grúas de transbordo (giradas 90°, cruzan los carriles) ----
  const craneA = makeGantry(); craneA.rotation.y = Math.PI / 2; craneA.position.set(TRAIN_X0 + SLOT_WAGON, 0, (Z_ROAD + Z_RAIL) / 2); craneA.scale.setScalar(0.85); craneA.userData.spreader.rotation.y = Math.PI / 2; mergeStatic(craneA, new Set([craneA.userData.trolley])); scene.add(craneA);
  craneA.userData.setCable(8);
  const craneB = makeGantry(); craneB.rotation.y = Math.PI / 2; craneB.position.set(TRAIN_X1 + SLOT_WAGON, 0, -18.5); craneB.scale.setScalar(1.4); craneB.userData.spreader.rotation.y = Math.PI / 2; mergeStatic(craneB, new Set([craneB.userData.trolley])); scene.add(craneB);
  craneB.userData.setCable(6);

  // ---- Vehículos ----
  const truck = makeTruck(logoImg); mergeStatic(truck, new Set(truck.userData.wheels)); truck.position.set(TRUCK_X0, 0, Z_ROAD); scene.add(truck);
  const train = makeTrain(); mergeStatic(train, new Set(train.userData.wheels)); train.position.set(TRAIN_X0, 0, Z_RAIL); scene.add(train);
  const ship = mergeStatic(makeShip()); ship.position.set(SHIP_X0, 0, Z_SHIP); scene.add(ship);

  // ---- El contenedor protagonista ----
  const box = makeContainer(logoImg, truckDecal);
  mergeStatic(box, new Set(box.userData.doors));
  scene.add(box);
  box.visible = false;

  // estado
  const state = { hero: 0, ruta: 0, portal: 0, heroI: { x: 0, y: 0, rot: 0, ready: false } };
  const camPos = new THREE.Vector3(-2, 15, 74), camLook = new THREE.Vector3(-1, 9.5, 0);
  const tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let W = 1, H = 1, time = 0, lastTruckX = TRUCK_X0, truckDist = 0, lastTrainX = TRAIN_X0, trainDist = 0;
  let paused = false, settling = true, targetLiftLast = 0, targetShiftLast = 0;

  // desplazamiento del encuadre: en el inicio la escena vive en la mitad derecha (el logo, a la izquierda)
  // encuadre desplazado: en el inicio la escena va a la derecha (logo a la izquierda);
  // en la ruta, hacia arriba (el panel de textos ocupa la parte inferior)
  let shiftNow = window.innerWidth < 900 ? 0 : 0.21, liftNow = 0;
  function applyShift(fx, fy = liftNow) {
    shiftNow = fx; liftNow = fy;
    if (Math.abs(fx) < 1e-4 && Math.abs(fy) < 1e-4) camera.clearViewOffset(); else camera.setViewOffset(W, H, -fx * W, -fy * H, W, H);
    camera.updateProjectionMatrix();
  }

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.fov = W < 700 ? 48 : 32;
    applyShift(shiftNow);
  }
  resize();
  window.addEventListener('resize', resize);

  // coloca el contenedor en un punto del mundo (centro geométrico)
  const placeBox = (x, y, z, ry = 0) => { box.position.set(x, y, z); box.rotation.set(0, ry, 0); };
  const boxOnDeck = (deckY) => deckY + CONT.H / 2;

  function update(dt) {
    time += dt;
    const h = state.hero, q = state.ruta, r = state.portal;

    // ================= HERO =================
    // a) baja el spreader · b) la I sube al gancho y se convierte en contenedor
    // c) se iza · d) el carro se desplaza · e) se posa sobre el camión · f) suelta
    const TROLLEY_Y = G.trolleyY;
    const DECK_TOP = truck.userData.deckY;
    const lowLen = TROLLEY_Y - (boxOnDeck(DECK_TOP) + CONT.H / 2 + 0.18);
    let cable;
    const a = ease(seg(h, 0, 0.22)), c = ease(seg(h, 0.42, 0.56)), d = easeIO(seg(h, 0.56, 0.72)), e = ease(seg(h, 0.72, 0.86)), f = ease(seg(h, 0.88, 1));
    // el carro cruza de la vía a la carretera: transbordo tren → camión
    const hookZ = lerp(Z_RAIL, Z_ROAD, d);
    const trolleyX = -(hookZ - GZ);
    cable = lerp(3, 9.5, a);
    cable = lerp(cable, 4.5, c);
    cable = lerp(cable, lowLen, e);
    cable = lerp(cable, 3, f);
    const swing = Math.sin(time * 2) * 0.03 * (1 - e);                // balanceo
    G.trolley.position.x = trolleyX;
    G.setCable(cable);
    G.spreader.rotation.z = swing;

    const morph = seg(h, 0.3, 0.42);                                   // I → contenedor
    const attached = h >= 0.3 && h < 0.86;
    if (h < 0.3) box.visible = false;
    else if (attached) {
      box.visible = true;
      G.spreader.getWorldPosition(tmp);
      const s = lerp(0.2, 1, ease(morph));
      box.scale.setScalar(s);
      placeBox(tmp.x + Math.sin(swing) * (CONT.H / 2), tmp.y - 0.18 - CONT.H / 2 * s, tmp.z);
      box.rotation.z = swing;
    }
    // proyección del gancho a pantalla para que la I del logo lo siga
    G.spreader.getWorldPosition(tmp); tmp.y -= 0.3; tmp.project(camera);
    state.heroI.x = (tmp.x * 0.5 + 0.5) * W;
    state.heroI.y = (-tmp.y * 0.5 + 0.5) * H;
    state.heroI.rot = swing;

    // ================= RUTA =================
    // camión
    const qTruck = easeIO(seg(q, 0.02, 0.27));
    let truckX = lerp(TRUCK_X0, TRUCK_STOP, qTruck);
    const qLeave = ease(seg(q, 0.36, 0.5));
    truckX += qLeave * 90;
    truck.position.x = truckX;
    truckDist += truckX - lastTruckX; lastTruckX = truckX;
    truck.userData.wheels.forEach((w) => { w.rotation.z = -truckDist / w.userData.r; });

    // tren
    const qTrain = easeIO(seg(q, 0.37, 0.62));
    const trainX = lerp(TRAIN_X0, TRAIN_X1, qTrain);
    train.position.x = trainX;
    trainDist += trainX - lastTrainX; lastTrainX = trainX;
    train.userData.wheels.forEach((w) => { w.rotation.z = -trainDist / w.userData.r; });

    // barco
    const qShip = easeIO(seg(q, 0.71, 0.93));
    const shipX = SHIP_X0 + qShip * SHIP_RUN;
    ship.position.x = shipX;
    ship.position.y = Math.sin(time * 0.9) * 0.12 * qShip;
    ship.rotation.x = Math.sin(time * 0.7) * 0.006 * qShip;

    // contenedor sobre cada medio + transbordos en arco
    const tA = easeIO(seg(q, 0.27, 0.36));   // camión → tren
    const tB = easeIO(seg(q, 0.62, 0.71));   // tren → barco
    if (h >= 0.86) {
      box.visible = true; box.scale.setScalar(1); box.rotation.set(0, 0, 0);
      const onTruck = new THREE.Vector3(truck.position.x + truck.userData.deckX, boxOnDeck(DECK_TOP), Z_ROAD);
      const onTrain = new THREE.Vector3(trainX + SLOT_WAGON, boxOnDeck(train.userData.deckY), Z_RAIL);
      const onShip = new THREE.Vector3(shipX + SHIP_SLOT_X, boxOnDeck(3.8) + ship.position.y, Z_SHIP);
      let p;
      if (q < 0.27) p = onTruck;
      else if (q < 0.36) {
        const from = new THREE.Vector3(TRUCK_STOP + truck.userData.deckX, boxOnDeck(DECK_TOP), Z_ROAD);
        p = from.clone().lerp(onTrain, tA); p.y += Math.sin(tA * Math.PI) * 7;
        craneA.userData.trolley.position.x = -(p.z - craneA.position.z) / 0.85;
        craneA.userData.setCable(clamp(craneA.userData.trolleyY - (p.y + CONT.H / 2) / 0.85, 1, 22));
      } else if (q < 0.62) p = onTrain;
      else if (q < 0.71) {
        const from = new THREE.Vector3(TRAIN_X1 + SLOT_WAGON, boxOnDeck(train.userData.deckY), Z_RAIL);
        p = from.clone().lerp(onShip, tB); p.y += Math.sin(tB * Math.PI) * 9;
        craneB.userData.trolley.position.x = -(p.z - craneB.position.z) / 1.4;
        craneB.userData.setCable(clamp(craneB.userData.trolleyY - (p.y + CONT.H / 2) / 1.4, 1, 24));
      } else p = onShip;
      placeBox(p.x, p.y, p.z);
    }

    // ================= PORTAL =================
    const dOpen = ease(seg(r, 0.12, 0.42));
    box.userData.openDoors(dOpen * (110 * Math.PI / 180));

    // ================= CÁMARA =================
    const heroCam = () => {
      const k = ease(h);
      const m = W < 700 ? 1.6 : 1; // en vertical, más distancia para que quepa la grúa
      // ligera vista de tres cuartos desde la izquierda: da profundidad a la grúa y a la oficina
      tPos.set(lerp(-14, 2, k), lerp(13, 10.5, k) * (m > 1 ? 1.25 : 1), lerp(66, 50, k) * m);
      tLook.set(lerp(2, 3, k), lerp(8.6, 6, k) + (m > 1 ? 4 : 0), lerp(-4, 0, k));
    };
    const routeCam = () => {
      const bx = box.position.x, by = box.position.y, bz = box.position.z;
      // durante los transbordos y en el barco la cámara se eleva y se aleja
      const lift = Math.max(Math.sin(seg(q, 0.25, 0.38) * Math.PI), Math.sin(seg(q, 0.6, 0.73) * Math.PI));
      const sea = ease(seg(q, 0.66, 0.74));
      // marco superior: el panel de contenido ocupa la mitad inferior
      const mz = W < 700 ? 1.5 : 1;
      // la cámara mira ligeramente hacia abajo: el vehículo queda en el tercio superior y se ve el horizonte industrial detrás
      // cámara baja y natural: el cielo y el horizonte quedan detrás del vehículo, como en una foto real
      // vehículo en el tercio superior (el panel de textos ocupa la parte baja) y horizonte visible detrás
      tPos.set(bx - 4 - lift * 5, by + 2 + lift * 3 + sea * 2, bz + (30 + lift * 9 + sea * 12) * mz);
      tLook.set(bx + 1, by - 3.6 + lift * 0.5 - sea * 0.6, bz);
      // al arrancar la ruta: vista de tres cuartos trasera para ver el logo de la tractora
      const rear = Math.sin(seg(q, 0.07, 0.22) * Math.PI);
      if (rear > 0) {
        const cabX = truck.position.x + 3.25;
        tPos.lerp(new THREE.Vector3(cabX - 12.5, 7.6, Z_ROAD + 3.2 * mz), rear);
        tLook.lerp(new THREE.Vector3(cabX - 1.2, 3.2, Z_ROAD + 0.4), rear);
      }
    };
    if (q <= 0) {
      heroCam();
      if (h > 0.86) { // mezcla hacia la cámara de ruta
        const m = ease(seg(h, 0.86, 1));
        const p1 = tPos.clone(), l1 = tLook.clone(); routeCam();
        tPos.lerpVectors(p1, tPos, m); tLook.lerpVectors(l1, tLook, m);
      }
    } else routeCam();

    if (r > 0) {
      // detrás del contenedor (puertas en -X), entrar por las puertas
      const bx = box.position.x, by = box.position.y, bz = box.position.z;
      const behind = new THREE.Vector3(bx - 12, by + 1.4, bz + 0.4);
      const inside = new THREE.Vector3(bx + 1.5, by, bz);
      const k1 = easeIO(seg(r, 0, 0.18)), k2 = easeIO(seg(r, 0.42, 0.78));
      const p0 = tPos.clone(), l0 = tLook.clone();
      tPos.lerpVectors(p0, behind, k1);
      tLook.lerpVectors(l0, new THREE.Vector3(bx, by, bz), k1);
      tPos.lerp(inside, k2);
      tLook.lerp(new THREE.Vector3(bx + 6, by, bz), k2);
    }

    const damp = 1 - Math.pow(0.0005, dt);
    camPos.lerp(tPos, damp); camLook.lerp(tLook, damp);
    // encuadre: escena a la derecha mientras está el logo; se recentra al pasar a la ruta
    const targetShift = W < 900 ? 0 : 0.21 * (1 - ease(seg(h, 0.6, 0.97)));
    const targetLift = 0; // sin desplazamiento vertical: el encuadre se resuelve con la posición de la cámara
    const ns = shiftNow + (targetShift - shiftNow) * damp, nl = liftNow + (targetLift - liftNow) * damp;
    if (Math.abs(ns - shiftNow) > 1e-5 || Math.abs(nl - liftNow) > 1e-5) applyShift(ns, nl);
    targetLiftLast = targetLift; targetShiftLast = targetShift;
    sky.position.copy(camPos);
    camera.position.copy(camPos); camera.lookAt(camLook);
    settling = camPos.distanceTo(tPos) > 0.03 || camLook.distanceTo(tLook) > 0.03 || Math.abs(liftNow - targetLiftLast) > 0.002 || Math.abs(shiftNow - targetShiftLast) > 0.002;

    sun.position.set(camLook.x - 38, 34, camLook.z + 30);
    sun.target.position.set(camLook.x, 0, camLook.z);

    state.mode = q < 0.32 ? 0 : q < 0.665 ? 1 : 2;
    state.heroI.ready = true;
  }

  // FPS reales → baja la calidad si el equipo va justo
  let acc = 0, frames = 0, idle = 0, lastKey = '', warm = 0, lowStreak = 0, highStreak = 0;
  function setLevel(l) {
    level = l; const L = LEVELS[l];
    renderer.setPixelRatio(L.dpr); renderer.setSize(W, H, false);
    renderer.shadowMap.enabled = L.shadows;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    sun.shadow.mapSize.set(L.shadow, L.shadow);
    scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  }
  function render(dt) {
    if (paused) return;
    // solo redibuja si hay scroll o la cámara aún se está moviendo
    const key = state.hero.toFixed(4) + state.ruta.toFixed(4) + state.portal.toFixed(4) + W + 'x' + H;
    if (key !== lastKey) { lastKey = key; idle = 0; } else idle += dt;
    if (idle > 1.2 && !settling && !always) return;
    update(Math.min(dt, 0.05));
    renderer.render(scene, camera);
    acc += dt; frames++; warm += dt;
    // se ignoran los primeros segundos (el navegador compila los gráficos) y se mide sobre ventanas de 2 s
    if (lockQ == null && warm > 3 && acc > 2) {
      const fps = frames / acc; acc = 0; frames = 0;
      if (fps < 45 && level < LEVELS.length - 1) { lowStreak++; if (lowStreak >= 2) { setLevel(level + 1); lowStreak = 0; } }
      else if (fps > 58 && level > 0) { highStreak++; if (highStreak >= 3) { setLevel(level - 1); highStreak = 0; } }
      else { lowStreak = 0; highStreak = 0; }
    } else if (warm <= 3) { acc = 0; frames = 0; }
  }

  return {
    state, render, resize,
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, level }),
    setPaused(v) { paused = v; },
    // salta la amortiguación (p. ej. al cargar a mitad de página)
    snap() { update(0.016); camPos.copy(tPos); camLook.copy(tLook); },
  };
}
