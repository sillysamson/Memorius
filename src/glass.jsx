// Clear liquid glass: backdrop blur + lens refraction (port of the pack's rounded-rect lens shader)
// + chromatic aberration (R, G, B displaced by slightly different amounts), as an SVG filter on backdrop-filter.
import { useEffect, useLayoutEffect, useRef } from 'react';

const NS = 'http://www.w3.org/2000/svg';
export const SUPPORT = typeof CSS !== 'undefined' && !!CSS.supports && CSS.supports('backdrop-filter', 'url(#a)');
let n = 0;
const circle = (x) => 1 - Math.sqrt(Math.max(0, 1 - x * x));

function defs() {
  let s = document.getElementById('glass-defs');
  if (!s) {
    s = document.createElementNS(NS, 'svg');
    s.id = 'glass-defs';
    s.setAttribute('width', '0'); s.setAttribute('height', '0');
    s.style.cssText = 'position:absolute;pointer-events:none';
    document.body.appendChild(s);
  }
  return s;
}

// Displacement map: sample offset = -circleMap(depth) * amount along the SDF normal, packed into R,G around 128
function dispMap(w, h, r, H, A) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'), im = g.createImageData(w, h), hx = w / 2, hy = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const cx = x + 0.5 - hx, cy = y + 0.5 - hy;
      const qx = Math.abs(cx) - (hx - r), qy = Math.abs(cy) - (hy - r);
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy);
      const sd = len - r + Math.min(Math.max(qx, qy), 0);
      let dx = 0, dy = 0;
      if (-sd < H) {
        const d = circle(1 + Math.min(sd, 0) / H) * A;
        let gx, gy;
        if (qx >= 0 || qy >= 0) { const l = len || 1; gx = (Math.sign(cx) * ox) / l; gy = (Math.sign(cy) * oy) / l; }
        else if (qx > qy) { gx = Math.sign(cx); gy = 0; } else { gx = 0; gy = Math.sign(cy); }
        dx = -d * gx; dy = -d * gy;
      }
      const i = (y * w + x) * 4;
      im.data[i] = 128 + (127 * dx) / A; im.data[i + 1] = 128 + (127 * dy) / A; im.data[i + 2] = 128; im.data[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0);
  return c.toDataURL();
}

// True squircle (superellipse corners). CSS corner-shape does not clip backdrop-filter, a clip-path does.
function squirclePath(w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  const P = [], N = 14, q = (v) => Math.sqrt(Math.max(0, v));
  const arc = (f) => { for (let i = 0; i <= N; i++) { const t = (i / N) * Math.PI / 2; P.push(f(q(Math.cos(t)), q(Math.sin(t)))); } };
  arc((c, s) => [r - r * c, r - r * s]);
  arc((c, s) => [w - r + r * s, r - r * c]);
  arc((c, s) => [w - r + r * c, h - r + r * s]);
  arc((c, s) => [r - r * s, h - r + r * c]);
  return 'polygon(' + P.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',') + ')';
}

const M = (r, g, b) => `${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0`;

export function useGlass(ref, { r, h, a, ab, blur, hf, af, sq }) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const id = 'lg' + ++n;
    let f = null;
    const build = () => {
      const w = Math.round(el.offsetWidth), hh = Math.round(el.offsetHeight);
      if (w < 4 || hh < 4) return;
      if (sq) el.style.clipPath = squirclePath(w, hh, sq);
      if (!SUPPORT) return;
      const rad = r === 'pill' ? hh / 2 : Math.min(r, hh / 2, w / 2);
      const mx = Math.min(w, hh) / 2; // max refraction height / amount = half the short side
      const H = hf != null ? hf * mx : Math.min(h, mx);
      const A = Math.max(1, af != null ? af * mx : a);
      const S = 2 * A, k = ab ? 0.2 : 0;
      const url = dispMap(w, hh, rad, H, A);
      const dm = (sc, res) => `<feDisplacementMap in="b" in2="m" scale="${sc}" xChannelSelector="R" yChannelSelector="G" result="${res}"/>`;
      if (f) f.remove();
      f = document.createElementNS(NS, 'filter');
      f.setAttribute('id', id);
      ['filterUnits', 'primitiveUnits'].forEach((k2) => f.setAttribute(k2, 'userSpaceOnUse'));
      f.setAttribute('x', '0'); f.setAttribute('y', '0'); f.setAttribute('width', w); f.setAttribute('height', hh);
      f.setAttribute('color-interpolation-filters', 'sRGB');
      f.innerHTML =
        `<feGaussianBlur in="SourceGraphic" stdDeviation="${blur}" result="b"/>` +
        `<feImage href="${url}" x="0" y="0" width="${w}" height="${hh}" preserveAspectRatio="none" result="m"/>` +
        dm(S * (1 + k), 'dr') + `<feColorMatrix in="dr" type="matrix" values="${M(1, 0, 0)}" result="r"/>` +
        dm(S, 'dg') + `<feColorMatrix in="dg" type="matrix" values="${M(0, 1, 0)}" result="g"/>` +
        dm(S * (1 - k), 'db') + `<feColorMatrix in="db" type="matrix" values="${M(0, 0, 1)}" result="bl"/>` +
        `<feBlend in="r" in2="g" mode="screen" result="rg"/><feBlend in="rg" in2="bl" mode="screen" result="o"/>` +
        `<feColorMatrix in="o" type="saturate" values="1.5"/>`;
      defs().appendChild(f);
      el.style.backdropFilter = el.style.webkitBackdropFilter = `url(#${id})`;
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(el);
    return () => { ro.disconnect(); if (f) f.remove(); };
  }, [r, h, a, ab, blur, hf, af, sq]);
}

