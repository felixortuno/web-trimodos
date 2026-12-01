import './styles.css';
import Lenis from 'lenis';
import { dict, applyLang, initialLang } from './i18n.js';
import { createWorld } from './three/world.js';
import mapData from './map-data.js';
import heroBase from './assets/hero-texto.svg?raw';
import heroI from './assets/hero-simbolo.svg?raw';
import simbolo from './assets/simbolo.svg?raw';

const $ = (s) => document.querySelector(s);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const isMobile = matchMedia('(max-width: 900px)').matches || matchMedia('(pointer: coarse)').matches;
const BASE = import.meta.env.BASE_URL;

// ---------- Logos inline ----------
$('#heroBase').innerHTML = heroBase;
$('#heroI').innerHTML = heroI;
$('#loaderSym').innerHTML = simbolo.replace(/fill="[^"]*"/g, 'fill="currentColor"');
$('#yr').textContent = new Date().getFullYear();

// ---------- Idioma ----------
let lang = initialLang();
applyLang(lang);
document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => { lang = b.dataset.lang; applyLang(lang); }));

// ---------- Scroll suave ----------
const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
document.querySelectorAll('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const t = document.querySelector(a.getAttribute('href'));
  if (t) { e.preventDefault(); lenis.scrollTo(t, { offset: 0, duration: 1.6 }); }
}));

// progreso 0..1 de una sección "scrolly" (altura > 100vh con sticky dentro)
const prog = (el) => {
  const r = el.getBoundingClientRect();
  return clamp(-r.top / (r.height - innerHeight));
};

// ---------- WebGL ----------
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}

const sections = { hero: $('#hero'), ruta: $('#ruta'), portal: $('#portal'), tray: $('#trayectoria') };
const canvas = $('#gl');
const blackout = $('#blackout');
const track = $('#track');
const heroIEl = $('#heroI');
const heroLogo = $('#heroLogo');
const nav = $('#nav');
const modes = document.querySelectorAll('[data-mode]');
const odo = $('#odo');
const portalT = $('#portalT');
let world = null;

// centro del símbolo dentro del logo (coordenadas del viewBox 1268×296)
const I_CX = 150 / 1268, I_CY = 148 / 296;
heroIEl.style.transformOrigin = `${I_CX * 100}% ${I_CY * 100}%`;

