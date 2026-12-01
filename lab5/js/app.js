const segState = {
  vp: new Viewport(),
  data: null,
  window: null,
  bounds: {xmin:0,ymin:0,xmax:1,ymax:1}
};

function parseSegments(txt){
  const lines = txt.trim().split(/\r?\n/).filter(l=>l.trim());
  if (lines.length < 2) throw new Error('Слишком мало строк');
  const n = parseInt(lines[0]);
  if (isNaN(n) || n <= 0) throw new Error('Неверное число n');
  if (lines.length < n + 2) throw new Error('Мало данных');
  const segments = [];
  for (let i=1; i<=n; i++){
    const v = lines[i].trim().split(/\s+/).map(Number);
    if (v.length !== 4 || v.some(isNaN)) throw new Error(`Строка ${i+1}`);
    segments.push({ x1:v[0], y1:v[1], x2:v[2], y2:v[3] });
  }
  const wc = lines[n+1].trim().split(/\s+/).map(Number);
  if (wc.length !== 4 || wc.some(isNaN)) throw new Error('Окно');
  const window = {
    xmin: Math.min(wc[0],wc[2]), xmax: Math.max(wc[0],wc[2]),
    ymin: Math.min(wc[1],wc[3]), ymax: Math.max(wc[1],wc[3])
  };
  return { segments, window };
}

function renderSegments(){
  if (!segState.data) return;
  const win = segState.window;
  const segs = segState.data.segments;

  const sc = document.getElementById('scCanvas');
  const scCtx = Renderer.prepare(sc);
  Renderer.clear(scCtx, sc);
  Renderer.grid(scCtx, sc, segState.vp);
  Renderer.axes(scCtx, sc, segState.vp);
  for (const s of segs)
    Renderer.segment(scCtx, s.x1,s.y1,s.x2,s.y2, segState.vp, 'rgba(76,201,240,0.55)', 1.4);
  Renderer.windowRect(scCtx, win, segState.vp);
  const scTotals = new OpCounter();
  let scVisible = 0;
  for (const s of segs){
    const c = new OpCounter();
    if (!SegAlgo.aabbPass(s.x1,s.y1,s.x2,s.y2, win)) continue;
    const r = SegAlgo.sutherlandCohen(s.x1,s.y1,s.x2,s.y2, win, c);
    scTotals.mults+=c.mults; scTotals.divs+=c.divs;
    scTotals.adds+=c.adds;   scTotals.subs+=c.subs;
    scTotals.compares+=c.compares;
    if (r.x1 !== undefined){
      Renderer.segment(scCtx, r.x1,r.y1,r.x2,r.y2, segState.vp, '#f72585', 2.4);
      scVisible++;
    }
  }

  const lb = document.getElementById('lbCanvas');
  const lbCtx = Renderer.prepare(lb);
  Renderer.clear(lbCtx, lb);
  Renderer.grid(lbCtx, lb, segState.vp);
  Renderer.axes(lbCtx, lb, segState.vp);
  for (const s of segs)
    Renderer.segment(lbCtx, s.x1,s.y1,s.x2,s.y2, segState.vp, 'rgba(76,201,240,0.55)', 1.4);
  Renderer.windowRect(lbCtx, win, segState.vp);
  const lbTotals = new OpCounter();
  let lbVisible = 0;
  for (const s of segs){
    const c = new OpCounter();
    if (!SegAlgo.aabbPass(s.x1,s.y1,s.x2,s.y2, win)) continue;
    const r = SegAlgo.liangBarsky(s.x1,s.y1,s.x2,s.y2, win, c);
    lbTotals.mults+=c.mults; lbTotals.divs+=c.divs;
    lbTotals.adds+=c.adds;   lbTotals.subs+=c.subs;
    lbTotals.compares+=c.compares;
    if (r.x1 !== undefined){
      Renderer.segment(lbCtx, r.x1,r.y1,r.x2,r.y2, segState.vp, '#f72585', 2.4);
      lbVisible++;
    }
  }

  document.getElementById('scStats').innerHTML =
    statHtml('SC', segs.length, scVisible, scTotals);
  document.getElementById('lbStats').innerHTML =
    statHtml('LB', segs.length, lbVisible, lbTotals);
}

