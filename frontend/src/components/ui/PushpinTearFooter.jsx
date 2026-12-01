import * as React from 'react';

/**
 * Pushpin Tear Footer — adapted for PoliSoccer (React + Vite + Tailwind).
 * Zero external dependencies: tear physics, curled flaps, paper grain, pushpin, and icons
 * are generated purely with SVG and Canvas.
 */

export const RIDGE_N = 84;
export const START = 1.06;
export const FLAPS = 6;

const clamp01 = (v) => (Number.isFinite(v) ? (v < 0 ? 0 : v > 1 ? 1 : v) : 0);

export function rng(seed) {
  let a = (Number.isFinite(seed) ? Math.floor(seed) : 0) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const XS = (() => {
  const r = rng(911);
  const out = [];
  for (let i = 0; i < RIDGE_N; i++) {
    const u = i / (RIDGE_N - 1);
    const j = i > 0 && i < RIDGE_N - 1 ? (r() - 0.5) * (0.8 / RIDGE_N) : 0;
    out.push(-0.02 + u * 1.04 + j);
  }
  return out;
})();

export function ridgeFloor(x) {
  const d = Math.abs(x - 0.5);
  if (d < 0.13) return 0.39;
  if (d < 0.25) return 0.43;
  return 0.5;
}

export function makeTear(seed, n = RIDGE_N) {
  const r = rng(seed);
  const ph = [r() * 6.283, r() * 6.283, r() * 6.283];
  const ys = [];
  const rim = [];
  const lag = [];
  for (let i = 0; i < n; i++) {
    const x = XS[Math.min(i, XS.length - 1)];
    const d = Math.min(1, Math.abs(x - 0.5) * 2);
    const base = 0.43 + 0.3 * Math.pow(d, 1.35);
    const wander =
      (0.022 * Math.sin(x * 7 + ph[0]) +
        0.016 * Math.sin(x * 13 + ph[1]) +
        0.01 * Math.sin(x * 29 + ph[2])) *
      (0.45 + 0.55 * d);
    const spike = r() < 0.16 ? 2.3 : 1;
    const jag = (r() - 0.5) * 0.022 * spike;
    ys.push(Math.min(0.8, Math.max(ridgeFloor(x), base + wander + jag)));
    rim.push(1.2 + r() * 3.6);
    lag.push(Math.min(0.48, d * 0.4 + 0.04 + 0.03 * Math.sin(x * 23 + ph[1]) + r() * 0.012));
  }
  const slots = [0.05, 0.19, 0.33, 0.67, 0.81, 0.95];
  const up = r() < 0.5 ? [2, 4] : [1, 3];
  const flaps = slots.map((slot, k) => {
    const x = slot + (r() - 0.5) * 0.05;
    const span = 3 + Math.floor(r() * 5);
    const at = Math.max(0, Math.min(n - 1 - span, Math.round(x * (n - 1))));
    const dir = up.includes(k) ? -1 : 1;
    const outer = k === 0 || k === slots.length - 1;
    const len = dir < 0 ? 0.022 + r() * 0.022 : outer ? 0.085 + r() * 0.04 : 0.045 + r() * 0.05;
    return {
      at,
      span,
      len,
      skew: (r() - 0.5) * 1.1,
      dir,
      jag: [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5],
    };
  });
  return { ys, rim, lag, flaps };
}

export function easeTear(t) {
  const x = clamp01(t);
  if (x === 0 || x === 1) return x;
  const c1 = 0.9;
  return 1 + (c1 + 1) * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

const easeInOut = (t) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

export function introYs(tear, t) {
  return tear.ys.map((y, i) => START + (y - START) * easeTear((t - tear.lag[i]) / 0.5));
}

export function morphYs(from, to, t) {
  return to.ys.map((y, i) => {
    const a = from[i] ?? y;
    return a + (y - a) * easeInOut((t - to.lag[i] * 0.6) / 0.6);
  });
}

export function flapOpen(tear, f, t) {
  return easeTear((t - tear.lag[f.at] - 0.18) / 0.32);
}

export function flapPoly(ys, f, W, H, open) {
  const b = Math.min(ys.length - 1, f.at + f.span);
  const top = [];
  for (let k = f.at; k <= b; k++) top.push([XS[k] * W, ys[k] * H]);
  const A = top[0];
  const B = top[top.length - 1];
  const mx = (A[0] + B[0]) / 2;
  const my = (A[1] + B[1]) / 2;
  const L = f.len * H * Math.max(0, open);
  const tip = [mx + f.skew * L, my + f.dir * L];
  const side = (P, Q, j0, j1) => {
    const dx = Q[0] - P[0];
    const dy = Q[1] - P[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    return [
      [P[0] + dx / 3 + nx * j0 * 0.22 * L, P[1] + dy / 3 + ny * j0 * 0.22 * L],
      [P[0] + (dx * 2) / 3 + nx * j1 * 0.22 * L, P[1] + (dy * 2) / 3 + ny * j1 * 0.22 * L],
    ];
  };
  return [...top, ...side(B, tip, f.jag[0], f.jag[1]), tip, ...side(tip, A, f.jag[2], f.jag[3])];
}

const n1 = (v) => Math.round(v * 10) / 10;

export function polyD(pts) {
  return pts.length ? 'M' + pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'Z' : '';
}

export function sheetD(ys, W, H, off) {
  let d = 'M-20 -20L' + (W + 20) + ' -20';
  for (let i = ys.length - 1; i >= 0; i--) {
    d += 'L' + n1(XS[i] * W) + ' ' + n1(ys[i] * H - (off ? off[i] : 0));
  }
  return d + 'Z';
}

export function mixHex(a, b, t) {
  const p = (h) => {
    const s = h.replace('#', '');
    const f =
      s.length === 3
        ? s
            .split('')
            .map((c) => c + c)
            .join('')
        : s.padEnd(6, '0').slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) || 0);
  };
  const x = p(a);
  const y = p(b);
  const k = clamp01(t);
  return (
    '#' +
    x
      .map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0'))
      .join('')
  );
}

const P = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

function Icon({ name }) {
  const svg = (children, filled) => (
    <svg viewBox="0 0 24 24" className="tpf-ico" aria-hidden="true" {...(filled ? { fill: 'currentColor' } : P)}>
      {children}
    </svg>
  );
  switch (name) {
    case 'chevL':
      return svg(<path d="M14.5 5.5 8 12l6.5 6.5" />);
    case 'arrow':
      return svg(<path d="M5 12h13M13 6.5 18.5 12 13 17.5" />);
    case 'check':
      return svg(<path d="m5.5 12.5 4 4 9-9.5" />);
    case 'copy':
      return svg(
        <>
          <path d="M13.5 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h10a2.5 2.5 0 0 0 2.5-2.5v-6.5" />
          <circle cx="18.5" cy="5.5" r="2.3" />
        </>
      );
    case 'squiggle':
      return svg(<path d="M3.5 15c1.8-3.2 3.6-3.2 5.4 0s3.6 3.2 5.4 0 3.6-3.2 5.4 0" />);
    case 'doc':
      return svg(
        <>
          <path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8z" />
          <path d="M14 3.5V8h4.5M8.8 12.5h6.4M8.8 16h4.2" />
        </>
      );
    case 'chat':
      return svg(
        <path
          fillRule="evenodd"
          d="M12 3C7 3 3.2 6.6 3.2 11.2c0 2.5 1.1 4.6 2.9 6.1v3.4l3.2-1.8c.8.2 1.8.4 2.7.4 5 0 8.8-3.6 8.8-8.1S17 3 12 3zm-4 9.4a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm4 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6zm4 0a1.3 1.3 0 1 1 0-2.6 1.3 1.3 0 0 1 0 2.6z"
        />,
        true
      );
    case 'ig':
      return svg(
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="3.8" />
          <circle cx="17.1" cy="6.9" r=".6" fill="currentColor" />
        </>
      );
    case 'globe':
      return svg(
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z" />
        </>
      );
    case 'mail':
      return svg(
        <>
          <rect x="3.5" y="5.5" width="17" height="13" rx="2.5" />
          <path d="m4.5 7 7.5 6 7.5-6" />
        </>
      );
    case 'shield':
      return svg(
        <path
          fillRule="evenodd"
          d="M6.5 2.5h11a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4h-11a4 4 0 0 1-4-4v-11a4 4 0 0 1 4-4zM12 6.2 7.6 7.8v3.6c0 2.9 1.9 5.2 4.4 6.2 2.5-1 4.4-3.3 4.4-6.2V7.8zm-2 5.8 1.4 1.4 2.8-2.9"
        />,
        true
      );
    default:
      return svg(
        <path d="M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" />
      );
  }
}

function Seal() {
  let d = '';
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 8.6 : 10;
    d += (i ? 'L' : 'M') + (12 + Math.cos(a) * r).toFixed(2) + ' ' + (12 + Math.sin(a) * r).toFixed(2);
  }
  return (
    <svg viewBox="0 0 24 24" className="tpf-seal" aria-hidden="true">
      <path d={d + 'Z'} fill="currentColor" strokeLinejoin="round" stroke="currentColor" strokeWidth="2.2" />
      <path
        d="m8.3 12.2 2.5 2.5 5-5.2"
        fill="none"
        stroke="var(--tpf-sheet)"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ClockDisplay({ zone, label }) {
  const [t, setT] = React.useState(['--', '--']);
  React.useEffect(() => {
    let f;
    try {
      f = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        timeZone: zone,
      });
    } catch {
      f = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    }
    const tick = () => setT(f.format(new Date()).split(':'));
    tick();
    const id = window.setInterval(tick, 10000);
    return () => clearInterval(id);
  }, [zone]);
  return (
    <span className="tpf-clock">
      {label} {t[0]}
      <i aria-hidden="true">:</i>
      {t[1]}
    </span>
  );
}

