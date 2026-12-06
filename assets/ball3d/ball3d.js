/*
  ball3d.js — a 3D volleyball drawn on a <canvas>, no libraries.
  Every pixel is ray-cast onto a sphere; the panel pattern (6 faces x 3 strips, like a real
  volleyball) comes from projecting the point onto a cube. It spins by itself, bounces softly,
  and can be turned with a finger or the mouse. Off screen it stops drawing; under
  prefers-reduced-motion it draws one still frame.
    <canvas class="ball3d" data-ball3d></canvas>
*/
const PALETTE = [
  [90, 185, 252],   // blue (the page accent)
  [245, 246, 248],  // white
  [250, 204, 64],   // gold
];
const reducedQ = matchMedia('(prefers-reduced-motion: reduce)');

function rotMatrix(ax, ay) {
  const cx = Math.cos(ax), sx = Math.sin(ax), cy = Math.cos(ay), sy = Math.sin(ay);
  // R = Rx(ax) * Ry(ay); rows
  return [
    cy, 0, sy,
    sx * sy, cx, -sx * cy,
    -cx * sy, sx, cx * cy,
  ];
}

function mount(canvas) {
  const ctx = canvas.getContext('2d');
  const L = (() => { const v = [-0.55, -0.65, 0.75]; const n = Math.hypot(...v); return v.map(c => c / n); })();
  const H = (() => { const v = [L[0], L[1], L[2] + 1]; const n = Math.hypot(...v); return v.map(c => c / n); })();
  let W = 0, img = null, ax = 0.45, ay = 0, vx = 0, vy = 0.9, drag = null, last = 0, t = 0, raf = 0, visible = true;

  function size() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const css = canvas.clientWidth || 260;
    W = Math.max(64, Math.round(css * dpr));
    canvas.width = W; canvas.height = W;
    img = ctx.createImageData(W, W);
  }

  function draw() {
    const d = img.data;
    d.fill(0);
    const bounce = reducedQ.matches ? 0 : Math.abs(Math.sin(t * 2.2));
    const r = W * 0.36;
    const cx = W / 2, cy = W * 0.44 - bounce * W * 0.08 + W * 0.04;
    const m = rotMatrix(ax, ay);
    const seam = 0.035;
    const y0 = Math.max(0, Math.floor(cy - r - 1)), y1 = Math.min(W - 1, Math.ceil(cy + r + 1));
    const x0 = Math.max(0, Math.floor(cx - r - 1)), x1 = Math.min(W - 1, Math.ceil(cx + r + 1));
    for (let py = y0; py <= y1; py++) {
      const ny = (py + 0.5 - cy) / r;
      for (let px = x0; px <= x1; px++) {
        const nx = (px + 0.5 - cx) / r;
        const rr = nx * nx + ny * ny;
        if (rr > 1) continue;
        const nz = Math.sqrt(1 - rr);
        // object space point = R^T * n
        const ox = m[0] * nx + m[3] * ny + m[6] * nz;
        const oy = m[1] * nx + m[4] * ny + m[7] * nz;
        const oz = m[2] * nx + m[5] * ny + m[8] * nz;
        const X = Math.abs(ox), Y = Math.abs(oy), Z = Math.abs(oz);
        let u, face, edge;
        if (X >= Y && X >= Z) { u = oz / X; face = 0; edge = 1 - Math.max(Y, Z) / X; }
        else if (Y >= Z) { u = ox / Y; face = 1; edge = 1 - Math.max(X, Z) / Y; }
        else { u = oy / Z; face = 2; edge = 1 - Math.max(X, Y) / Z; }
        const s = (u + 1) * 1.5;
        const strip = Math.min(2, Math.floor(s));
        const frac = s - strip;
        const col = PALETTE[(strip + face) % 3];
        // seams: between strips and along cube edges
        const dLo = strip > 0 ? frac / 1.5 : 1;          // inner strip boundaries only
        const dHi = strip < 2 ? (1 - frac) / 1.5 : 1;
        const dseam = Math.min(dLo, dHi, edge * 0.7);
        const k = dseam < seam ? 0.35 + 0.65 * (dseam / seam) ** 2 : 1;
        // lighting (normal = n in view space)
        const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
        const spec = Math.pow(Math.max(0, nx * H[0] + ny * H[1] + nz * H[2]), 40);
        const rim = Math.pow(1 - nz, 3) * 0.35;
        const shade = (0.28 + 0.82 * diff) * k;
        const i = (py * W + px) * 4;
        d[i] = Math.min(255, col[0] * shade + 255 * spec * 0.6 + 90 * rim);
        d[i + 1] = Math.min(255, col[1] * shade + 255 * spec * 0.6 + 185 * rim);
        d[i + 2] = Math.min(255, col[2] * shade + 255 * spec * 0.6 + 252 * rim);
        // soft edge
        d[i + 3] = rr > 0.985 ? 255 * (1 - rr) / 0.015 : 255;
      }
    }
    ctx.clearRect(0, 0, W, W);
    // floor shadow
    const sy = W * 0.9, sw = r * (1.05 - bounce * 0.35);
    const g = ctx.createRadialGradient(cx, sy, 0, cx, sy, sw);
    g.addColorStop(0, `rgba(0,0,0,${0.55 - bounce * 0.3})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.translate(cx, sy); ctx.scale(1, 0.18); ctx.translate(-cx, -sy);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, sy, sw, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    // ball on top
    const tmp = draw.tmp || (draw.tmp = document.createElement('canvas'));
    if (tmp.width !== W || tmp.height !== W) { tmp.width = W; tmp.height = W; }
    tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.drawImage(tmp, 0, 0);
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    if (!drag) {
      ax += vx * dt; ay += vy * dt;
      vx += (0 - vx) * Math.min(1, dt * 1.5);      // settle tilt spin
      vy += (0.9 - vy) * Math.min(1, dt * 0.8);    // back to the idle spin
    }
    t += dt;
    draw();
    if (visible && !reducedQ.matches) raf = requestAnimationFrame(frame);
  }
  const start = () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } };

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, t: performance.now() };
    canvas.classList.add('is-drag');
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
    const dt = Math.max(0.008, (now - drag.t) / 1000);
    ay += dx * 0.012; ax -= dy * 0.012;
    vy = (dx * 0.012) / dt; vx = (-dy * 0.012) / dt;
    drag = { x: e.clientX, y: e.clientY, t: now };
    if (reducedQ.matches) draw();
  });
  const end = () => { drag = null; canvas.classList.remove('is-drag'); vx = Math.max(-12, Math.min(12, vx)); vy = Math.max(-12, Math.min(12, vy)); };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }).observe(canvas);
  new ResizeObserver(() => { size(); draw(); }).observe(canvas);
  reducedQ.addEventListener('change', () => { draw(); start(); });
  size(); draw(); start();
}

document.querySelectorAll('canvas[data-ball3d]').forEach(mount);
