class BenchRunner {
  constructor(){
    this.segments = [];
    this.quadtree = null;
    this.window = null;
    this.viewport = new Viewport();
    this.fps = 0;
    this.frameCount = 0;
    this.lastFpsTime = performance.now();
    this.animationId = null;
    this.worldSize = 10000;
    this.stats = { queryTime:0, clipTime:0, drawTime:0, candidates:0, visible:0 };
  }

  generate(n){
    const S = this.worldSize;
    this.segments = new Array(n);
    for (let i=0; i<n; i++){
      const x1 = Math.random()*S;
      const y1 = Math.random()*S;
      const ang = Math.random()*Math.PI*2;
      const len = 20 + Math.random()*400;
      const x2 = x1 + Math.cos(ang)*len;
      const y2 = y1 + Math.sin(ang)*len;
      const aabb = Geo.segmentAABB(x1,y1,x2,y2);
      this.segments[i] = { x1, y1, x2, y2, aabb };
    }
  }

  buildTree(depth){
    const b = { xmin:-200, ymin:-200, xmax:this.worldSize+200, ymax:this.worldSize+200 };
    const t0 = performance.now();
    this.quadtree = new Quadtree(b, 8, depth);
    for (const s of this.segments) this.quadtree.insert(s);
    return performance.now() - t0;
  }

  queryTree(range){
    const out = [];
    if (!this.quadtree) return out;
    const t0 = performance.now();
    this.quadtree.query(range, out);
    this.stats.queryTime = performance.now() - t0;
    return out;
  }

  queryLinear(range){
    const out = [];
    for (const s of this.segments){
      if (SegAlgo.aabbMask(s.aabb.xmin, s.aabb.ymin, s.aabb.xmax, s.aabb.ymax, range) === 0){
        out.push(s);
      }
    }
    return out;
  }

  startAnimation(canvas, onFrame){
    this.stopAnimation();
    this.window = { xmin: 4000, ymin: 4000, xmax: 5500, ymax: 5500 };
    this.viewport.fitBounds(canvas, { xmin:2000, ymin:2000, xmax:8000, ymax:8000 }, 0);

    let elapsed = 0;
    let t0 = performance.now();
    const loop = () => {
      const now = performance.now();
      elapsed += (now - t0) / 1000;
      t0 = now;

      const R = 2500, cx = 5000, cy = 5000;
      const wx = cx + Math.cos(elapsed*0.6)*R - 750;
      const wy = cy + Math.sin(elapsed*0.6)*R - 750;
      this.window = { xmin: wx, ymin: wy, xmax: wx+1500, ymax: wy+1500 };

      const cands = this.queryTree(this.window);
      this.stats.candidates = cands.length;

      const tClip0 = performance.now();
      const visible = [];
      for (const s of cands){
        if (SegAlgo.aabbMask(s.aabb.xmin, s.aabb.ymin, s.aabb.xmax, s.aabb.ymax, this.window) !== 0) continue;
        const r = SegAlgo.liangBarsky(s.x1,s.y1,s.x2,s.y2, this.window);
        if (r.x1 !== undefined) visible.push(r);
      }
      this.stats.clipTime = performance.now() - tClip0;
      this.stats.visible = visible.length;

      onFrame(visible);

      this.frameCount++;
      if (now - this.lastFpsTime >= 500){
        this.fps = this.frameCount * 1000 / (now - this.lastFpsTime);
        this.frameCount = 0;
        this.lastFpsTime = now;
      }
      this.animationId = requestAnimationFrame(loop);
    };
    this.animationId = requestAnimationFrame(loop);
  }

  stopAnimation(){
    if (this.animationId) cancelAnimationFrame(this.animationId);
    this.animationId = null;
  }
}