function Pin({ base, id }) {
  const hi = mixHex(base, '#ffffff', 0.62);
  const mid = base;
  const lo = mixHex(base, '#000000', 0.42);
  const deep = mixHex(base, '#000000', 0.66);
  const t = { transition: 'stop-color .7s ease' };
  const side = (gid) => (
    <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" style={{ ...t, stopColor: lo }} />
      <stop offset=".24" style={{ ...t, stopColor: mid }} />
      <stop offset=".4" style={{ ...t, stopColor: hi }} />
      <stop offset=".58" style={{ ...t, stopColor: mid }} />
      <stop offset="1" style={{ ...t, stopColor: deep }} />
    </linearGradient>
  );
  return (
    <svg viewBox="0 0 100 200" className="tpf-pin-svg" aria-hidden="true">
      <defs>
        {side(id + 's')}
        <radialGradient id={id + 't'} cx=".38" cy=".3" r=".8">
          <stop offset="0" style={{ ...t, stopColor: hi }} />
          <stop offset=".55" style={{ ...t, stopColor: mid }} />
          <stop offset="1" style={{ ...t, stopColor: lo }} />
        </radialGradient>
        <linearGradient id={id + 'n'} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#5b616b" />
          <stop offset=".4" stopColor="#f4f5f7" />
          <stop offset=".7" stopColor="#a3a9b2" />
          <stop offset="1" stopColor="#4a4f57" />
        </linearGradient>
        <filter id={id + 'b'} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.4" />
        </filter>
      </defs>
      <path d="M48.3 112h3.4l-.7 76-1 4-1-4z" fill={'url(#' + id + 'n)'} />
      <ellipse cx="50" cy="191.5" rx="3.2" ry="1.1" fill="#07261c" opacity=".35" />
      <path d="M28 103v6.5a22 7 0 0 0 44 0V103z" fill={'url(#' + id + 's)'} />
      <ellipse cx="50" cy="103" rx="22" ry="7" fill={'url(#' + id + 't)'} />
      <path
        d="M41.5 38c1.6 16 4.6 26 3 36-1.8 10-13 19-14.6 29h40.2c-1.6-10-12.8-19-14.6-29-1.6-10 1.4-20 3-36z"
        fill={'url(#' + id + 's)'}
      />
      <path d="M16 22v14a34 13 0 0 0 68 0V22z" fill={'url(#' + id + 's)'} />
      <ellipse cx="50" cy="22" rx="34" ry="13" fill={'url(#' + id + 't)'} />
      <ellipse cx="50" cy="22" rx="33" ry="12.3" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth=".8" />
      <ellipse cx="37" cy="17.5" rx="12" ry="4" fill="#fff" opacity=".7" filter={'url(#' + id + 'b)'} />
      <path
        d="M22 38c4 4.5 9.5 6.4 15 7"
        stroke="#fff"
        strokeOpacity=".35"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        filter={'url(#' + id + 'b)'}
      />
      <path d="M45 50c.8 8 1.6 14 .8 22" stroke="#fff" strokeOpacity=".45" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function useReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => setReduced(mq.matches);
    onMq();
    mq.addEventListener('change', onMq);
    return () => mq.removeEventListener('change', onMq);
  }, []);
  return reduced;
}