function statHtml(label, total, visible, c){
  return `
    <span class="stat-title">${label}</span>
    <span>Сегментов: <b>${total}</b></span>
    <span>Видимых: <b>${visible}</b></span>
    <span class="stat-sep"></span>
    <span>Умножений: <b>${c.mults}</b></span>
    <span>Деления: <b>${c.divs}</b></span>
    <span>Сложений: <b>${c.adds}</b></span>
    <span>Вычитаний: <b>${c.subs}</b></span>
    <span>Сравнений: <b>${c.compares}</b></span>
    <span class="stat-sep"></span>
    <span>Всего операций: <b class="stat-b">${c.total()}</b></span>
  `;
}

function drawChart(canvas, series, title, xlabel, ylabel){
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width  = Math.max(1, w * dpr);
  canvas.height = Math.max(1, h * dpr);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);

  const pad = { l: 64, r: 20, t: 34, b: 40 };
  const plotW = Math.max(1, w - pad.l - pad.r);
  const plotH = Math.max(1, h - pad.t - pad.b);

  let xmin=Infinity, xmax=-Infinity, ymin=Infinity, ymax=-Infinity;
  for (const s of series) for (const p of s.points){
    if (p.x<xmin) xmin=p.x; if (p.x>xmax) xmax=p.x;
    if (p.y<ymin) ymin=p.y; if (p.y>ymax) ymax=p.y;
  }
  if (!isFinite(xmin)){ xmin=0; xmax=1; ymin=0; ymax=1; }
  if (xmax<=xmin) xmax = xmin + 1;
  if (ymax<=ymin) ymax = ymin + 1;
  ymax += (ymax - ymin) * 0.05;

  const xToPx = x => pad.l + (x - xmin)/(xmax - xmin)*plotW;
  const yToPx = y => pad.t + (1 - (y - ymin)/(ymax - ymin))*plotH;

  ctx.font = '11px sans-serif';
  for (let i=0; i<=5; i++){
    const yv = ymin + (ymax-ymin)*i/5, py = yToPx(yv);
    ctx.strokeStyle = '#f1f3f5';
    ctx.beginPath(); ctx.moveTo(pad.l, py); ctx.lineTo(pad.l+plotW, py); ctx.stroke();
    ctx.fillStyle = '#6c757d'; ctx.textAlign='right'; ctx.textBaseline='middle';
    ctx.fillText(fmtNum(yv), pad.l-6, py);
  }
  for (let i=0; i<=5; i++){
    const xv = xmin + (xmax-xmin)*i/5, px = xToPx(xv);
    ctx.fillStyle = '#6c757d'; ctx.textAlign='center'; ctx.textBaseline='top';
    ctx.fillText(fmtNum(xv), px, pad.t+plotH+6);
  }
  ctx.strokeStyle = '#adb5bd'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad.l, pad.t); ctx.lineTo(pad.l, pad.t+plotH); ctx.lineTo(pad.l+plotW, pad.t+plotH);
  ctx.stroke();

  ctx.fillStyle = '#212529'; ctx.textAlign='left'; ctx.textBaseline='top';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(title, pad.l, 8);
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#6c757d';
  ctx.textAlign='right';
  ctx.fillText(xlabel, pad.l+plotW, pad.t+plotH+22);

  if (ylabel){
    ctx.save();
    ctx.translate(14, pad.t + plotH/2);
    ctx.rotate(-Math.PI/2);
    ctx.textAlign='center'; ctx.textBaseline='top';
    ctx.fillStyle='#6c757d'; ctx.font='11px sans-serif';
    ctx.fillText(ylabel, 0, 0);
    ctx.restore();
  }

  const colors = ['#4361ee', '#f72585', '#4cc9f0', '#3a0ca3', '#7209b7'];
  let lx = pad.l + plotW;
  ctx.textAlign='right'; ctx.textBaseline='middle'; ctx.font='11px sans-serif';
  for (let i=series.length-1; i>=0; i--){
    const s = series[i], c = colors[i%colors.length];
    ctx.fillStyle = '#212529';
    ctx.fillText(s.label, lx, 15);
    const tw = ctx.measureText(s.label).width;
    ctx.fillStyle = c;
    ctx.fillRect(lx - tw - 16, 10, 12, 10);
    lx -= tw + 30;
  }

  series.forEach((s, si) => {
    const c = colors[si % colors.length];
    const pts = s.points.slice().sort((a,b)=>a.x-b.x);
    ctx.strokeStyle = c; ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((p,i) => {
      const px = xToPx(p.x), py = yToPx(p.y);
      i===0 ? ctx.moveTo(px,py) : ctx.lineTo(px,py);
    });
    ctx.stroke();
    ctx.fillStyle = c;
    pts.forEach(p => {
      const px = xToPx(p.x), py = yToPx(p.y);
      ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI*2); ctx.fill();
    });
  });
}

