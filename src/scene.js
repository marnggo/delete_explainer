// The live picture: a folder, a file table, the squares and the drive, stacked in one real space.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { gsap } from 'gsap';
import { COLS, ROWS, PIECES, TABLE_ROWS, lostBlocks } from './drive.js';
import { PHOTOS, src, fileName } from './photos.js';
import { hardDisk, solidState, PLATTER } from './hardware.js';
import { Rope } from './rope.js';

export const COLOR = { cobalt: '#1d3fd0', navy: '#0b1437', yellow: '#ffcf24', orange: '#ff8a5c', paper: '#f7f9ff', pale: '#dbe3ff', line: '#c9d3f5' };
const W = 10.2; const H = 14.7;
const SHEET = 1.4; // texture pixels per design unit
const CELL = { w: 640, h: 480, cols: 5 };
const ATLAS = { w: CELL.w * CELL.cols, h: CELL.h * Math.ceil(PHOTOS.length / CELL.cols) };
const DIR = new THREE.Vector3(-0.43, 0.545, 0.72).normalize();
const STEP = new THREE.Vector3(1.48, 2.3, 0.89);
const LAYERS = ['drive', 'squares', 'table', 'folder'];
const FONT = '"Atkinson Hyperlegible", sans-serif';
const flat = (u, v, y = 0) => new THREE.Vector3(u / 100 - W / 2, y, v / 100 - H / 2);
const spot = (i) => flat(16 + (i % COLS) * 90 + 43, 61 + Math.floor(i / COLS) * 90 + 43);
const slotAt = (i) => flat(44 + (i % 3) * 318 + 148, 124 + Math.floor(i / 3) * 262 + 124);
const rowAt = (i) => 184 + i * 97;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const SHADE = /* glsl */`
  uniform vec4 uCaster; uniform float uSoft; uniform float uShade; uniform float uOpacity;
  float edge(float d, float h, float s) { return smoothstep(-s, s, h - abs(d)); }
  vec3 shaded(vec3 c, vec3 w) {
    float k = edge(w.x - uCaster.x, uCaster.z, uSoft) * edge(w.z - uCaster.y, uCaster.w, uSoft);
    return mix(c, vec3(0.02, 0.055, 0.36), k * uShade);
  }`;

function canvas(w, h, scale, draw) {
  const c = document.createElement('canvas');
  c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.redraw = (fn) => { x.setTransform(scale, 0, 0, scale, 0, 0); x.clearRect(0, 0, w, h); fn(x); t.needsUpdate = true; };
  t.redraw(draw);
  return t;
}
const write = (x, text, u, v, size, bold, color = COLOR.navy, align = 'left') => {
  x.font = `${bold ? 700 : 400} ${size}px ${FONT}`; x.fillStyle = color; x.textAlign = align; x.textBaseline = 'top'; x.fillText(text, u, v);
};

async function loadPhotos(onLoad) {
  const c = document.createElement('canvas'); c.width = ATLAS.w; c.height = ATLAS.h;
  const x = c.getContext('2d'); const images = {}; let done = 0;
  await Promise.all(PHOTOS.map(async (id, i) => {
    const im = new Image(); im.src = src(id); await im.decode(); images[id] = im;
    x.drawImage(im, (i % CELL.cols) * CELL.w, Math.floor(i / CELL.cols) * CELL.h, CELL.w, CELL.h);
    onLoad?.(++done / PHOTOS.length);
  }));
  const atlas = new THREE.CanvasTexture(c);
  atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8;
  return { images, atlas };
}

/** The corner of one piece inside the shared picture, in texture coordinates. */
function corner(id, piece) {
  const i = PHOTOS.indexOf(id);
  return [((i % CELL.cols) + (piece % 4) / 4) * CELL.w / ATLAS.w, 1 - (Math.floor(i / CELL.cols) + (Math.floor(piece / 4) + 1) / 3) * CELL.h / ATLAS.h];
}
const PIECE_UV = [CELL.w / 4 / ATLAS.w, CELL.h / 3 / ATLAS.h];