const CSS =
  '.tpf{position:relative;overflow:hidden;container-type:size;min-height:600px;background:var(--tpf-sheet);color:var(--tpf-on-sheet);font-family:var(--tpf-sans);isolation:isolate;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;--ease:cubic-bezier(.22,1,.36,1);--fs:max(12px,1.85cqmin)}' +
  '.tpf *,.tpf *::before,.tpf *::after{box-sizing:border-box}' +
  ':where(.tpf) a{color:inherit;text-decoration:none}' +
  ':where(.tpf) button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer}' +
  ':where(.tpf) input{font:inherit;color:inherit;background:none;border:0;margin:0;outline:none}' +
  ':where(.tpf) :focus-visible{outline:1.5px solid currentColor;outline-offset:4px;border-radius:4px}' +
  '.tpf-stage{position:absolute;left:0;top:0;max-width:none;display:block;pointer-events:none;z-index:0}' +
  '.tpf.is-hit .tpf-sheet-g{animation:tpf-hit .32s cubic-bezier(.3,.7,.4,1)}' +
  '.tpf-sheet{fill:var(--tpf-sheet)}.tpf-paper{fill:var(--tpf-paper)}.tpf-rim{fill:var(--tpf-rim)}' +
  '.tpf-ico{width:1.35em;height:1.35em;display:block;max-width:none;flex:none}' +
  '.tpf-seal{width:100%;height:100%;display:block;max-width:none}' +
  '.tpf-z{position:absolute;z-index:2}' +
  '.tpf-ink{color:var(--tpf-on-paper)}' +
  '.tpf-h{transition:opacity .7s var(--ease),translate .8s var(--ease),filter .7s var(--ease);transition-delay:calc(var(--i,0)*45ms)}' +
  '.tpf:not(.s1) .tpf-h{opacity:0;translate:0 10px;filter:blur(6px)}' +
  '.tpf-p{transition:opacity .8s var(--ease),translate .9s var(--ease),filter .8s var(--ease);transition-delay:calc(480ms + var(--i,0)*70ms)}' +
  '.tpf:not(.s3) .tpf-p{opacity:0;translate:0 18px;filter:blur(8px);transition-delay:0s}' +
  '.tpf-top{left:0;right:0;top:10.8%;transform:translateY(-50%);display:flex;align-items:center;justify-content:space-between;padding:0 11%;font-size:max(15px,2.5cqmin)}' +
  '.tpf-row{display:flex;align-items:center;gap:.55em}' +
  '.tpf-ib{display:grid;place-items:center;width:1.9em;height:1.9em;margin:-.3em;border-radius:50%;transition:transform .35s var(--ease),background-color .25s}' +
  '.tpf-ib:hover{transform:translateY(-2px);background:color-mix(in srgb,currentColor 14%,transparent)}' +
  '.tpf-ib:active{transform:scale(.9)}' +
  '.tpf-up .tpf-ico{transform:rotate(90deg)}' +
  '.tpf-logo{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center}' +
  '.tpf-mail{display:flex;align-items:center;gap:.6em;font-size:var(--fs);letter-spacing:.01em;padding:.35em .2em;transition:transform .35s var(--ease)}' +
  '.tpf-mail:hover{transform:translateY(-2px)}' +
  '.tpf-mail span{background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .4s var(--ease)}' +
  '.tpf-mail:hover span{background-size:100% 1px}' +
  '.tpf-mail .tpf-ico{width:1.5em;height:1.5em}' +
  '.tpf-toast{position:absolute;top:calc(100% + .5em);right:0;font-size:max(11px,1.6cqmin);letter-spacing:.04em;white-space:nowrap;padding:.35em .8em;border-radius:99px;background:var(--tpf-on-sheet);color:var(--tpf-sheet);opacity:0;transform:translateY(-4px);transition:opacity .25s,transform .35s var(--ease);pointer-events:none}' +
  '.tpf-toast.on{opacity:1;transform:none}' +
  '.tpf-news{left:50%;top:15.5%;width:max-content;transform:translateX(-50%);display:grid;justify-items:center;gap:max(10px,1.5cqmin);font-size:var(--fs)}' +
  '.tpf-pill{position:relative;display:flex;align-items:center;width:max(260px,40cqmin);height:max(40px,5.6cqmin);padding:0 .35em 0 1.2em;border-radius:99px;background:var(--tpf-on-sheet);color:var(--tpf-sheet);transition:box-shadow .3s var(--ease)}' +
  '.tpf-pill:focus-within{box-shadow:0 0 0 3px color-mix(in srgb,var(--tpf-on-sheet) 35%,transparent)}' +
  '.tpf-pill input{flex:1;min-width:0;height:100%;font-size:max(13px,2cqmin);transition:opacity .3s}' +
  '.tpf-pill input::placeholder{color:currentColor;opacity:.55}' +
  '.tpf-knob{display:grid;place-items:center;flex:none;height:calc(100% - .6em);aspect-ratio:1;border-radius:50%;background:var(--tpf-sheet);color:var(--tpf-on-sheet);box-shadow:inset 0 0 0 .22em color-mix(in srgb,var(--tpf-on-sheet) 30%,var(--tpf-sheet));transition:transform .45s cubic-bezier(.5,1.7,.4,1)}' +
  '.tpf-knob:hover{transform:translateX(2px) scale(1.06)}' +
  '.tpf-knob .tpf-ico{width:52%;height:52%}' +
  '.tpf-pill[data-sent=true] input{opacity:0}' +
  '.tpf-sent{position:absolute;left:1.2em;right:3em;top:0;bottom:0;display:flex;align-items:center;gap:.4em;font-size:max(13px,2cqmin);pointer-events:none;opacity:0;transition:opacity .4s}' +
  '.tpf-pill[data-sent=true] .tpf-sent{opacity:1}' +
  '.tpf-flank{top:22.4%;transform:translate(-50%,-50%);font-size:var(--fs);letter-spacing:.04em;white-space:nowrap;text-transform:uppercase}' +
  '.tpf-clock{font-variant-numeric:tabular-nums}.tpf-clock i{font-style:normal;animation:tpf-blink 2s steps(1) infinite}' +
  '.tpf-status{left:50%;top:30.6%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:.6em;font-size:max(13px,2.1cqmin);white-space:nowrap;letter-spacing:.01em}' +
  '.tpf-live{position:relative;width:.5em;height:.5em;border-radius:50%;background:currentColor}' +
  '.tpf-live::after{content:"";position:absolute;inset:0;border-radius:50%;border:1.5px solid currentColor;animation:tpf-ping 2.2s var(--ease) infinite}' +
  '.tpf a.tpf-status:hover span{text-decoration:underline;text-underline-offset:.2em}' +
  '.tpf-badge{left:50%;top:35.4%;transform:translate(-50%,-50%);width:max(15px,2.3cqmin);height:max(15px,2.3cqmin)}' +
  '.tpf-col{top:27.5%;display:grid;gap:max(5px,.9cqmin);font-size:var(--fs)}' +
  '.tpf-col.l{left:14%;justify-items:start}.tpf-col.r{right:14%;justify-items:end;text-align:right}' +
  '.tpf-col h3{all:unset;display:flex;align-items:center;gap:1em;margin-bottom:max(4px,.6cqmin);opacity:.75}' +
  '.tpf-col.r h3{flex-direction:row-reverse}' +
  '.tpf-col h3 .tpf-ico{width:1.1em;height:1.1em}' +
  '.tpf-col ul{all:unset;display:grid;gap:max(4px,.7cqmin);justify-items:inherit}' +
  '.tpf-col li{list-style:none}' +
  '.tpf-col li a{display:inline-block;transition:transform .35s var(--ease),opacity .25s}' +
  '.tpf-col.l li a:hover{transform:translateX(4px)}.tpf-col.r li a:hover{transform:translateX(-4px)}' +
  '.tpf-big{margin-top:max(6px,1cqmin);font-size:max(22px,4.2cqmin);font-weight:700;letter-spacing:-.025em;line-height:1;text-decoration:underline;text-decoration-thickness:max(1.5px,.04em);text-underline-offset:.12em;transition:text-underline-offset .35s var(--ease)}' +
  '.tpf .tpf-big:hover{text-underline-offset:.22em}' +
  '.tpf-pin{position:absolute;z-index:3;left:50%;top:64%;width:max(44px,8.8cqmin);height:max(88px,17.6cqmin);transform:translate(-50%,-100%);cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}' +
  '.tpf-pin:focus-visible{outline-offset:6px}' +
  '.tpf-tilt{position:absolute;inset:0;transform-origin:50% 100%;transform:rotate(calc(5deg + var(--tilt,0deg)));transition:transform .7s var(--ease)}' +
  '.tpf-drop,.tpf-body{position:absolute;inset:0;transform-origin:50% 100%}' +
  '.tpf-body{transition:transform .32s var(--ease)}' +
  '.tpf-pin-svg{position:absolute;inset:0;width:100%;height:100%;max-width:none;display:block;overflow:visible}' +
  '.tpf-shadow{position:absolute;right:50%;bottom:-.5%;width:150%;height:24%;transform-origin:100% 50%;transform:rotate(16deg);transition:transform .45s var(--ease),opacity .45s}' +
  '.tpf-shadow::before,.tpf-shadow::after{content:"";position:absolute;top:50%;border-radius:50%;transform:translateY(-50%)}' +
  '.tpf-shadow::before{right:0;width:100%;height:24%;background:linear-gradient(90deg,transparent,rgba(6,35,25,.26) 60%,rgba(6,35,25,.42));filter:blur(2px)}' +
  '.tpf-shadow::after{left:-6%;width:60%;height:100%;background:radial-gradient(closest-side,rgba(6,35,25,.22),transparent);filter:blur(3px)}' +
  '.tpf:not(.s2) .tpf-pin{opacity:0;pointer-events:none}' +
  '.tpf.s2 .tpf-drop{animation:tpf-drop .62s cubic-bezier(.5,0,.75,0) both}' +
  '.tpf.s2 .tpf-shadow{animation:tpf-shade .62s cubic-bezier(.5,0,.75,0) both}' +
  '.tpf-pin:hover .tpf-body{transform:translateY(-3%)}' +
  '.tpf-pin:hover .tpf-shadow{transform:rotate(16deg) translateX(-5%) scaleX(1.06)}' +
  '.tpf-pin[data-pin=lift] .tpf-body{transform:translateY(-22%) rotate(-10deg);transition-duration:.3s}' +
  '.tpf-pin[data-pin=lift] .tpf-shadow{transform:rotate(16deg) translateX(-26%) scale(1.25);opacity:.55}' +
  '.tpf-pin[data-pin=stab] .tpf-body{animation:tpf-stab .42s cubic-bezier(.55,0,.8,.2) both}' +
  '.tpf-brand{left:50%;top:67%;width:max-content;transform:translateX(-50%);display:grid;justify-items:stretch}' +
  '.tpf-brand-top{display:flex;align-items:center;justify-content:space-between;gap:1em;padding:0 .2em 0 .5em}' +
  '.tpf-eye{font-size:max(13px,2.2cqmin);font-weight:600;letter-spacing:-.01em;background:linear-gradient(90deg,var(--tpf-on-paper),color-mix(in srgb,var(--tpf-on-paper) 40%,var(--tpf-paper)));-webkit-background-clip:text;background-clip:text;color:transparent}' +
  '.tpf-bub{display:inline-flex;align-items:center;gap:.5em;height:1.7em;padding:0 .55em;border-radius:99px;background:color-mix(in srgb,var(--tpf-on-paper) 11%,var(--tpf-paper));font-size:max(11px,1.6cqmin);overflow:hidden;transition:padding .45s var(--ease)}' +
  '.tpf-dots{display:flex;gap:.22em}' +
  '.tpf-dots i{width:.38em;height:.38em;border-radius:50%;background:color-mix(in srgb,var(--tpf-on-paper) 45%,var(--tpf-paper));animation:tpf-dot 1.2s ease-in-out infinite}' +
  '.tpf-dots i:nth-child(2){animation-delay:.15s}.tpf-dots i:nth-child(3){animation-delay:.3s}' +
  '.tpf-bub b{font-weight:600;max-width:0;opacity:0;white-space:nowrap;transition:max-width .5s var(--ease),opacity .3s}' +
  '.tpf-bub:hover,.tpf-bub:focus-visible{padding:0 .8em}' +
  '.tpf-bub:hover b,.tpf-bub:focus-visible b{max-width:8em;opacity:1}' +
  '.tpf-word{display:block;overflow:hidden;padding:0 .04em .14em;font-size:max(38px,min(11.5cqmin,13.5cqw));font-weight:800;letter-spacing:-.045em;line-height:.98;white-space:nowrap}' +
  '.tpf-word span{display:block;position:relative;transition:transform 1s var(--ease) .5s}' +
  '.tpf-word span::after{content:"";position:absolute;left:.02em;right:.04em;bottom:-.02em;height:max(2px,.045em);background:currentColor;transform-origin:0 50%;transition:transform .9s var(--ease) 1.05s,height .3s var(--ease)}' +
  '.tpf:not(.s3) .tpf-word span{transform:translateY(125%);transition-delay:0s}' +
  '.tpf:not(.s3) .tpf-word span::after{transform:scaleX(0);transition-delay:0s}' +
  '.tpf-word:hover span::after{height:max(4px,.075em)}' +
  '.tpf-side{top:76%;display:grid;justify-items:center;gap:max(8px,1.6cqmin);font-size:max(12px,1.9cqmin);font-weight:600;transform:translateX(-50%)}' +
  '.tpf-side .tpf-ico{width:1.35em;height:1.35em;transition:transform .35s var(--ease)}' +
  '.tpf-side:hover .tpf-ico{transform:translateY(-2px) rotate(-8deg)}' +
  '.tpf-side span{background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .4s var(--ease)}' +
  '.tpf-side:hover span{background-size:100% 1px}' +
  '.tpf-foot{left:0;right:0;bottom:5%;display:flex;align-items:center;justify-content:space-between;gap:1.5em;padding:0 12%;font-size:max(11px,1.75cqmin);font-weight:500}' +
  '.tpf-credit{position:absolute;left:50%;transform:translateX(-50%);font-size:max(10px,1.35cqmin);letter-spacing:.08em;text-transform:uppercase;opacity:.65;white-space:nowrap}' +
  '.tpf-handle:hover{text-decoration:underline;text-underline-offset:.2em}' +
  '@container (max-width: 640px){' +
  '.tpf-top{padding:0 6%}.tpf-flank,.tpf-mail span{display:none}' +
  '.tpf-news{top:16%}.tpf-pill{width:min(82cqw,310px)}' +
  '.tpf-status{top:29%}.tpf-badge{top:33.5%}' +
  '.tpf-col{top:36.5%}.tpf-col.l{left:6%}.tpf-col.r{right:6%}.tpf-col li:nth-child(n+3){display:none}' +
  '.tpf-side{top:85.5%}.tpf-side.l{left:16%!important}.tpf-side.r{left:84%!important}' +
  '.tpf-foot{padding:0 6%;bottom:3.5%}.tpf-credit{bottom:2.4em}' +
  '}' +
  '@keyframes tpf-hit{0%{transform:translateY(0)}30%{transform:translateY(2px)}60%{transform:translateY(-.5px)}100%{transform:translateY(0)}}' +
  '@keyframes tpf-drop{0%{transform:translateY(-62cqh) rotate(-28deg) scale(1.5);opacity:0}25%{opacity:1}80%{transform:translateY(0) rotate(3deg) scale(1)}90%{transform:scale(1.04,.95)}100%{transform:none;opacity:1}}' +
  '@keyframes tpf-shade{0%{transform:rotate(16deg) translateX(-60%) scale(2.4);opacity:0}80%{transform:rotate(16deg);opacity:1}100%{transform:rotate(16deg);opacity:1}}' +
  '@keyframes tpf-stab{0%{transform:translateY(-22%) rotate(-10deg)}70%{transform:translateY(1.5%) rotate(1deg)}100%{transform:none}}' +
  '@keyframes tpf-dot{0%,60%,100%{transform:translateY(0);opacity:.55}30%{transform:translateY(-2.5px);opacity:1}}' +
  '@keyframes tpf-blink{0%{opacity:1}50%{opacity:.25}}' +
  '@keyframes tpf-ping{0%{transform:scale(1);opacity:.9}80%,100%{transform:scale(2.6);opacity:0}}' +
  '@media (prefers-reduced-motion: reduce){.tpf *,.tpf *::before,.tpf *::after{animation:none!important;transition-duration:.01s!important;transition-delay:0s!important}}';