function fmtNum(v){
  if (v === 0) return '0';
  if (Math.abs(v) >= 1000) return (v/1000).toFixed(1) + 'k';
  if (Math.abs(v) >= 10)   return v.toFixed(0);
  if (Math.abs(v) >= 1)    return v.toFixed(1);
  return v.toFixed(2);
}

const segExample = `6
50 50 400 300
0 0 500 500
100 400 400 100
200 200 600 200
-50 100 550 100
250 100 250 600
100 100 400 400`;

const segDegenerate = `9
100 100 200 100
50 50 100 100
100 100 100 100
100 400 100 400
400 100 400 400
400 400 400 400
0 0 100 100
150 100 350 100
100 150 100 350
100 100 400 400`;

const polyState = {
  vp: new Viewport(),
  subject: null, clip: null, results: [],
  bounds: {xmin:0,ymin:0,xmax:1,ymax:1}
};

function parsePolygon(txt){
  const nums = txt.trim().split(/\s+/).filter(Boolean).map(Number);
  if (nums.length < 1 || nums.some(isNaN)) throw new Error('Некорректный формат ввода');
  let idx = 0;

  const ns = Math.trunc(nums[idx++]);
  if (!Number.isFinite(ns) || ns < 3) throw new Error('subject: мало вершин');
  if (nums.length < idx + ns * 2 + 1) throw new Error('subject: строка 0');
  const subj = [];
  for (let i = 0; i < ns; i++){
    subj.push({ x: nums[idx++], y: nums[idx++] });
  }

  const nc = Math.trunc(nums[idx++]);
  if (!Number.isFinite(nc) || nc < 3) throw new Error('clip: мало вершин');
  if (nums.length < idx + nc * 2) throw new Error('clip: строка 0');
  const clip = [];
  for (let i = 0; i < nc; i++){
    clip.push({ x: nums[idx++], y: nums[idx++] });
  }

  return { subject: subj, clip };
}

function computePolygonBounds(subj, clip){
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for (const p of subj.concat(clip)){
    xmin=Math.min(xmin,p.x); xmax=Math.max(xmax,p.x);
    ymin=Math.min(ymin,p.y); ymax=Math.max(ymax,p.y);
  }
  xmin=Math.min(xmin,0); ymin=Math.min(ymin,0);
  xmax=Math.max(xmax,0); ymax=Math.max(ymax,0);
  const dx=xmax-xmin, dy=ymax-ymin;
  return { xmin:xmin-dx*0.15, xmax:xmax+dx*0.15,
           ymin:ymin-dy*0.15, ymax:ymax+dy*0.15 };
}

function renderPolygon(){
  if (!polyState.subject) return;
  const canvas = document.getElementById('polyCanvas');
  const ctx = Renderer.prepare(canvas);
  Renderer.clear(ctx, canvas);
  Renderer.grid(ctx, canvas, polyState.vp);
  Renderer.axes(ctx, canvas, polyState.vp);

  Renderer.polygon(ctx, polyState.subject, polyState.vp, 'rgba(76,201,240,0.9)', 'rgba(76,201,240,0.08)', 1.8);
  Renderer.polygon(ctx, polyState.clip,    polyState.vp, 'rgba(67,97,238,0.9)',   'rgba(67,97,238,0.06)', 1.8);

  for (const p of polyState.results){
    Renderer.polygon(ctx, p, polyState.vp, '#f72585', 'rgba(247,37,133,0.18)', 2.4);
    ctx.fillStyle = '#f72585';
    for (const v of p){
      const s = polyState.vp.toScreen(v.x, v.y);
      ctx.beginPath(); ctx.arc(s.x, s.y, 3, 0, Math.PI*2); ctx.fill();
    }
  }
  document.getElementById('polyStats').innerHTML =
    `<span>Subject: <b>${polyState.subject.length}</b> верш.</span>
     <span>Clip: <b>${polyState.clip.length}</b> верш.</span>
     <span>Частей: <b>${polyState.results.length}</b></span>`;
}

const polyExample = `6
100 100 300 100 350 200 250 300 100 250 60 180
4
200 150 350 150 350 280 200 280`;

const polyConcave = `8
50 250 150 80 250 250 350 80 450 250 450 400 50 400 30 300
6
180 180 320 180 350 250 320 320 180 320 150 250`;

const bench = new BenchRunner();
const benchCanvas = document.getElementById('benchCanvas');

