import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3, MeshBasicMaterial } from 'three';
import { Rope } from '../src/rope.js';

test('a loose thread is not thrown upwards when the sheets jump', () => {
  const held = new Vector3(0, 5, 0); let sheet = 0;
  const rope = new Rope({ a: () => held, b: null, material: new MeshBasicMaterial(), length: 4, floor: (v) => { if (v.y >= sheet) return false; v.y = sheet; return true; } });
  rope.settle(200);
  held.y = 8; sheet = 6; // the slider moves the sheet and the held end at once
  let top = 0; for (let i = 0; i < 300; i++) { rope.step(1 / 90); top = Math.max(top, ...rope.p.map((v) => v.y)); }
  assert.ok(top < held.y + 0.5, `reached ${top.toFixed(2)}, held at ${held.y}`);
});
