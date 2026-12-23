// The two drives, modelled at the proportions of a real 3.5 inch disk and a bare solid state board.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const metal = (color, roughness, metalness = 1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function slab(shape, height, bevel = 0.05) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, height - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 48,
  });
  g.translate(0, 0, bevel);
  g.rotateX(-Math.PI / 2);
  return g;
}

function roundRect(w, h, r, target = new THREE.Shape()) {
  const x = -w / 2; const y = -h / 2;
  target.moveTo(x + r, y);
  target.lineTo(x + w - r, y).absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  target.lineTo(x + w, y + h - r).absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  target.lineTo(x + r, y + h).absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  target.lineTo(x, y + r).absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return target;
}

const add = (group, geometry, material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
  return m;
};

function collect(group) {
  const mats = new Set();
  group.traverse((o) => o.material && [].concat(o.material).forEach((m) => mats.add(m)));
  return [...mats];
}

export const PLATTER = { x: 0, z: -2.3, r: 4.5 };
const PIVOT = { x: 2.35, z: 3.55 };
const ARM = 5.15;

export function hardDisk() {
  const g = new THREE.Group();
  const black = metal('#15171c', 0.42, 0.55);
  const floor = metal('#23262d', 0.5, 0.6);
  const steel = metal('#c9ced6', 0.24);
  const bright = metal('#eef1f5', 0.09);
  const nickel = metal('#a9adb3', 0.3);
  const dark = metal('#08090c', 0.6, 0.3);
  const gold = metal('#d6a23c', 0.3);

  add(g, slab(roundRect(10.1, 14.6, 0.35), 0.8), floor);
  const rim = roundRect(10.1, 14.6, 0.35);
  const cavity = new THREE.Path();
  const cx = PLATTER.x; const cy = -PLATTER.z; const R = 4.78; const side = 4.5;
  const drop = Math.sqrt(R * R - side * side);
  const a0 = Math.atan2(-drop, side);
  cavity.moveTo(side, cy - drop);
  cavity.absarc(cx, cy, R, a0, Math.PI - a0, false);
  cavity.lineTo(-side, -6.2).lineTo(-side + 0.5, -6.75).lineTo(side - 0.5, -6.75).lineTo(side, -6.2);
  rim.holes.push(cavity);
  add(g, slab(rim, 1.9, 0.07), black);

  const platter = new THREE.Group();
  platter.position.set(PLATTER.x, 0, PLATTER.z);
  g.add(platter);
  for (const y of [0.98, 1.38]) add(platter, new THREE.CylinderGeometry(PLATTER.r, PLATTER.r, 0.07, 128), bright, 0, y, 0);
  add(platter, new THREE.CylinderGeometry(1.3, 1.36, 0.2, 64), steel, 0, 1.5, 0);
  add(platter, new THREE.TorusGeometry(1.02, 0.045, 12, 64).rotateX(Math.PI / 2), nickel, 0, 1.61, 0);
  add(platter, new THREE.CylinderGeometry(0.42, 0.42, 0.14, 40), dark, 0, 1.6, 0);
  add(platter, new THREE.CylinderGeometry(0.2, 0.2, 0.2, 24), steel, 0, 1.6, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    add(platter, new THREE.CylinderGeometry(0.15, 0.15, 0.08, 20), steel, Math.cos(a) * 0.76, 1.63, Math.sin(a) * 0.76);
    add(platter, new THREE.CylinderGeometry(0.07, 0.07, 0.085, 6), dark, Math.cos(a) * 0.76, 1.632, Math.sin(a) * 0.76);
  }

  // The arm points along -z and turns around the pivot.
  const arm = new THREE.Group();
  arm.position.set(PIVOT.x, 0, PIVOT.z);
  g.add(arm);
  const blade = new THREE.Shape();
  blade.moveTo(-0.62, 0).lineTo(-0.16, ARM - 0.7).lineTo(-0.09, ARM).lineTo(0.09, ARM).lineTo(0.16, ARM - 0.7).lineTo(0.62, 0).lineTo(-0.62, 0);
  const cut = new THREE.Path();
  cut.moveTo(-0.27, 1.15).lineTo(-0.09, 3.1).lineTo(0.09, 3.1).lineTo(0.27, 1.15).lineTo(-0.27, 1.15);
  blade.holes.push(cut);
  add(arm, slab(blade, 0.12, 0.025), steel, 0, 1.5, 0);
  add(arm, new RoundedBoxGeometry(0.3, 0.09, 0.34, 2, 0.03), dark, 0, 1.46, -ARM + 0.05);
  add(arm, new THREE.CylinderGeometry(0.78, 0.84, 0.62, 48), steel, 0, 1.4, 0);
  add(arm, new THREE.CylinderGeometry(0.5, 0.5, 0.08, 40), nickel, 0, 1.74, 0);
  add(arm, new THREE.CylinderGeometry(0.24, 0.24, 0.09, 6), dark, 0, 1.75, 0);
  const coil = new THREE.Shape();
  coil.moveTo(-0.5, -0.4).lineTo(-1.25, -2.35).lineTo(1.25, -2.35).lineTo(0.5, -0.4);
  add(arm, slab(coil, 0.18, 0.03), metal('#8a4b22', 0.35), 0, 1.2, 0);

  // The magnet that swings the arm, with its bevelled steel cover.
  const m = new THREE.Shape();
  const from = -Math.PI * 0.94; const to = -Math.PI * 0.2;
  m.absarc(0, 0, 3.0, from, to, false);
  m.absarc(0, 0, 1.35, to, from, true);
  add(g, slab(m, 0.34, 0.09), nickel, PIVOT.x - 0.35, 1.5, PIVOT.z);

  // The ribbon and its little board, which carry the signal off the arm.
  const curve = new THREE.CatmullRomCurve3([[2.9, 1.4, 3.0], [3.7, 1.45, 2.3], [4.05, 1.45, 1.5], [3.75, 1.4, 0.9]].map((p) => new THREE.Vector3(...p)));
  const ribbon = add(g, new THREE.TubeGeometry(curve, 40, 0.05, 6), metal('#b8641f', 0.45, 0.4));
  ribbon.scale.y = 1;
  add(g, new RoundedBoxGeometry(0.95, 0.16, 1.5, 2, 0.05), metal('#5b3a12', 0.5, 0.4), 3.75, 1.36, 1.2);
  for (let i = 0; i < 10; i++) add(g, new THREE.BoxGeometry(0.2, 0.03, 0.08), gold, 3.55 + (i % 2) * 0.36, 1.45, 0.65 + Math.floor(i / 2) * 0.26);

  for (const [x, z] of [[-4.55, -6.8], [4.55, -6.8], [-4.8, 2.4], [4.8, 2.4], [-4.55, 6.8], [4.55, 6.8]]) {
    add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.1, 32), steel, x, 1.93, z);
    add(g, new THREE.CylinderGeometry(0.13, 0.13, 0.105, 6), dark, x, 1.935, z);
  }
  const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.07, 0.3), gold, 40);
  const mat = new THREE.Matrix4();
  for (let i = 0; i < 40; i++) pins.setMatrixAt(i, mat.makeTranslation(-3.6 + (i % 20) * 0.24, 0.45 + Math.floor(i / 20) * 0.26, 7.36));
  g.add(pins);
  add(g, new RoundedBoxGeometry(5.3, 0.85, 0.12, 2, 0.04), dark, -1.3, 0.58, 7.31);

  const dx = PLATTER.x - PIVOT.x; const dz = PLATTER.z - PIVOT.z;
  const D = Math.hypot(dx, dz);
  const base = Math.atan2(-dx, -dz);
  /** Turn the arm so that its head sits `r` from the middle of the platter. */
  const angleFor = (r) => base - Math.acos((D * D + ARM * ARM - r * r) / (2 * D * ARM));
  arm.rotation.y = angleFor(3.4);
  g.position.y = -1.95;
  const root = new THREE.Group();
  root.add(g);
  return { root, platter, arm, angleFor, materials: collect(root) };
}

