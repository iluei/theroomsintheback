// Hound, Clump and Deathmoth models, shared by every level that has them.
import * as THREE from "three";

export type P = [number, number, number];
export const V = (p: P) => new THREE.Vector3(...p);
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export interface Lamp { rim: { value: number }; fk: { value: number }; value: number; pos: THREE.Vector3; torch: { value: number } }
export const lamp = (): Lamp => ({ value: 0.3, pos: new THREE.Vector3(0, 2.3, 0), torch: { value: 0 }, fk: { value: 0.06 }, rim: { value: 0 } });
export const lit = (color: number, u: Lamp) => new THREE.ShaderMaterial({
  uniforms: { c: { value: new THREE.Color(color) }, k: u, lp: { value: u.pos }, torch: u.torch, fk: u.fk, rim: u.rim },
  vertexShader: "varying vec3 n,w,o;void main(){vec4 p=modelMatrix*vec4(position,1.);n=mat3(modelMatrix)*normal;w=p.xyz;o=position;gl_Position=projectionMatrix*viewMatrix*p;}",
  fragmentShader: `uniform vec3 c,lp;uniform float k,torch,fk,rim;varying vec3 n,w,o;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  float nz(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
  void main(){
    float g=nz(o*14.)*.6+nz(o*55.)*.4;
    vec3 N=normalize(n+(vec3(nz(o*40.),nz(o*40.+7.),nz(o*40.+13.))-.5)*.9),V=cameraPosition-w;float d=length(V);V/=d;
    vec3 L=normalize(lp-w),warm=vec3(1.,.66,.3);
    float key=pow(max(dot(N,L),0.),1.5)*k, spot=torch*smoothstep(.86,.975,dot(-V,-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])))/(1.+d*d*.055);
    vec3 alb=c*(.35+1.1*g)*(.35+.65*smoothstep(0.,.75,w.y));
    vec3 col=alb*(.012+warm*(key*1.5+k*.07)+vec3(1.,.93,.78)*spot*pow(max(dot(N,V),0.),1.6)*1.1);
    col+=warm*(pow(max(dot(N,normalize(L+V)),0.),30.)*k*.12+pow(1.-max(dot(N,V),0.),3.)*k*.09);
    float fd=d*fk;col=mix(col,vec3(.022,.021,.019)+k*vec3(.1,.06,.025),1.-exp(-fd*fd*.8-fd*.25));
    col=pow(1.-exp(-col*1.15),vec3(.4545));col=mix(col,col*col*(3.-2.*col),.45);
    col+=rim*vec3(.07,.085,.1)*(.35+pow(1.-abs(dot(N,V)),2.));
    gl_FragColor=vec4(col+(h(vec3(gl_FragCoord.xy,k))-.5)*.03,1.);
  }`,
  side: THREE.DoubleSide,
});

export function shadow(w: number, l: number) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: puff(), transparent: true, opacity: 0.9, depthWrite: false }));
  m.position.y = 0.012;
  return m;
}

