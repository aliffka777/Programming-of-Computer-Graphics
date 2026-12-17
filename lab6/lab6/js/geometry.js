window.GEOM = (function () {
  'use strict';
  const D2R = Math.PI / 180;

  function generate(seedRaw, levels = 0) {
    const seed = Math.trunc(Number(seedRaw)) || 0;
    const rnd = RNG(seed);

    const N = 5 + Math.floor(rnd() * 4);
    const M = 3 + Math.floor(rnd() * 4);
    const Rout = 100;
    const Rin = 55 + rnd() * 20;
    const rhole = Rin * (0.30 + rnd() * 0.25);
    const H = 40 + rnd() * 40;
    const twist = (15 + rnd() * 30) * D2R;
    const ktaper = 0.75 + rnd() * 0.20;
    const holeRot = rnd() * Math.PI * 2;

    const n = 2 * N, m = M;
    const outer = [], hole = [];
    for (let k = 0; k < n; k++) {
      const a = k * Math.PI / N, r = (k % 2 === 0) ? Rout : Rin;
      outer.push([r * Math.cos(a), r * Math.sin(a)]);
    }

    let kIn = Infinity;
    for (let k = 0; k < n; k++) {
      const p = outer[k], q = outer[(k + 1) % n];
      const ex = q[0]-p[0], ey = q[1]-p[1];
      kIn = Math.min(kIn, Math.abs(ex*p[1] - ey*p[0]) / Math.hypot(ex, ey));
    }
    const maxOff = Math.max(0, kIn - rhole - 5);
    const offMag = maxOff * (0.45 + 0.5 * rnd());
    const offA = rnd() * Math.PI * 2;
    const dx = Math.cos(offA) * offMag, dy = Math.sin(offA) * offMag;
    for (let k = 0; k < m; k++) {
      const a = holeRot + k * 2 * Math.PI / M;
      hole.push([dx + rhole * Math.cos(a), dy + rhole * Math.sin(a)]);
    }

    const ct = Math.cos(twist), st = Math.sin(twist);
    const back = p => [ktaper*(p[0]*ct - p[1]*st), ktaper*(p[0]*st + p[1]*ct)];
    const vertices = [];
    outer.forEach(p => vertices.push([p[0], p[1], 0, 1]));
    hole.forEach(p => vertices.push([p[0], p[1], 0, 1]));
    outer.forEach(p => { const q = back(p); vertices.push([q[0], q[1], H, 1]); });
    hole.forEach(p => { const q = back(p); vertices.push([q[0], q[1], H, 1]); });
    const OFF = n + m;

    let tris = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tris.push([i, j, OFF + i], [j, OFF + j, OFF + i]);
    }
    for (let i = 0; i < m; i++) {
      const j = (i + 1) % m;
      const f0 = n+i, f1 = n+j, b0 = OFF+n+i, b1 = OFF+n+j;
      tris.push([f0, b0, f1], [f1, b0, b1]);
    }
    const cap = annulus(vertices, n, m, dx, dy);
    cap.forEach(t => {
      tris.push([t[2], t[1], t[0]]);
      tris.push([t[0]+OFF, t[1]+OFF, t[2]+OFF]);
    });

    for (let level=0; level<levels; level++) {
      const cache = new Map(), next = [];
      function mid(a,b) {
        const key = Math.min(a,b)+'_'+Math.max(a,b);
        if (!cache.has(key)) {
          cache.set(key, vertices.length);
          vertices.push(vertices[a].map((v,i)=>(v+vertices[b][i])/2));
        }
        return cache.get(key);
      }
      for (const [a,b,c] of tris) {
        const d=mid(a,b), e=mid(b,c), f=mid(c,a);
        next.push([a,d,f],[d,b,e],[f,e,c],[d,e,f]);
      }
      tris=next;
    }
    const balance = new Map();

    const es = new Map();
    const edgeCount = new Map();
    tris.forEach(t => { for (let k = 0; k < 3; k++) {
      const a = t[k], b = t[(k+1)%3], lo = Math.min(a,b), hi = Math.max(a,b), key = lo+'_'+hi;
      balance.set(key,(balance.get(key)||0)+(a<b?1:-1));
      es.set(key, [lo, hi]); edgeCount.set(key, (edgeCount.get(key) || 0) + 1);
    }});
    const edges = [...es.values()];

    const V = vertices.length, E = edges.length, F = tris.length;
    const euler = V - E + F;
    const closed = [...edgeCount.values()].every(c => c === 2);
    const unique = new Set(vertices.map(v => v.map(x => x.toFixed(5)).join(','))).size === V;
    let vol6 = 0;
    tris.forEach(t => { const a=vertices[t[0]], b=vertices[t[1]], c=vertices[t[2]];
      vol6 += a[0]*(b[1]*c[2]-b[2]*c[1]) + a[1]*(b[2]*c[0]-b[0]*c[2]) + a[2]*(b[0]*c[1]-b[1]*c[0]); });
    const volume = vol6 / 6;

    return { seed, n, m, vertices, triangles: tris, edges,
      params: { N, M, Rout, Rin, rhole, dx, dy, H, twistDeg: twist/D2R, ktaper, kIn, maxOff },
      checks: { V, E, F, euler, closed, unique, ccw: volume > 0 && closed && [...balance.values()].every(x=>x===0), volume } };
  }

  function annulus(vertices, n, m, cx, cy) {
    const ang = i => { const v = vertices[i]; let a = Math.atan2(v[1]-cy, v[0]-cx); return a < 0 ? a + 2*Math.PI : a; };

    const tau = 2*Math.PI;
    const event = (prev,i) => (ang(prev)+((ang(i)-ang(prev)+tau)%tau)/2)%tau;
    const ev = [];
    for (let i = 0; i < n; i++) ev.push({ i, ring: 0, a: event((i+n-1)%n,i) });
    for (let j = 0; j < m; j++) ev.push({ i: n+j, ring: 1, a: event(n+(j+m-1)%m,n+j) });
    ev.sort((p, q) => (p.a - q.a) || (p.ring - q.ring));
    let lastA = -1, lastB = -1;
    for (let k = ev.length - 1; k >= 0; k--) {
      if (ev[k].ring === 0 && lastA < 0) lastA = ev[k].i;
      if (ev[k].ring === 1 && lastB < 0) lastB = ev[k].i;
    }
    const tris = [];
    for (const e of ev) {
      tris.push([lastA, e.i, lastB]);
      if (e.ring === 0) lastA = e.i; else lastB = e.i;
    }
    return tris;
  }
  return { generate };
})();