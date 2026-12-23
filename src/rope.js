// Threads that hang, swing and fall. Each is a chain of points with a tube drawn around it.
import * as THREE from 'three';

const SIDES = 7;
const GRAVITY = -26;
const FASTEST = 0.15; // the furthest a point may coast in one step
const tangent = new THREE.Vector3(); const normal = new THREE.Vector3(); const side = new THREE.Vector3();
const UP = new THREE.Vector3(0.31, 0.9, 0.3).normalize();

export class Rope {
  /** `a` and `b` return where each end is held, or are null when that end is loose. */
  constructor({ a, b, material, radius = 0.062, points = 24, slack = 1.14, floor = null, length = null }) {
    Object.assign(this, { a, b, radius, floor, slack });
    const start = a?.() ?? b(); const end = b?.() ?? start.clone();
    this.length = length ?? start.distanceTo(end) * slack;
    this.p = Array.from({ length: points }, (_, i) => start.clone().lerp(end, i / (points - 1)));
    this.q = this.p.map((v) => v.clone());
    this.geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(points * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normals = new THREE.BufferAttribute(new Float32Array(points * SIDES * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const index = [];
    for (let i = 0; i < points - 1; i++) for (let j = 0; j < SIDES; j++) {
      const k = i * SIDES + j; const n = i * SIDES + ((j + 1) % SIDES);
      index.push(k, n, k + SIDES, n, n + SIDES, k + SIDES);
    }
    this.geometry.setAttribute('position', this.position);
    this.geometry.setAttribute('normal', this.normals);
    this.geometry.setIndex(index);
    this.mesh = new THREE.Group();
    this.tube = new THREE.Mesh(this.geometry, material);
    this.tube.frustumCulled = false;
    this.tube.castShadow = true;
    this.mesh.add(this.tube);
    const knot = new THREE.SphereGeometry(radius * 2.5, 20, 14);
    this.knots = [a, b].map((hold) => {
      const k = new THREE.Mesh(knot, material); k.visible = !!hold; this.mesh.add(k); return k;
    });
    this.bead = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.9, 16, 12), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
    this.bead.visible = false;
    this.mesh.add(this.bead);
    this.settle(60);
  }

  settle(steps) { for (let i = 0; i < steps; i++) this.step(1 / 60); this.draw(); }

  step(dt) {
    const { p, q } = this; const n = p.length; const rest = this.length / (n - 1);
    for (let i = 0; i < n; i++) {
      const v = p[i]; const o = q[i];
      const slow = 0.965 * Math.min(1, FASTEST / (v.distanceTo(o) || 1)); // a sheet that jumps must not throw the thread
      const x = (v.x - o.x) * slow; const y = (v.y - o.y) * slow; const z = (v.z - o.z) * slow;
      o.copy(v);
      v.set(v.x + x, v.y + y + GRAVITY * dt * dt, v.z + z);
    }
    const start = this.a?.(); const end = this.b?.();
    if (start && end) this.length = start.distanceTo(end) * this.slack; // the sheets it joins move between layouts
    for (let k = 0; k < 14; k++) {
      if (start) p[0].copy(start);
      if (end) p[n - 1].copy(end);
      for (let i = 0; i < n - 1; i++) {
        const u = p[i]; const v = p[i + 1];
        const d = u.distanceTo(v) || 1e-6; const f = ((d - rest) / d) * 0.5;
        const x = (v.x - u.x) * f; const y = (v.y - u.y) * f; const z = (v.z - u.z) * f;
        u.x += x; u.y += y; u.z += z; v.x -= x; v.y -= y; v.z -= z;
      }
    }
    if (start) p[0].copy(start);
    if (end) p[n - 1].copy(end);
    if (this.floor) p.forEach((v, i) => { if (this.floor(v)) q[i].copy(v); }); // rest where it lands
  }

  draw() {
    const { p } = this; const n = p.length;
    for (let i = 0; i < n; i++) {
      tangent.subVectors(p[Math.min(n - 1, i + 1)], p[Math.max(0, i - 1)]).normalize();
      normal.crossVectors(tangent, UP).normalize();
      side.crossVectors(tangent, normal);
      // Loose ends taper, so a cut thread looks cut.
      const loose = (!this.a && i < 2) ? (i + 0.4) / 2.4 : (!this.b && i > n - 3) ? (n - 1 - i + 0.4) / 2.4 : 1;
      for (let j = 0; j < SIDES; j++) {
        const t = (j / SIDES) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t);
        const x = normal.x * c + side.x * s; const y = normal.y * c + side.y * s; const z = normal.z * c + side.z * s;
        const k = i * SIDES + j; const r = this.radius * loose;
        this.position.setXYZ(k, p[i].x + x * r, p[i].y + y * r, p[i].z + z * r);
        this.normals.setXYZ(k, x, y, z);
      }
    }
    this.position.needsUpdate = this.normals.needsUpdate = true;
    this.knots[0].position.copy(p[0]);
    this.knots[1].position.copy(p[n - 1]);
  }

  /** Send a light down the thread. `t` runs from 0 to 1. */
  signal(t) {
    this.bead.visible = t > 0.02 && t < 0.98;
    const f = t * (this.p.length - 1); const i = Math.min(this.p.length - 2, Math.floor(f));
    this.bead.position.lerpVectors(this.p[i], this.p[i + 1], f - i);
  }

  /** Two loose halves that carry on from where this thread is now. */
  halves(material) {
    const mid = Math.floor(this.p.length / 2);
    return [[this.a, null, this.p.slice(0, mid), this.q.slice(0, mid)], [null, this.b, this.p.slice(mid), this.q.slice(mid)]].map(([a, b, p, q]) => {
      const r = new Rope({ a, b, material, radius: this.radius, points: p.length, floor: this.floor, length: this.length / 2 });
      r.p.forEach((v, i) => v.copy(p[i])); r.q.forEach((v, i) => v.copy(q[i]));
      r.draw();
      return r;
    });
  }

  dispose() { this.geometry.dispose(); this.mesh.removeFromParent(); }
}
