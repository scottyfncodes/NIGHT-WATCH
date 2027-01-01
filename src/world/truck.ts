import * as THREE from 'three';
import { LAYOUT, POSTS } from '../config';
import { dirtRoadTexture, glowTexture } from '../textures';

const std = (color: number, roughness = 0.6, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

/** Dad's old two-tone pickup, nosed in from the dirt road with the headlights on the cooler (level 5's post). */
export class Truck {
  group = new THREE.Group();
  /** aim here to lean on the horn */
  hornPos = new THREE.Vector3();
  readonly circles = [{ x: 0, z: 0, r: 1.5 }, { x: 0, z: 0, r: 1.5 }];
  readonly boxes: THREE.Box3[] = [];
  private beams: THREE.Mesh[] = [];
  private lamp: THREE.SpotLight;

  constructor(scene: THREE.Scene) {
    const [x, , z] = POSTS.truck.pos;
    this.group.position.set(x, 0, z);
    scene.add(this.group);
    const maroon = std(0x6e1f22, 0.35, 0.35), tan = std(0xc2a878, 0.45, 0.2), dark = std(0x17181a, 0.8), chrome = std(0xb9bec4, 0.25, 0.85);
    const glass = std(0x1a2630, 0.08, 0.5);
    const box = (w: number, h: number, d: number, m: THREE.Material, px: number, py: number, pz: number) => {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      b.position.set(px, py, pz);
      b.castShadow = b.receiveShadow = true;
      this.group.add(b);
      return b;
    };
    // +z is the nose, pointing at camp. The cab sits right under the kid.
    box(1.8, 0.42, 1.55, maroon, 0, 0.86, 1.78); // hood
    box(1.84, 0.2, 1.6, tan, 0, 0.58, 1.76);
    box(0.16, 0.03, 1.4, tan, 0, 1.085, 1.8); // stripe down the hood
    box(1.8, 0.36, 1.35, maroon, 0, 0.9, 0.32); // doors
    box(1.84, 0.2, 1.4, tan, 0, 0.58, 0.32);
    box(1.6, 0.09, 1.2, maroon, 0, 1.72, 0.0); // roof
    const shield = box(1.55, 0.62, 0.04, glass, 0, 1.39, 0.82);
    shield.rotation.x = -0.42;
    for (const s of [-1, 1]) {
      box(0.04, 0.5, 1.0, glass, s * 0.78, 1.4, 0.05);
      const pillar = box(0.07, 0.7, 0.07, maroon, s * 0.78, 1.4, 0.82);
      pillar.rotation.x = -0.42;
      box(0.16, 0.12, 0.05, chrome, s * 1.0, 1.2, 0.85); // mirrors
      box(0.12, 0.5, 2.3, maroon, s * 0.86, 0.98, -1.65); // bed sides
      box(0.14, 0.18, 2.3, tan, s * 0.86, 0.62, -1.65);
      for (const wz of [1.72, -1.75]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18).rotateZ(Math.PI / 2), dark);
        wheel.position.set(s * 0.84, 0.38, wz);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.25, 12).rotateZ(Math.PI / 2), chrome);
        hub.position.copy(wheel.position);
        this.group.add(wheel, hub);
      }
    }
    box(1.7, 0.06, 2.3, dark, 0, 0.72, -1.65); // bed
    box(1.84, 0.5, 0.1, maroon, 0, 0.98, -2.8); // tailgate
    box(1.5, 0.3, 0.45, chrome, 0, 0.9, -0.85); // toolbox
    box(1.5, 0.28, 0.04, dark, 0, 0.84, 2.57); // grille
    for (let i = 0; i < 4; i++) box(1.46, 0.02, 0.05, chrome, 0, 0.74 + i * 0.07, 2.58);
    box(1.9, 0.16, 0.16, chrome, 0, 0.5, 2.66); // bumper

    const glow = glowTexture();
    const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe6b4, transparent: true, opacity: 0.035, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (const s of [-1, 1]) {
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 18), new THREE.MeshBasicMaterial({ color: 0xfff3d2 }));
      lens.position.set(s * 0.72, 0.85, 2.6);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffdf9e, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.7 }));
      halo.scale.set(1, 1, 1);
      halo.position.set(s * 0.72, 0.85, 2.68);
      const cone = new THREE.ConeGeometry(1.5, 8, 24, 1, true).translate(0, -4, 0).rotateX(-Math.PI / 2);
      const beam = new THREE.Mesh(cone, beamMat);
      beam.position.set(s * 0.72, 0.85, 2.62);
      beam.rotation.x = 0.03;
      this.beams.push(beam);
      this.group.add(lens, halo, beam);
    }
    this.lamp = new THREE.SpotLight(0xffe2ae, 95, 36, 0.52, 0.6, 1.15);
    this.lamp.position.set(0, 1.0, 2.7);
    this.lamp.target.position.set(LAYOUT.cooler.x - x, 0.2, LAYOUT.cooler.z - z);
    this.group.add(this.lamp, this.lamp.target);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 26).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: dirtRoadTexture(), transparent: true, depthWrite: false, roughness: 0.8 }),
    );
    road.position.set(0, 0.018, -7.5);
    road.receiveShadow = true;
    this.group.add(road);

    this.hornPos.set(x, 1.15, z + 1.35);
    this.circles[0].x = this.circles[1].x = x;
    this.circles[0].z = z + 1.5;
    this.circles[1].z = z - 1.5;
    const solid = (h: number, z0: number, z1: number) => this.boxes.push(new THREE.Box3(new THREE.Vector3(x - 0.92, 0, z + z0), new THREE.Vector3(x + 0.92, h, z + z1)));
    solid(1.08, 1.0, 2.7);
    solid(1.76, -0.62, 1.0);
    solid(1.2, -2.85, -0.62);
    this.group.visible = false;
  }

  /** The battery sags for a moment when somebody leans on the horn. */
  setPower(k: number) {
    this.lamp.intensity = 95 * k;
    for (const b of this.beams) (b.material as THREE.MeshBasicMaterial).opacity = 0.035 * k;
  }
}