function loadImage(src) {
  return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

// Rotulación del contenedor: logo del grupo y, debajo, las cuatro marcas.
// Todas comparten línea base, altura de mayúscula y separación (medidas sobre cada PNG).
// Intraser no tiene logotipo: su nombre en su azul con la tipografía de la web.
const BRAND_METRICS = {
  stinsa: { x0: 5, x1: 1212, cap: 5, base: 337 },
  transargi: { x0: 4, x1: 1356, cap: 4, base: 250 },
  cubax: { x0: 1, x1: 1148, cap: 7, base: 272 },
};
function makeTruckDecal({ logoImg, stinsa, transargi, cubax }) {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 560; const x = c.getContext('2d');
  // logo del grupo
  if (logoImg) { const k = Math.min(880 / logoImg.width, 230 / logoImg.height); const w = logoImg.width * k, h = logoImg.height * k; x.drawImage(logoImg, 700 - w / 2, 160 - h / 2, w, h); }
  x.fillStyle = 'rgba(20,20,20,.5)'; x.fillRect(170, 315, 1060, 3);
  // marcas: misma altura de mayúscula (CAP) sobre una misma línea base (BASE)
  const BASE = 470, MAXW = 1060;
  const font = (px) => `500 ${px}px "Mulish Variable", Mulish, sans-serif`;
  const layout = (CAP) => {
    const items = [];
    const img = (im, m) => { if (!im) return; const k = CAP / (m.base - m.cap); items.push({ w: (m.x1 - m.x0) * k, draw: (dx) => x.drawImage(im, m.x0, 0, m.x1 - m.x0, im.height, dx, BASE - m.base * k, (m.x1 - m.x0) * k, im.height * k) }); };
    img(stinsa, BRAND_METRICS.stinsa);
    img(transargi, BRAND_METRICS.transargi);
    x.font = font(100); const asc = x.measureText('I').actualBoundingBoxAscent || 72; const px = 100 * CAP / asc;
    x.font = font(px); const tm = x.measureText('Intraser'); const tw = (tm.actualBoundingBoxLeft || 0) + (tm.actualBoundingBoxRight || tm.width);
    items.push({ w: tw, draw: (dx) => { x.font = font(px); x.fillStyle = '#1F6FD1'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText('Intraser', dx + (tm.actualBoundingBoxLeft || 0), BASE); } });
    img(cubax, BRAND_METRICS.cubax);
    const gap = CAP * 1.15;
    const total = items.reduce((t, i) => t + i.w, 0) + gap * (items.length - 1);
    return { items, gap, total };
  };
  let CAP = 70, L = layout(CAP);
  if (L.total > MAXW) { CAP *= MAXW / L.total; L = layout(CAP); }
  let dx = 700 - L.total / 2;
  L.items.forEach((it) => { it.draw(dx); dx += it.w + L.gap; });
  return c;
}

async function boot() {
  const [logoImg, stinsa, transargi, cubax] = await Promise.all(['grupo-color', 'stinsa-color', 'transargi-color', 'cubax'].map((n) => loadImage(BASE + 'logos/' + n + '.png')));
  try { await document.fonts.load('600 80px "Mulish Variable"'); } catch (e) { /* */ }
  const truckDecal = makeTruckDecal({ logoImg, stinsa, transargi, cubax });
  if (hasWebGL()) {
    world = createWorld(canvas, { logoImg, truckDecal, isMobile });
    window.__gt = world; // depuración: __gt.info()
    world.state.hero = prog(sections.hero); world.state.ruta = prog(sections.ruta); world.state.portal = prog(sections.portal);
    world.snap();
  } else {
    canvas.style.display = 'none';
    document.body.classList.add('no-gl');
  }
  const ld = $('#loader'); const n = $('#loaderN');
  const t0 = performance.now();
  const tick = (t) => { const k = Math.min(100, Math.round((t - t0) / 6)); n.textContent = String(k).padStart(3, '0'); if (k < 100) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setTimeout(() => ld.classList.add('done'), 650);
  requestAnimationFrame(loop);
}

let last = performance.now();
let lastKey = '';
const heroSticky = sections.hero.querySelector('.sticky');
const heroFade = [...document.querySelectorAll('.hero-claim, .hero-meta, .hero-kicker')];
const panel = track.parentElement;
const darkZones = [...document.querySelectorAll('.dark, .tray, .foot')];
const cardsN = track.children.length;
let pH = 0, pR = 0, pP = 0;

function updateDom() {
  pH = prog(sections.hero); pR = prog(sections.ruta); pP = prog(sections.portal);

  // ---------- HERO: el símbolo vuela al gancho ----------
  const outH = clamp((pH - 0.4) / 0.14);
  heroLogo.style.opacity = 1 - outH;
  heroLogo.style.transform = `translateY(${-outH * 40}px)`;
  heroSticky.style.setProperty('--veil', String(1 - clamp((pH - 0.42) / 0.22)));
  const fadeTxt = String(1 - clamp(pH / 0.25));
  heroFade.forEach((el) => { el.style.opacity = fadeTxt; });

  // ---------- RUTA: pista horizontal ----------
  const tw = track.scrollWidth - innerWidth;
  const tp = clamp((pR - 0.02) / 0.94);
  track.style.transform = `translate3d(${-tp * tw}px,0,0)`;
  panel.style.setProperty('--dash', `${-pR * 4000}px`);
  odo.textContent = `${String(Math.min(cardsN, 1 + Math.floor(tp * cardsN * 0.999))).padStart(2, '0')} / ${String(cardsN).padStart(2, '0')}`;
  panel.style.transform = `translateY(${(1 - clamp(pR / 0.04)) * 100}%)`;

  // ---------- PORTAL ----------
  const pt = clamp((pP - 0.74) / 0.12);
  portalT.style.opacity = pt;
  portalT.style.transform = `translateY(${(1 - pt) * 30}px)`;
  const glVisible = sections.portal.getBoundingClientRect().bottom > 0;
  blackout.style.opacity = glVisible ? clamp((pP - 0.62) / 0.16) : 0;
  canvas.style.visibility = glVisible ? 'visible' : 'hidden';
  if (world) world.setPaused(!glVisible);

  // ---------- TRAYECTORIA ----------
  const pT = prog(sections.tray);
  const year = Math.round(1983 + pT * (new Date().getFullYear() - 1983));
  yearEl.textContent = year;
  let lastOn = null;
  hitos.forEach((li) => { const on = year >= +li.dataset.y; li.classList.toggle('on', on); li.classList.remove('last'); if (on) lastOn = li; });
  if (lastOn) lastOn.classList.add('last');
  const n = trayImgs.length;
  trayImgs.forEach((img, i) => {
    const w = clamp(1 - Math.abs(pT - i / (n - 1)) * (n - 1));
    img.style.opacity = w;
    img.style.transform = `scale(${1.08 - 0.08 * w})`;
  });

  // ---------- NAV ----------
  nav.classList.toggle('solid', scrollY > 40 && (pH >= 1 || (pH === 0 && scrollY > innerHeight)));
  const onDark = darkZones.some((el) => { const r = el.getBoundingClientRect(); return r.top <= 40 && r.bottom >= 40; });
  nav.classList.toggle('on-dark', onDark || (pP > 0.6 && pP < 1));
}

function loop(now) {
  const dt = (now - last) / 1000; last = now;
  lenis.raf(now);
  // el DOM solo se toca cuando cambia el scroll o el tamaño de la ventana
  const key = Math.round(scrollY * 4) + ':' + innerWidth + 'x' + innerHeight;
  if (key !== lastKey) { lastKey = key; updateDom(); }

  if (world) {
    world.state.hero = pH; world.state.ruta = pR; world.state.portal = pP;
    world.render(dt);
    // el símbolo sigue al gancho (posición proyectada desde la escena)
    if (world.state.heroI.ready && pH > 0.1 && pH < 0.45) {
      const lr = heroLogo.getBoundingClientRect();
      const ix = lr.left + lr.width * I_CX, iy = lr.top + lr.height * I_CY;
      const hook = world.state.heroI;
      const pull = clamp((pH - 0.16) / 0.2);
      const k = pull * pull * (3 - 2 * pull);
      const dx = (hook.x - ix) * k, dy = (hook.y + lr.height * 0.25 - iy) * k;
      heroIEl.style.transform = `translate(${dx}px, ${dy}px) rotate(${hook.rot * (0.4 + k)}rad) scale(${1 - k * 0.45})`;
      heroIEl.style.opacity = 1 - clamp((pH - 0.32) / 0.08);
    } else if (pH <= 0.1) { heroIEl.style.transform = ''; heroIEl.style.opacity = 1; }
    else if (pH >= 0.45) heroIEl.style.opacity = 0;
  }
  if (world) modes.forEach((m) => m.classList.toggle('on', +m.dataset.mode === world.state.mode && pR > 0 && pR < 1));
  requestAnimationFrame(loop);
}

const yearEl = $('#year');
const hitos = [...document.querySelectorAll('#hitos li')];
const trayImgs = [...document.querySelectorAll('#trayPhotos img')];

// ---------- Empresas: revelado ----------
const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.35 });
document.querySelectorAll('.emp').forEach((el) => io.observe(el));