export async function createScene(el, { reduced = false, onLoad } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas: el, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  await Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`400 40px ${FONT}`)]);
  const { images, atlas } = await loadPhotos(onLoad);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  const camera = new THREE.PerspectiveCamera(26, 1, 1, 400);
  const sun = new THREE.DirectionalLight('#ffffff', 2.1);
  sun.position.set(6, 26, -4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.radius = 7; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 60 });
  scene.add(sun, sun.target);

  const time = (s) => (reduced ? 0 : s);
  let ambient = !reduced;

  // ---- layers ----
  const layer = {};
  const uniforms = () => ({ uCaster: { value: new THREE.Vector4() }, uSoft: { value: 1 }, uShade: { value: 0 }, uOpacity: { value: 1 } });
  const edgeA = new THREE.Color('#b9c7f7'); const edgeB = new THREE.Color('#8ea3ea');
  function sheet(name, map) {
    const root = new THREE.Group(); scene.add(root);
    const u = { ...uniforms(), map: { value: map }, uA: { value: edgeA }, uB: { value: edgeB } };
    const mat = new THREE.ShaderMaterial({
      uniforms: u, transparent: true,
      vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv=uv; vN=normal; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uA; uniform vec3 uB; varying vec2 vUv; varying vec3 vN; varying vec3 vW; ${SHADE}
        void main(){ vec3 c = vN.y>.5 ? shaded(texture2D(map,vUv).rgb, vW) : (vN.z>.5 ? uA : uB); gl_FragColor=vec4(c,uOpacity);
        #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, H), mat);
    mesh.position.y = -0.06; mesh.castShadow = true; mesh.renderOrder = LAYERS.indexOf(name) * 10;
    root.add(mesh);
    layer[name] = { name, root, mesh, u: [u], materials: [], opacity: 1, on: true, lift: 0, drift: LAYERS.indexOf(name) * 1.3 };
    return layer[name];
  }

  // squares
  const squaresSheet = sheet('squares', canvas(1020, 1470, SHEET, (x) => { x.fillStyle = COLOR.paper; x.fillRect(0, 0, 1020, 1470); write(x, 'Squares on the drive', 16, 14, 32, true); }));
  const count = COLS * ROWS;
  const tileGeo = new THREE.BoxGeometry(0.86, 0.07, 0.86);
  const aUv = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
  const aLook = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); // colour, filled, frame, flash
  const aFrame = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  tileGeo.setAttribute('aUv', aUv); tileGeo.setAttribute('aLook', aLook); tileGeo.setAttribute('aFrame', aFrame);
  const tileU = { ...uniforms(), map: { value: atlas }, uPiece: { value: new THREE.Vector2(...PIECE_UV) }, uLow: { value: new THREE.Color('#1a2f8f') }, uMid: { value: new THREE.Color('#5b77de') }, uHigh: { value: new THREE.Color('#eef2ff') }, uPale: { value: new THREE.Color(COLOR.pale) }, uCobalt: { value: new THREE.Color(COLOR.cobalt) } };
  const tileMesh = new THREE.InstancedMesh(tileGeo, new THREE.ShaderMaterial({
    uniforms: tileU, transparent: true,
    vertexShader: `attribute vec2 aUv; attribute vec4 aLook; attribute vec3 aFrame; varying vec2 vQ; varying vec2 vCell; varying vec4 vLook; varying vec3 vFrame; varying vec3 vN; varying vec3 vW;
      void main(){ vQ=uv; vCell=aUv; vLook=aLook; vFrame=aFrame; vN=normal; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D map; uniform vec2 uPiece; uniform vec3 uLow,uMid,uHigh,uPale,uCobalt; varying vec2 vQ; varying vec2 vCell; varying vec4 vLook; varying vec3 vFrame; varying vec3 vN; varying vec3 vW; ${SHADE}
      void main(){
        vec2 q = clamp((vQ-vLook.z)/(1.-2.*vLook.z), .012, .988);
        vec3 photo = texture2D(map, vCell+q*uPiece).rgb;
        float l = smoothstep(.06, .94, pow(dot(photo, vec3(.2126,.7152,.0722)), .4545));
        vec3 duo = l<.5 ? mix(uLow,uMid,l*2.) : mix(uMid,uHigh,l*2.-1.);
        vec3 c = mix(uPale, mix(duo, photo, vLook.x), vLook.y);
        vec2 e = min(vQ, 1.-vQ); float d = min(e.x,e.y);
        float f = vLook.z>.001 ? 1.-smoothstep(vLook.z-fwidth(d), vLook.z+fwidth(d), d) : 0.;
        c = mix(c, vFrame, f);
        c = mix(c, vec3(1.), vLook.w);
        if (vN.y<.5) c = mix(c, uCobalt, .35);
        c = shaded(c, vW);
        gl_FragColor = vec4(c, uOpacity);
        #include <colorspace_fragment>
      }`,
  }), count);
  tileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tileMesh.frustumCulled = false; tileMesh.renderOrder = 11;
  squaresSheet.root.add(tileMesh);
  squaresSheet.u.push(tileU);
  const tiles = Array.from({ length: count }, (_, i) => ({ i, at: spot(i), y: 0.05, turn: 0, scale: 1, tone: 0, fill: 0, frame: 0, flash: 0, color: new THREE.Color(COLOR.yellow), data: null, key: '', hover: 0 }));
  const o3 = new THREE.Object3D();
  let tilesDirty = true;
  function paintTiles() {
    for (const t of tiles) {
      o3.position.set(t.at.x, t.y + t.hover * 0.32, t.at.z); o3.rotation.set(0, 0, t.turn); o3.scale.setScalar(t.scale * (1 + t.hover * 0.06)); o3.updateMatrix();
      tileMesh.setMatrixAt(t.i, o3.matrix);
      if (t.data) aUv.setXY(t.i, ...corner(t.data.id, t.data.piece));
      aLook.setXYZW(t.i, t.tone, t.fill, Math.max(t.frame, t.hover * 0.1), t.flash);
      const c = t.hover > 0.5 && !t.frame ? WHITE : t.color; aFrame.setXYZ(t.i, c.r, c.g, c.b);
    }
    tileMesh.instanceMatrix.needsUpdate = aUv.needsUpdate = aLook.needsUpdate = aFrame.needsUpdate = true;
    tilesDirty = false;
  }
  const WHITE = new THREE.Color('#ffffff');
  const dirty = () => { tilesDirty = true; };

  // table
  let tableRows = Array(TABLE_ROWS).fill(null);
  let lit = null; // the photo under the pointer, shown on its card, its row and its squares together
  const drawTable = (info) => (x) => {
    x.fillStyle = COLOR.paper; x.fillRect(0, 0, 1020, 1470);
    write(x, 'File table', 44, 34, 46, true);
    [['Name', 44], ['Size', 430], ['Kept in squares', 630]].forEach(([t, u]) => write(x, t, u, 118, 38, true));
    info.forEach((r, i) => {
      const y = rowAt(i);
      if (r?.mark) { x.fillStyle = COLOR[r.mark]; x.fillRect(0, y, 1020, 97); }
      if (r?.freed) {
        x.fillStyle = '#dfe6ff'; x.fillRect(6, y + 4, 1008, 89);
        x.strokeStyle = COLOR.cobalt; x.lineWidth = 5; x.setLineDash([18, 12]); x.strokeRect(8.5, y + 6.5, 1003, 84); x.setLineDash([]);
        write(x, 'Free for another file', 44, y + 26, 40, true, COLOR.cobalt); return;
      }
      if (r && !r.mark && r.id === lit) { x.fillStyle = COLOR.pale; x.fillRect(0, y, 1020, 97); }
      if (i && !r?.mark) { x.fillStyle = COLOR.line; x.fillRect(44, y, 932, 2); }
      if (!r) return;
      write(x, r.name, 44, y + 26, 40, !!r.mark);
      write(x, '4.8 MB', 430, y + 26, 40, !!r.mark);
      write(x, r.where, 630, y + 26, 40, !!r.mark);
    });
  };
  const tableTexture = canvas(1020, 1470, SHEET, drawTable(tableRows));
  const tableSheet = sheet('table', tableTexture);
  const sweep = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.97).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, toneMapped: false }));
  sweep.position.y = 0.03; sweep.renderOrder = 21; tableSheet.root.add(sweep);

  // folder
  const folderTexture = canvas(1020, 1470, SHEET, () => {});
  const folderSheet = sheet('folder', folderTexture);
  const BIN = 14;
  const drawFolder = (n) => (x) => {
    x.fillStyle = COLOR.paper; x.fillRect(0, 0, 1020, 1470);
    write(x, 'Holiday photos', 44, 34, 46, true);
    write(x, `${n} photos`, 976, 42, 34, false, COLOR.navy, 'right');
    const u = 44 + 2 * 318; const v = 124 + 4 * 262;
    x.fillStyle = '#dfe6ff'; x.fillRect(u - 10, v - 8, 316, 250);
    write(x, 'Trash can', u + 14, v + 178, 38, true);
    x.save(); x.translate(u + 8, v + 24); x.scale(5.6, 5.6); x.strokeStyle = COLOR.cobalt; x.lineWidth = 1.8; x.lineCap = x.lineJoin = 'round';
    x.stroke(new Path2D('M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6M10 11v6M14 11v6')); x.restore();
  };
  const cards = {};
  const cardGeo = new THREE.PlaneGeometry(3.24, 2.62).rotateX(-Math.PI / 2);
  function card(id) {
    if (cards[id]) return cards[id];
    const draw = (mark) => (x) => {
      if (mark) { x.fillStyle = COLOR[mark]; x.fillRect(0, 0, 324, 262); }
      x.drawImage(images[id], 0, 30, 640, 411, 14, 12, 296, 190);
      write(x, fileName(id), 14, 207, 37, !!mark && mark !== 'pale');
    };
    const texture = canvas(324, 262, 1.5, draw(null));
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.02, toneMapped: false });
    const mesh = new THREE.Mesh(cardGeo, mat); mesh.position.y = 0.05; mesh.renderOrder = 31; mesh.visible = false;
    folderSheet.root.add(mesh);
    folderSheet.materials.push(mat);
    cards[id] = { id, mesh, mat, texture, draw, mark: null, place: 'none' };
    return cards[id];
  }

  const paintCard = (c) => c.texture.redraw(c.draw(c.mark ?? (c.id === lit ? 'pale' : null)));

  // drives
  const disk = hardDisk(); const ssd = solidState();
  const driveRoot = new THREE.Group(); driveRoot.add(disk.root, ssd.root); scene.add(driveRoot);
  ssd.root.visible = false;
  layer.drive = { name: 'drive', root: driveRoot, u: [], materials: [...disk.materials, ...ssd.materials], opacity: 1, on: true, lift: 0, drift: 0 };
  layer.drive.materials.forEach((m) => { m.transparent = true; });
  // the followed photo, as it lies on the platter
  const sectors = new THREE.Group(); sectors.position.y = 1.425; disk.platter.add(sectors);
  const sectorSpots = [[2, 0], [2, 1], [2, 2], [1, 1], [1, 2], [2, 3], [1, 8], [2, 8], [2, 9], [1, 9], [0, 9], [2, 10]];
  const sectorMat = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, toneMapped: false });
  layer.drive.materials.push(sectorMat);
  const sectorMeshes = sectorSpots.map(([ring, k]) => {
    const r0 = 1.62 + ring * 0.95; const r1 = r0 + 0.88; const a0 = (k / 20) * Math.PI * 2; const a1 = a0 + (Math.PI * 2) / 20 - 0.025;
    const pos = []; const uv = []; const idx = []; const n = 8;
    for (let i = 0; i <= n; i++) for (const r of [r0, r1]) { const a = a0 + ((a1 - a0) * i) / n; pos.push(Math.cos(a) * r, 0, Math.sin(a) * r); uv.push(i / n, r === r1 ? 1 : 0); }
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 2, i * 2 + 3, i * 2 + 1);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.userData.base = [...uv]; sectorMat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, sectorMat); sectors.add(m); return m;
  });
  const mapUv = (g, data) => {
    const [u, v] = corner(data.id, data.piece); const a = g.attributes.uv; const b = g.userData.base;
    for (let i = 0; i < a.count; i++) a.setXY(i, u + b[i * 2] * PIECE_UV[0], v + b[i * 2 + 1] * PIECE_UV[1]);
    a.needsUpdate = true;
  };
  const spin = { speed: 0.35 };
  function work(seconds = 1.6) {
    if (reduced) return;
    gsap.killTweensOf(spin); gsap.killTweensOf(disk.arm.rotation);
    gsap.timeline().to(spin, { speed: 9, duration: 0.5, ease: 'power2.in' }).to(spin, { speed: 0.35, duration: 2.2, ease: 'power2.out' }, `+=${seconds}`);
    const tl = gsap.timeline();
    const stops = Math.max(3, Math.round(seconds / 0.2));
    for (let i = 0; i < stops; i++) tl.to(disk.arm.rotation, { y: disk.angleFor(1.7 + Math.random() * 2.5), duration: 0.13, ease: 'power3.inOut' }, i * 0.2);
    tl.to(disk.arm.rotation, { y: disk.angleFor(3.4), duration: 0.8, ease: 'power3.inOut' });
    ssd.chips.forEach((m) => gsap.fromTo(m, { emissiveIntensity: 0 }, { emissiveIntensity: 0.5, duration: 0.12, repeat: 7 + Math.floor(Math.random() * 6), yoyo: true, delay: Math.random() * 0.4, onComplete: () => { m.emissiveIntensity = 0; } }));
  }

  // ---- recovered photo ----
  const board = new THREE.Group(); board.visible = false; scene.add(board);
  const backing = new THREE.Mesh(new THREE.PlaneGeometry(12.32, 9.32), new THREE.MeshBasicMaterial({ color: COLOR.yellow, toneMapped: false, transparent: true }));
  backing.position.z = -0.03; board.add(backing);
  const boardPieces = Array.from({ length: PIECES }, (_, i) => {
    const g = new THREE.PlaneGeometry(2.96, 2.96); g.userData.base = [...g.attributes.uv.array];
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false }));
    m.userData.home = new THREE.Vector3((i % 4) * 3 - 4.5, 3 - Math.floor(i / 4) * 3, 0);
    board.add(m); return m;
  });
  const plain = new THREE.MeshBasicMaterial({ color: COLOR.pale, toneMapped: false });
  // Squares that were lost are faded and named, so only the ones that survived look recovered.
  const lostPiece = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false, transparent: true, opacity: 0.28 });
  const notes = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), new THREE.MeshBasicMaterial({ map: canvas(1200, 900, 1.5, () => {}), toneMapped: false, transparent: true }));
  notes.position.z = 0.03; notes.renderOrder = 2; board.add(notes);
  function drawNotes(x, pieces, id) {
    x.strokeStyle = COLOR.yellow; x.lineWidth = 12;
    pieces.forEach((d, i) => { if (d?.id === id) x.strokeRect((i % 4) * 300 + 8, Math.floor(i / 4) * 300 + 8, 284, 284); });
    lostBlocks(pieces, id).forEach((b) => {
      const lines = b.id ? ['Overwritten by', fileName(b.id)] : ['Cleared by', 'the drive'];
      x.font = `700 50px ${FONT}`; const size = Math.min(50, (50 * (b.wide * 300 - 48)) / Math.max(...lines.map((t) => x.measureText(t).width)));
      lines.forEach((t, n) => write(x, t, (b.at % 4) * 300 + 24, Math.floor(b.at / 4) * 300 + 24 + n * size * 1.2, size, true));
    });
  }
  const flatTurn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
  const facing = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
  const boardAt = new THREE.Vector3(1.5, 6, 1);

  function showBoard(pieces, squares, id) {
    const whole = pieces.every((d) => d?.id === id);
    notes.visible = !whole; if (!whole) notes.material.map.redraw((x) => drawNotes(x, pieces, id));
    gsap.fromTo(notes.material, { opacity: 0 }, { opacity: 1, duration: time(0.4), delay: time(1.8) });
    board.position.copy(boardAt); board.quaternion.copy(facing); board.visible = true; board.updateMatrixWorld(true);
    backing.material.color.set(whole ? COLOR.yellow : '#ffffff');
    gsap.fromTo(backing.material, { opacity: 0 }, { opacity: 1, duration: time(0.5), delay: time(1.5) });
    const inverse = facing.clone().invert();
    layer.squares.root.updateMatrixWorld(true);
    boardPieces.forEach((m, i) => {
      const data = pieces[i];
      m.material = !data ? plain : data.id === id ? sharedPiece : lostPiece; m.renderOrder = 1;
      if (data) mapUv(m.geometry, data);
      const start = board.worldToLocal(layer.squares.root.localToWorld(spot(squares[i]).setY(0.2)));
      const from = inverse.clone().multiply(layer.squares.root.quaternion).multiply(flatTurn); const p = { t: 0 }; const home = m.userData.home;
      const apply = () => {
        m.position.lerpVectors(start, home, p.t); m.position.z += Math.sin(p.t * Math.PI) * 2.4;
        m.quaternion.slerpQuaternions(from, IDENTITY, p.t); m.scale.setScalar(THREE.MathUtils.lerp(0.29, 1, p.t));
      };
      apply(); gsap.killTweensOf(m); m.userData.tween?.kill();
      m.userData.tween = gsap.to(p, { t: 1, duration: time(1.15), delay: time(0.15 + i * 0.06), ease: 'power3.inOut', onUpdate: apply, onComplete: apply });
      if (reduced) { p.t = 1; apply(); }
    });
  }
  const sharedPiece = new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false });
  const IDENTITY = new THREE.Quaternion();
  function hideBoard() { board.visible = false; }

  // ---- threads ----
  const cordOf = (color) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color).multiplyScalar(0.6), roughness: 0.6, metalness: 0, emissive: color, emissiveIntensity: 0.62, envMap: scene.environment, envMapIntensity: 0.2, toneMapped: false });
  const cord = { yellow: cordOf(COLOR.yellow), orange: cordOf(COLOR.orange) };
  let ropes = [];
  const world = (name, local) => layer[name].root.localToWorld(local.clone());
  const local = new THREE.Vector3(); const undo = new THREE.Quaternion();
  /** Keep a point of a thread on the front of the sheet it touches, and say whether it touched one. */
  const paperFloor = (v) => {
    let touched = false;
    for (const n of current.layout === 'stack' ? ['squares'] : ['squares', 'table', 'folder']) {
      const { root, opacity } = layer[n]; if (opacity <= 0.5) continue;
      local.copy(v).sub(root.position).applyQuaternion(undo.copy(root.quaternion).conjugate());
      if (Math.abs(local.x) > W / 2 || Math.abs(local.z) > H / 2 || local.y >= 0.16 || local.y < -1.04) continue;
      local.y = 0.16; v.copy(local.applyQuaternion(root.quaternion).add(root.position)); touched = true;
    }
    return touched;
  };
  let tied = null;
  /** Tie a file to its folder card, its table row and its squares. */
  function tie(id, squares, color, from) {
    const key = [id, color, ...squares].join(); if (tied?.key === key) return;
    clearRopes();
    let kept = 0; // the row stays held after the file's name has left it
    const row = (u) => {
      const found = tableRows.findIndex((r) => r?.id === id);
      if (found >= 0) kept = found;
      return world('table', flat(u, rowAt(kept) + 48, 0.08));
    };
    const heads = squares.filter((s, i) => i === 0 || (s !== squares[i - 1] + 1 && s !== squares[i - 1] + COLS - 1)).slice(0, 3);
    const make = (a, b, needs, opt = {}) => { const r = new Rope({ a, b, material: cord[color], floor: paperFloor, ...opt }); r.needs = needs; r.start = Math.random(); scene.add(r.mesh); ropes.push(r); };
    if (from) make(() => { const m = cards[id].mesh; return world('folder', m.position.clone().add(new THREE.Vector3((view.side * 3 - 1.5) * m.scale.x, 0.06, 0.5 * m.scale.x))); }, () => row(8), ['folder', 'table'], { slack: 1.02 });
    heads.forEach((s) => make(() => row(8 + view.side * 1004), () => world('squares', spot(s).setY(0.16)), ['table', 'squares']));
    tied = { id, color, key };
  }
  function cutRopes() {
    if (!tied) return;
    const old = ropes; ropes = [];
    old.forEach((r) => {
      if (r.needs[0] === 'folder') { r.dispose(); return; }
      const halves = r.halves(cord[tied.color]);
      halves.forEach((h, i) => { h.needs = [r.needs[i]]; scene.add(h.mesh); ropes.push(h); if (reduced) h.settle(240); });
      r.dispose();
    });
    tied = null;
  }
  function clearRopes() { ropes.forEach((r) => r.dispose()); ropes = []; tied = null; }

  // ---- state to picture ----
  const marked = (marks, id) => marks[id] ?? null;
  function sync(drive, { marks = {}, tracked, animate = true } = {}) {
    const s = drive.state; const t = (x) => (animate ? time(x) : 0);
    // squares
    let order = 0; let changed = 0;
    tiles.forEach((tile, i) => {
      const sq = s.squares[i]; const mark = sq.data ? marked(marks, sq.data.id) : null;
      const key = sq.data ? `${sq.data.id}/${sq.data.piece}` : '';
      const look = { tone: mark ? 1 : 0, fill: sq.data ? 1 : 0, frame: mark ? 0.075 : 0 };
      const set = () => { tile.data = sq.data; if (mark) tile.color.set(COLOR[mark]); Object.assign(tile, look); dirty(); };
      if (key !== tile.key) {
        tile.key = key; changed++;
        tile.tween?.kill();
        if (!t(1)) { tile.turn = 0; tile.y = 0.05; tile.scale = 1; tile.flash = 0; set(); return; }
        const wait = 0.35 + order++ * 0.055;
        tile.tween = sq.data
          ? gsap.timeline({ delay: wait, onUpdate: dirty })
            .to(tile, { turn: Math.PI / 2, y: 0.9, duration: 0.2, ease: 'power2.in' })
            .add(() => { set(); tile.turn = -Math.PI / 2; })
            .to(tile, { turn: 0, y: 0.05, duration: 0.34, ease: 'back.out(1.5)' })
          : gsap.timeline({ delay: wait, onUpdate: dirty }).to(tile, { flash: 1, duration: 0.25 }).add(set).to(tile, { flash: 0, duration: 0.5 });
      } else if (tile.tone !== look.tone || tile.frame !== look.frame || (mark && !tile.color.equals(new THREE.Color(COLOR[mark])))) {
        if (tile.tween?.isActive()) { tile.tween.eventCallback('onComplete', () => { set(); }); return; }
        if (mark) tile.color.set(COLOR[mark]);
        gsap.to(tile, { ...look, duration: t(0.5), onUpdate: dirty, overwrite: 'auto' }); dirty();
      }
    });
    // table
    const rows = s.table.map((r) => {
      if (!r) return null; if (r.freed) return { freed: true };
      const f = s.files[r]; const first = Math.min(...f.squares) + 1;
      return { id: r, name: fileName(r), where: `${first} and 11 more`, mark: marked(marks, r) };
    });
    const moved = rows.findIndex((r, i) => (r?.id ?? r?.freed) !== (tableRows[i]?.id ?? tableRows[i]?.freed));
    tableRows = rows;
    tableTexture.redraw(drawTable(rows));
    if (moved >= 0 && t(1)) { sweep.position.z = rowAt(moved) / 100 + 0.485 - H / 2; gsap.fromTo(sweep.material, { opacity: 1 }, { opacity: 0, duration: 0.9, ease: 'power2.out' }); }
    // folder
    const saved = s.order;
    folderTexture.redraw(drawFolder(saved.length));
    PHOTOS.forEach((id) => {
      const place = saved.includes(id) ? `slot${saved.indexOf(id)}` : 'none';
      if (place === 'none' && !cards[id]) return;
      const c = card(id); const mark = marked(marks, id);
      if (c.mark !== mark) { c.mark = mark; paintCard(c); }
      if (c.place === place) return;
      const was = c.place; c.place = place; const { position, scale, rotation } = c.mesh; gsap.killTweensOf([position, scale, rotation]);
      if (place === 'none' && s.files[id] && t(1)) { // a deleted photo goes into the trash can
        const can = slotAt(BIN); const gone = () => { if (c.place === 'none') c.mesh.visible = false; };
        gsap.to(position, { x: can.x, z: can.z, duration: 0.7, ease: 'power3.inOut' });
        gsap.timeline().to(position, { y: 2.2, duration: 0.35, ease: 'power2.out' }).to(position, { y: 0.1, duration: 0.45, ease: 'power2.in' });
        gsap.to(scale, { x: 0.01, y: 0.01, z: 0.01, duration: 0.8, ease: 'power2.in', onComplete: gone }); return;
      }
      if (place === 'none') {
        gsap.to(rotation, { y: 0.9, duration: t(0.45) });
        gsap.to(scale, { x: 0.01, y: 0.01, z: 0.01, duration: t(0.45), ease: 'power2.in', onComplete: () => { if (c.place === 'none') c.mesh.visible = false; } }); return;
      }
      const to = slotAt(saved.indexOf(id));
      if (was === 'none') { position.set(to.x, 0.05, to.z); scale.setScalar(0.01); rotation.y = 0; }
      c.mesh.visible = true;
      gsap.to(position, { x: to.x, z: to.z, duration: t(0.6), ease: 'power3.inOut' }); gsap.to(position, { y: 0.05, duration: t(0.3) });
      gsap.to(scale, { x: 1, y: 1, z: 1, duration: t(0.8), ease: 'power3.inOut' }); gsap.to(rotation, { y: 0, duration: t(0.4) });
    });
    // platter
    const old = tracked ? drive.read(tracked) : [];
    sectorMeshes.forEach((m, i) => { m.visible = !!old[i]; if (old[i]) mapUv(m.geometry, old[i]); });
    if (changed && animate) work(0.4 + order * 0.055);
  }

  function setType(type, animate = true) {
    const [show, hide] = type === 'ssd' ? [ssd.root, disk.root] : [disk.root, ssd.root];
    if (show.visible) { hide.visible = false; return; }
    if (!animate || reduced) { show.visible = true; hide.visible = false; show.position.set(0, 0, 0); return; }
    gsap.to(hide.position, { x: -14, z: 8, duration: 0.55, ease: 'power3.in', onComplete: () => { hide.visible = false; hide.position.set(0, 0, 0); } });
    show.visible = true; gsap.fromTo(show.position, { x: 14, z: -8 }, { x: 0, z: 0, duration: 0.8, delay: 0.4, ease: 'power3.out' });
  }

  // ---- views and camera ----
  // side: 0 ties threads to the left edge of a sheet, 1 to the right edge, where the next sheet stands.
  const view = { gap: 0.1, x: 0, y: 0, z: 0, dist: 60, ox: 0, oy: 0, side: 0 };
  const look = { az: 0, el: 0, paz: 0, pel: 0, daz: 0, del: 0 };
  let current = { layers: LAYERS, layout: 'stack', gap: 1, rect: null, board: false };
  const basis = { r: new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), DIR).normalize(), d: DIR.clone() };
  basis.u = new THREE.Vector3().crossVectors(basis.d, basis.r);
  /** A sheet standing up to face the viewer: right, up and towards them, then turned like a door and tipped back. */
  const stand = (r, u, d, turn = 0, tip = 0) => ({
    p: basis.r.clone().multiplyScalar(r).addScaledVector(basis.u, u).addScaledVector(basis.d, d),
    q: facing.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + tip, turn, 0, 'YXZ'))),
  });
  const page = (at) => stand(at * 10.7, 0, 0, at * -0.1);
  // All three sheets side by side, in the order the computer follows them. The drive waits below.
  const LAYOUT = { row: { folder: page(-1), table: page(0), squares: page(1) } };
  const LOW = stand(0, -14, -8);
  const poseOf = (name, layout, gap) => (layout === 'stack' ? { p: STEP.clone().multiplyScalar((LAYERS.indexOf(name) - 1.5) * gap), q: IDENTITY } : LAYOUT[layout][name] ?? LOW);
  const turn = { t: 1 }; const swing = gsap.parseEase('power3.inOut');

  function fit({ layers, layout, gap, rect, board: withBoard }) {
    const pts = [];
    if (withBoard) for (const x of [-6.2, 6.2]) for (const y of [-4.7, 4.7]) pts.push(new THREE.Vector3(x, y, 0).applyQuaternion(facing).add(boardAt));
    else layers.forEach((n) => { const { p, q } = poseOf(n, layout, gap); for (const x of [-W / 2, W / 2]) for (const z of [-H / 2, H / 2]) for (const y of n === 'drive' ? [-1.9, 0] : [0]) pts.push(new THREE.Vector3(x, y, z).applyQuaternion(q).add(p)); });
    const c = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(pts.length);
    const f = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(13)); let dist = 60; let mx; let my;
    for (let i = 0; i < 8; i++) {
      let [x0, x1, y0, y1] = [1e9, -1e9, 1e9, -1e9];
      for (const p of pts) { const v = p.clone().sub(c); const z = dist - v.dot(basis.d); const x = (v.dot(basis.r) * f) / z; const y = (-v.dot(basis.u) * f) / z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      dist /= Math.min(rect.width / (x1 - x0), rect.height / (y1 - y0)); mx = (x0 + x1) / 2; my = (y0 + y1) / 2;
    }
    return { x: c.x, y: c.y, z: c.z, dist, ox: rect.left + rect.width / 2 - innerWidth / 2 - mx, oy: rect.top + rect.height / 2 - innerHeight / 2 - my };
  }

  /** Move to a view: which layers show, how they are arranged, and the box on the page they should fill. */
  function show(next, seconds = 1.3) {
    const before = current.layout;
    current = { ...current, ...next };
    if (current.layout !== before) {
      LAYERS.forEach((n) => { const l = layer[n]; l.from = { p: l.pose.p.clone(), q: l.pose.q.clone() }; });
      gsap.killTweensOf(turn); turn.t = time(seconds) ? 0 : 1;
      if (!turn.t) gsap.to(turn, { t: 1, duration: seconds, ease: 'none' });
    }
    if (current.board || current.layout === 'row') look.paz = look.pel = 0;
    if (!current.rect?.width) return;
    const d = time(seconds);
    gsap.to(view, { ...fit(current), gap: current.gap, side: current.layout === 'stack' ? 0 : 1, duration: d, ease: 'power3.inOut', overwrite: true });
    LAYERS.forEach((n) => {
      const l = layer[n]; const on = !current.board && current.layers.includes(n); l.on = on;
      const first = LAYERS.indexOf(current.layers[0]);
      gsap.to(l, { opacity: on ? 1 : 0, lift: on || current.layout !== 'stack' ? 0 : LAYERS.indexOf(n) > first ? 5 : -4, duration: d * (on ? 0.8 : 0.6), ease: 'power2.inOut', overwrite: true });
    });
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
  }

  // ---- pointer ----
  const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2();
  const near = (p, c, size) => Math.abs(p.x - c.x) < 1.6 * size && Math.abs(p.z - c.z) < 1.3 * size;
  /** What lies under a point of the page: the front layer, and the square, photo or trash can at that spot. */
  function under(x, y) {
    mouse.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2); ray.setFromCamera(mouse, camera);
    if (board.visible) return ray.intersectObject(backing).length ? { name: 'board', square: null } : null;
    const hits = LAYERS.filter((n) => layer[n].on).flatMap((n) => { const h = ray.intersectObject(layer[n].mesh ?? layer[n].root)[0]; return h ? [{ name: n, ...h }] : []; });
    const top = hits.sort((a, b) => a.distance - b.distance)[0]; if (!top) return null;
    const p = layer[top.name].root.worldToLocal(top.point.clone());
    if (top.name === 'folder') {
      const card = Object.values(cards).filter((c) => c.place !== 'none' && near(p, c.mesh.position, c.mesh.scale.x)).sort((a, b) => b.mesh.position.y - a.mesh.position.y)[0];
      return { name: 'folder', square: null, photo: card?.id, bin: near(p, slotAt(BIN), 1) };
    }
    if (top.name === 'table') return { name: 'table', square: null, photo: tableRows[Math.floor(((p.z + H / 2) * 100 - rowAt(0)) / 97)]?.id };
    if (top.name !== 'squares') return { name: top.name, square: null };
    const c = Math.floor(((p.x + W / 2) * 100 - 14) / 90); const r = Math.floor(((p.z + H / 2) * 100 - 59) / 90);
    return { name: 'squares', square: c >= 0 && c < COLS && r >= 0 && r < ROWS ? r * COLS + c : null };
  }
  let hovered = [];
  /** Light a photo on every layer: its card, its row, and the squares in `list`. */
  function hover(id, list) {
    if (id !== lit) {
      const old = lit; lit = id; [old, id].forEach((x) => { if (cards[x] && !cards[x].mark) paintCard(cards[x]); });
      if (layer.table.on) tableTexture.redraw(drawTable(tableRows));
    }
    if (list.join() === hovered.join()) return;
    hovered.filter((i) => !list.includes(i)).forEach((i) => gsap.to(tiles[i], { hover: 0, duration: time(0.25), onUpdate: dirty }));
    list.filter((i) => !hovered.includes(i)).forEach((i) => gsap.to(tiles[i], { hover: 1, duration: time(0.18), ease: 'power2.out', onUpdate: dirty }));
    hovered = list; dirty();
  }
  let planned = new Set();
  /** Show which squares a photo would take while it is being dragged. */
  /** A photo that was dragged to the trash can disappears there, not from its old place. */
  function drop(id) { const { mesh } = cards[id]; mesh.position.copy(slotAt(BIN)).setY(0.6); mesh.scale.setScalar(0.6); }
  function preview(spots) {
    const next = new Set(spots ?? []);
    tiles.forEach((t) => {
      if (planned.has(t.i) === next.has(t.i)) return;
      gsap.to(t, { y: next.has(t.i) ? 0.45 : 0.05, flash: next.has(t.i) ? 0.2 : 0, duration: time(0.2), onUpdate: dirty });
      if (next.has(t.i)) { t.kept ??= { frame: t.frame, color: t.color.clone() }; t.frame = 0.09; t.color.set(COLOR.orange); } else if (t.kept) { t.frame = t.kept.frame; t.color.copy(t.kept.color); t.kept = null; }
    });
    planned = next; dirty();
  }

  // ---- frame ----
  let last = performance.now(); let clock = 0; let carry = 0; let running = false;
  const eye = new THREE.Vector3(); const sph = new THREE.Spherical().setFromVector3(DIR); const s2 = new THREE.Spherical();
  function frame(now) {
    const dt = clamp((now - last) / 1000, 0, 0.05); last = now; // the first frame can be stamped before `last`
    if (ambient) clock += dt;
    look.az += (look.paz + look.daz - look.az) * Math.min(1, dt * 7); look.el += (look.pel + look.del - look.el) * Math.min(1, dt * 7);
    LAYERS.forEach((n, i) => {
      const l = layer[n]; const to = poseOf(n, current.layout, view.gap); const t = swing(clamp(turn.t * 1.3 - i * 0.1, 0, 1)); const { p, q } = l.pose;
      p.lerpVectors(l.from.p, to.p, t); q.slerpQuaternions(l.from.q, to.q, t); l.root.quaternion.copy(q);
      l.root.position.set(p.x, p.y + l.lift + (n === 'drive' ? 0 : Math.sin(clock * 0.9 + l.drift) * 0.07), p.z);
      l.root.visible = l.opacity > 0.01;
      l.u.forEach((u) => { u.uOpacity.value = l.opacity; }); l.materials.forEach((m) => { m.opacity = l.opacity; });
    });
    [['squares', 'table'], ['table', 'folder']].forEach(([low, high]) => {
      const a = layer[low]; const b = layer[high].opacity > 0.05 ? layer[high] : layer.folder; const h = Math.max(0, b.root.position.y - a.root.position.y);
      const level = Math.max(0, UP.set(0, 1, 0).applyQuaternion(a.root.quaternion).y) ** 8; // only a flat sheet has another one above it
      a.u.forEach((u) => { u.uCaster.value.set(b.root.position.x - h * 0.1, b.root.position.z + h * 0.18, W / 2, H / 2); u.uSoft.value = 0.35 + h * 0.62; u.uShade.value = 0.5 * b.opacity * clamp(1.15 - h * 0.09, 0, 1) * level; });
    });
    sun.target.position.copy(layer.drive.root.position); sun.position.copy(sun.target.position).add(SUN);
    layer.squares.mesh.castShadow = layer.squares.opacity > 0.5;
    if (ambient || spin.speed > 0.4) disk.platter.rotation.y -= spin.speed * dt;
    if (tilesDirty) paintTiles();
    scene.updateMatrixWorld();
    carry = Math.min(carry + dt, 0.05);
    while (carry >= 1 / 90) { ropes.forEach((r) => r.step(1 / 90)); carry -= 1 / 90; }
    ropes.forEach((r) => {
      r.mesh.visible = r.needs.every((n) => layer[n].opacity > 0.6); r.draw();
      if (r.a && r.b) r.signal(ambient ? (clock * 0.42 + r.start) % 1.5 : 0);
    });
    s2.set(1, clamp(sph.phi - look.el, 0.25, 1.4), sph.theta + look.az); eye.setFromSpherical(s2);
    camera.position.set(view.x, view.y, view.z).addScaledVector(eye, view.dist); camera.lookAt(view.x, view.y, view.z);
    camera.near = Math.max(1, view.dist - 40); camera.far = view.dist + 60;
    camera.setViewOffset(innerWidth, innerHeight, -view.ox, -view.oy, innerWidth, innerHeight);
    renderer.render(scene, camera);
  }
  const SUN = new THREE.Vector3(5, 24, -5); const UP = new THREE.Vector3();
  LAYERS.forEach((n) => { layer[n].from = poseOf(n, 'stack', view.gap); layer[n].pose = { p: layer[n].from.p.clone(), q: IDENTITY.clone() }; });

  resize();
  const api = {
    sync, show, resize, tie, cutRopes, clearRopes, showBoard, hideBoard, setType, under, hover, preview, drop, work,
    images,
    get tied() { return tied; },
    setGap(g) { current.gap = g; gsap.killTweensOf(view); view.gap = g; Object.assign(view, fit(current)); },
    pointer(nx, ny) { if (reduced || !ambient || current.board || current.layout === 'row') { look.paz = look.pel = 0; return; } look.paz = -nx * 0.07; look.pel = ny * 0.035; },
    turn(dx, dy) { look.daz = clamp(look.daz - dx * 0.004, -0.75, 0.75); look.del = clamp(look.del + dy * 0.003, -0.3, 0.5); },
    release() { gsap.to(look, { daz: 0, del: 0, duration: time(1.4), ease: 'elastic.out(1, 0.7)', overwrite: true }); },
    setAmbient(on) { ambient = on && !reduced; if (!ambient) look.paz = look.pel = 0; },
    run(on) { if (on === running) return; running = on; last = performance.now(); renderer.setAnimationLoop(on ? frame : null); },
  };
  return api;
}