function A({ href, className, label, children, style }) {
  const onClick = (e) => {
    if (!href || href === '#') e.preventDefault();
  };
  const out = !!href && /^https?:/.test(href);
  return (
    <a
      href={href || '#'}
      className={className}
      aria-label={label}
      title={label}
      onClick={onClick}
      style={style}
      {...(out ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      {children}
    </a>
  );
}

export function PushpinTearFooter({
  brand = 'polisoccer.',
  name = 'Politeknik Negeri Lampung',
  logo,
  logoHref = '/',
  socials = [],
  email = 'minisoccer@polinela.ac.id',
  newsletter = { label: 'Info promo & jadwal turnamen terbaru', placeholder: 'email@kamu.com' },
  status = { label: 'Lapangan beroperasi setiap hari', href: '/#jadwal' },
  mark = 'POLINELA / 2026',
  timeZone = 'Asia/Jakarta',
  timeLabel = 'WIB',
  columns = [],
  chat = { label: 'chat wa', href: '#kontak' },
  sideLinks = [],
  copyright = '© 2026 POLISOCCER',
  credit = 'Politeknik Negeri Lampung',
  handle = { label: '@polisoccer.polinela', href: '/#jadwal' },
  sheet = '#0F7D55',
  paper = '#F4FBF7',
  sheetInk = '#ffffff',
  paperInk = '#0E3A32',
  seed = 7,
  height = 'clamp(640px, 92svh, 860px)',
  fontSans = '"Plus Jakarta Sans", "Inter", system-ui, sans-serif',
  onSubscribe,
  onRepin,
  className = '',
}) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const rootRef = React.useRef(null);
  const svgRef = React.useRef(null);
  const sheetRef = React.useRef(null);
  const rimRef = React.useRef(null);
  const flapRefs = React.useRef([]);
  const gradRefs = React.useRef([]);
  const pinRef = React.useRef(null);
  const timers = React.useRef([]);

  const still = useReducedMotion();
  const [stage, setStage] = React.useState(0);
  const [hit, setHit] = React.useState(false);
  const [visible, setVisible] = React.useState(false);
  const [pin, setPin] = React.useState('idle');
  const [sent, setSent] = React.useState(false);
  const [address, setAddress] = React.useState('');
  const [toast, setToast] = React.useState('');
  const [grain, setGrain] = React.useState('');

  const s = React.useRef({
    W: 0,
    H: 0,
    tear: makeTear(seed),
    prev: null,
    from: [],
    ys: [],
    mode: 'wait',
    t0: 0,
    dur: 1,
    raf: 0,
    px: -1e4,
    py: -1e4,
    lift: new Array(FLAPS).fill(0),
    still: false,
    busy: false,
    seed,
  }).current;
  s.still = still;

  const later = (fn, ms) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  const frame = React.useCallback(
    (now) => {
      s.raf = 0;
      const { W, H, tear } = s;
      if (!W || !H) return;
      let busy = false;
      let ys;
      const open = new Array(FLAPS).fill(1);
      const openOld = new Array(FLAPS).fill(0);
      if (s.mode === 'wait') {
        ys = tear.ys.map(() => START);
        open.fill(0);
      } else if (s.mode === 'intro') {
        const p = (now - s.t0) / s.dur;
        ys = introYs(tear, Math.min(1, p));
        tear.flaps.forEach((f, k) => (open[k] = flapOpen(tear, f, Math.min(1, p))));
        if (p >= 1) s.mode = 'rest';
        else busy = true;
      } else if (s.mode === 'morph') {
        const p = (now - s.t0) / s.dur;
        ys = morphYs(s.from, tear, Math.min(1, p));
        open.fill(easeTear((p - 0.5) / 0.5));
        openOld.fill(1 - easeInOut(p / 0.35));
        if (p >= 1) s.mode = 'rest';
        else busy = true;
      } else {
        ys = tear.ys;
      }
      s.ys = ys;

      tear.flaps.forEach((f, k) => {
        const b = Math.min(ys.length - 1, f.at + f.span);
        const mx = ((XS[f.at] + XS[b]) / 2) * W;
        const my = ((ys[f.at] + ys[b]) / 2) * H;
        const target = s.still
          ? 0
          : clamp01(1 - Math.hypot(s.px - mx, s.py - my) / (0.2 * Math.max(W, 520)));
        s.lift[k] += (target - s.lift[k]) * 0.14;
        if (Math.abs(target - s.lift[k]) > 0.003) busy = true;
        open[k] *= 1 + 0.32 * s.lift[k];
      });

      sheetRef.current?.setAttribute('d', sheetD(ys, W, H, tear.rim));
      rimRef.current?.setAttribute('d', sheetD(ys, W, H));

      const draw = (k, f, o) => {
        const el = flapRefs.current[k];
        const g = gradRefs.current[k];
        if (!el || !g) return;
        if (!f || o < 0.01) return el.setAttribute('d', '');
        const pts = flapPoly(ys, f, W, H, o);
        el.setAttribute('d', polyD(pts));
        const b = Math.min(ys.length - 1, f.at + f.span);
        const tip = pts[f.span + 3];
        g.setAttribute('x1', String(((XS[f.at] + XS[b]) / 2) * W));
        g.setAttribute('y1', String(((ys[f.at] + ys[b]) / 2) * H));
        g.setAttribute('x2', String(tip[0]));
        g.setAttribute('y2', String(tip[1]));
      };
      for (let k = 0; k < FLAPS; k++) {
        draw(k, tear.flaps[k], open[k]);
        draw(FLAPS + k, s.prev?.flaps[k], openOld[k]);
      }
      if (busy) s.raf = requestAnimationFrame(frame);
    },
    [s]
  );

  const kick = React.useCallback(() => {
    if (!s.raf && typeof requestAnimationFrame !== 'undefined') s.raf = requestAnimationFrame(frame);
  }, [s, frame]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      s.W = el.clientWidth;
      s.H = el.clientHeight;
      const svg = svgRef.current;
      if (svg) {
        svg.setAttribute('width', String(s.W));
        svg.setAttribute('height', String(s.H));
        svg.setAttribute('viewBox', '0 0 ' + s.W + ' ' + s.H);
      }
      kick();
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(s.raf);
      s.raf = 0;
    };
  }, [s, kick]);

  React.useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return setVisible(true);
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  React.useEffect(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 160;
    const g = c.getContext('2d');
    if (!g) return;
    const img = g.createImageData(160, 160);
    const r = rng(42);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r() < 0.5 ? 0 : 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = Math.floor(r() * 44);
    }
    g.putImageData(img, 0, 0);
    setGrain(c.toDataURL());
  }, []);

  React.useEffect(() => {
    if (!visible || stage > 0) return;
    if (still) {
      setStage(3);
      s.mode = 'rest';
      kick();
      return;
    }
    setStage(1);
    later(() => setStage(2), 540);
    later(() => {
      setHit(true);
      setStage(3);
      s.mode = 'intro';
      s.t0 = performance.now();
      s.dur = 1450;
      kick();
    }, 1020);
    later(() => setHit(false), 1360);
  }, [visible, stage, still, s, kick]);

  React.useEffect(
    () => () => {
      timers.current.forEach((id) => clearTimeout(id));
    },
    []
  );

  React.useEffect(() => {
    if (seed === s.seed) return;
    s.seed = seed;
    s.prev = s.tear;
    s.from = s.ys.length ? s.ys : s.tear.ys;
    s.tear = makeTear(seed);
    if (s.mode !== 'wait') {
      s.mode = still ? 'rest' : 'morph';
      s.t0 = performance.now();
      s.dur = 1100;
    }
    kick();
  }, [seed, still, s, kick]);

  const onPointerMove = (e) => {
    const el = rootRef.current;
    if (!el || s.still) return;
    const r = el.getBoundingClientRect();
    s.px = e.clientX - r.left;
    s.py = e.clientY - r.top;
    const tilt = Math.max(-9, Math.min(9, (s.px / r.width - 0.5) * 18));
    pinRef.current?.style.setProperty('--tilt', tilt.toFixed(2) + 'deg');
    kick();
  };

  const onPointerLeave = () => {
    s.px = s.py = -1e4;
    pinRef.current?.style.setProperty('--tilt', '0deg');
    kick();
  };

  const repin = () => {
    if (s.busy || stage < 3) return;
    const next = s.seed + 1;
    const swap = () => {
      s.seed = next;
      s.prev = s.tear;
      s.from = s.ys.length ? s.ys : s.tear.ys;
      s.tear = makeTear(next);
    };
    if (still) {
      swap();
      s.prev = null;
      s.mode = 'rest';
      kick();
      onRepin?.(next);
      return;
    }
    s.busy = true;
    setPin('lift');
    later(() => {
      swap();
      s.mode = 'morph';
      s.t0 = performance.now();
      s.dur = 1150;
      kick();
    }, 300);
    later(() => setPin('stab'), 1280);
    later(() => {
      setPin('idle');
      s.busy = false;
      onRepin?.(next);
    }, 1720);
  };

  const flash = (msg) => {
    setToast(msg);
    later(() => setToast(''), 1600);
  };

  const copyEmail = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(email).then(
        () => flash('Email disalin'),
        () => flash(email)
      );
    } else {
      flash(email);
    }
  };

  const toTop = () => window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });

  const submit = (e) => {
    e.preventDefault();
    const v = address.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return flash('Periksa format email');
    setSent(true);
    onSubscribe?.(v);
  };

  const pinBase = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(sheet) ? sheet : '#0F7D55';
  const flapBase = mixHex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(paper) ? paper : '#F4FBF7', '#ffffff', 0.35);
  const vars = {
    height: typeof height === 'number' ? height + 'px' : height,
    '--tpf-sheet': sheet,
    '--tpf-paper': paper,
    '--tpf-on-sheet': sheetInk,
    '--tpf-on-paper': paperInk ?? sheet,
    '--tpf-rim': mixHex(flapBase, '#ffffff', 0.6),
    '--tpf-sans': fontSans,
  };

  const mailto = 'mailto:' + email;
  const cols = columns.slice(0, 2);
  const H = (i) => ({ '--i': i });

  const cls = [
    'tpf',
    stage >= 1 && 's1',
    stage >= 2 && 's2',
    stage >= 3 && 's3',
    hit && 'is-hit',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <footer
      id="kontak"
      ref={rootRef}
      className={cls}
      style={vars}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      <style>{CSS}</style>

      <svg ref={svgRef} className="tpf-stage" aria-hidden="true">
        <defs>
          <radialGradient id={uid + 'v'} cx=".5" cy=".78" r=".75">
            <stop offset=".45" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#082e21" stopOpacity=".08" />
          </radialGradient>
          <linearGradient id={uid + 'l'} x1="0" y1="0" x2=".35" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity=".14" />
            <stop offset=".55" stopColor="#fff" stopOpacity="0" />
            <stop offset="1" stopColor="#041e15" stopOpacity=".18" />
          </linearGradient>
          {grain && (
            <pattern id={uid + 'g'} width="160" height="160" patternUnits="userSpaceOnUse">
              <image href={grain} width="160" height="160" />
            </pattern>
          )}
          <filter id={uid + 'd'} x="-5%" y="-5%" width="110%" height="120%">
            <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#06261b" floodOpacity=".32" />
          </filter>
          <filter id={uid + 'f'} x="-30%" y="-30%" width="160%" height="170%">
            <feDropShadow dx="-2" dy="4" stdDeviation="4" floodColor="#06261b" floodOpacity=".28" />
          </filter>
          {Array.from({ length: FLAPS * 2 }, (_, k) => (
            <linearGradient
              key={k}
              id={uid + 'fg' + k}
              ref={(el) => {
                gradRefs.current[k] = el;
              }}
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0" stopColor={mixHex(flapBase, '#0d3629', 0.34)} />
              <stop offset=".5" stopColor={mixHex(flapBase, '#0d3629', 0.08)} />
              <stop offset="1" stopColor="#ffffff" />
            </linearGradient>
          ))}
          <path id={uid + 's'} ref={sheetRef} />
        </defs>
        <rect className="tpf-paper" width="100%" height="100%" />
        <rect width="100%" height="100%" fill={'url(#' + uid + 'v)'} style={{ mixBlendMode: 'multiply' }} />
        {grain && <rect width="100%" height="100%" fill={'url(#' + uid + 'g)'} opacity=".28" />}
        <g className="tpf-sheet-g" filter={'url(#' + uid + 'd)'}>
          <path ref={rimRef} className="tpf-rim" />
          <use href={'#' + uid + 's'} className="tpf-sheet" />
        </g>
        <use href={'#' + uid + 's'} fill={'url(#' + uid + 'l)'} />
        {grain && <use href={'#' + uid + 's'} fill={'url(#' + uid + 'g)'} opacity=".45" />}
        <g filter={'url(#' + uid + 'f)'}>
          {Array.from({ length: FLAPS * 2 }, (_, k) => (
            <path
              key={k}
              ref={(el) => {
                flapRefs.current[k] = el;
              }}
              fill={'url(#' + uid + 'fg' + k + ')'}
            />
          ))}
        </g>
      </svg>

      {/* Top Bar */}
      <div className="tpf-z tpf-top">
        <div className="tpf-row tpf-h" style={H(0)}>
          <button
            type="button"
            className="tpf-ib tpf-up"
            onClick={toTop}
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
          >
            <Icon name="chevL" />
          </button>
          <span style={{ width: '.5em' }} />
          {socials.map((l, i) => (
            <A key={i} href={l.href} className="tpf-ib" label={l.label}>
              <Icon name={l.icon} />
            </A>
          ))}
        </div>

        <A href={logoHref} className="tpf-logo tpf-h" label={name} style={H(1)}>
          {logo}
        </A>

        <div className="tpf-h" style={{ ...H(2), position: 'relative' }}>
          <button
            type="button"
            className="tpf-mail"
            onClick={copyEmail}
            aria-label={'Salin ' + email}
            title="Salin email"
          >
            <span>{email}</span>
            <Icon name="copy" />
          </button>
          <span className={'tpf-toast' + (toast ? ' on' : '')} role="status" aria-live="polite">
            {toast}
          </span>
        </div>
      </div>

      {/* Newsletter / Promo Subscription */}
      {newsletter && (
        <form className="tpf-z tpf-news tpf-h" style={H(3)} onSubmit={submit}>
          <label htmlFor={uid + 'e'}>{newsletter.label}</label>
          <div className="tpf-pill" data-sent={sent}>
            <input
              id={uid + 'e'}
              type="email"
              placeholder={newsletter.placeholder ?? 'email@kamu.com'}
              autoComplete="email"
              value={address}
              disabled={sent}
              onChange={(e) => setAddress(e.target.value)}
            />
            <span className="tpf-sent" aria-live="polite">
              {sent ? (
                <>
                  <Icon name="check" /> Terima kasih, terdaftar!
                </>
              ) : null}
            </span>
            <button type="submit" className="tpf-knob" aria-label="Berlangganan" disabled={sent}>
              <Icon name={sent ? 'check' : 'arrow'} />
            </button>
          </div>
        </form>
      )}

      {mark && (
        <span className="tpf-z tpf-flank tpf-h" style={{ ...H(4), left: '22%' }}>
          {mark}
        </span>
      )}
      {timeZone && (
        <span className="tpf-z tpf-flank tpf-h" style={{ ...H(4), left: '78%' }} title={'Waktu lokal · ' + timeZone}>
          <ClockDisplay zone={timeZone} label={timeLabel} />
        </span>
      )}

      {status && (
        <>
          <A href={status.href ?? mailto} className="tpf-z tpf-status tpf-h" style={H(5)}>
            <i className="tpf-live" aria-hidden="true" />
            <span>{status.label}</span>
          </A>
          <span className="tpf-z tpf-badge" aria-hidden="true">
            <span className="tpf-h" style={{ ...H(6), display: 'block', width: '100%', height: '100%' }}>
              <Seal />
            </span>
          </span>
        </>
      )}

      {cols.map((c, i) => (
        <nav
          key={i}
          className={'tpf-z tpf-col tpf-h ' + (i ? 'r' : 'l')}
          style={H(6 + i)}
          aria-label={c.title}
        >
          <h3>
            {c.title}
            <Icon name="squiggle" />
          </h3>
          <ul>
            {c.links.map((l, j) => (
              <li key={j}>
                <A href={l.href}>{l.label}</A>
              </li>
            ))}
          </ul>
          {(() => {
            const cta = c.cta ?? (i ? { label: 'hubungi.', href: mailto } : null);
            return cta ? (
              <A href={cta.href} className="tpf-big">
                {cta.label}
              </A>
            ) : null;
          })()}
        </nav>
      ))}

      {/* Interactive Pushpin */}
      <button
        ref={pinRef}
        type="button"
        className="tpf-pin"
        data-pin={pin}
        onClick={repin}
        aria-label="Klik paku untuk merobek tepi baru"
        title="Klik paku untuk merobek tepi baru"
      >
        <span className="tpf-shadow" aria-hidden="true" />
        <span className="tpf-tilt">
          <span className="tpf-drop">
            <span className="tpf-body">
              <Pin base={pinBase} id={uid + 'p'} />
            </span>
          </span>
        </span>
      </button>

      {/* Printed on the Paper Underneath */}
      <div className="tpf-z tpf-brand tpf-ink">
        <div className="tpf-brand-top tpf-p" style={H(0)}>
          <span className="tpf-eye">{name}</span>
          {chat && (
            <A href={chat.href ?? mailto} className="tpf-bub" label={chat.label}>
              <span className="tpf-dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <b>{chat.label}</b>
            </A>
          )}
        </div>
        <A href={logoHref} className="tpf-word" label={name}>
          <span>{brand}</span>
        </A>
      </div>

      {sideLinks.slice(0, 2).map((l, i) => (
        <A
          key={i}
          href={l.href}
          className={'tpf-z tpf-side tpf-ink tpf-p ' + (i ? 'r' : 'l')}
          label={l.label}
          style={{ ...H(1 + i), left: i ? '73.5%' : '26.5%' }}
        >
          <span>{l.label}</span>
          <Icon name={l.icon} />
        </A>
      ))}

      <div className="tpf-z tpf-foot tpf-ink">
        <span className="tpf-p" style={H(3)}>
          {copyright}
        </span>
        {credit && (
          <span className="tpf-credit tpf-p" style={H(4)}>
            {credit}
          </span>
        )}
        <A href={handle.href} className="tpf-handle tpf-p" style={H(5)}>
          {handle.label}
        </A>
      </div>
    </footer>
  );
}

export default PushpinTearFooter;
