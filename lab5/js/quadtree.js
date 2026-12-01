class Quadtree {
  constructor(bounds, capacity=8, maxDepth=8){
    this.bounds = bounds;
    this.capacity = capacity;
    this.maxDepth = maxDepth;
    this.depth = 0;
    this.items = [];
    this.children = null;
    this._size = 0;
  }

  clear(){
    this.items=[]; this.children=null; this._size=0;
  }

  insert(item){
    this._size++;
    if (this.children){
      const idx = this._childIndex(item.aabb);
      if (idx !== -1){
        this.children[idx].insert(item);
        return;
      }
      this.items.push(item);
      return;
    }
    this.items.push(item);
    if (this.items.length > this.capacity && this.depth < this.maxDepth){
      this._split();
    }
  }

  _split(){
    const {xmin,ymin,xmax,ymax} = this.bounds;
    const mx = (xmin+xmax)/2, my = (ymin+ymax)/2;
    const b = [
      {xmin, ymin, xmax:mx, ymax:my},
      {xmin:mx, ymin, xmax, ymax:my},
      {xmin, ymin:my, xmax:mx, ymax},
      {xmin:mx, ymin:my, xmax, ymax}
    ];
    this.children = b.map(bb => {
      const q = new Quadtree(bb, this.capacity, this.maxDepth);
      q.depth = this.depth + 1;
      return q;
    });
    const old = this.items; this.items = [];
    for (const it of old) this.insert(it);
  }

  _childIndex(aabb){
    const {xmin,ymin,xmax,ymax} = this.bounds;
    const mx = (xmin+xmax)/2, my = (ymin+ymax)/2;
    const fitsL = Geo.lte(aabb.xmax, mx+EPS);
    const fitsR = Geo.gte(aabb.xmin, mx-EPS);
    const fitsB = Geo.lte(aabb.ymax, my+EPS);
    const fitsT = Geo.gte(aabb.ymin, my-EPS);
    if (fitsL && fitsB) return 0;
    if (fitsR && fitsB) return 1;
    if (fitsL && fitsT) return 2;
    if (fitsR && fitsT) return 3;
    return -1;
  }

  query(range, out){
    if (!Geo.aabbOverlap(this.bounds, range)) return;
    for (const it of this.items){
      if (Geo.aabbOverlap(it.aabb, range)) out.push(it);
    }
    if (this.children){
      for (const c of this.children) c.query(range, out);
    }
  }

  get size(){ return this._size; }
  get nodeCount(){
    let n = 1;
    if (this.children) for (const c of this.children) n += c.nodeCount;
    return n;
  }
}