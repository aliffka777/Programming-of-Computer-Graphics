class Viewport {
  constructor(){ this.scale = 1; this.ox = 0; this.oy = 0; }
  toScreen(x,y){ return { x: this.ox + x*this.scale, y: this.oy - y*this.scale }; }
  toWorld (x,y){ return { x: (x-this.ox)/this.scale, y: -(y-this.oy)/this.scale }; }

  fitBounds(canvas, bounds, pad=0.1){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dx = bounds.xmax - bounds.xmin;
    const dy = bounds.ymax - bounds.ymin;
    this.scale = Math.min(w/(dx*(1+pad*2)), h/(dy*(1+pad*2)));
    this.ox = w/2 - (bounds.xmin+bounds.xmax)/2 * this.scale;
    this.oy = h/2 + (bounds.ymin+bounds.ymax)/2 * this.scale;
  }
}

const Renderer = {
  clear(ctx, canvas){
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,canvas.clientWidth,canvas.clientHeight);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0,0,canvas.clientWidth,canvas.clientHeight);
  },

  grid(ctx, canvas, vp){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const step = 50 * vp.scale;
    if (step < 6) return;
    ctx.strokeStyle = '#f1f3f5';
    ctx.lineWidth = 1;
    const x0 = vp.ox % step;
    const y0 = vp.oy % step;
    for (let x = x0; x <= w; x += step){
      ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,h); ctx.stroke();
    }
    for (let y = y0; y <= h; y += step){
      ctx.beginPath(); ctx.moveTo(0,y); ctx.lineTo(w,y); ctx.stroke();
    }
  },

  axes(ctx, canvas, vp){
    const w = canvas.clientWidth, h = canvas.clientHeight;
    ctx.strokeStyle = '#d1d5db'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, vp.oy); ctx.lineTo(w, vp.oy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(vp.ox, 0); ctx.lineTo(vp.ox, h); ctx.stroke();
  },

  windowRect(ctx, win, vp, color='#4361ee'){
    const a = vp.toScreen(win.xmin, win.ymax);
    const b = vp.toScreen(win.xmax, win.ymin);
    ctx.fillStyle = 'rgba(67,97,238,0.08)';
    ctx.fillRect(a.x, a.y, b.x-a.x, b.y-a.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(a.x, a.y, b.x-a.x, b.y-a.y);
  },

  segment(ctx, x1,y1,x2,y2, vp, color, width=1.6){
    const a = vp.toScreen(x1,y1);
    const b = vp.toScreen(x2,y2);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(a.x,a.y); ctx.lineTo(b.x,b.y); ctx.stroke();
  },

  polygon(ctx, poly, vp, stroke, fill=null, lw=2){
    if (poly.length < 2) return;
    ctx.beginPath();
    poly.forEach((p,i) => {
      const s = vp.toScreen(p.x, p.y);
      i===0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    if (fill){ ctx.fillStyle = fill; ctx.fill(); }
    if (stroke){ ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
  },

  attachInteraction(canvas, state, onChange){
    const hit = (win,vp) => {
      const a = vp.toScreen(win.xmin, win.ymax);
      const b = vp.toScreen(win.xmax, win.ymin);
      return { a, b };
    };

    let drag = null;

    canvas.addEventListener('mousedown', e => {
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const win = state.getWindow();
      if (win){
        const {a,b} = hit(win, state.vp);
        if (mx>=a.x && mx<=b.x && my>=a.y && my<=b.y){
          const w = state.vp.toWorld(mx,my);
          drag = { mode:'window', dx: w.x - win.xmin, dy: w.y - win.ymax };
          e.preventDefault(); return;
        }
      }
      drag = { mode:'pan', mx, my, ox: state.vp.ox, oy: state.vp.oy };
      e.preventDefault();
    });

    window.addEventListener('mousemove', e => {
      if (!drag) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;

      if (drag.mode === 'pan'){
        state.vp.ox = drag.ox + (mx - drag.mx);
        state.vp.oy = drag.oy + (my - drag.my);
        onChange && onChange();
        return;
      }
      if (drag.mode === 'window'){
        const w = state.vp.toWorld(mx,my);
        const win = state.getWindow();
        const nxmin = w.x - drag.dx;
        const nymax = w.y - drag.dy;
        const wdt = win.xmax - win.xmin, hgt = win.ymax - win.ymin;
        state.setWindow({
          xmin:nxmin, ymin:nymax-hgt, xmax:nxmin+wdt, ymax:nymax
        });
        onChange && onChange();
      }
    });
    window.addEventListener('mouseup', () => { drag = null; });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const wx = (mx - state.vp.ox) / state.vp.scale;
      const wy = -(my - state.vp.oy) / state.vp.scale;
      const factor = e.deltaY < 0 ? 1.1 : 1/1.1;
      state.vp.scale *= factor;
      state.vp.ox = mx - wx * state.vp.scale;
      state.vp.oy = my + wy * state.vp.scale;
      onChange && onChange();
    }, {passive:false});
  },

  prepare(canvas){
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr,0,0,dpr,0,0);
    return ctx;
  }
};