// Synapse material levels (refraction height / amount) from the pack; blur kept near zero for a clear view
export const LEVELS = { thin: { h: 7, a: 12 }, regular: { h: 12, a: 20 }, thick: { h: 16, a: 26 }, interactive: { h: 13, a: 24 } };

// Adaptive luminance: one shared scheduler estimates how bright the content behind each glass piece is.
const rgb = (c) => { const m = c && c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[ ,\/]+/).map(Number); return [v[0], v[1], v[2], v.length > 3 ? v[3] : 1]; };
const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
function behind(el) {
  const r = el.getBoundingClientRect();
  let sum = 0, cnt = 0;
  for (const fx of [0.2, 0.5, 0.8]) {
    const stack = document.elementsFromPoint(r.left + r.width * fx, r.top + r.height * 0.5);
    for (const e of stack) {
      if (el.contains(e) || e.closest('.glass,.tabs .ind') || e === document.documentElement) continue;
      const cs = getComputedStyle(e);
      const c = rgb(cs.backgroundColor);
      if (c && c[3] > 0.5) { sum += lum(c); cnt++; break; }
      const gr = cs.backgroundImage.match(/rgba?\([^)]+\)/g);
      if (gr) { sum += gr.map((x) => lum(rgb(x))).reduce((a, b) => a + b, 0) / gr.length; cnt++; break; }
    }
  }
  return cnt ? sum / cnt : null;
}
const reg = new Set();
let raf = 0, started = false;
const runAll = () => {
  raf = 0;
  reg.forEach(({ el, host }) => {
    if (!el.isConnected) return;
    const r = el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight) return;
    const L = behind(el);
    if (L == null) return;
    const tone = L > 0.4 ? 'light' : 'dark';
    if (host.dataset.tone !== tone) host.dataset.tone = tone;
  });
};
const sched = () => { if (!raf) raf = requestAnimationFrame(runAll); };
function start() {
  if (started) return;
  started = true;
  addEventListener('scroll', sched, true);
  addEventListener('resize', sched);
  new MutationObserver(sched).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  setInterval(sched, 1200);
}
export function useLuma(ref) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const e = { el, host: el.closest('[data-tone-host]') || el };
    reg.add(e); start(); sched();
    return () => { reg.delete(e); };
  }, []);
}

// Magnetic button: the surface leans toward the finger, grows slightly, and a highlight follows the touch.
function useMagnet(ref, on) {
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let down = false;
    const apply = (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2), m = 7;
      el.style.transform = `translate(${Math.max(-m, Math.min(m, dx * 0.16))}px, ${Math.max(-m, Math.min(m, dy * 0.16))}px) scale(1.05)`;
      el.style.setProperty('--hx', ((e.clientX - r.left) / r.width) * 100 + '%');
      el.style.setProperty('--hy', ((e.clientY - r.top) / r.height) * 100 + '%');
    };
    const dn = (e) => { down = true; el.classList.add('mag-on'); el.style.transition = 'transform 140ms ease-out'; apply(e); };
    const mv = (e) => { if (down) apply(e); };
    const end = () => { if (!down) return; down = false; el.classList.remove('mag-on'); el.style.transition = 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)'; el.style.transform = ''; };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('pointerleave', end);
    return () => { el.removeEventListener('pointerdown', dn); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); el.removeEventListener('pointerleave', end); };
  }, [on]);
}

export function Glass({ as: Tag = 'div', r = 'pill', level = 'regular', h, a, hf, af, sq, magnetic = false, ab = false, blur = 0.5, className = '', children, ...p }) {
  const ref = useRef();
  const L = LEVELS[level];
  useGlass(ref, { r, h: h ?? L.h, a: a ?? L.a, ab, blur, hf, af, sq });
  useLuma(ref);
  useMagnet(ref, magnetic);
  return <Tag ref={ref} className={'glass ' + (magnetic ? 'mag ' : '') + className} {...p}>{children}</Tag>;
}
