// Procedural slate re-roof, built in Three.js and driven by a single 0–1
// progress value. Nothing here is pre-rendered: every slate is an instance
// with its own resting transform, and setProgress() decides how far each one
// has travelled towards it. The camera never moves, so the geometry stays
// consistent from the first frame to the last and the sequence is reversible.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/* ---------- Roof dimensions (metres) ---------- */
const PITCH = THREE.MathUtils.degToRad(40);
const LEN = 9.2; // gable to gable
const HALF = 3.3; // wall face to ridge line, horizontal
const OVER = 0.3; // eaves overhang
const VERGE = 0.12; // verge overhang at the gables
const EAVE_H = 5.4;
const RUN = HALF + OVER;
const SLOPE = RUN / Math.cos(PITCH); // eave edge to ridge, along the slope
const RISE = RUN * Math.tan(PITCH);
const RIDGE_Y = EAVE_H + RISE;
const ROOF_W = LEN + VERGE * 2;

/* Slate: 500 x 250 mm, 75 mm head lap → 212.5 mm gauge */
const SLATE_L = 0.5;
const SLATE_W = 0.25;
const SLATE_T = 0.012;
const GAUGE = (SLATE_L - 0.075) / 2;
const BATTEN_T = 0.025;
const BATTEN_H = 0.05;

/* Chimney sits on the right-hand gable, straddling the ridge */
const CHIM = { x: LEN / 2 - 0.42, w: 0.95, d: 0.72, top: RIDGE_Y + 1.05 };

/* ---------- Timeline (fractions of the scroll section) ---------- */
import { PHASES } from "./roof-phases";
export { PHASES };

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const span = (p: number, [a, b]: readonly [number, number]) => clamp01((p - a) / (b - a));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* Seeded random so the "hand-laid" variation is identical on every load */
function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

