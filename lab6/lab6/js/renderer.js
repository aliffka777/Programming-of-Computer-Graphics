window.RENDER = (function () {
  'use strict';
  const T = M3D.transform;

  function createSurface(canvas) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let W = 2, H = 2, img = null, px = null, depth = null, bg = null, scale = 1;
    function resize(cssW, cssH, s) {
      scale = s;
      W = Math.max(2, Math.round(cssW * s)); H = Math.max(2, Math.round(cssH * s));
      canvas.width = W; canvas.height = H;
      img = ctx.createImageData(W, H); px = img.data; depth = new Float32Array(W * H);
      bg = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) { const t = y / H;
        for (let x = 0; x < W; x++) { const i = (y * W + x) * 4;
          const nx = x/W - .5, ny = y/H - .42;
          const vig = 1 - .55 * Math.min(1, nx*nx*1.15 + ny*ny*1.6);
          bg[i]   = (9 + 7*(1-t)) * vig;
          bg[i+1] = (14 + 11*(1-t)) * vig;
          bg[i+2] = (28 + 20*(1-t)) * vig;
          bg[i+3] = 255;
        } }
    }
    return {
      canvas, ctx, resize,
      clear() { px.set(bg); depth.fill(1e9); },
      present() { ctx.putImageData(img, 0, 0); },
      get W() { return W; }, get H() { return H; }, get scale() { return scale; },
      px: () => px, depth: () => depth
    };
  }

  const projectAll = (mvp, verts) => verts.map(v => T(mvp, v));
  const toScreen = (c, W, H) => [(c[0]/c[3] + 1) * .5 * W, (1 - c[1]/c[3]) * .5 * H, c[2]/c[3]];

  function clipNear(poly) {
    const out = [], f = p => p[2] + p[3];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i+1) % poly.length], fa = f(a), fb = f(b);
      const ai = fa >= 0, bi = fb >= 0;
      if (ai) out.push(a);
      if (ai !== bi) { const t = fa / (fa - fb);
        out.push([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t]); }
    }
    return out;
  }
  function clipSegNear(a, b) {
    const fa = a[2]+a[3], fb = b[2]+b[3], ai = fa >= 0, bi = fb >= 0;
    if (!ai && !bi) return null;
    if (ai && bi) return [a, b];
    const t = fa / (fa - fb);
    const m = [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t, a[3]+(b[3]-a[3])*t];
    return ai ? [a, m] : [m, b];
  }

  function rasterTri(surf, ca, cb, cc, r, g, b) {
    const W = surf.W, H = surf.H, px = surf.px(), dep = surf.depth();
    if (ca[3] <= 1e-6 || cb[3] <= 1e-6 || cc[3] <= 1e-6) return;
    let x0=(ca[0]/ca[3]+1)*.5*W, y0=(1-ca[1]/ca[3])*.5*H, z0=ca[2]/ca[3];
    let x1=(cb[0]/cb[3]+1)*.5*W, y1=(1-cb[1]/cb[3])*.5*H, z1=cb[2]/cb[3];
    let x2=(cc[0]/cc[3]+1)*.5*W, y2=(1-cc[1]/cc[3])*.5*H, z2=cc[2]/cc[3];
    let area = (x1-x0)*(y2-y0) - (x2-x0)*(y1-y0);
    if (Math.abs(area) < 1e-10) return;
    if (area < 0) { let t;
      t=x1;x1=x2;x2=t; t=y1;y1=y2;y2=t; t=z1;z1=z2;z2=t; area=-area; }
    const minX = Math.max(0, Math.floor(Math.min(x0,x1,x2)));
    const maxX = Math.min(W-1, Math.ceil(Math.max(x0,x1,x2)));
    const minY = Math.max(0, Math.floor(Math.min(y0,y1,y2)));
    const maxY = Math.min(H-1, Math.ceil(Math.max(y0,y1,y2)));
    if (minX > maxX || minY > maxY) return;
    const A0=y1-y2, B0=x2-x1, C0=x1*y2-x2*y1;
    const A1=y2-y0, B1=x0-x2, C1=x2*y0-x0*y2;
    const A2=y0-y1, B2=x1-x0, C2=x0*y1-x1*y0;
    const inv = 1/area, sx = minX+.5, sy = minY+.5;
    let e0r=A0*sx+B0*sy+C0, e1r=A1*sx+B1*sy+C1, e2r=A2*sx+B2*sy+C2;
    for (let y = minY; y <= maxY; y++) {
      let e0=e0r, e1=e1r, e2=e2r; const row = y*W;
      for (let x = minX; x <= maxX; x++) {
        if (e0 >= 0 && e1 >= 0 && e2 >= 0) {
          const z = (e0*z0 + e1*z1 + e2*z2) * inv, i = row + x;
          if (z >= -1 && z <= 1 && z < dep[i]) { dep[i] = z; const j = i*4; px[j]=r; px[j+1]=g; px[j+2]=b; }
        }
        e0+=A0; e1+=A1; e2+=A2;
      }
      e0r+=B0; e1r+=B1; e2r+=B2;
    }
  }

  function drawMesh(surf, o) {
    const clip = projectAll(o.mvp, o.verts);
    let drawn = 0, culled = 0;
    const L = o.light;
    for (let ti = 0; ti < o.tris.length; ti++) {
      const t = o.tris[ti], A = o.verts[t[0]], B = o.verts[t[1]], C = o.verts[t[2]];
      const e1x=B[0]-A[0], e1y=B[1]-A[1], e1z=B[2]-A[2];
      const e2x=C[0]-A[0], e2y=C[1]-A[1], e2z=C[2]-A[2];
      let nx=e1y*e2z-e1z*e2y, ny=e1z*e2x-e1x*e2z, nz=e1x*e2y-e1y*e2x;
      if (o.mirror) { nx=-nx; ny=-ny; nz=-nz; }
      const nl = Math.sqrt(nx*nx+ny*ny+nz*nz);
      if (nl < 1e-9) continue;
      nx/=nl; ny/=nl; nz/=nl;
      const cx=(A[0]+B[0]+C[0])/3, cy=(A[1]+B[1]+C[1])/3, cz=(A[2]+B[2]+C[2])/3;
      let vx, vy, vz;
      if (o.cullDir) { vx=o.cullDir[0]; vy=o.cullDir[1]; vz=o.cullDir[2]; }
      else { vx=o.eye[0]-cx; vy=o.eye[1]-cy; vz=o.eye[2]-cz; }
      if (o.cull && nx*vx+ny*vy+nz*vz <= 0) { culled++; continue; }
      if (o.edgeSet) for (let k=0;k<3;k++){const a=t[k],b=t[(k+1)%3];o.edgeSet.add(a<b?a*o.verts.length+b:b*o.verts.length+a);}

      let lx=L.pos[0]-cx, ly=L.pos[1]-cy, lz=L.pos[2]-cz;
      const ll=Math.sqrt(lx*lx+ly*ly+lz*lz)||1; lx/=ll; ly/=ll; lz/=ll;
      const diff = Math.max(0, nx*lx+ny*ly+nz*lz) * L.intensity;
      const intensity = L.ambient + diff;
      const [r,g,b] = o.albedo.map(value => value*intensity);
      let poly = [clip[t[0]], clip[t[1]], clip[t[2]]];
      if (poly[0][2]+poly[0][3] < 0 || poly[1][2]+poly[1][3] < 0 || poly[2][2]+poly[2][3] < 0) {
        poly = clipNear(poly);
        if (poly.length < 3) continue;
      }
      for (let k = 1; k < poly.length-1; k++) { rasterTri(surf, poly[0], poly[k], poly[k+1], r, g, b); drawn++; }
    }
    return { drawn, culled, clip };
  }

  function line3D(surf, mvp, a, end, r, g, b, alpha, test) {
    const seg = clipSegNear(T(mvp, a), T(mvp, end));
    if (!seg) return;
    const W = surf.W, H = surf.H;
    const p = toScreen(seg[0], W, H), q = toScreen(seg[1], W, H);
    const dx = q[0]-p[0], dy = q[1]-p[1];
    const steps = Math.min(2400, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    if (steps < 1) return;
    const px = surf.px(), dep = surf.depth();
    for (let k = 0; k <= steps; k++) {
      const t = k/steps, x = Math.round(p[0]+dx*t), y = Math.round(p[1]+dy*t);
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const z = p[2] + (q[2]-p[2])*t, i = y*W + x;
      if (test && z >= dep[i]) continue;
      const j = i*4;
      px[j] += (r-px[j])*alpha; px[j+1] += (g-px[j+1])*alpha; px[j+2] += (b-px[j+2])*alpha;
    }
  }

  return { createSurface, projectAll, toScreen, clipNear, clipSegNear, drawMesh, line3D };
})();