function chipLabel(lines) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#17191f'; x.fillRect(0, 0, 512, 512);
  x.fillStyle = '#9aa1ad'; x.font = '700 50px "Atkinson Hyperlegible"';
  lines.forEach((l, i) => { x.fillText(l, 40, 270 + i * 62); });
  x.beginPath(); x.arc(58, 58, 16, 0, 7); x.fillStyle = '#2b2f38'; x.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function solidState() {
  const g = new THREE.Group();
  const board = metal('#0f5a3c', 0.45, 0.15);
  const trace = metal('#1c7a54', 0.4, 0.3);
  const gold = metal('#dca73f', 0.28);
  const chip = metal('#1a1c22', 0.5, 0.2);
  const tin = metal('#d3d7dc', 0.3);
  add(g, slab(roundRect(10.1, 14.6, 0.18), 0.22, 0.03), board);

  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), trace, 64);
  const parts = new THREE.InstancedMesh(new RoundedBoxGeometry(0.34, 0.16, 0.18, 1, 0.03), tin, 56);
  const o = new THREE.Object3D();
  for (let i = 0; i < 64; i++) {
    o.position.set(-4.4 + (i % 32) * 0.285, 0.225, i < 32 ? -3.6 + r() * 1.2 : 2 + r() * 2);
    o.scale.set(0.05, 0.02, 1.2 + r() * 4); o.updateMatrix(); lines.setMatrixAt(i, o.matrix);
  }
  o.scale.set(1, 1, 1);
  for (let i = 0; i < 56; i++) {
    o.position.set(i < 40 ? (i % 2 ? 4.5 : -4.5) + (r() - 0.5) * 0.3 : -2.6 + (i - 40) * 0.36, 0.3, i < 40 ? -5 + Math.floor(i / 2) * 0.56 : -3.55);
    o.rotation.y = r() > 0.5 ? Math.PI / 2 : 0; o.updateMatrix(); parts.setMatrixAt(i, o.matrix);
  }
  lines.receiveShadow = parts.castShadow = true;
  g.add(lines, parts);
  for (let i = 0; i < 30; i++) if (i !== 8 && i !== 9) add(g, new THREE.BoxGeometry(0.2, 0.02, 0.72), gold, -4.35 + i * 0.3, 0.225, -6.9);

  const chips = [];
  const place = (w, d, x, z, text) => {
    const face = new THREE.MeshStandardMaterial({ map: chipLabel(text), roughness: 0.55, metalness: 0.15, emissive: '#ffcf24', emissiveIntensity: 0 });
    add(g, new RoundedBoxGeometry(w, 0.42, d, 3, 0.06), chip, x, 0.42, z);
    const top = add(g, new THREE.PlaneGeometry(w - 0.14, d - 0.14).rotateX(-Math.PI / 2), face, x, 0.636, z);
    top.castShadow = false;
    chips.push(face);
  };
  place(3, 2, 0, -5, ['Controller']);
  for (const x of [-2, 2]) for (const z of [-0.6, 4.2]) place(3.5, 4.3, x, z, ['Flash', '256 GB']);
  g.position.y = -0.7;
  const root = new THREE.Group();
  root.add(g);
  return { root, chips, materials: collect(root) };
}