/* ---------- Procedural textures ---------- */
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, srgb = true) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function slateTextures() {
  const r = rng(7);
  const W = 128;
  const H = 256;
  // Colour: riven grain running the length of the slate, a lighter dressed
  // edge, and a soft contact shadow where the tail of the course above lands.
  const map = canvasTex(W, H, (c) => {
    c.fillStyle = "#d9dde2";
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) {
      const x = r() * W;
      const len = 20 + r() * 140;
      const y = r() * H;
      c.strokeStyle = r() > 0.5 ? `rgba(40,48,58,${0.01 + r() * 0.022})` : `rgba(255,255,255,${0.01 + r() * 0.02})`;
      c.lineWidth = 0.6 + r() * 2.2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + (r() - 0.5) * 4, y + len);
      c.stroke();
    }
    const img = c.getImageData(0, 0, W, H);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (r() - 0.5) * 14;
      img.data[i] += n;
      img.data[i + 1] += n;
      img.data[i + 2] += n;
    }
    c.putImageData(img, 0, 0);
    // dressed edges (sides and tail)
    c.fillStyle = "rgba(255,255,255,0.16)";
    c.fillRect(0, 0, 2, H);
    c.fillRect(W - 2, 0, 2, H);
    c.fillRect(0, H - 2, W, 2);
    // contact shadow under the tail of the course above (v ≈ gauge / length)
    const vTail = GAUGE / SLATE_L; // 0.425 from the tail
    const yTail = H * (1 - vTail);
    const g = c.createLinearGradient(0, yTail - 2, 0, yTail + 30);
    g.addColorStop(0, "rgba(6,9,14,0.85)");
    g.addColorStop(0.18, "rgba(6,9,14,0.5)");
    g.addColorStop(0.5, "rgba(6,9,14,0.16)");
    g.addColorStop(1, "rgba(6,9,14,0)");
    c.fillStyle = g;
    c.fillRect(0, yTail - 2, W, 32);
    // the exposed face catches a little more light towards its tail
    const t2 = c.createLinearGradient(0, yTail, 0, H);
    t2.addColorStop(0, "rgba(255,255,255,0)");
    t2.addColorStop(1, "rgba(255,255,255,0.07)");
    c.fillStyle = t2;
    c.fillRect(0, yTail, W, H - yTail);
  });
  const bump = canvasTex(
    W,
    H,
    (c) => {
      c.fillStyle = "#808080";
      c.fillRect(0, 0, W, H);
      for (let i = 0; i < 160; i++) {
        const x = r() * W;
        c.strokeStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${0.05 + r() * 0.12})`;
        c.lineWidth = 1 + r() * 4;
        c.beginPath();
        c.moveTo(x, r() * H);
        c.lineTo(x + (r() - 0.5) * 6, r() * H);
        c.stroke();
      }
    },
    false,
  );
  return { map, bump };
}

function underlayTexture() {
  return canvasTex(512, 128, (c) => {
    c.fillStyle = "#6c787f";
    c.fillRect(0, 0, 512, 128);
    // printed lap guide and faint weave
    c.strokeStyle = "rgba(60,80,96,0.35)";
    c.setLineDash([10, 8]);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(0, 18);
    c.lineTo(512, 18);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = "rgba(255,255,255,0.18)";
    for (let y = 0; y < 128; y += 3) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(512, y);
      c.stroke();
    }
    c.fillStyle = "rgba(60,80,96,0.22)";
    for (let x = 30; x < 512; x += 120) c.fillRect(x, 60, 50, 6);
  });
}

function stoneTexture(base: string) {
  const r = rng(31);
  const t = canvasTex(256, 256, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    // coursed sandstone: rows of blocks with slightly varied tone
    let y = 0;
    while (y < 256) {
      const h = 18 + Math.floor(r() * 10);
      let x = -Math.floor(r() * 30);
      while (x < 256) {
        const w = 30 + Math.floor(r() * 40);
        const v = Math.floor((r() - 0.5) * 26);
        c.fillStyle = `rgba(${v > 0 ? "255,245,225" : "60,45,30"},${Math.abs(v) / 120})`;
        c.fillRect(x + 1, y + 1, w - 2, h - 2);
        x += w;
        c.fillStyle = "rgba(70,60,45,0.25)";
        c.fillRect(x - 1, y, 2, h);
      }
      y += h;
      c.fillStyle = "rgba(70,60,45,0.3)";
      c.fillRect(0, y - 1, 256, 2);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* ---------- Scene ---------- */
export interface RoofScene {
  setProgress(p: number): number;
  totalSlates: number;
  resize(): void;
  render(): void;
  dispose(): void;
  canvas: HTMLCanvasElement;
}

interface Piece {
  base: THREE.Matrix4;
  pos: THREE.Vector3;
  quat: THREE.Quaternion;
  scale: THREE.Vector3;
  start: number; // 0..1 within its phase
}

export function createRoofScene(canvas: HTMLCanvasElement, opts: { mobile: boolean }): RoofScene {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.mobile ? 1.6 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const BG = new THREE.Color("#23272c");
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 34, 62);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.32;

  /* Lights: low winter sun from the upper left, cool sky fill */
  const hemi = new THREE.HemisphereLight("#c9d3df", "#5d5346", 0.55);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight("#ffe6c7", 2.7);
  const sunTarget = new THREE.Object3D();
  sunTarget.position.set(0, EAVE_H, 0);
  scene.add(sunTarget);
  sun.target = sunTarget;
  sun.castShadow = true;
  const sm = opts.mobile ? 2048 : 4096;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -9;
  sc.right = 9;
  sc.top = 9;
  sc.bottom = -9;
  sc.near = 1;
  sc.far = 50;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 2;
  scene.add(sun);
  const setSun = (a: number) => {
    // a: 0 = resting angle; breathe phase swings it a few degrees
    const az = THREE.MathUtils.degToRad(-162 + a * 22);
    const el = THREE.MathUtils.degToRad(34 - a * 6);
    const d = 22;
    sun.position.set(
      sunTarget.position.x + Math.cos(az) * Math.cos(el) * d,
      sunTarget.position.y + Math.sin(el) * d,
      sunTarget.position.z - Math.sin(az) * Math.cos(el) * d,
    );
  };
  setSun(0);

  /* ---------- Ground plot ---------- */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(140, 140),
    new THREE.MeshStandardMaterial({ color: "#2a2e33", roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const plot = new THREE.Mesh(
    new THREE.BoxGeometry(19, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: "#4d4a45", roughness: 0.95 }),
  );
  plot.position.set(0, 0.06, 0.6);
  plot.receiveShadow = true;
  scene.add(plot);
  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(7.5, 0.05, 4.6),
    new THREE.MeshStandardMaterial({ color: "#56604a", roughness: 1 }),
  );
  lawn.position.set(-4.6, 0.145, HALF + 3.2);
  lawn.receiveShadow = true;
  scene.add(lawn);
  const path = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 0.05, 4.6),
    new THREE.MeshStandardMaterial({ color: "#a39a88", roughness: 0.9 }),
  );
  path.position.set(0.6, 0.145, HALF + 3.2);
  path.receiveShadow = true;
  scene.add(path);
  // drystone boundary wall
  const wallMat = new THREE.MeshStandardMaterial({ color: "#9a9384", roughness: 0.95, map: stoneTexture("#8f8a7f") });
  for (const [x, z, w, d] of [
    [-1.6, HALF + 5.6, 13.0, 0.4],
    [6.4, HALF + 5.6, 7.4, 0.4],
    [-9.3, 1.6, 0.4, 12.4],
  ] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallMat);
    m.position.set(x, 0.55, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }

  /* ---------- House ---------- */
  const stoneMap = stoneTexture("#aba395");
  stoneMap.repeat.set(3, 2);
  const stoneMat = new THREE.MeshStandardMaterial({ color: "#cdc3b0", map: stoneMap, roughness: 0.92 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(LEN, EAVE_H + OVER * Math.tan(PITCH), HALF * 2), stoneMat);
  body.position.y = (EAVE_H + OVER * Math.tan(PITCH)) / 2;
  body.castShadow = body.receiveShadow = true;
  scene.add(body);

  // gable triangles
  const gShape = new THREE.Shape();
  gShape.moveTo(-HALF, 0);
  gShape.lineTo(HALF, 0);
  gShape.lineTo(0, HALF * Math.tan(PITCH) - 0.02);
  gShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.3, bevelEnabled: false });
  gableGeo.rotateY(Math.PI / 2);
  for (const side of [-1, 1]) {
    const g = new THREE.Mesh(gableGeo, stoneMat);
    g.position.set(side === -1 ? -LEN / 2 : LEN / 2 - 0.3, EAVE_H + OVER * Math.tan(PITCH), 0);
    g.castShadow = g.receiveShadow = true;
    scene.add(g);
  }

  // windows and door on the front elevation
  const glass = new THREE.MeshStandardMaterial({ color: "#3a4650", roughness: 0.18, metalness: 0.5 });
  const sill = new THREE.MeshStandardMaterial({ color: "#e4dccb", roughness: 0.8 });
  const addWindow = (x: number, y: number, w: number, h: number) => {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), glass);
    pane.position.set(x, y, HALF + 0.005);
    scene.add(pane);
    const s = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.12, 0.16), sill);
    s.position.set(x, y - h / 2 - 0.06, HALF + 0.06);
    s.castShadow = true;
    scene.add(s);
    const l = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.16, 0.08), sill);
    l.position.set(x, y + h / 2 + 0.08, HALF + 0.02);
    scene.add(l);
  };
  for (const x of [-2.9, 0, 2.9]) addWindow(x, 4.05, 1.0, 1.35);
  addWindow(-2.9, 1.5, 1.0, 1.5);
  addWindow(2.9, 1.5, 1.0, 1.5);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.1, 0.08), new THREE.MeshStandardMaterial({ color: "#3b4a44", roughness: 0.6 }));
  door.position.set(0.6, 1.17, HALF + 0.01);
  scene.add(door);

  // ceiling / loft floor seen between bare rafters
  const loft = new THREE.Mesh(
    new THREE.BoxGeometry(LEN - 0.4, 0.05, HALF * 2 + OVER),
    new THREE.MeshStandardMaterial({ color: "#7a6c58", roughness: 1 }),
  );
  loft.position.y = EAVE_H + 0.1;
  loft.receiveShadow = true;
  scene.add(loft);

  /* ---------- Slope frames ---------- */
  // Local frame for each slope: x along the eave, y up the slope from the
  // eave edge, z out of the roof surface.
  const slopes: THREE.Group[] = [];
  for (const back of [false, true]) {
    const outer = new THREE.Group();
    if (back) outer.rotation.y = Math.PI;
    const g = new THREE.Group();
    g.position.set(0, EAVE_H, RUN);
    g.rotation.x = PITCH - Math.PI / 2;
    outer.add(g);
    scene.add(outer);
    slopes.push(g);
  }

  /* Rafters (always present: the stripped roof is the first frame) */
  const timber = new THREE.MeshStandardMaterial({ color: "#c9a77a", roughness: 0.85 });
  const rafterGeo = new THREE.BoxGeometry(0.05, SLOPE, 0.15);
  const rafterCount = Math.floor(LEN / 0.4) + 1;
  for (const g of slopes) {
    const rafters = new THREE.InstancedMesh(rafterGeo, timber, rafterCount);
    const m = new THREE.Matrix4();
    for (let i = 0; i < rafterCount; i++) {
      const x = -LEN / 2 + 0.1 + i * ((LEN - 0.2) / (rafterCount - 1));
      m.makeTranslation(x, SLOPE / 2, -0.075);
      rafters.setMatrixAt(i, m);
    }
    rafters.castShadow = rafters.receiveShadow = true;
    g.add(rafters);
  }

  /* Fascia, gutter and ridge board */
  const black = new THREE.MeshStandardMaterial({ color: "#1d1f22", roughness: 0.45 });
  {
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(ROOF_W, 0.24, 0.03), black);
    fascia.position.set(0, EAVE_H - 0.1, RUN + 0.015);
    fascia.castShadow = true;
    scene.add(fascia);
    const gutterGeo = new THREE.CylinderGeometry(0.07, 0.07, ROOF_W, 20, 1, true, Math.PI / 2, Math.PI);
    gutterGeo.rotateZ(Math.PI / 2);
    const gutter = new THREE.Mesh(gutterGeo, new THREE.MeshStandardMaterial({ color: "#1d1f22", roughness: 0.4, side: THREE.DoubleSide }));
    gutter.position.set(0, EAVE_H - 0.02, RUN + 0.1);
    gutter.castShadow = true;
    scene.add(gutter);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, EAVE_H, 10), black);
    pipe.position.set(-LEN / 2 + 0.25, EAVE_H / 2, HALF + 0.06);
    pipe.castShadow = true;
    scene.add(pipe);
    const ridgeBoard = new THREE.Mesh(new THREE.BoxGeometry(LEN, 0.18, 0.03), timber);
    ridgeBoard.position.set(0, RIDGE_Y - 0.08, 0);
    scene.add(ridgeBoard);
  }

  /* ---------- Underlay: horizontal runs from the eave up, each lapping the one below ---------- */
  const underTex = underlayTexture();
  const underMat = new THREE.MeshStandardMaterial({ map: underTex, roughness: 0.75, side: THREE.DoubleSide });
  const runW = 1.0;
  const lap = 0.15;
  const runs = Math.ceil((SLOPE - lap) / (runW - lap));
  const underGeo = new THREE.PlaneGeometry(1, runW);
  underGeo.translate(0.5, runW / 2, 0); // origin on the left edge so runs unroll left → right
  const underlay: { mesh: THREE.Mesh; i: number }[] = [];
  for (const g of slopes) {
    for (let i = 0; i < runs; i++) {
      const mesh = new THREE.Mesh(underGeo, underMat);
      const y0 = Math.min(i * (runW - lap), SLOPE - runW);
      mesh.position.set(-ROOF_W / 2, y0, 0.002 + i * 0.0009);
      mesh.scale.set(ROOF_W, 1, 1);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      g.add(mesh);
      underlay.push({ mesh, i });
    }
  }

  /* ---------- Courses ---------- */
  type Course = { yb: number; len: number; offset: number };
  const courses: Course[] = [];
  courses.push({ yb: -0.05, len: GAUGE + 0.12, offset: SLATE_W / 2 }); // under-eaves course
  for (let c = 0; ; c++) {
    const yb = -0.05 + c * GAUGE;
    const head = yb + SLATE_L;
    const offset = c % 2 === 0 ? 0 : SLATE_W / 2;
    if (head > SLOPE - 0.03) {
      courses.push({ yb, len: SLOPE - 0.02 - yb, offset }); // top course, cut short
      break;
    }
    courses.push({ yb, len: SLATE_L, offset });
  }

  /* Battens: one under the head of every course */
  const battenMat = new THREE.MeshStandardMaterial({ color: "#b06a52", roughness: 0.8 }); // red-dyed graded batten
  const battenGeo = new THREE.BoxGeometry(1, BATTEN_H, BATTEN_T);
  battenGeo.translate(0.5, 0, BATTEN_T / 2);
  const battens: { mesh: THREE.Mesh; i: number; n: number }[] = [];
  for (const g of slopes) {
    courses.forEach((c, i) => {
      const mesh = new THREE.Mesh(battenGeo, battenMat);
      mesh.position.set(-ROOF_W / 2, c.yb + c.len - 0.04, 0.004);
      mesh.scale.set(ROOF_W, 1, 1);
      mesh.castShadow = mesh.receiveShadow = true;
      g.add(mesh);
      battens.push({ mesh, i, n: courses.length });
    });
  }

  /* Slates */
  const { map: slateMap, bump: slateBump } = slateTextures();
  const slateMat = new THREE.MeshStandardMaterial({
    map: slateMap,
    bumpMap: slateBump,
    bumpScale: 1.4,
    roughness: 0.5,
    metalness: 0.05,
    envMapIntensity: 1,
  });
  const slateGeo = new THREE.BoxGeometry(1, 1, 1);
  const slateMeshes: { mesh: THREE.InstancedMesh; pieces: Piece[] }[] = [];
  const rand = rng(11);
  const tint = new THREE.Color();
  const tones = ["#3f4752", "#424a55", "#3c444f", "#454d58", "#3e4550", "#474c57", "#414953"];
  const tilt = -Math.atan((2 * SLATE_T) / SLATE_L);
  const halfChim = CHIM.w / 2 + 0.03;

  slopes.forEach((g, si) => {
    const pieces: Piece[] = [];
    const colours: THREE.Color[] = [];
    courses.forEach((c, ci) => {
      const first = -ROOF_W / 2 - c.offset;
      const n = Math.ceil((ROOF_W + c.offset) / SLATE_W);
      for (let k = 0; k < n; k++) {
        let x0 = first + k * SLATE_W;
        let w = SLATE_W;
        // trim at the verges so the edge reads as a clean cut line
        if (x0 < -ROOF_W / 2) {
          w -= -ROOF_W / 2 - x0;
          x0 = -ROOF_W / 2;
        }
        if (x0 + w > ROOF_W / 2) w = ROOF_W / 2 - x0;
        if (w < 0.06) continue;
        const cx = x0 + w / 2;
        // world x of this slate (back slope is mirrored)
        const wx = si === 0 ? cx : -cx;
        // skip slates buried inside the chimney stack near the ridge
        const yMid = c.yb + c.len / 2;
        const distFromRidge = (SLOPE - yMid) * Math.cos(PITCH);
        if (Math.abs(wx - CHIM.x) < halfChim && distFromRidge < CHIM.d / 2 + 0.05) continue;

        const jitterX = (rand() - 0.5) * 0.004;
        const jitterR = (rand() - 0.5) * 0.006;
        const pos = new THREE.Vector3(cx + jitterX, c.yb + c.len / 2, BATTEN_T + SLATE_T * 1.4 + (rand() * 0.002));
        const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, jitterR));
        const scale = new THREE.Vector3(w - 0.004, c.len, SLATE_T);
        const base = new THREE.Matrix4().compose(pos, quat, scale);
        // left → right on screen for both slopes
        const xf = (si === 0 ? cx + ROOF_W / 2 : ROOF_W / 2 - cx) / ROOF_W;
        const start = (ci + xf * 0.9) / (courses.length + 0.9);
        pieces.push({ base, pos, quat, scale, start });
        tint.set(tones[Math.floor(rand() * tones.length)]);
        tint.offsetHSL(0, 0, (rand() - 0.5) * 0.03);
        colours.push(tint.clone());
      }
    });
    const mesh = new THREE.InstancedMesh(slateGeo, slateMat, pieces.length);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    pieces.forEach((p, i) => {
      mesh.setMatrixAt(i, p.base);
      mesh.setColorAt(i, colours[i]);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    g.add(mesh);
    slateMeshes.push({ mesh, pieces });
  });

  /* Chimney stack, flashing and pots */
  {
    const stackH = CHIM.top - (RIDGE_Y - 1.2);
    const stack = new THREE.Mesh(new THREE.BoxGeometry(CHIM.w, stackH, CHIM.d), stoneMat);
    stack.position.set(CHIM.x, CHIM.top - stackH / 2, 0);
    stack.castShadow = stack.receiveShadow = true;
    scene.add(stack);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(CHIM.w + 0.12, 0.12, CHIM.d + 0.12), sill);
    cap.position.set(CHIM.x, CHIM.top + 0.06, 0);
    cap.castShadow = true;
    scene.add(cap);
    const potMat = new THREE.MeshStandardMaterial({ color: "#a25a40", roughness: 0.7 });
    for (const dx of [-0.2, 0.2]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.5, 18), potMat);
      pot.position.set(CHIM.x + dx, CHIM.top + 0.37, 0);
      pot.castShadow = true;
      scene.add(pot);
    }
  }
  const leadMat = new THREE.MeshStandardMaterial({ color: "#8c949b", roughness: 0.55, metalness: 0.2 });
  const flashing = new THREE.Mesh(new THREE.BoxGeometry(CHIM.w + 0.14, 0.34, CHIM.d + 0.5), leadMat);
  flashing.position.set(CHIM.x, RIDGE_Y - 0.1, 0);
  flashing.castShadow = true;
  scene.add(flashing);

  /* Ridge caps */
  const capLen = 0.46;
  const capGeo = new THREE.CylinderGeometry(0.17, 0.17, capLen - 0.01, 20, 1, false, 0, Math.PI);
  capGeo.rotateZ(Math.PI / 2);
  capGeo.scale(1, 0.72, 1);
  const capMat = new THREE.MeshStandardMaterial({ color: "#3e444b", roughness: 0.55, side: THREE.DoubleSide });
  const capPieces: Piece[] = [];
  const capStart = -ROOF_W / 2;
  const capEnd = CHIM.x - CHIM.w / 2 - 0.02;
  const capCount = Math.floor((capEnd - capStart) / capLen);
  for (let i = 0; i < capCount; i++) {
    const pos = new THREE.Vector3(capStart + capLen / 2 + i * capLen, RIDGE_Y + BATTEN_T + 0.02, 0);
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3(1, 1, 1);
    capPieces.push({ base: new THREE.Matrix4().compose(pos, quat, scale), pos, quat, scale, start: i / capCount });
  }
  const caps = new THREE.InstancedMesh(capGeo, capMat, capPieces.length);
  caps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  caps.castShadow = caps.receiveShadow = true;
  caps.frustumCulled = false;
  scene.add(caps);

  /* ---------- Camera ---------- */
  const camera = new THREE.PerspectiveCamera(28, 1, 1, 120);
  const target = new THREE.Vector3(0.6, EAVE_H + RISE * 0.3, 0.9);
  const dir = new THREE.Vector3(-0.55, 1.85, 1).normalize();

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    camera.aspect = aspect;
    // fit the roof's bounding sphere to the narrower axis
    const R = aspect < 1 ? 6.0 : 7.0;
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect);
    const fit = Math.min(vFov, hFov);
    const dist = R / Math.sin(fit / 2) * (aspect > 1.2 ? 0.98 : 0.95);
    camera.position.copy(target).addScaledVector(dir, dist);
    const fog = scene.fog as THREE.Fog;
    fog.near = dist + 6;
    fog.far = dist + 40;
    camera.far = dist + 60;
    camera.lookAt(target);
    // Shift the frame so the copy has room: right on wide screens, up on tall ones.
    if (aspect > 1.15) camera.setViewOffset(w, h, -w * 0.19, -h * 0.05, w, h);
    else camera.setViewOffset(w, h, -w * 0.03, h * 0.16, w, h);
    camera.updateProjectionMatrix();
  }

  /* ---------- Progress → pose ---------- */
  const tmpM = new THREE.Matrix4();
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const lift = new THREE.Quaternion();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  const SLATE_WIN = 0.035;
  const CAP_WIN = 0.25;

  function setProgress(p: number) {
    // underlay runs unroll from the left gable, eave first
    const pu = span(p, PHASES.underlay);
    for (const { mesh, i } of underlay) {
      const s = clamp01((pu - (i / runs) * 0.8) / 0.2);
      const e = easeInOut(s);
      mesh.visible = e > 0.001;
      mesh.scale.x = Math.max(e, 0.0001) * ROOF_W;
    }

    // battens run along each course line
    const pb = span(p, PHASES.battens);
    for (const { mesh, i, n } of battens) {
      const s = clamp01((pb - (i / n) * 0.82) / 0.18);
      const e = easeOut(s);
      mesh.visible = e > 0.001;
      mesh.scale.x = Math.max(e, 0.0001) * ROOF_W;
      mesh.position.z = 0.004 + (1 - e) * 0.25;
    }

    // slates drop and settle course by course, eaves to ridge
    const ps = span(p, PHASES.slates);
    let laid = 0;
    for (const { mesh, pieces } of slateMeshes) {
      for (let i = 0; i < pieces.length; i++) {
        const pc = pieces[i];
        const s = clamp01((ps - pc.start * (1 - SLATE_WIN)) / SLATE_WIN);
        if (s >= 0.6) laid++;
        if (s <= 0) {
          mesh.setMatrixAt(i, zero);
          continue;
        }
        if (s >= 1) {
          mesh.setMatrixAt(i, pc.base);
          continue;
        }
        const e = easeOut(s);
        tmpP.copy(pc.pos);
        tmpP.z += (1 - e) * 0.9;
        tmpP.y += (1 - e) * 0.28;
        lift.setFromAxisAngle(new THREE.Vector3(1, 0, 0), (1 - e) * -0.35);
        tmpQ.copy(pc.quat).multiply(lift);
        tmpS.copy(pc.scale);
        tmpM.compose(tmpP, tmpQ, tmpS);
        mesh.setMatrixAt(i, tmpM);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // ridge caps fit last, left to right
    const pr = span(p, PHASES.ridge);
    for (let i = 0; i < capPieces.length; i++) {
      const pc = capPieces[i];
      const s = clamp01((pr - pc.start * (1 - CAP_WIN)) / CAP_WIN);
      if (s <= 0) {
        caps.setMatrixAt(i, zero);
        continue;
      }
      const e = easeOut(s);
      tmpP.copy(pc.pos);
      tmpP.y += (1 - e) * 1.2;
      tmpM.compose(tmpP, pc.quat, pc.scale);
      caps.setMatrixAt(i, tmpM);
    }
    caps.instanceMatrix.needsUpdate = true;

    // flashing goes on with the top courses
    flashing.visible = span(p, [PHASES.slates[1] - 0.04, PHASES.slates[1]]) > 0.5;

    // the finished roof breathes: the sun swings a few degrees across the slate
    setSun(easeInOut(span(p, PHASES.breathe)));
    return laid;
  }

  function render() {
    renderer.render(scene, camera);
  }

  resize();
  setProgress(0);

  return {
    canvas,
    totalSlates: slateMeshes.reduce((n, m) => n + m.pieces.length, 0),
    setProgress,
    resize,
    render,
    dispose() {
      renderer.dispose();
      pmrem.dispose();
    },
  };
}
