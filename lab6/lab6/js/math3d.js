window.M3D = (function () {
  'use strict';
  const ident = () => [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];

  function mul(a, b) {
    const o = new Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c*4+r] = a[r]*b[c*4] + a[4+r]*b[c*4+1] + a[8+r]*b[c*4+2] + a[12+r]*b[c*4+3];
    return o;
  }
  function translate(x, y, z) { const m = ident(); m[12]=x; m[13]=y; m[14]=z; return m; }
  function scale(x, y, z) { return [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1]; }
  function rotX(a){const c=Math.cos(a),s=Math.sin(a);return [1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,0,0,1];}
  function rotY(a){const c=Math.cos(a),s=Math.sin(a);return [c,0,-s,0, 0,1,0,0, s,0,c,0, 0,0,0,1];}
  function rotZ(a){const c=Math.cos(a),s=Math.sin(a);return [c,s,0,0, -s,c,0,0, 0,0,1,0, 0,0,0,1];}

  function axisAngle(u, a) {
    const x=u[0], y=u[1], z=u[2], c=Math.cos(a), s=Math.sin(a), t=1-c;
    return [
      t*x*x+c,   t*x*y+s*z, t*x*z-s*y, 0,
      t*x*y-s*z, t*y*y+c,   t*y*z+s*x, 0,
      t*x*z+s*y, t*y*z-s*x, t*z*z+c,   0,
      0,0,0,1];
  }
  function axisRotation(p1, p2, a) {
    const d = sub(p2, p1), L = len(d);
    if (L <= 1e-6) return ident();
    const u = [d[0]/L, d[1]/L, d[2]/L];
    return mul(translate(p1[0],p1[1],p1[2]), mul(axisAngle(u, a), translate(-p1[0],-p1[1],-p1[2])));
  }
  function transform(m, v) {
    return [
      m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12]*v[3],
      m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13]*v[3],
      m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]*v[3],
      m[3]*v[0]+m[7]*v[1]+m[11]*v[2]+m[15]*v[3]];
  }
  function det3(m) {
    return m[0]*(m[5]*m[10]-m[9]*m[6]) - m[4]*(m[1]*m[10]-m[9]*m[2]) + m[8]*(m[1]*m[6]-m[5]*m[2]);
  }
  function lookAt(eye, target, up) {
    const f = norm(sub(target, eye)), r = norm(cross(f, up)), u = cross(r, f);
    return [
      r[0], u[0], -f[0], 0,
      r[1], u[1], -f[1], 0,
      r[2], u[2], -f[2], 0,
      -dot(r,eye), -dot(u,eye), dot(f,eye), 1];
  }
  function perspective(fovRad, aspect, near, far) {
    const f = 1/Math.tan(fovRad/2), m = new Array(16).fill(0);
    m[0]=f/aspect; m[5]=f; m[10]=(far+near)/(near-far); m[11]=-1; m[14]=2*far*near/(near-far);
    return m;
  }
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const scl=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const len=a=>Math.sqrt(dot(a,a));
  function norm(a){const L=len(a);return L<1e-12?[0,0,0]:[a[0]/L,a[1]/L,a[2]/L];}
  function niceStep(x){if(!(x>0))return 1;const p=Math.pow(10,Math.floor(Math.log10(x))),f=x/p;
    return (f<1.5?1:f<3.5?2:f<7.5?5:10)*p;}

  return {ident,mul,translate,scale,rotX,rotY,rotZ,axisAngle,axisRotation,transform,det3,
          lookAt,perspective,sub,add,scl,dot,cross,len,norm,niceStep};
})();