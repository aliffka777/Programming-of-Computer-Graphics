const EPS = 1e-7;

const Geo = {
  EPS,
  eq: (a,b) => Math.abs(a-b) <= EPS,
  lt: (a,b) => a < b - EPS,
  gt: (a,b) => a > b + EPS,
  lte: (a,b) => a <= b + EPS,
  gte: (a,b) => a >= b - EPS,

  segmentAABB(x1,y1,x2,y2){
    return { xmin:Math.min(x1,x2), xmax:Math.max(x1,x2),
             ymin:Math.min(y1,y2), ymax:Math.max(y1,y2) };
  },
  aabbOverlap(a,b){
    return !(Geo.lt(a.xmax,b.xmin) || Geo.gt(a.xmin,b.xmax) ||
             Geo.lt(a.ymax,b.ymin) || Geo.gt(a.ymin,b.ymax));
  },
  pointInAABB(x,y,b){
    return Geo.gte(x,b.xmin) && Geo.lte(x,b.xmax) &&
           Geo.gte(y,b.ymin) && Geo.lte(y,b.ymax);
  },

  pointInPolygon(x,y,poly){
    let winding = 0;
    for (let i=0;i<poly.length;i++){
      const a=poly[i], b=poly[(i+1)%poly.length];
      if (Geo.gte(a.y,y) !== Geo.gte(b.y,y)){
        const t = (y - a.y) / (b.y - a.y);
        const xi = a.x + t*(b.x - a.x);
        if (Geo.gt(xi,x)) winding += (b.y > a.y ? 1 : -1);
      }
    }
    return winding !== 0;
  },

  signedArea(poly){
    let s = 0;
    for (let i=0;i<poly.length;i++){
      const a=poly[i], b=poly[(i+1)%poly.length];
      s += (a.x*b.y - b.x*a.y);
    }
    return s/2;
  },

  segIntersect(p1,p2,p3,p4){
    const d1x=p2.x-p1.x, d1y=p2.y-p1.y;
    const d2x=p4.x-p3.x, d2y=p4.y-p3.y;
    const den = d1x*d2y - d1y*d2x;
    if (Geo.eq(den,0)) return null;
    const t1 = ((p3.x-p1.x)*d2y - (p3.y-p1.y)*d2x) / den;
    const t2 = ((p3.x-p1.x)*d1y - (p3.y-p1.y)*d1x) / den;
    if (Geo.gte(t1,0) && Geo.lte(t1,1) && Geo.gte(t2,0) && Geo.lte(t2,1)){
      return { x: p1.x + t1*d1x, y: p1.y + t1*d1y, t1, t2 };
    }
    return null;
  },

  ensureCCW(poly){
    if (Geo.gt(Geo.signedArea(poly), 0)) return poly.slice().reverse();
    return poly.slice();
  }
};

class OpCounter {
  constructor(){ this.reset(); }
  reset(){
    this.mults=0; this.divs=0; this.adds=0; this.subs=0; this.compares=0;
    this.iters = 0;
  }
  total(){ return this.mults+this.divs+this.adds+this.subs+this.compares; }
}