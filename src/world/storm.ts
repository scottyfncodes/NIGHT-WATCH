import * as THREE from 'three';

const DROPS = 620;
const BOX = 22; // metres of rain around the camera

/** Rain that follows the camera (all on the GPU), and the lightning clock. */
export class Storm {
  on = false;
  /** 0..1 brightness of the current flash */
  flash = 0;
  private rain: THREE.LineSegments;
  private mat: THREE.ShaderMaterial;
  private next = 6;
  private since = 99;
  private calm: boolean;

  constructor(scene: THREE.Scene) {
    this.calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const pos = new Float32Array(DROPS * 6);
    const end = new Float32Array(DROPS * 2);
    for (let i = 0; i < DROPS; i++) {
      const x = Math.random() * BOX, y = Math.random() * 14, z = Math.random() * BOX;
      pos.set([x, y, z, x, y, z], i * 6);
      end[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('end', new THREE.BufferAttribute(end, 1));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { t: { value: 0 }, eye: { value: new THREE.Vector3() }, lit: { value: 0 } },
      vertexShader: `attribute float end; uniform float t; uniform vec3 eye; varying float vA;
        void main(){ vec3 p = position; p.y -= t * 15.0; p.x += t * 1.6;
          vec3 o = eye - vec3(${(BOX / 2).toFixed(1)}, 4.0, ${(BOX / 2).toFixed(1)});
          p = o + mod(p - o, vec3(${BOX.toFixed(1)}, 14.0, ${BOX.toFixed(1)}));
          p += vec3(-0.05, 0.46, 0.0) * end;
          float d = distance(p, eye); vA = (1.0 - end * 0.9) * smoothstep(0.8, 2.5, d) * smoothstep(12.0, 5.0, d);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float lit; varying float vA; void main(){ gl_FragColor = vec4(vec3(0.55, 0.68, 0.85) * (0.34 + lit), vA); }`,
    });
    this.rain = new THREE.LineSegments(g, this.mat);
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
  }

  set(on: boolean) {
    this.on = on;
    this.rain.visible = on;
    this.flash = 0;
    this.since = 99;
    this.next = 6;
  }

  /** Returns true on the frame lightning strikes. */
  update(dt: number, eye: THREE.Vector3, strikes: boolean): boolean {
    if (!this.on) return false;
    this.mat.uniforms.t.value = (this.mat.uniforms.t.value + dt) % 1000;
    this.mat.uniforms.eye.value.copy(eye);
    this.since += dt;
    // one strike: a hard flash and a softer echo (never a strobe); reduced motion gets a single slow swell
    const s = this.since;
    this.flash = this.calm
      ? 0.45 * Math.min(1, s / 0.5) * Math.max(0, 1 - s / 1.6)
      : Math.max(Math.exp(-s * 5), s > 0.42 ? 0.6 * Math.exp(-(s - 0.42) * 3) : 0);
    if (this.flash < 0.004) this.flash = 0;
    this.mat.uniforms.lit.value = this.flash;
    if (!strikes) return false;
    this.next -= dt;
    if (this.next > 0) return false;
    this.next = 9 + Math.random() * 7;
    this.since = 0;
    return true;
  }
}
