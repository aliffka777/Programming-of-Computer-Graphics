const WeilerAtherton = {

  clip(subjectIn, clipIn){
    const subject = Geo.ensureCCW(subjectIn);
    const clip    = Geo.ensureCCW(clipIn);

    const inter = [];
    for (let i=0; i<subject.length; i++){
      const s1 = subject[i], s2 = subject[(i+1)%subject.length];
      for (let j=0; j<clip.length; j++){
        const c1 = clip[j], c2 = clip[(j+1)%clip.length];
        const p = Geo.segIntersect(s1,s2,c1,c2);
        if (p){
          const dup = inter.some(it => Geo.eq(it.x, p.x) && Geo.eq(it.y, p.y));
          if (!dup){
            inter.push({
              x:p.x, y:p.y, sEdge:i, sT:p.t1, cEdge:j, cT:p.t2
            });
          }
        }
      }
    }

    if (inter.length === 0){
      if (Geo.pointInPolygon(subject[0].x, subject[0].y, clip)) return [subject];
      if (Geo.pointInPolygon(clip[0].x,    clip[0].y,    subject)) return [clip];
      return [];
    }

    const subList = this._buildList(subject, inter, 's');
    const clipList = this._buildList(clip,   inter, 'c');

    for (const it of inter){
      const sv = subList.map.get(it);
      const cv = clipList.map.get(it);
      if (sv && cv){ sv.link = cv; cv.link = sv; }
    }

    for (const it of inter){
      const sv = subList.map.get(it);
      if (!sv) continue;
      const s1 = subject[it.sEdge], s2 = subject[(it.sEdge+1)%subject.length];
      const prevT = sv.prev && !sv.prev.isInter ? 0 : (sv.prev ? sv.prev.it.sT : 0);
      const nextT = sv.next && !sv.next.isInter ? 1 : (sv.next ? sv.next.it.sT : 1);
      const tA = Math.max(0, it.sT - Math.min(1e-6, (it.sT - prevT) * 0.5));
      const tB = Math.min(1, it.sT + Math.min(1e-6, (nextT - it.sT) * 0.5));
      const before = { x: s1.x + tA*(s2.x-s1.x), y: s1.y + tA*(s2.y-s1.y) };
      const after  = { x: s1.x + tB*(s2.x-s1.x), y: s1.y + tB*(s2.y-s1.y) };
      const wasIn  = Geo.pointInPolygon(before.x, before.y, clip);
      const isIn   = Geo.pointInPolygon(after.x,  after.y,  clip);
      const isEntry = !wasIn && isIn;
      const isExit  = wasIn && !isIn;
      sv.isEntry = isEntry; sv.isExit = isExit;
      const cv = clipList.map.get(it);
      if (cv){ cv.isEntry = isEntry; cv.isExit = isExit; }
    }

    const result = [];
    for (const it of inter){
      const start = subList.map.get(it);
      if (!start || start.visited || !start.isEntry) continue;
      const poly = this._traverse(start, false);
      if (poly.length >= 3) result.push(poly);
    }

    for (const it of inter){
      const start = clipList.map.get(it);
      if (!start || start.visited || !start.isExit) continue;
      const hole = this._traverse(start, true);
      if (hole.length >= 3) result.push(hole);
    }

    return result;
  },

  _buildList(poly, inter, prefix){
    const eKey = prefix==='s' ? 'sEdge' : 'cEdge';
    const tKey = prefix==='s' ? 'sT'    : 'cT';
    const byEdge = new Map();
    for (const it of inter){
      const e = it[eKey];
      if (!byEdge.has(e)) byEdge.set(e, []);
      byEdge.get(e).push(it);
    }
    for (const arr of byEdge.values()) arr.sort((a,b)=>a[tKey]-b[tKey]);

    const nodes = [];
    for (let i=0; i<poly.length; i++){
      const vNode = { x:poly[i].x, y:poly[i].y, isInter:false, visited:false,
                      link:null, isEntry:false, isExit:false };
      nodes.push(vNode);
      if (byEdge.has(i)){
        for (const it of byEdge.get(i)){
          if (Geo.eq(it[tKey], 0)){
            vNode.isInter = true;
            vNode.it = it;
            continue;
          }
          if (Geo.eq(it[tKey], 1)) continue;
          nodes.push({ x:it.x, y:it.y, isInter:true, visited:false,
                       link:null, isEntry:false, isExit:false, it });
        }
      }
    }
    for (let i=0; i<nodes.length; i++){
      nodes[i].next = nodes[(i+1)%nodes.length];
      nodes[i].prev = nodes[(i-1+nodes.length)%nodes.length];
    }
    const map = new Map();
    for (const n of nodes) if (n.isInter && n.it) map.set(n.it, n);
    return { head: nodes[0], map };
  },

  _traverse(start, reverseClip){
    const out = [{ x:start.x, y:start.y }];
    start.visited = true;
    if (start.link) start.link.visited = true;

    let cur = start;
    let onSubj = !reverseClip;
    let guard = 0;

    while (guard++ < 100000){
      if (onSubj){
        cur = cur.next;
        if (cur === start) break;
        if (cur.isInter && cur.isExit){
          cur = cur.link;
          onSubj = false;
          cur.visited = true;
          if (cur.link) cur.link.visited = true;
          if (cur === start) break;
          continue;
        }
        out.push({ x:cur.x, y:cur.y });
        cur.visited = true;
        if (cur.link) cur.link.visited = true;
      } else {
        cur = reverseClip ? cur.prev : cur.next;
        if (cur === start) break;
        if (cur.isInter && cur.isEntry){
          cur = cur.link;
          onSubj = true;
          cur.visited = true;
          if (cur.link) cur.link.visited = true;
          if (cur === start) break;
          continue;
        }
        out.push({ x:cur.x, y:cur.y });
        cur.visited = true;
        if (cur.link) cur.link.visited = true;
      }
    }
    return out;
  }
};