export function limb(pts: P[], radii: number[], mat: THREE.Material, lump = 0.12) {
  const curve = new THREE.CatmullRomCurve3(pts.map(V)), S = 24, R = 10;
  const g = new THREE.TubeGeometry(curve, S, 1, R), pos = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i <= S; i++) {
    const t = i / S, c = curve.getPointAt(t), f = t * (radii.length - 1), a = Math.floor(f);
    const r = THREE.MathUtils.lerp(radii[a], radii[Math.min(a + 1, radii.length - 1)], f - a) * (i === 0 || i === S ? 0.3 : 1);
    for (let j = 0; j <= R; j++) {
      const k = i * (R + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r * (1 + lump * Math.sin(i * 2.3 + (j % R) * 1.9))).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return new THREE.Mesh(g, mat);
}

export const HOUND_BITE = 1.2;
export const HOUND_BITE_HOLD = 0.5;

export function makeHound(u: Lamp) {
  const g = new THREE.Group(), skin = lit(0x6e6258, u), hair = lit(0x0c0a09, u), tooth = lit(0x877750, u), eye = new THREE.MeshBasicMaterial({ color: 0x8c8570 }), socket = lit(0x060404, u);
  g.add(limb([[0, 0.66, -0.55], [0, 0.82, -0.25], [0, 0.72, 0.15], [0, 0.78, 0.45], [0, 0.68, 0.68]], [0.1, 0.11, 0.2, 0.09, 0.07], skin, 0.18));
  g.add(limb([[0, 0.72, 0.6], [0, 0.68, 0.76], [0, 0.6, 0.93], [0, 0.55, 1.02]], [0.07, 0.15, 0.09, 0.04], skin, 0.03));
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), eye); e.position.set(s * 0.058, 0.69, 0.915); g.add(e);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), socket); k.position.set(s * 0.055, 0.69, 0.875); g.add(k);
    g.add(limb([[0, 0.55, 0.9], [s * 0.035, 0.57, 0.99], [0, 0.56, 1.035]], [0.02, 0.018, 0.008], socket, 0));
    for (let r = 0; r < 6; r++) g.add(limb([[0, 0.93 - Math.abs(r - 2) * 0.02, 0.33 - r * 0.11], [s * 0.13, 0.8, 0.31 - r * 0.11], [s * 0.1, 0.65, 0.35 - r * 0.11]], [0.012, 0.014, 0.004], skin, 0));
    for (let i = 0; i < 5; i++) g.add(limb([[s * (0.015 + i * 0.012), 0.57, 1.01 - i * 0.025], [s * (0.015 + i * 0.012), 0.52, 1.015 - i * 0.025]], [0.012, 0.002], tooth, 0));
  }
  for (let i = 0; i < 46; i++) {
    const x = rnd(-0.13, 0.13), z = rnd(0.62, 0.82);
    g.add(limb([[x * 0.5, 0.82, z], [x * 1.5, 0.74, z - 0.04], [x * 1.7, rnd(0.3, 0.55), z - rnd(0.05, 0.2)]], [0.012, 0.009, 0.002], hair, 0));
  }
  const legs: THREE.Group[] = [];
  for (const [s, z] of [[-1, 0.3], [1, 0.3], [-1, -0.45], [1, -0.45]]) {
    const leg = new THREE.Group(), front = z > 0; leg.position.set(s * 0.13, 0.72, z);
    leg.add(limb([[0, 0, 0], [s * 0.14, front ? -0.3 : -0.2, front ? -0.12 : 0.2], [s * 0.12, -0.6, front ? 0.04 : -0.12], [s * 0.13, -0.7, front ? 0.16 : 0.02]], [0.085, 0.05, 0.03, 0.035], skin));
    for (let f = -1; f <= 1; f++) leg.add(limb([[s * 0.13, -0.69, front ? 0.14 : 0], [s * 0.13 + f * 0.05, -0.715, front ? 0.28 : 0.14]], [0.022, 0.004], skin, 0));
    g.add(leg); legs.push(leg);
  }
  return { g, legs };
}

export function makeClump(u: Lamp) {
  const g = new THREE.Group(), skin = lit(0x76603a, u), dark = lit(0x3a2a1c, u);
  g.add(limb([[-0.32, 0.45, 0], [-0.1, 0.62, 0.08], [0.15, 0.5, -0.06], [0.34, 0.55, 0]], [0.16, 0.3, 0.28, 0.14], dark, 0.25));
  const arms: THREE.Group[] = [];
  for (let i = 0; i < 11; i++) {
    const a = new THREE.Group(), t = i * 2.4, dx = Math.cos(t), dz = Math.sin(t), up = i % 3 === 0;
    a.position.set(dx * 0.18, 0.52, dz * 0.15);
    const elbow: P = [dx * rnd(0.3, 0.5), up ? rnd(0.35, 0.6) : rnd(0.05, 0.25), dz * rnd(0.25, 0.45)];
    const hand: P = [dx * rnd(0.55, 0.8), up ? rnd(0.1, 0.5) : -0.5, dz * rnd(0.45, 0.65)];
    a.add(limb([[0, 0, 0], elbow, hand], [0.1, 0.055, 0.035], skin));
    for (let f = -1; f <= 1; f++) a.add(limb([hand, [hand[0] + dx * 0.1 - dz * f * 0.06, hand[1] - 0.03, hand[2] + dz * 0.1 + dx * f * 0.06]], [0.022, 0.004], skin, 0));
    g.add(a); arms.push(a);
  }
  return { g, arms };
}

export function makeMoth(u: Lamp) {
  const g = new THREE.Group(), m = lit(0x4e4436, u), s = new THREE.Shape();
  s.moveTo(0, 0.02); s.quadraticCurveTo(0.09, 0.11, 0.13, 0.05); s.quadraticCurveTo(0.08, 0, 0.09, -0.06); s.quadraticCurveTo(0.03, -0.07, 0, -0.02);
  const geo = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  const wings = [1, -1].map((d) => { const w = new THREE.Mesh(geo, m); w.scale.x = d; g.add(w); return w; });
  g.add(limb([[0, 0, -0.06], [0, 0, 0.01], [0, 0, 0.05]], [0.008, 0.018, 0.012], lit(0x2a2118, u), 0));
  return { g, wings };
}

export function puff() {
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d")!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "#fff"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}