function runBenchmark(){
  const n = parseInt(document.getElementById('benchCount').value);
  const depth = parseInt(document.getElementById('benchDepth').value);
  if (isNaN(n) || n <= 0) return;

  msg('benchMsg', 'Генерация '+n+' сегментов...', 'ok');
  setTimeout(() => {
    const tGen = performance.now();
    bench.generate(n);
    const genTime = performance.now() - tGen;

    const treeTime = bench.buildTree(depth);

    msg('benchMsg',
      `Сгенерировано ${n} сегментов за ${genTime.toFixed(0)} мс; quadtree (глубина ${depth}) за ${treeTime.toFixed(0)} мс`,
      'ok');

    const sizes = [1000, 5000, 20000, 50000, 100000, 300000, 500000].filter(k => k <= n*2);
    if (!sizes.includes(n)) sizes.push(n);

    const linearPts = [], treePts = [];
    const range = { xmin: 4000, ymin: 4000, xmax: 5500, ymax: 5500 };

    for (const s of sizes){
      bench.generate(s);
      const t0 = performance.now();
      bench.queryLinear(range);
      const tl = performance.now() - t0;
      linearPts.push({ x:s, y: tl });

      bench.buildTree(depth);
      const t1 = performance.now();
      bench.queryTree(range);
      const tq = performance.now() - t1;
      treePts.push({ x:s, y: Math.max(0.01, tq) });
    }

    drawChart(document.getElementById('chartSize'), [
      { label:'линейный поиск', points: linearPts },
      { label:'Quadtree',        points: treePts   }
    ], 'Время запроса vs N', 'N сегментов', 'мс');

    bench.generate(Math.min(n, 200000));
    const depthPts = [];
    for (let d = 3; d <= 11; d++){
      bench.buildTree(d);
      const t0 = performance.now();
      for (let k=0; k<20; k++) bench.queryTree(range);
      depthPts.push({ x:d, y:(performance.now()-t0)/20 });
    }
    drawChart(document.getElementById('chartDepth'), [
      { label:'avg query time', points: depthPts }
    ], 'Влияние глубины', 'глубина', 'мс/запрос');

    const bestDepth = depthPts.reduce((a,b)=>a.y<b.y?a:b);
    const maxLin = linearPts[linearPts.length-1].y;
    const maxTree = treePts[treePts.length-1].y;
    const speedup = (maxLin / maxTree).toFixed(1);
    const reportEl = document.getElementById('analyticsReport');
    if (reportEl){
      reportEl.innerHTML =
        `<span>Ускорение Quadtree vs O(N): <b class="stat-b">${speedup}×</b> (${maxLin.toFixed(2)} мс → ${maxTree.toFixed(2)} мс)</span>
         <span>Оптимальная глубина дерева: <b>${bestDepth.x}</b> (${bestDepth.y.toFixed(3)} мс/запрос)</span>
         <span>Сложность: линейный перебор <b>O(N)</b>, пространственный индекс <b>O(log N + k)</b></span>`;
    }

    bench.generate(n);
    bench.buildTree(depth);
    startBenchAnimation();
  }, 20);
}

function startBenchAnimation(){
  const sample = [];
  const step = Math.max(1, Math.floor(bench.segments.length / 3000));
  for (let i = 0; i < bench.segments.length; i += step){
    sample.push(bench.segments[i]);
  }

  bench.startAnimation(benchCanvas, (visible) => {
    const ctx = Renderer.prepare(benchCanvas);
    Renderer.clear(ctx, benchCanvas);
    Renderer.grid(ctx, benchCanvas, bench.viewport);
    Renderer.axes(ctx, benchCanvas, bench.viewport);

    ctx.strokeStyle = 'rgba(173,181,189,0.22)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (const s of sample){
      const a = bench.viewport.toScreen(s.x1, s.y1);
      const b = bench.viewport.toScreen(s.x2, s.y2);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();

    const wa = bench.viewport.toScreen(bench.window.xmin, bench.window.ymax);
    const wb = bench.viewport.toScreen(bench.window.xmax, bench.window.ymin);
    const ww = wb.x - wa.x, wh = wb.y - wa.y;

    ctx.fillStyle = 'rgba(247,37,133,0.06)';
    ctx.fillRect(wa.x, wa.y, ww, wh);

    const vstep = Math.max(1, Math.floor(visible.length / 800));
    let drawn = 0;
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < visible.length; i += vstep){
      const r = visible[i];
      const p1 = bench.viewport.toScreen(r.x1, r.y1);
      const p2 = bench.viewport.toScreen(r.x2, r.y2);
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      drawn++;
    }
    ctx.stroke();

    ctx.strokeStyle = '#f72585';
    ctx.lineWidth = 2;
    ctx.strokeRect(wa.x, wa.y, ww, wh);

    document.getElementById('fpsBadge').textContent = 'FPS: '+bench.fps.toFixed(1);
    document.getElementById('benchStats').innerHTML =
      `<span>Всего: <b>${bench.segments.length}</b></span>
       <span>Кандидатов: <b>${bench.stats.candidates}</b></span>
       <span>Видимых: <b>${bench.stats.visible}</b></span>
       <span>Нарисовано: <b>${drawn}</b></span>
       <span>Query: <b>${bench.stats.queryTime.toFixed(2)}</b> мс</span>
       <span>Clip: <b>${bench.stats.clipTime.toFixed(2)}</b> мс</span>
       <span>Узлов: <b>${bench.quadtree.nodeCount}</b></span>`;
  });
}

