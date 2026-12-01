const INSIDE=0, LEFT=1, RIGHT=2, BOTTOM=4, TOP=8;

const SegAlgo = {
  aabbMask(xmin, ymin, xmax, ymax, win) {
    let m = 0;
    if (Geo.lt(xmax, win.xmin)) m |= 1;
    if (Geo.gt(xmin, win.xmax)) m |= 2;
    if (Geo.lt(ymax, win.ymin)) m |= 4;
    if (Geo.gt(ymin, win.ymax)) m |= 8;
    return m;
  },

  aabbPass(x1, y1, x2, y2, win) {
    const sxmin = Math.min(x1, x2), sxmax = Math.max(x1, x2);
    const symin = Math.min(y1, y2), symax = Math.max(y1, y2);
    return this.aabbMask(sxmin, symin, sxmax, symax, win) === 0;
  },

  sutherlandCohen(x1,y1,x2,y2, win, counter){
    const c = counter || new OpCounter();
    const code = (x,y) => {
      c.compares += 2;
      let k = INSIDE;
      if (Geo.lt(x,win.xmin))      k |= LEFT;
      else if (Geo.gt(x,win.xmax)) k |= RIGHT;
      if (Geo.lt(y,win.ymin))      k |= BOTTOM;
      else if (Geo.gt(y,win.ymax)) k |= TOP;
      return k;
    };

    let c1 = code(x1,y1), c2 = code(x2,y2);

    for (let i=0; i<64; i++){
      c.iters++;
      c.compares++;
      if ((c1|c2) === 0) return { x1,y1,x2,y2, counter:c };

      c.compares++;
      if ((c1&c2) !== 0) return { counter:c };

      const co = c1 || c2;
      let x,y;
      c.mults++; c.divs++;
      if (co & TOP){
        c.adds += 2;
        x = x1 + (x2-x1)*(win.ymax-y1)/(y2-y1);
        y = win.ymax;
      } else if (co & BOTTOM){
        c.adds += 2;
        x = x1 + (x2-x1)*(win.ymin-y1)/(y2-y1);
        y = win.ymin;
      } else if (co & RIGHT){
        c.adds += 2;
        y = y1 + (y2-y1)*(win.xmax-x1)/(x2-x1);
        x = win.xmax;
      } else {
        c.adds += 2;
        y = y1 + (y2-y1)*(win.xmin-x1)/(x2-x1);
        x = win.xmin;
      }
      if (co === c1){ x1=x; y1=y; c1=code(x1,y1); }
      else          { x2=x; y2=y; c2=code(x2,y2); }
    }
    return { counter:c };
  },

  liangBarsky(x1,y1,x2,y2, win, counter){
    const c = counter || new OpCounter();
    const dx = x2-x1, dy = y2-y1;
    c.subs += 2;

    let t0 = 0, t1 = 1;
    const p = [-dx,  dx, -dy,  dy];
    const q = [x1-win.xmin, win.xmax-x1, y1-win.ymin, win.ymax-y1];
    c.subs += 4;

    for (let i=0; i<4; i++){
      c.iters++;
      c.compares++;
      if (Geo.eq(p[i],0)){
        c.compares++;
        if (Geo.lt(q[i],0)) return { counter:c };
        continue;
      }
      c.divs++;
      const r = q[i] / p[i];
      c.compares++;
      if (Geo.lt(p[i],0)){
        if (Geo.gt(r,t1)) return { counter:c };
        c.compares++;
        if (Geo.gt(r,t0)) t0 = r;
      } else {
        if (Geo.lt(r,t0)) return { counter:c };
        c.compares++;
        if (Geo.lt(r,t1)) t1 = r;
      }
    }
    if (Geo.gt(t0, t1)) return { counter:c };
    c.mults += 2; c.adds += 2;
    return { x1: x1+t0*dx, y1: y1+t0*dy,
             x2: x1+t1*dx, y2: y1+t1*dy, counter:c };
  },

  cyrusBeck(x1,y1,x2,y2, polyIn, counter){
    const c = counter || new OpCounter();
    const poly = Geo.ensureCCW(polyIn);
    const dx = x2-x1, dy = y2-y1;
    c.subs += 2;
    let tE = 0, tL = 1;

    for (let i=0; i<poly.length; i++){
      c.iters++;
      const p1 = poly[i], p2 = poly[(i+1)%poly.length];
      const nx = p2.y - p1.y;
      const ny = -(p2.x - p1.x);
      c.subs += 2;

      const num = nx*(x1-p1.x) + ny*(y1-p1.y);
      const den = nx*dx + ny*dy;
      c.mults += 2; c.adds += 2; c.subs += 2;

      c.compares++;
      if (Geo.eq(den,0)){
        c.compares++;
        if (Geo.gt(num,0)) return { counter:c };
      } else {
        c.divs++;
        const t = -num/den;
        c.compares++;
        if (Geo.gt(den,0)){
          if (Geo.lt(t,tL)) tL = t;
        } else {
          if (Geo.gt(t,tE)) tE = t;
        }
        c.compares++;
        if (Geo.gt(tE,tL)) return { counter:c };
      }
    }
    if (Geo.gt(tE,tL)) return { counter:c };
    c.mults += 2; c.adds += 2;
    return { x1: x1+tE*dx, y1: y1+tE*dy,
             x2: x1+tL*dx, y2: y1+tL*dy, counter:c };
  }
};