// ---------- Mapa de la red ----------
const NODES = [
  { id: 'castellon', name: 'Castellón', types: ['centro', 'puerto'], es: 'Sede (Grao de Castelló) · Centro logístico · Puerto', en: 'Head office (Grao de Castelló) · Logistics centre · Port' },
  { id: 'burriana', name: 'Burriana', types: ['centro'], es: 'Centro logístico (2019)', en: 'Logistics centre (2019)' },
  { id: 'sevilla', name: 'Sevilla', types: ['centro'], es: 'Sede (1994) · Centro logístico con vía de tren dentro de la nave', en: 'Office (1994) · Logistics centre with rail track inside' },
  { id: 'valencia', name: 'Valencia', types: ['flota', 'puerto'], es: 'Flota fija · Puerto (Valenciaport)', en: 'Dedicated fleet · Port (Valenciaport)' },
  { id: 'barcelona', name: 'Barcelona', types: ['flota'], es: 'Flota fija', en: 'Dedicated fleet' },
  { id: 'tarragona', name: 'Tarragona', types: ['flota'], es: 'Flota fija', en: 'Dedicated fleet' },
  { id: 'murcia', name: 'Murcia', types: ['flota'], es: 'Flota fija', en: 'Dedicated fleet' },
  { id: 'granada', name: 'Granada', types: ['flota'], es: 'Flota fija', en: 'Dedicated fleet' },
  { id: 'huelva', name: 'Huelva', types: ['origen'], es: 'Origen de STINSA (1983)', en: 'Where STINSA began (1983)' },
];
const COL = { centro: '#F8D800', flota: '#F07848', puerto: '#009890', origen: '#141414' };
function buildMap() {
  const { W, H, d, pts } = mapData;
  const hub = pts.castellon;
  const routes = NODES.filter((n) => n.id !== 'castellon').map((n) => {
    const [x, y] = pts[n.id]; const mx = (x + hub[0]) / 2, my = (y + hub[1]) / 2 - Math.hypot(x - hub[0], y - hub[1]) * 0.18;
    return `<path class="route" data-to="${n.id}" d="M${hub[0]},${hub[1]} Q${mx},${my} ${x},${y}"/>`;
  }).join('');
  const nodes = NODES.map((n) => {
    const [x, y] = pts[n.id]; const t = n.types[0];
    const right = x < 700; const lx = right ? 16 : -16; const anchor = right ? 'start' : 'end';
    const ring = n.types[1] ? `<circle r="11" fill="none" stroke="${COL[n.types[1]]}" stroke-width="3"/>` : '';
    return `<g class="node" data-id="${n.id}" data-types="${n.types.join(' ')}" transform="translate(${x},${y})">
      <circle class="halo" r="26" fill="${COL[t]}"/>${ring}
      <circle r="6.5" fill="${COL[t]}" stroke="#141414" stroke-width="1.5"/>
      <rect x="-22" y="-22" width="44" height="44" fill="transparent"/>
      <text x="${lx}" y="5" text-anchor="${anchor}">${n.name}</text></g>`;
  }).join('');
  $('#redMap').innerHTML = `<svg viewBox="-20 -20 ${W + 40} ${H + 40}" role="img" aria-label="Mapa de la red logística de Grupo Trimodos"><path class="land" d="${d}"/>${routes}${nodes}</svg>`;
  const info = $('#redInfo');
  document.querySelectorAll('.node').forEach((g) => {
    const n = NODES.find((x) => x.id === g.dataset.id);
    const show = () => { info.textContent = `${n.name} — ${n[lang] || n.es}`; document.querySelectorAll('.route').forEach((r) => r.style.opacity = r.dataset.to === n.id ? 1 : ''); };
    g.addEventListener('mouseenter', show); g.addEventListener('click', show);
  });
  const active = new Set(['centro', 'flota', 'puerto', 'origen']);
  document.querySelectorAll('#filtros button').forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.f; active.has(f) ? active.delete(f) : active.add(f); b.classList.toggle('on', active.has(f));
    document.querySelectorAll('.node').forEach((g) => g.classList.toggle('off', !g.dataset.types.split(' ').some((t) => active.has(t))));
    document.querySelectorAll('.route').forEach((r) => { const g = document.querySelector(`.node[data-id="${r.dataset.to}"]`); r.style.display = g.classList.contains('off') ? 'none' : ''; });
  }));
}
buildMap();

boot();
export { dict };