function msg(id, text, cls){
  const el = document.getElementById(id);
  el.textContent = text;
  el.className = 'msg ' + cls;
}

window.addEventListener('DOMContentLoaded', () => {
  document.getElementById('segInput').value = segExample;
  document.getElementById('segRun').onclick = () => {
    try {
      const d = parseSegments(document.getElementById('segInput').value);
      segState.data = d;
      segState.window = {...d.window};
      let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
      for (const s of d.segments){
        xmin=Math.min(xmin,s.x1,s.x2); xmax=Math.max(xmax,s.x1,s.x2);
        ymin=Math.min(ymin,s.y1,s.y2); ymax=Math.max(ymax,s.y1,s.y2);
      }
      xmin=Math.min(xmin,d.window.xmin,0); ymin=Math.min(ymin,d.window.ymin,0);
      xmax=Math.max(xmax,d.window.xmax,0); ymax=Math.max(ymax,d.window.ymax,0);
      const dx=xmax-xmin, dy=ymax-ymin;
      segState.bounds = {xmin:xmin-dx*0.1, xmax:xmax+dx*0.1,
                         ymin:ymin-dy*0.1, ymax:ymax+dy*0.1};
      segState.vp.fitBounds(document.getElementById('scCanvas'), segState.bounds);
      renderSegments();
      msg('segMsg', `Обработано ${d.segments.length} сегментов`, 'ok');
    } catch(e){ msg('segMsg', e.message, 'err'); }
  };
  document.getElementById('segExample').onclick = () => {
    document.getElementById('segInput').value = segExample;
    document.getElementById('segRun').click();
  };
  document.getElementById('segDegenerate').onclick = () => {
    document.getElementById('segInput').value = segDegenerate;
    document.getElementById('segRun').click();
  };

  Renderer.attachInteraction(document.getElementById('scCanvas'), {
    vp: segState.vp,
    getWindow: () => segState.window,
    setWindow: w => { segState.window = w; },
  }, renderSegments);
  Renderer.attachInteraction(document.getElementById('lbCanvas'), {
    vp: segState.vp,
    getWindow: () => segState.window,
    setWindow: w => { segState.window = w; },
  }, renderSegments);

  document.getElementById('polyInput').value = polyExample;
  document.getElementById('polyRun').onclick = () => {
    try {
      const p = parsePolygon(document.getElementById('polyInput').value);
      polyState.subject = p.subject;
      polyState.clip = p.clip;
      polyState.results = WeilerAtherton.clip(p.subject, p.clip);
      polyState.bounds = computePolygonBounds(p.subject, p.clip);
      polyState.vp.fitBounds(document.getElementById('polyCanvas'), polyState.bounds);
      renderPolygon();
      msg('polyMsg', `Готово. Частей результата: ${polyState.results.length}`, 'ok');
    } catch(e){ msg('polyMsg', e.message, 'err'); }
  };
  document.getElementById('polyExample').onclick = () => {
    document.getElementById('polyInput').value = polyExample;
    document.getElementById('polyRun').click();
  };
  document.getElementById('polyConcave').onclick = () => {
    document.getElementById('polyInput').value = polyConcave;
    document.getElementById('polyRun').click();
  };

  Renderer.attachInteraction(document.getElementById('polyCanvas'), {
    vp: polyState.vp,
    getWindow: () => null,
    setWindow: () => {},
  }, renderPolygon);

  document.getElementById('benchRun').onclick = runBenchmark;

  document.getElementById('segRun').click();
  document.getElementById('polyRun').click();
});