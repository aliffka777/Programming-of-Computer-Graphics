(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const rad = d => d * Math.PI / 180;

  const state = {
    seed: 4217, mesh: null, world: null, mirror: false, M: M3D.ident(),
    tf: { sx:1, sy:1, sz:1, tx:0, ty:0, tz:0, rx:0, ry:0, rz:0, theta:0,
          p1:[-140,-90,25], p2:[150,80,110] },
    cam: { az:.62, el:.42, dist:355, azT:.62, elT:.42, distT:355, fov:55, target:[0,0,30] },
    light: { az:128, el:38, dist:355, intensity:1.05, ambient:.22 },
    view: { mode:'solid', cull:true, grid:true, axis:true },
    dirty: true
  };
  let toastTimer = 0;

  const surfaces = {
    main: RENDER.createSurface($('cvMain')),
    xy: RENDER.createSurface($('cvXY')),
    xz: RENDER.createSurface($('cvXZ')),
    yz: RENDER.createSurface($('cvYZ'))
  };
  const ORTHO = {
    xy: { ax:0, ay:1, az:2, sign:-1, dir:[0,0,1],  h:'X', v:'Y', hc:'#FF5D73', vc:'#3DDC97' },
    xz: { ax:0, ay:2, az:1, sign: 1, dir:[0,-1,0], h:'X', v:'Z', hc:'#FF5D73', vc:'#35D6FF' },
    yz: { ax:1, ay:2, az:0, sign:-1, dir:[1,0,0],  h:'Y', v:'Z', hc:'#3DDC97', vc:'#35D6FF' }
  };

  function fitScale(w, h, q, capW, capH) {
    let s = q;
    if (w*s > capW) s = capW/w;
    if (h*s > capH) s = capH/h;
    return Math.max(.4, s);
  }
  function resizeAll() {
    state.orthoKey=null;
    const q = Math.min(window.devicePixelRatio || 1, 1.6);
    const mw = $('wrapMain');
    surfaces.main.resize(mw.clientWidth, mw.clientHeight, fitScale(mw.clientWidth, mw.clientHeight, q, 1280, 880));
    for (const k of ['xy','xz','yz']) {
      const w = $('wrap' + k.toUpperCase());
      surfaces[k].resize(w.clientWidth, w.clientHeight, fitScale(w.clientWidth, w.clientHeight, q, 560, 420));
    }
    state.dirty = true;
  }

  function recomputeModel() {
    const tf = state.tf;
    const S = M3D.scale(tf.sx, tf.sy, tf.sz);
    const R = M3D.mul(M3D.rotZ(rad(tf.rz)), M3D.mul(M3D.rotY(rad(tf.ry)), M3D.rotX(rad(tf.rx))));
    const Ax = M3D.axisRotation(tf.p1, tf.p2, rad(tf.theta));
    const Tm = M3D.translate(tf.tx, tf.ty, tf.tz);
    state.M = M3D.mul(Ax, M3D.mul(Tm, M3D.mul(R, S)));
    state.world = state.mesh.vertices.map(v => M3D.transform(state.M, v));
    state.mirror = M3D.det3(state.M) < 0;
    updateMatrixTable(); updateChecksum(); updateNC();
    state.dirty = true;
  }

  function doGenerate(seed) {
    state.seed = seed;
    $('seedInput').value = seed;
    state.mesh = GEOM.generate(seed, Number($('detail').value));
    const p = state.mesh.params;
    state.cam.target = [0, 0, p.H / 2];
    updateTopo(); updateParams(); recomputeModel();
  }

  function updateTopo() {
    const c = state.mesh.checks;
    $('topoV').textContent = c.V; $('topoE').textContent = c.E; $('topoF').textContent = c.F;
    $('topoExpr').textContent = `${c.V} − ${c.E} + ${c.F} = ${c.euler}`;
  }
  function updateParams() {
    const p = state.mesh.params;
    const rows = [
      ['N - количество зубьев', p.N], ['M - углов отверстия', p.M],
      ['Rout', p.Rout.toFixed(1)], ['Rin', p.Rin.toFixed(1)],
      ['rhole (< 0.6*Rin)', p.rhole.toFixed(1)],
      ['Δx отверстия', p.dx.toFixed(1)], ['Δy отверстия', p.dy.toFixed(1)],
      ['H - толщина', p.H.toFixed(1)],
      ['α закрутки', p.twistDeg.toFixed(1)], ['k конусности', p.ktaper.toFixed(3)],
    ];
    $('paramBody').innerHTML = rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  }
  const matCells = [];
  function buildMatrix() {
    const g = $('matGrid');
    for (let i = 0; i < 16; i++) { const d = document.createElement('div'); g.appendChild(d); matCells.push(d); }
  }
  function updateMatrixTable() {
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const v = state.M[c*4+r], cell = matCells[r*4+c];
      const zero = Math.abs(v) < 5e-4;
      cell.textContent = (zero ? 0 : v).toFixed(3);
      const idv = r === c ? 1 : 0;
      cell.className = (!zero && Math.abs(v - idv) > 1e-4) ? 'hi' : '';
    }
  }
  function updateChecksum() {
    const w = state.world, n = w.length;
    let cx = 0, cy = 0, cz = 0;
    for (const v of w) { cx += v[0]; cy += v[1]; cz += v[2]; }
    cx /= n; cy /= n; cz /= n;
    let area = 0;
    for (const t of state.mesh.triangles) {
      const a = w[t[0]], b = w[t[1]], c = w[t[2]];
      const e1 = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], e2 = [c[0]-a[0], c[1]-a[1], c[2]-a[2]];
      area += M3D.len(M3D.cross(e1, e2)) / 2;
    }
    $('sumCenter').textContent = `(${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)})`;
    $('sumArea').textContent = area.toFixed(1);
    const tf = state.tf;
    $('degenBadge').classList.toggle('hidden', !(Math.abs(tf.sx) < .01 || Math.abs(tf.sy) < .01 || Math.abs(tf.sz) < .01));
  }
  function updateNC() {
    const tf = state.tf;
    const R = M3D.mul(M3D.rotZ(rad(tf.rz)), M3D.mul(M3D.rotY(rad(tf.ry)), M3D.rotX(rad(tf.rx))));
    const Tm = M3D.translate(tf.tx, tf.ty, tf.tz);
    const v = [state.mesh.params.Rout, 0, 0, 1];
    const pA = M3D.transform(M3D.mul(Tm, R), v), pB = M3D.transform(M3D.mul(R, Tm), v);
    const d = Math.hypot(pA[0]-pB[0], pA[1]-pB[1], pA[2]-pB[2]);
    const f = p => `(${p[0].toFixed(1)}, ${p[1].toFixed(1)}, ${p[2].toFixed(1)})`;
    $('ncA').textContent = f(pA); $('ncB').textContent = f(pB);
    $('ncDelta').textContent = d.toFixed(2);
  }

  function eyePos() {
    const c = state.cam;
    return [c.target[0] + c.dist*Math.cos(c.el)*Math.cos(c.az),
            c.target[1] + c.dist*Math.cos(c.el)*Math.sin(c.az),
            c.target[2] + c.dist*Math.sin(c.el)];
  }
  function lightPos() {
    const l = state.light, e = rad(l.el), a = rad(l.az);
    return [l.dist*Math.cos(e)*Math.cos(a), l.dist*Math.cos(e)*Math.sin(a), l.dist*Math.sin(e) + state.cam.target[2]];
  }

  function renderMain() {
    const s = surfaces.main; s.clear();
    const eye = eyePos();
    const V = M3D.lookAt(eye, state.cam.target, [0,0,1]);
    const P = M3D.perspective(rad(state.cam.fov), s.W/s.H, 2, 5000);
    const VP = M3D.mul(P, V);
    const lp = lightPos();
    if (state.view.grid) { floorGrid(s, VP); axesTriad(s, VP); }
    const edgeSet = state.view.mode === 'solidwire' ? new Set() : null;
    let res;
    if (state.view.mode !== 'wire') {
      res = RENDER.drawMesh(s, { verts: state.world, tris: state.mesh.triangles, mvp: VP, eye,
        mirror: state.mirror, light: { pos: lp, intensity: state.light.intensity, ambient: state.light.ambient },
        cull: state.view.cull, albedo: [150,172,214],
        edgeSet });
    } else res = { drawn: 0, culled: 0, clip: RENDER.projectAll(VP, state.world) };
    s.present();
    const ctx = s.ctx; ctx.save();
    edgesOverlay(s, res.clip, edgeSet);
    if (state.view.grid) triadLabels(s, VP);
    if (state.view.axis) axisOverlay(s, VP);
    ctx.restore();
  }
  function floorGrid(s, VP) {
    const ext = state.mesh.params.Rout*1.9, step = state.mesh.params.Rout/2, zg = -.8;
    const lim = Math.floor(ext/step)*step;
    for (let v = -lim; v <= lim; v += step) {
      const fade = .05 + .26*(1 - Math.pow(Math.abs(v)/ext, 1.6));
      const c = v === 0 ? [110,150,220] : [70,100,160], a = v === 0 ? .5 : fade;
      RENDER.line3D(s, VP, [v,-ext,zg,1], [v,ext,zg,1], c[0],c[1],c[2], a, true);
      RENDER.line3D(s, VP, [-ext,v,zg,1], [ext,v,zg,1], c[0],c[1],c[2], a, true);
    }
  }
  function axesTriad(s, VP) {
    RENDER.line3D(s, VP, [0,0,-.8,1], [130,0,-.8,1], 255,93,115, .85, true);
    RENDER.line3D(s, VP, [0,0,-.8,1], [0,130,-.8,1], 61,220,151, .85, true);
    RENDER.line3D(s, VP, [0,0,-.8,1], [0,0,130,1], 53,214,255, .85, true);
  }
  function triadLabels(s, VP) {
    const ctx = s.ctx, sc = s.scale;
    ctx.font = `700 ${Math.round(11*sc)}px "JetBrains Mono",monospace`;
    for (const [p, lab, col] of [[[138,0,-.8],'X','#FF5D73'], [[0,138,-.8],'Y','#3DDC97'], [[0,0,138],'Z','#35D6FF']]) {
      const c = M3D.transform(VP, [p[0],p[1],p[2],1]);
      if (c[3] < 1e-6) continue;
      const q = RENDER.toScreen(c, s.W, s.H);
      if (q[0] < 0 || q[1] < 0 || q[0] >= s.W || q[1] >= s.H) continue;
      ctx.lineWidth = 3*sc; ctx.strokeStyle = 'rgba(7,13,26,.9)';
      ctx.strokeText(lab, q[0]+4*sc, q[1]-4*sc);
      ctx.fillStyle = col; ctx.fillText(lab, q[0]+4*sc, q[1]-4*sc);
    }
  }
  function edgesOverlay(s, clip, edgeSet) {
    const mode = state.view.mode;
    let pairs;
    if (mode === 'wire') pairs = state.mesh.edges;
    else if (edgeSet) pairs = [...edgeSet].map(k => [Math.floor(k/clip.length), k%clip.length]);
    else return;
    const ctx = s.ctx;
    ctx.beginPath();
    for (const [a, b] of pairs) {
      const seg = RENDER.clipSegNear(clip[a], clip[b]);
      if (!seg) continue;
      const p = RENDER.toScreen(seg[0], s.W, s.H), q = RENDER.toScreen(seg[1], s.W, s.H);
      if (!edgeSet) { ctx.moveTo(p[0],p[1]); ctx.lineTo(q[0],q[1]); continue; }
      const steps = Math.min(4096, Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])));
      let active=false;
      for(let i=0;i<=steps;i++){
        const t=i/(steps||1), x=p[0]+t*(q[0]-p[0]), y=p[1]+t*(q[1]-p[1]);
        const z=p[2]+t*(q[2]-p[2]);
        if(x<0||y<0||x>=s.W||y>=s.H||z>s.depth()[Math.floor(y)*s.W+Math.floor(x)]+0.00003){
          active=false; continue;
        }
        if(active) ctx.lineTo(x,y); else ctx.moveTo(x,y);
        active=true;
      }
    }
    ctx.strokeStyle = mode === 'wire' ? 'rgba(125,215,255,.85)' : 'rgba(150,205,255,.20)';
    ctx.lineWidth = Math.max(1, s.scale * (mode === 'wire' ? 1.1 : 1));
    ctx.stroke();
    if (mode === 'wire') {
      ctx.fillStyle = 'rgba(180,230,255,.9)';
      for (const c of clip) {
        if (c[3] < 1e-6) continue;
        const p = RENDER.toScreen(c, s.W, s.H);
        if (p[0] < 0 || p[1] < 0 || p[0] >= s.W || p[1] >= s.H) continue;
        ctx.fillRect(p[0]-s.scale, p[1]-s.scale, 2*s.scale, 2*s.scale);
      }
    }
  }
  function axisOverlay(s, VP) {
    const tf = state.tf, d = M3D.sub(tf.p2, tf.p1);
    if (M3D.len(d) < 1e-6) return;
    const A = [tf.p1[0]-d[0]*.35, tf.p1[1]-d[1]*.35, tf.p1[2]-d[2]*.35, 1];
    const B = [tf.p2[0]+d[0]*.35, tf.p2[1]+d[1]*.35, tf.p2[2]+d[2]*.35, 1];
    const seg = RENDER.clipSegNear(M3D.transform(VP, A), M3D.transform(VP, B));
    const ctx = s.ctx, sc = s.scale;
    if (seg) {
      const a = RENDER.toScreen(seg[0], s.W, s.H), b = RENDER.toScreen(seg[1], s.W, s.H);
      ctx.save();
      ctx.setLineDash([10*sc, 8*sc]);
      ctx.strokeStyle = '#efba67'; ctx.lineWidth = 1.6*sc;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.restore();
    }
    ctx.font = `600 ${Math.round(11*sc)}px "JetBrains Mono",monospace`;
    for (const [P, lab] of [[tf.p1,'P₁'], [tf.p2,'P₂']]) {
      const c = M3D.transform(VP, [P[0],P[1],P[2],1]);
      if (c[3] < 1e-6) continue;
      const p = RENDER.toScreen(c, s.W, s.H);
      ctx.fillStyle = '#efba67';
      ctx.beginPath(); ctx.arc(p[0], p[1], 3.2*sc, 0, 7); ctx.fill();
      ctx.lineWidth = 3*sc; ctx.strokeStyle = 'rgba(7,13,26,.9)';
      ctx.strokeText(lab, p[0]+7*sc, p[1]-6*sc);
      ctx.fillText(lab, p[0]+7*sc, p[1]-6*sc);
    }
  }

  function renderOrtho(key) {
    const cfg = ORTHO[key], s = surfaces[key]; s.clear();
    const w = state.world;
    let mnx=1e9, mxx=-1e9, mny=1e9, mxy=-1e9, mnz=1e9, mxz=-1e9;
    for (const v of w) {
      const a=v[cfg.ax], b=v[cfg.ay], c=v[cfg.az];
      if (a<mnx) mnx=a; if (a>mxx) mxx=a;
      if (b<mny) mny=b; if (b>mxy) mxy=b;
      if (c<mnz) mnz=c; if (c>mxz) mxz=c;
    }
    const sx=Math.max(1e-3, mxx-mnx), sy=Math.max(1e-3, mxy-mny), sz=Math.max(1e-3, mxz-mnz);
    const cx=(mnx+mxx)/2, cy=(mny+mxy)/2, cz=(mnz+mxz)/2;
    const kpx = Math.min(s.W/(sx*1.26), s.H/(sy*1.26));
    const kx=kpx*2/s.W, ky=kpx*2/s.H, kz=cfg.sign*2/(sz*1.3+1);
    const m = [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,1];
    m[cfg.ax*4+0]=kx; m[12]=-kx*cx;
    m[cfg.ay*4+1]=ky; m[13]=-ky*cy;
    m[cfg.az*4+2]=kz; m[14]=-kz*cz;
    const wc = [0,0,0]; wc[cfg.ax]=cx; wc[cfg.ay]=cy; wc[cfg.az]=cz;
    const eye = [wc[0]+cfg.dir[0]*800, wc[1]+cfg.dir[1]*800, wc[2]+cfg.dir[2]*800];
    const far = cz + cfg.sign*(sz+60);
    const step = M3D.niceStep(Math.max(sx, sy)/5);
    const pt = (u, v) => { const a=[0,0,0,1]; a[cfg.ax]=u; a[cfg.ay]=v; a[cfg.az]=far; return a; };
    if (state.view.grid) {
      const u0=mnx-sx*.15, u1=mxx+sx*.15, v0=mny-sy*.15, v1=mxy+sy*.15;
      for (let u = Math.ceil(u0/step)*step; u <= u1; u += step) {
        const ax = Math.abs(u) < step*.01;
        const col = ax ? cfg.vc : '#5A78B4';
        RENDER.line3D(s, m, pt(u,v0), pt(u,v1), ...hex(col), ax ? .5 : .16, true);
      }
      for (let v = Math.ceil(v0/step)*step; v <= v1; v += step) {
        const ax = Math.abs(v) < step*.01;
        const col = ax ? cfg.hc : '#5A78B4';
        RENDER.line3D(s, m, pt(u0,v), pt(u1,v), ...hex(col), ax ? .5 : .16, true);
      }
    }
    const edgeSet = state.view.mode === 'solidwire' ? new Set() : null;
    let res;
    if (state.view.mode !== 'wire') {
      res = RENDER.drawMesh(s, { verts: w, tris: state.mesh.triangles, mvp: m, eye, cullDir: cfg.dir,
        mirror: state.mirror, light: { pos: lightPos(), intensity: state.light.intensity, ambient: state.light.ambient },
        cull: state.view.cull, albedo: [150,172,214], edgeSet });
    } else res = { clip: RENDER.projectAll(m, w) };
    s.present();
    const ctx = s.ctx, sc = s.scale;
    ctx.save();
    edgesOverlay(s, res.clip, edgeSet);
    ctx.font = `500 ${Math.round(10*sc)}px "JetBrains Mono",monospace`;
    ctx.fillStyle = 'rgba(140,163,204,.85)';
    ctx.textAlign = 'center';
    const fmt = u => step >= 1 ? u.toFixed(0) : u.toFixed(1);
    for (let u = Math.ceil(mnx/step)*step; u <= mxx; u += step) {
      const px = (u-cx)*kpx + s.W/2;
      if (px > 16*sc && px < s.W-30*sc) ctx.fillText(fmt(u), px, s.H-6*sc);
    }
    ctx.textAlign = 'left';
    for (let v = Math.ceil(mny/step)*step; v <= mxy; v += step) {
      const py = s.H/2 - (v-cy)*kpx;
      if (py > 24*sc && py < s.H-16*sc) ctx.fillText(fmt(v), 4*sc, py-3*sc);
    }
    ctx.font = `700 ${Math.round(11*sc)}px "JetBrains Mono",monospace`;
    ctx.textAlign = 'right'; ctx.fillStyle = cfg.hc; ctx.fillText(cfg.h+'→', s.W-8*sc, 15*sc);
    ctx.textAlign = 'left'; ctx.fillStyle = cfg.vc; ctx.fillText(cfg.v+'↑', 8*sc, 15*sc);
    ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(90,110,150,.9)';
    ctx.font = `500 ${Math.round(9.5*sc)}px "JetBrains Mono",monospace`;
    ctx.fillText('шаг ' + fmt(step), s.W-8*sc, s.H-8*sc);
    ctx.restore();
  }
  function hex(h) {
    return [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)];
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = (now-last)/1000, dt = Math.min(.05, elapsed); last = now;
    const c = state.cam, k = 1 - Math.exp(-dt*9);
    if (Math.abs(c.azT-c.az) > 1e-4 || Math.abs(c.elT-c.el) > 1e-4 || Math.abs(c.distT-c.dist) > 1e-3) {
      c.az += (c.azT-c.az)*k; c.el += (c.elT-c.el)*k; c.dist += (c.distT-c.dist)*k;
      state.dirty = true;
    }
    if (state.dirty) {
      renderMain();
      const key = JSON.stringify([state.seed,state.world.length,state.M,state.light,state.view,
        ...['xy','xz','yz'].map(id=>[surfaces[id].W,surfaces[id].H])]);
      if (state.orthoKey!==key) {
        renderOrtho('xy'); renderOrtho('xz'); renderOrtho('yz');
        state.orthoKey=key;
      }
      state.dirty = false;
    }
  }

  const pointers = new Map();
  let pinchD = 0;
  const wrap = $('wrapMain');
  wrap.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    wrap.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const p = [...pointers.values()];
      pinchD = Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
    }
  });
  wrap.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1) {
      state.cam.azT -= (e.clientX-prev.x)*.008;
      state.cam.elT = Math.max(-1.45, Math.min(1.45, state.cam.elT + (e.clientY-prev.y)*.008));
      state.dirty = true;
    } else if (pointers.size === 2) {
      const p = [...pointers.values()];
      const d = Math.hypot(p[0].x-p[1].x, p[0].y-p[1].y);
      if (pinchD > 0 && d > 0) {
        state.cam.distT = Math.max(170, Math.min(1500, state.cam.distT * pinchD/d));
        state.dirty = true;
      }
      pinchD = d;
    }
  });
  const release = e => { pointers.delete(e.pointerId); pinchD = 0; };
  wrap.addEventListener('pointerup', release);
  wrap.addEventListener('pointercancel', release);
  wrap.addEventListener('wheel', e => {
    e.preventDefault();
    state.cam.distT = Math.max(170, Math.min(1500, state.cam.distT * Math.exp(e.deltaY*.0012)));
    state.dirty = true;
  }, { passive: false });
  wrap.addEventListener('dblclick', () => { resetCam(); });
  function resetCam() {
    state.cam.azT = .62; state.cam.elT = .42; state.cam.distT = 355; state.dirty = true;
  }

  const sliders = [];
  function bindSlider(id, get, set, fmt, after) {
    const el = $('s'+id), out = $('v'+id);
    const upd = () => {
      out.textContent = fmt(get());
      el.style.setProperty('--p', ((el.value-el.min)/(el.max-el.min)*100) + '%');
    };
    el.addEventListener('input', () => { set(parseFloat(el.value)); upd(); after(); });
    el._sync = () => { el.value = get(); upd(); };
    upd(); sliders.push(el);
  }
  const tfAfter = recomputeModel;
  const viewAfter = () => { state.dirty = true; };
  const f2 = v => v.toFixed(2), f0 = v => v.toFixed(0), fd = v => v.toFixed(0);
  function bindUI() {
    const tf = state.tf, li = state.light, cam = state.cam;
    bindSlider('Sx', ()=>tf.sx, v=>tf.sx=v, f2, tfAfter);
    bindSlider('Sy', ()=>tf.sy, v=>tf.sy=v, f2, tfAfter);
    bindSlider('Sz', ()=>tf.sz, v=>tf.sz=v, f2, tfAfter);
    bindSlider('Tx', ()=>tf.tx, v=>tf.tx=v, f0, tfAfter);
    bindSlider('Ty', ()=>tf.ty, v=>tf.ty=v, f0, tfAfter);
    bindSlider('Tz', ()=>tf.tz, v=>tf.tz=v, f0, tfAfter);
    bindSlider('Rx', ()=>tf.rx, v=>tf.rx=v, fd, tfAfter);
    bindSlider('Ry', ()=>tf.ry, v=>tf.ry=v, fd, tfAfter);
    bindSlider('Rz', ()=>tf.rz, v=>tf.rz=v, fd, tfAfter);
    bindSlider('Theta', ()=>tf.theta, v=>tf.theta=v, fd, tfAfter);
    bindSlider('Fov', ()=>cam.fov, v=>cam.fov=v, fd, viewAfter);
    bindSlider('LAz', ()=>li.az, v=>li.az=v, fd, viewAfter);
    bindSlider('LEl', ()=>li.el, v=>li.el=v, fd, viewAfter);
    bindSlider('LInt', ()=>li.intensity, v=>li.intensity=v, f2, viewAfter);
    bindSlider('LAmb', ()=>li.ambient, v=>li.ambient=v, f2, viewAfter);

    $('btnGenerate').addEventListener('click', readSeed);
    $('seedInput').addEventListener('keydown', e => { if (e.key === 'Enter') readSeed(); });
    $('btnSeedRandom').addEventListener('click', () => doGenerate(1 + Math.floor(Math.random()*99999)));

    $('modeSeg').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      [...$('modeSeg').children].forEach(x => x.classList.toggle('on', x === b));
      state.view.mode = b.dataset.mode; state.dirty = true;
    });
    const tgl = (id, key) => $(id).addEventListener('change', e => {
      state.view[key] = e.target.checked; state.dirty = true;
    });
    tgl('tglCull','cull'); tgl('tglGrid','grid'); tgl('tglAxis','axis');
    $('detail').addEventListener('change',()=>doGenerate(state.seed));

    for (const id of ['p1x','p1y','p1z','p2x','p2y','p2z']) $(id).addEventListener('change', readAxis);

    $('btnResetTf').addEventListener('click', () => {
      Object.assign(tf, { sx:1, sy:1, sz:1, tx:0, ty:0, tz:0, rx:0, ry:0, rz:0, theta:0 });
      sliders.forEach(s => s._sync());
      recomputeModel();
    });
    $('btnResetCam').addEventListener('click', () => { resetCam(); });
    $('btnObj').addEventListener('click', exportOBJ);
    $('btnPng').addEventListener('click', exportPNG);
    $('btnJson').addEventListener('click', exportJSON);
  }
  function readSeed() {
    const v = $('seedInput').valueAsNumber;
    if (!Number.isInteger(v) || v < -2147483648 || v > 2147483647) {
      $('seedInput').classList.add('err');
      setTimeout(() => $('seedInput').classList.remove('err'), 400);
      toast('Seed - целое от −2147483648 до 2147483647'); return;
    }
    doGenerate(v);
  }
  function readAxis() {
    const g = id => { const el=$(id), v=Math.max(-10000,Math.min(10000,Number(el.value)||0)); el.value=v; return v; };
    state.tf.p1 = [g('p1x'), g('p1y'), g('p1z')];
    state.tf.p2 = [g('p2x'), g('p2y'), g('p2z')];
    $('axisWarn').classList.toggle('hidden', M3D.len(M3D.sub(state.tf.p2, state.tf.p1)) > 1e-6);
    recomputeModel();
  }

  function download(name, blob) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  }
  function exportFaces(m) {
    return state.mirror ? m.triangles.map(([a,b,c])=>[a,c,b]) : m.triangles;
  }
  function exportOBJ() {
    const m = state.mesh, p = m.params;
    let s = `# ЛР №6 - процедурный косозубый фланец\n# Seed ${m.seed} * N=${p.N} M=${p.M} * V-E+F=${m.checks.euler}\no flange_seed${m.seed}\n`;
    for (const v of state.world) s += `v ${v[0].toFixed(4)} ${v[1].toFixed(4)} ${v[2].toFixed(4)}\n`;
    for (const t of exportFaces(m)) s += `f ${t[0]+1} ${t[1]+1} ${t[2]+1}\n`;
    download(`flange_seed${m.seed}.obj`, new Blob([s], { type: 'text/plain' }));
    toast('OBJ экспортирован (текущее состояние M)');
  }
  function exportPNG() {
    surfaces.main.canvas.toBlob(b => {
      if (b) { download(`flange_seed${state.seed}.png`, b); toast('PNG-снимок сохранён'); }
    }, 'image/png');
  }
  function exportJSON() {
    const m = state.mesh;
    const data = { seed: m.seed, params: m.params,
      matrix: state.M, vertices: state.world, triangles: exportFaces(m), edges: m.edges, checks: {...m.checks, volume:m.checks.volume*Math.abs(M3D.det3(state.M))} };
    download(`flange_seed${m.seed}.json`, new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    toast('JSON сетки экспортирован');
  }
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
  }

  buildMatrix(); bindUI(); resizeAll();
  doGenerate(4217);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => resizeAll());
    ['wrapMain','wrapXY','wrapXZ','wrapYZ'].forEach(id => ro.observe($(id)));
  }
  window.addEventListener('resize', resizeAll);
  requestAnimationFrame(frame);
})();