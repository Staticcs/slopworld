// Three.js renderer for Slopworld: the city lives on the mossy crown of a giant pufferfish planet.
// The simulation is unchanged (2D map coordinates); every frame those coordinates are wrapped onto the
// sphere (see projection.ts). Residents are real 3D models once fal.ai has built them, and standing
// photo cutouts (cylindrical billboards) until then. Speech bubbles are HTML, projected per frame.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Lensflare, LensflareElement } from "three/examples/jsm/objects/Lensflare.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { NAV, WATERFALL, WORLD } from "../world/map";
import { metaFor, type ResidentDef } from "../world/residents";
import { Sim, type Actor } from "../world/sim";
import { ASSETS } from "../world/assets";
import type { EngineEvents } from "../world/engine";
import walk from "../world/walk.json";
import { CX, CY, R, inCrown, mapToUnit, tangents, unitToMap } from "./projection";

export type ModelInfo = { slug: string; url: string | null; status: string; yaw?: number };

const PLANET = "/art/planet";
const FACES: Record<string, 1 | -1> = { shrimplift: 1, toastcat: 1, goosegt: -1, frogburger: 1, bananaffe: -1, hippo: 1, discopus: 1, cow: -1 };
const TINES = { x: 0.86, y: 0.86 };
const SUN = new THREE.Vector3(0.5, 0.62, 0.62).normalize();
const FOV = 38;
const D_MIN = 230, D_MAX = 15000;
const SURFACE = R + 0.6;

export function webgl2Supported() {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

type ActorView = {
  actor: Actor;
  root: THREE.Group; // at the foot, oriented to the surface
  body: THREE.Group; // bob / squash / roll
  board: THREE.Mesh; // photo cutout
  boardDims: { w: number; h: number; ax: number; ay: number };
  model: THREE.Group | null;
  modelYaw: number;
  modelUrl: string | null;
  pop: number; // 0→1 pop-in when the 3D model arrives
  shadow: THREE.Mesh;
  cube?: THREE.Mesh;
  faces: 1 | -1;
  flip: number;
  heading: THREE.Vector3;
  last: { x: number; y: number };
  visible: boolean;
};

// ---------- small canvas textures ----------
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const radial = (stops: [number, string][]) => (g: CanvasRenderingContext2D, s: number) => {
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  for (const [o, c] of stops) grd.addColorStop(o, c);
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
};

function loadImageTex(url: string, srgb = true) {
  return new Promise<THREE.Texture>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    if (/^https?:/.test(url) && !url.startsWith(window.location.origin)) img.crossOrigin = "anonymous";
    img.onload = () => {
      const t = new THREE.Texture(img);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      resolve(t);
    };
    img.onerror = () => reject(new Error(`image ${url}`));
    img.src = url;
  });
}

const v3 = (a: [number, number, number]) => new THREE.Vector3(a[0], a[1], a[2]);

export class World3DEngine {
  sim: Sim;
  views = new Map<string, ActorView>();
  selected: string | null = null;
  following = false;
  followOffset = 0;
  followOffsetX = 0;
  reducedMotion = false;
  debug = false;
  /** Stop the draw loop (tests render frames on demand with step()). */
  paused = false;
  stats = { fps: 0, actors: 0, drawn: 0, bubbles: 0, models: 0 };
  readonly kind = "3d" as const;

  // camera rig: focus is a map point; the camera sits `dist` away, tilted from the surface normal
  cam = { x: 1600, y: 1190, dist: 900, tilt: 0.98, yaw: 0, offX: 0, offY: 0 };
  private fly: { x: number; y: number; dist: number; tilt: number; yaw: number; k: number } | null = null;

  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 1, 4, 140000);
  private host!: HTMLElement;
  private overlay!: HTMLElement;
  private vw = 1;
  private vh = 1;
  private lastT = 0;
  /** Slow idle turn of the whole planet until the visitor interacts. */
  spinning = false;
  private cleanup: (() => void)[] = [];
  private destroyed = false;
  private ready = false;
  private frames = 0;
  private fpsT = 0;
  private bubbleEls = new Map<string, HTMLDivElement>();
  private pointers = new Map<number, { x: number; y: number; button: number }>();
  private dragDist = 0;
  private pinch: { d: number; dist: number; ang: number; yaw: number; my: number; tilt: number } | null = null;
  private texCache = new Map<string, Promise<THREE.Texture>>();
  private shadowTex!: THREE.Texture;
  private shadowMat!: THREE.MeshBasicMaterial;
  private cubeGeo = new RoundedBoxGeometry(30, 30, 30, 3, 5);
  private cubeMat = new THREE.MeshPhysicalMaterial({ color: 0xfffaf3, roughness: 0.55, clearcoat: 0.4, sheen: 1, sheenColor: new THREE.Color(0xffe6f0), transmission: 0.15, thickness: 10 });
  private propMeshes = new Map<string, THREE.Mesh>();
  private ring!: THREE.Mesh;
  private fins: THREE.Mesh[] = [];
  private milk!: THREE.Points;
  private milkState: { x: number; y: number; vx: number; vy: number; h: number; life: number; max: number }[] = [];
  private glints!: THREE.Points;
  private glintState: { p: THREE.Vector3; up: THREE.Vector3; life: number }[] = [];
  private debugObj: THREE.Object3D | null = null;
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private wantModels = new Map<string, ModelInfo>();
  private tmp = { v: new THREE.Vector3(), w: new THREE.Vector3(), m: new THREE.Matrix4(), q: new THREE.Quaternion() };

  constructor(private ev: EngineEvents = {}, opts: { stress?: number; seed?: number } = {}) {
    this.sim = new Sim({ stress: opts.stress, seed: opts.seed });
    this.sim.onFeed = (f) => this.ev.onFeed?.(f);
    this.sim.onScriptEnd = () => this.ev.onScriptEnd?.();
  }

  async mount(host: HTMLElement, overlay: HTMLElement) {
    this.host = host;
    this.overlay = overlay;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer = r;
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.setClearColor(0x05070f);
    host.appendChild(r.domElement);
    r.domElement.setAttribute("aria-hidden", "true");
    r.domElement.style.display = "block";

    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.45;
    pmrem.dispose();

    await this.buildPlanet();
    if (this.destroyed) return;
    this.buildSky();
    this.buildFx();

    this.shadowTex = canvasTex(64, radial([[0, "rgba(12,6,4,0.62)"], [0.55, "rgba(12,6,4,0.28)"], [1, "rgba(12,6,4,0)"]]));
    this.shadowMat = new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const ringTex = canvasTex(128, (g, s) => {
      g.strokeStyle = "#ffa23a"; g.lineWidth = 7; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 10, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "rgba(255,241,220,0.55)"; g.lineWidth = 2.5; g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 2, 0, Math.PI * 2); g.stroke();
    });
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, toneMapped: false }));
    this.ring.visible = false;
    this.scene.add(this.ring);

    for (const a of this.sim.actors) await this.addView(a);

    this.bindInput();
    const resize = () => this.resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    this.cleanup.push(() => ro.disconnect());
    resize();
    this.home(true);
    this.lastT = performance.now();
    r.setAnimationLoop((now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastT) / 1000));
      this.lastT = now;
      if (this.paused) return;
      this.tick(dt);
      this.render();
    });
    this.ready = true;
    this.ev.onReady?.();
  }

  // ---------- world building ----------
  private async buildPlanet() {
    const [skin, bump, crown, eye, fin] = await Promise.all([
      loadImageTex(`${PLANET}/skin.jpg`),
      loadImageTex(`${PLANET}/skin-bump.jpg`, false),
      loadImageTex(`${PLANET}/crown.webp`),
      loadImageTex(`${PLANET}/eye.jpg`),
      loadImageTex(`${PLANET}/fin.png`),
    ]);
    skin.wrapS = THREE.RepeatWrapping;
    bump.wrapS = THREE.RepeatWrapping;

    // pufferfish body
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(R - 1, 160, 112),
      new THREE.MeshPhysicalMaterial({ map: skin, bumpMap: bump, bumpScale: 3.2, roughness: 0.48, clearcoat: 0.55, clearcoatRoughness: 0.35, sheen: 0.4, sheenColor: new THREE.Color(0xffc690) }),
    );
    this.scene.add(body);

    // mossy crown: the painted city, wrapped onto the north cap
    const SX = 168, SY = 112;
    const pos = new Float32Array((SX + 1) * (SY + 1) * 3);
    const uv = new Float32Array((SX + 1) * (SY + 1) * 2);
    const nrm = new Float32Array((SX + 1) * (SY + 1) * 3);
    let k = 0;
    for (let j = 0; j <= SY; j++) for (let i = 0; i <= SX; i++, k++) {
      const x = (i / SX) * WORLD.w, y = (j / SY) * WORLD.h;
      const u = mapToUnit(x, y);
      pos.set([u[0] * SURFACE, u[1] * SURFACE, u[2] * SURFACE], k * 3);
      nrm.set(u, k * 3);
      uv.set([i / SX, 1 - j / SY], k * 2);
    }
    const idx: number[] = [];
    for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) {
      const a = j * (SX + 1) + i, b = a + SX + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    crown.anisotropy = 8;
    const crownMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: crown, emissiveMap: crown, emissive: 0xffffff, emissiveIntensity: 0.22, roughness: 0.92, transparent: true, alphaTest: 0.01 }));
    crownMesh.renderOrder = 1;
    this.scene.add(crownMesh);

    // the face: two enormous glossy eyes and a puckered mouth, looking toward +Z
    const eyeMat = new THREE.MeshPhysicalMaterial({ map: eye, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.6 });
    for (const side of [-1, 1]) {
      const th = 1.54, az = 0.43 * side;
      const dir = new THREE.Vector3(Math.sin(az) * Math.sin(th), Math.cos(th), Math.cos(az) * Math.sin(th)).normalize();
      const e = new THREE.Mesh(new THREE.SphereGeometry(265, 64, 48), eyeMat);
      e.position.copy(dir).multiplyScalar(R - 80);
      e.lookAt(e.position.clone().add(dir.clone().add(new THREE.Vector3(-side * 0.18, 0.28, 0.55)).normalize().multiplyScalar(1000)));
      this.scene.add(e);
      // fleshy socket rim
      const rim = new THREE.Mesh(new THREE.TorusGeometry(262, 34, 20, 72), new THREE.MeshPhysicalMaterial({ color: 0xe8732c, roughness: 0.5, clearcoat: 0.4, bumpMap: bump, bumpScale: 2 }));
      rim.position.copy(dir).multiplyScalar(R - 10);
      rim.lookAt(rim.position.clone().add(dir));
      this.scene.add(rim);
    }
    const mouthDir = new THREE.Vector3(0, Math.cos(1.9), Math.sin(1.9));
    const lips = new THREE.Mesh(new THREE.TorusGeometry(120, 58, 28, 64), new THREE.MeshPhysicalMaterial({ color: 0xf3a6c2, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.6, sheenColor: new THREE.Color(0xffd8e6) }));
    lips.scale.set(1.35, 0.75, 0.9);
    lips.position.copy(mouthDir).multiplyScalar(R + 4);
    lips.lookAt(lips.position.clone().add(mouthDir));
    this.scene.add(lips);
    const throat = new THREE.Mesh(new THREE.CircleGeometry(95, 48), new THREE.MeshBasicMaterial({ color: 0x3a0f1c }));
    throat.scale.set(1.3, 0.6, 1);
    throat.position.copy(mouthDir).multiplyScalar(R + 2);
    throat.lookAt(throat.position.clone().add(mouthDir));
    this.scene.add(throat);

    // translucent fins on the flanks and tail
    const finMat = new THREE.MeshPhysicalMaterial({ map: fin, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.35, transmission: 0.2, thickness: 4, alphaTest: 0.02 });
    const finDefs: [number, number, number, number][] = [
      [1, 1.68, 1.4, 1], [-1, 1.68, -1.4, 1], // pectoral fins (side, polar, azimuth, scale)
      [1, 1.55, Math.PI, 1.35], // tail
    ];
    for (const [side, th, az, s] of finDefs) {
      const geo = new THREE.PlaneGeometry(760 * s, 560 * s);
      geo.translate(380 * s, 0, 0); // hinge at the body
      const m = new THREE.Mesh(geo, finMat);
      const dir = new THREE.Vector3(Math.sin(az) * Math.sin(th), Math.cos(th), Math.cos(az) * Math.sin(th));
      m.position.copy(dir).multiplyScalar(R - 30);
      const out = dir.clone();
      const up = new THREE.Vector3(0, 1, 0).sub(out.clone().multiplyScalar(out.y)).normalize();
      const zAxis = new THREE.Vector3().crossVectors(out, up);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, up, zAxis));
      m.userData = { base: m.quaternion.clone(), axis: up.clone(), side, ph: az };
      this.scene.add(m);
      this.fins.push(m);
    }

    // spines on the bare skin (not on the crown, the face, or the fins)
    const spineGeo = new THREE.ConeGeometry(13, 70, 7, 1);
    spineGeo.translate(0, 28, 0);
    const col = new Float32Array(spineGeo.attributes.position.count * 3);
    for (let i = 0; i < spineGeo.attributes.position.count; i++) {
      const t = THREE.MathUtils.clamp(spineGeo.attributes.position.getY(i) / 63, 0, 1);
      const c = new THREE.Color(0xc9501a).lerp(new THREE.Color(0xf4d9b8), Math.pow(t, 1.6));
      col.set([c.r, c.g, c.b], i * 3);
    }
    spineGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const N = 1100, keep: THREE.Matrix4[] = [];
    const faceAvoid = [mouthDir, ...[-1, 1].map((s) => new THREE.Vector3(Math.sin(0.43 * s) * Math.sin(1.54), Math.cos(1.54), Math.cos(0.43 * s) * Math.sin(1.54)))];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      const y = 1 - (i / (N - 1)) * 2, rad = Math.sqrt(1 - y * y), th = golden * i;
      const d = new THREE.Vector3(Math.cos(th) * rad, y, Math.sin(th) * rad);
      const [mx, my] = unitToMap([d.x, d.y, d.z]);
      if (Math.acos(d.y) < 1.55 && inCrown(mx, my, 1.1)) continue;
      if (faceAvoid.some((f) => f.angleTo(d) < 0.3)) continue;
      if (Math.abs(d.x) > 0.93 && Math.abs(d.y) < 0.3) continue;
      const q = new THREE.Quaternion();
      const hsh = (k: number) => { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
      d.add(new THREE.Vector3(hsh(1) - 0.5, hsh(2) - 0.5, hsh(3) - 0.5).multiplyScalar(0.035)).normalize();
      q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
      const s = 0.6 + hsh(4) * 0.7;
      keep.push(new THREE.Matrix4().compose(d.clone().multiplyScalar(R - 8), q, new THREE.Vector3(s, s * (0.6 + hsh(5) * 0.9), s)));
    }
    const spines = new THREE.InstancedMesh(spineGeo, new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.35, clearcoat: 0.6 }), keep.length);
    keep.forEach((m, i) => spines.setMatrixAt(i, m));
    this.scene.add(spines);

    this.buildProps(crown.image as HTMLImageElement);

    // lights
    this.scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x5a3420, 1.25));
    const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
    sun.position.copy(SUN).multiplyScalar(20000);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0x4b8dff, 1.1);
    rim.position.set(-0.6, 0.2, -0.75).multiplyScalar(20000);
    this.scene.add(rim);
  }

  /** Trees, shrubs and rocks rise out of the painting, tinted by the ground colour under them. */
  private buildProps(img: HTMLImageElement) {
    const cw = 384, ch = 256;
    const c = document.createElement("canvas");
    c.width = cw; c.height = ch;
    const g = c.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, cw, ch);
    const px = g.getImageData(0, 0, cw, ch).data;
    const sample = (x: number, y: number) => {
      const i = (Math.min(ch - 1, Math.max(0, Math.round((y / WORLD.h) * ch))) * cw + Math.min(cw - 1, Math.max(0, Math.round((x / WORLD.w) * cw)))) * 4;
      return new THREE.Color().setRGB(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255, THREE.SRGBColorSpace);
    };
    const blob = (parts: [number, number, number, number][]) =>
      mergeGeometries(parts.map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z)).map((p) => (p.deleteAttribute("uv"), p)));
    const shrubGeo = blob([[0, 0.42, 0, 0.55], [0.42, 0.32, 0.1, 0.42], [-0.38, 0.3, -0.12, 0.44], [0.05, 0.3, 0.42, 0.38]]);
    const canopy = blob([[0, 1.55, 0, 0.72], [0.5, 1.3, 0.15, 0.55], [-0.45, 1.32, -0.2, 0.58], [0.1, 1.95, 0.1, 0.5], [0, 1.2, 0.5, 0.5]]);
    const trunk = new THREE.CylinderGeometry(0.09, 0.15, 1.2, 8).translate(0, 0.6, 0);
    trunk.deleteAttribute("uv");
    const rockGeo = new THREE.DodecahedronGeometry(0.62, 0).translate(0, 0.18, 0);
    rockGeo.deleteAttribute("uv");

    const props = walk.props as unknown as [number, number, number, string][];
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, list: [number, number, number, string][], scale: (r: number) => number, tint: (c: THREE.Color, i: number) => THREE.Color) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, r], i) => {
        const n = v3(mapToUnit(x, y));
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.399) % (Math.PI * 2)));
        const s = scale(r);
        m.setMatrixAt(i, new THREE.Matrix4().compose(n.multiplyScalar(SURFACE - 3), q, new THREE.Vector3(s, s * (0.85 + (i % 5) * 0.06), s)));
        m.setColorAt(i, tint(sample(x, y), i));
      });
      this.scene.add(m);
      return m;
    };
    // matte moss, coloured by the painting underneath so the props read as part of it
    const moss = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.25 });
    make(shrubGeo, moss, props.filter((p) => p[3] === "shrub"), (r) => r * 0.58, (c, i) => c.lerp(new THREE.Color(0x5d8a37), 0.3).offsetHSL(0.008 * ((i % 3) - 1), 0.02, (i % 4) * 0.012));
    const trees = props.filter((p) => p[3] === "tree");
    make(canopy, moss, trees, (r) => r * 0.62, (c, i) => c.lerp(new THREE.Color(0x4f7a2e), 0.4).offsetHSL(0.012 * ((i % 3) - 1), 0.0, -0.02));
    make(trunk, new THREE.MeshStandardMaterial({ color: 0x4a2f1e, roughness: 0.95 }), trees, (r) => r * 0.62, () => new THREE.Color(1, 1, 1));
    make(rockGeo, new THREE.MeshStandardMaterial({ roughness: 0.75, flatShading: true }), props.filter((p) => p[3] === "rock"), (r) => r * 0.9, (c) => c.lerp(new THREE.Color(0xb7a48e), 0.55));
  }

  private buildSky() {
    // stars
    const n = 2600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = 42000 + Math.random() * 20000, s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(a) * s * r, u * r, Math.sin(a) * s * r], i * 3);
      const c = new THREE.Color().setHSL(Math.random() < 0.7 ? 0.6 : 0.08, 0.5, 0.6 + Math.random() * 0.4);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const starTex = canvasTex(32, radial([[0, "rgba(255,255,255,1)"], [0.3, "rgba(255,255,255,0.6)"], [1, "rgba(255,255,255,0)"]]));
    this.scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, map: starTex, transparent: true, depthWrite: false, toneMapped: false })));

    // atmosphere glow
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.1, 96, 64),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        uniforms: { glow: { value: new THREE.Color(0x4b8dff) }, sun: { value: SUN } },
        vertexShader: `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform vec3 glow; uniform vec3 sun; varying vec3 vN; varying vec3 vW;
          void main(){ vec3 v = normalize(cameraPosition - vW); float f = pow(clamp(1.0 + dot(v, vN) * 1.0, 0.0, 1.0), 3.0);
          float lit = 0.35 + 0.65 * clamp(dot(-vN, sun) * 0.7 + 0.5, 0.0, 1.0); gl_FragColor = vec4(mix(glow, vec3(1.0,0.72,0.45), 0.25) * f * lit, f * 0.9); }`,
      }),
    );
    this.scene.add(atmo);

    // dust ring
    const ringTex = canvasTex(1024, (g, s) => {
      const c = s / 2;
      for (let r = c * 0.69; r < c; r += 1.5) {
        const t = (r - c * 0.69) / (c * 0.31);
        const a = (0.18 + 0.5 * Math.pow(Math.sin(t * Math.PI), 1.5)) * (0.55 + 0.45 * Math.sin(t * 61) * Math.sin(t * 23 + 1));
        g.strokeStyle = `rgba(${Math.round(255 - t * 40)},${Math.round(200 - t * 50)},${Math.round(170 - t * 60)},${Math.max(0, a * 0.55)})`;
        g.lineWidth = 1.6;
        g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke();
      }
    });
    const ringGeo = new THREE.RingGeometry(R * 1.45, R * 2.1, 192, 1);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.55 }));
    // planar UVs over the ring's bounding square
    const p = ringGeo.attributes.position, uv = ringGeo.attributes.uv, maxR = R * 2.1;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * maxR) + 0.5, p.getY(i) / (2 * maxR) + 0.5);
    ring.rotation.set(Math.PI / 2 - 0.42, 0.2, 0);
    this.scene.add(ring);

    // sun and lens flare
    const flareA = canvasTex(256, radial([[0, "rgba(255,250,235,1)"], [0.12, "rgba(255,214,150,0.9)"], [0.4, "rgba(255,162,58,0.25)"], [1, "rgba(255,120,40,0)"]]));
    const flareB = canvasTex(128, radial([[0, "rgba(255,190,120,0.0)"], [0.75, "rgba(255,190,120,0.18)"], [0.85, "rgba(255,200,150,0.35)"], [1, "rgba(255,200,150,0)"]]));
    const lf = new Lensflare();
    lf.addElement(new LensflareElement(flareA, 520, 0, new THREE.Color(0xffffff)));
    lf.addElement(new LensflareElement(flareB, 90, 0.5));
    lf.addElement(new LensflareElement(flareB, 160, 0.75));
    lf.addElement(new LensflareElement(flareB, 60, 0.95));
    const sunLight = new THREE.PointLight(0xffffff, 0, 1);
    sunLight.position.copy(SUN).multiplyScalar(60000);
    sunLight.add(lf);
    this.scene.add(sunLight);
  }

  private buildFx() {
    const milkTex = canvasTex(64, radial([[0, "rgba(255,236,244,1)"], [0.45, "rgba(250,180,206,0.85)"], [1, "rgba(243,166,194,0)"]]));
    const M = 220;
    const mg = new THREE.BufferGeometry();
    mg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(M * 3), 3));
    this.milk = new THREE.Points(mg, new THREE.PointsMaterial({ size: 34, map: milkTex, transparent: true, depthWrite: false, toneMapped: false }));
    this.milk.frustumCulled = false;
    this.scene.add(this.milk);
    for (let i = 0; i < M; i++) this.milkState.push({ x: 0, y: 0, vx: 0, vy: 0, h: 0, life: 99, max: 1 });

    const glintTex = canvasTex(32, radial([[0, "rgba(255,245,250,1)"], [0.35, "rgba(255,210,230,0.6)"], [1, "rgba(255,200,220,0)"]]));
    const G = 40;
    const gg = new THREE.BufferGeometry();
    gg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(G * 3), 3));
    this.glints = new THREE.Points(gg, new THREE.PointsMaterial({ size: 26, map: glintTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.glints.frustumCulled = false;
    this.scene.add(this.glints);
  }

  private tex(url: string) {
    if (!this.texCache.has(url)) this.texCache.set(url, loadImageTex(url));
    return this.texCache.get(url)!;
  }

  private async addView(a: Actor) {
    const key = a.def.sprite;
    const meta = metaFor(a.def);
    const map = await this.tex(a.def.spriteUrl ?? ASSETS.resident(key));
    const s = a.def.heightWorld / meta.h;
    const w = meta.w * s, h = meta.h * s, [ax, ay] = meta.anchor;
    const geo = new THREE.PlaneGeometry(w, h);
    geo.translate(w / 2 - ax * w, ay * h - h / 2, 0);
    const board = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, alphaToCoverage: true }));
    const body = new THREE.Group();
    body.add(board);
    const root = new THREE.Group();
    root.add(body);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMat);
    this.scene.add(root, shadow);
    const faces = FACES[key] ?? 1;
    const t = tangents(a.x, a.y);
    const v: ActorView = {
      actor: a, root, body, board, boardDims: { w, h, ax, ay }, model: null, modelYaw: 0, modelUrl: null, pop: 1, shadow,
      faces, flip: faces, heading: v3(t.east).multiplyScalar(a.dir), last: { x: a.x, y: a.y }, visible: true,
    };
    if (key === "shrimplift") {
      const cube = new THREE.Mesh(this.cubeGeo, this.cubeMat);
      cube.position.set((TINES.x - ax) * w, (ay - TINES.y) * h + 15, 6);
      cube.visible = false;
      body.add(cube);
      v.cube = cube;
    }
    this.views.set(a.key, v);
    const want = this.wantModels.get(a.key);
    if (want?.url) void this.loadModel(v, want);
  }

  async addResidents(defs: ResidentDef[]) {
    if (!this.ready) return;
    const gate = NAV.find((n) => n.tag === "edge:west") ?? NAV[0];
    for (const def of defs) {
      if (this.views.has(def.id)) continue;
      this.sim.spawn(def, { x: gate.x + 40, y: gate.y }, def.id, false);
      const a = this.sim.get(def.id)!;
      a.idleUntil = this.sim.time + Math.random() * 2;
      try {
        await this.addView(a);
      } catch {
        this.sim.actors = this.sim.actors.filter((x) => x !== a);
      }
    }
  }

  /** Swap photo cutouts for real 3D models as they become ready. */
  setModels(list: ModelInfo[]) {
    for (const m of list) {
      this.wantModels.set(m.slug, m);
      const v = this.views.get(m.slug);
      if (v && m.url && v.modelUrl !== m.url) void this.loadModel(v, m);
    }
  }

  private async loadModel(v: ActorView, m: ModelInfo) {
    if (!m.url) return;
    v.modelUrl = m.url;
    try {
      const gltf = await this.loader.loadAsync(m.url);
      if (v.modelUrl !== m.url || this.destroyed) return;
      const obj = gltf.scene;
      obj.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mt of mats) if ((mt as THREE.MeshStandardMaterial).isMeshStandardMaterial) (mt as THREE.MeshStandardMaterial).envMapIntensity = 0.8;
        }
      });
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      const { h, ay } = v.boardDims;
      const visibleH = h * Math.min(1, ay) * 0.93; // the creature's height inside its cutout
      const s = visibleH / Math.max(1e-6, size.y);
      obj.position.set(-centre.x * s, -box.min.y * s, -centre.z * s);
      obj.scale.setScalar(s);
      const holder = new THREE.Group();
      holder.add(obj);
      if (v.model) v.body.remove(v.model);
      v.model = holder;
      v.modelYaw = m.yaw ?? 0;
      v.body.add(holder);
      v.board.visible = false;
      v.pop = this.reducedMotion ? 1 : 0;
      if (v.cube) v.cube.position.set(0, visibleH * 0.2, size.z * s * 0.55);
      this.stats.models = [...this.views.values()].filter((x) => x.model).length;
    } catch {
      v.modelUrl = null; // keep the photo cutout
    }
  }

  // ---------- camera ----------
  /** Opening shot: the whole pufferfish planet, face toward the camera. */
  home(instant = false) {
    const aspect = this.vw / Math.max(1, this.vh);
    const dist = aspect < 0.7 ? 12500 : aspect < 1.2 ? 8800 : 6600;
    const t = { x: CX, y: CY, dist, tilt: 0.98 };
    this.spinning = !this.reducedMotion;
    this.setFollow(false);
    if (instant || this.reducedMotion) Object.assign(this.cam, t, { yaw: 0 });
    else this.fly = { ...t, yaw: 0, k: 1 };
  }

  zoomBy(f: number) {
    this.fly = null;
    this.spinning = false;
    this.cam.dist = THREE.MathUtils.clamp(this.cam.dist / f, D_MIN, D_MAX);
  }

  select(key: string | null, follow = true) {
    this.selected = key && this.views.has(key) ? key : null;
    this.ev.onSelect?.(this.selected);
    if (this.selected && follow) this.setFollow(true);
    if (!this.selected) this.setFollow(false);
  }

  setFollow(on: boolean) {
    const next = on && !!this.selected;
    if (next) this.spinning = false;
    if (next !== this.following) {
      this.following = next;
      this.ev.onFollow?.(next);
    }
    if (next) {
      this.fly = null;
    }
  }

  replay() {
    this.sim.playScript();
  }

  /** World units per screen pixel at the focus. */
  private upp() {
    return (2 * this.cam.dist * Math.tan(THREE.MathUtils.degToRad(FOV / 2))) / Math.max(1, this.vh);
  }

  private pan(dx: number, dy: number) {
    const k = this.upp() * (this.cam.dist > 2500 ? 0.55 : 1);
    const { yaw } = this.cam;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    // right on screen = (cos, -sin) in map space; forward = (-sin, -cos)
    this.cam.x += -dx * k * c + dy * k * -s;
    this.cam.y += dx * k * s + dy * k * -c;
    this.clampFocus();
  }

  private clampFocus() {
    const dx = this.cam.x - CX, dy = this.cam.y - CY, d = Math.hypot(dx, dy), max = 2650;
    if (d > max) { this.cam.x = CX + (dx / d) * max; this.cam.y = CY + (dy / d) * max; }
  }

  private resize() {
    this.vw = Math.max(1, this.host.clientWidth);
    this.vh = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(this.vw, this.vh, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = this.vw / this.vh;
    this.camera.updateProjectionMatrix();
  }

  private placeCamera() {
    const c = this.cam;
    const n = v3(mapToUnit(c.x, c.y));
    const { east, south } = tangents(c.x, c.y);
    const E = v3(east), S = v3(south);
    const back = S.clone().multiplyScalar(Math.cos(c.yaw)).add(E.clone().multiplyScalar(Math.sin(c.yaw))).normalize();
    // far away the rig turns into an orbit around the whole planet
    const s = THREE.MathUtils.smoothstep(c.dist, 1700, 4800);
    const tilt = c.tilt * (1 - s) + 0.92 * s; // far away: a three-quarter view that shows the face
    const focus = n.clone().multiplyScalar(SURFACE + 40 * (1 - s));
    const offset = n.clone().multiplyScalar(Math.cos(tilt)).add(back.clone().multiplyScalar(Math.sin(tilt))).multiplyScalar(c.dist + s * R * 0.6);
    this.camera.position.copy(focus).add(offset);
    const target = focus.clone().lerp(new THREE.Vector3(), s);
    this.camera.up.copy(n.clone().multiplyScalar(Math.sin(tilt)).sub(back.clone().multiplyScalar(Math.cos(tilt))).normalize());
    this.camera.lookAt(target);
    // shift the picture so a followed subject clears the profile panel / sheet
    const k = this.reducedMotion ? 1 : 0.12;
    c.offX += ((this.following ? this.followOffsetX : 0) - c.offX) * k;
    c.offY += ((this.following ? this.followOffset : 0) - c.offY) * k;
    if (Math.abs(c.offX) > 0.5 || Math.abs(c.offY) > 0.5) this.camera.setViewOffset(this.vw, this.vh, c.offX, c.offY, this.vw, this.vh);
    else this.camera.clearViewOffset();
    this.camera.near = Math.max(3, Math.min(40, c.dist * 0.02));
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  // ---------- input ----------
  private bindInput() {
    const el = this.renderer.domElement;
    el.style.touchAction = "none";
    el.style.cursor = "grab";
    const local = (e: PointerEvent | WheelEvent) => {
      const r = el.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const ctx = (e: Event) => e.preventDefault();
    const down = (e: PointerEvent) => {
      this.spinning = false;
      el.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, { ...local(e), button: e.button === 2 || e.shiftKey ? 2 : 0 });
      this.dragDist = 0;
      if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: this.cam.dist, ang: Math.atan2(b.y - a.y, b.x - a.x), yaw: this.cam.yaw, my: (a.y + b.y) / 2, tilt: this.cam.tilt };
      }
    };
    const move = (e: PointerEvent) => {
      const prev = this.pointers.get(e.pointerId);
      if (!prev) {
        el.style.cursor = this.hit(local(e)) ? "pointer" : "grab";
        return;
      }
      const p = local(e);
      this.pointers.set(e.pointerId, { ...p, button: prev.button });
      if (this.pointers.size === 1) {
        const dx = p.x - prev.x, dy = p.y - prev.y;
        this.dragDist += Math.hypot(dx, dy);
        if (this.dragDist > 6) {
          if (prev.button === 2) {
            this.cam.yaw -= dx * 0.006;
            this.cam.tilt = THREE.MathUtils.clamp(this.cam.tilt - dy * 0.004, 0.12, 1.32);
          } else {
            this.pan(dx, dy);
            if (this.following) this.setFollow(false);
          }
          this.fly = null;
          el.style.cursor = "grabbing";
        }
      } else if (this.pointers.size === 2 && this.pinch) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        this.cam.dist = THREE.MathUtils.clamp((this.pinch.dist * this.pinch.d) / Math.max(10, d), D_MIN, D_MAX);
        this.cam.yaw = this.pinch.yaw - (ang - this.pinch.ang);
        this.cam.tilt = THREE.MathUtils.clamp(this.pinch.tilt - ((a.y + b.y) / 2 - this.pinch.my) * 0.004, 0.12, 1.32);
        this.dragDist = 999;
        this.fly = null;
      }
    };
    const up = (e: PointerEvent) => {
      const wasTap = this.pointers.size === 1 && this.dragDist <= 6;
      const p = local(e);
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      el.style.cursor = "grab";
      if (wasTap) {
        const k = this.hit(p);
        if (k) this.select(k, true);
        else if (this.selected) this.select(null);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.spinning = false;
      this.fly = null;
      this.cam.dist = THREE.MathUtils.clamp(this.cam.dist * Math.exp(e.deltaY * 0.0015), D_MIN, D_MAX);
    };
    el.addEventListener("contextmenu", ctx);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    this.cleanup.push(() => {
      el.removeEventListener("contextmenu", ctx);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
    });
  }

  key(k: string, shift = false): boolean {
    this.spinning = false;
    const step = shift ? 220 : 90;
    switch (k) {
      case "ArrowLeft": case "a": this.pan(step, 0); break;
      case "ArrowRight": case "d": this.pan(-step, 0); break;
      case "ArrowUp": case "w": this.pan(0, step); break;
      case "ArrowDown": case "s": this.pan(0, -step); break;
      case "q": this.cam.yaw += 0.2; this.fly = null; return true;
      case "e": this.cam.yaw -= 0.2; this.fly = null; return true;
      case "+": case "=": this.zoomBy(1.2); return true;
      case "-": case "_": this.zoomBy(1 / 1.2); return true;
      case "0": case "Home": this.home(); return true;
      case "f": this.setFollow(!this.following); return true;
      case "g": this.debug = !this.debug; return true;
      case "Escape": this.select(null); return true;
      default: return false;
    }
    this.fly = null;
    if (this.following) this.setFollow(false);
    return true;
  }

  private project(p: THREE.Vector3) {
    const v = this.tmp.v.copy(p).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.vw, y: (-v.y * 0.5 + 0.5) * this.vh, z: v.z };
  }

  private facingCamera(p: THREE.Vector3, n: THREE.Vector3) {
    return this.tmp.w.copy(this.camera.position).sub(p).dot(n) > 0;
  }

  /** Front-most resident under a screen point. */
  hit(p: { x: number; y: number }): string | null {
    let best: string | null = null, bz = Infinity;
    for (const v of this.views.values()) {
      if (!v.visible) continue;
      const foot = v.root.position, n = this.tmp.w.set(0, 1, 0).applyQuaternion(v.root.quaternion).clone();
      const h = v.boardDims.h * Math.min(1, v.boardDims.ay) + (v.actor.def.motion === "hover" ? 30 : 0);
      const a = this.project(foot.clone().addScaledVector(n, (v.boardDims.ay - Math.min(1, v.boardDims.ay)) * v.boardDims.h));
      const b = this.project(foot.clone().addScaledVector(n, h));
      if (a.z > 1 || b.z > 1) continue;
      const ph = Math.max(12, Math.hypot(a.x - b.x, a.y - b.y));
      const pw = ph * (v.boardDims.w / v.boardDims.h) * 0.75;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const pad = 12;
      if (Math.abs(p.x - cx) <= pw / 2 + pad && Math.abs(p.y - cy) <= ph / 2 + pad && a.z < bz) {
        best = v.actor.key;
        bz = a.z;
      }
    }
    return best;
  }

  // ---------- frame ----------
  /** Advance the world by `seconds` and draw one frame (used by tests with the loop paused). */
  step(seconds: number) {
    let t = seconds;
    while (t > 0) { const d = Math.min(1 / 30, t); this.tick(d); t -= d; }
    this.render();
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
  }

  private tick(dt: number) {
    if (!this.ready && !this.views.size) return;
    this.sim.update(dt);
    const t = this.sim.time;

    // camera motion
    if (this.following && this.selected) {
      const a = this.sim.get(this.selected);
      if (a) {
        const k = this.reducedMotion ? 1 : 1 - Math.pow(0.003, dt);
        this.cam.x += (a.x - this.cam.x) * k;
        this.cam.y += (a.y - this.cam.y) * k;
        const want = THREE.MathUtils.clamp(this.cam.dist, D_MIN, 1250);
        this.cam.dist += (want - this.cam.dist) * k * 0.5;
      }
    } else if (this.fly) {
      const f = this.fly;
      const kk = (1 - Math.pow(0.02, dt)) * f.k;
      this.cam.x += (f.x - this.cam.x) * kk;
      this.cam.y += (f.y - this.cam.y) * kk;
      this.cam.dist += (f.dist - this.cam.dist) * kk;
      this.cam.tilt += (f.tilt - this.cam.tilt) * kk;
      this.cam.yaw += (f.yaw - this.cam.yaw) * kk;
      f.k = Math.min(1, f.k + dt * 0.5);
      if (Math.abs(f.dist - this.cam.dist) < 2 && Math.abs(f.x - this.cam.x) < 1 && Math.abs(f.tilt - this.cam.tilt) < 0.002) this.fly = null;
    }
    if (this.spinning && !this.following && !this.fly) this.cam.yaw += dt * 0.07;
    this.placeCamera();

    const camPos = this.camera.position;
    let drawn = 0;
    for (const v of this.views.values()) {
      const a = v.actor;
      const n = v3(mapToUnit(a.x, a.y));
      const foot = n.clone().multiplyScalar(SURFACE);
      const vis = this.facingCamera(foot, n) && foot.distanceTo(camPos) < Math.max(5200, this.cam.dist * 2.2);
      v.visible = vis;
      v.root.visible = vis;
      v.shadow.visible = vis;
      if (!vis) { v.last.x = a.x; v.last.y = a.y; continue; }
      drawn++;
      this.animate(v, n, foot, t, dt);
    }
    this.stats.drawn = drawn;
    this.stats.actors = this.views.size;

    // delivered sugar cubes
    for (const p of this.sim.props) {
      if (!this.propMeshes.has(p.id)) {
        const m = new THREE.Mesh(this.cubeGeo, this.cubeMat);
        const n = v3(mapToUnit(p.x, p.y));
        m.position.copy(n).multiplyScalar(SURFACE + 15);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.5));
        this.scene.add(m);
        this.propMeshes.set(p.id, m);
      }
    }
    for (const [id, m] of this.propMeshes) {
      if (!this.sim.props.find((p) => p.id === id)) { this.scene.remove(m); this.propMeshes.delete(id); }
    }

    this.updateRing(t);
    this.updateFx(dt, t);
    this.updateDebug();
    this.updateBubbles();

    this.frames++;
    this.fpsT += dt;
    if (this.fpsT >= 1) {
      this.stats.fps = Math.round(this.frames / this.fpsT);
      this.frames = 0;
      this.fpsT = 0;
      (window as unknown as { __slop: unknown }).__slop = { ...this.stats, time: +t.toFixed(1), mode: "3d" };
    }
  }

  private animate(v: ActorView, n: THREE.Vector3, foot: THREE.Vector3, t: number, dt: number) {
    const a = v.actor;
    const rm = this.reducedMotion;
    const ph = t + a.phase;
    let bob = 0, rot = 0, sx = 1, sy = 1, sway = 0, lift = 0, jx = 0;
    if (!rm) {
      switch (a.def.motion) {
        case "wheels": bob = a.moving ? Math.sin(ph * 34) * 0.7 : 0; rot = a.moving ? Math.sin(ph * 3) * 0.004 : 0; break;
        case "feet": bob = a.moving ? -Math.abs(Math.sin(ph * 9)) * 4 : 0; sy = a.moving ? 1 - Math.abs(Math.sin(ph * 9)) * 0.025 : 1 + Math.sin(ph * 2) * 0.008; break;
        case "hover": lift = 26 + Math.sin(ph * 2.2) * 7; rot = Math.sin(ph * 1.3) * 0.03; break;
        case "hop":
          if (a.moving) { const p = (ph * 1.7) % 1; bob = -Math.sin(p * Math.PI) * 24; sy = p < 0.12 || p > 0.88 ? 0.93 : 1.03; }
          else sy = 1 + Math.sin(ph * 2.4) * 0.015;
          break;
        case "shuffle": rot = Math.sin(ph * (a.moving ? 5 : 1.4)) * (a.moving ? 0.06 : 0.025); break;
        case "tentacles": sway = Math.sin(ph * 1.8) * 0.06; sy = 1 + Math.sin(ph * 1.8 + 1) * 0.025; bob = a.moving ? Math.sin(ph * 3.6) * 2 : 0; break;
      }
      if (a.react) {
        const k = (a.react.until - t) / 0.9;
        if (a.react.kind === "surprise") { bob -= Math.sin(k * Math.PI) * 22; sx = sy = 1 + Math.sin(k * Math.PI) * 0.06; }
        if (a.react.kind === "shake") jx = Math.sin(t * 60) * 5 * k;
        if (a.react.kind === "hop") bob -= Math.sin(k * Math.PI) * 18;
      }
    }

    // heading from movement on the map
    const { east, south } = tangents(a.x, a.y);
    const E = v3(east), S = v3(south);
    const mdx = a.x - v.last.x, mdy = a.y - v.last.y;
    if (Math.hypot(mdx, mdy) > 0.05) {
      const h = E.clone().multiplyScalar(mdx).addScaledVector(S, mdy).normalize();
      v.heading.lerp(h, rm ? 1 : Math.min(1, dt * 8)).normalize();
    }
    v.last.x = a.x; v.last.y = a.y;
    // keep heading tangent
    v.heading.addScaledVector(n, -v.heading.dot(n)).normalize();
    if (!isFinite(v.heading.x)) v.heading.copy(E);

    const camDir = this.tmp.w.copy(this.camera.position).sub(foot);
    const toCam = camDir.clone().addScaledVector(n, -camDir.dot(n));
    if (toCam.lengthSq() < 1e-6) toCam.copy(S);
    toCam.normalize();

    v.root.position.copy(foot);
    if (v.model) {
      // real 3D: face the direction of travel
      const yaw = v.modelYaw;
      const fwd = v.heading.clone().applyAxisAngle(n, yaw);
      const right = new THREE.Vector3().crossVectors(n, fwd).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(this.tmp.m.makeBasis(right, n, fwd));
      if (v.pop < 1) v.pop = Math.min(1, v.pop + dt * 2.2);
      v.root.quaternion.slerp(q, rm || v.pop < 0.05 ? 1 : Math.min(1, dt * 10));
      const pop = v.pop < 1 ? 1 + Math.sin(v.pop * Math.PI) * 0.18 - (1 - v.pop) * 0.6 : 1;
      v.body.position.set(jx, -bob + lift, 0);
      v.body.rotation.set(sway * 0.6, 0, rot);
      v.body.scale.set(sx * pop, sy * pop, sx * pop);
    } else {
      // photo cutout: stand upright, turn toward the camera, lean back a little when seen from above
      const elev = Math.asin(THREE.MathUtils.clamp(camDir.clone().normalize().dot(n), -1, 1));
      const lean = THREE.MathUtils.clamp(elev * 0.7, 0, 0.9);
      const up = n.clone().multiplyScalar(Math.cos(lean)).addScaledVector(toCam, -Math.sin(lean));
      const f = toCam.clone().multiplyScalar(Math.cos(lean)).addScaledVector(n, Math.sin(lean));
      const right = new THREE.Vector3().crossVectors(up, f).normalize();
      v.root.quaternion.setFromRotationMatrix(this.tmp.m.makeBasis(right, up, f));
      const screenRight = right.dot(v.heading) >= 0 ? 1 : -1;
      const want = screenRight * v.faces;
      v.flip += (want - v.flip) * (rm ? 1 : Math.min(1, dt * 14));
      v.body.position.set(jx, -bob + lift, 0);
      v.body.rotation.set(0, 0, rot);
      v.body.scale.set(v.flip * sx * (1 + sway * 0.4), sy, 1);
    }
    if (v.cube) v.cube.visible = a.carrying;

    // blob shadow on the ground
    const meta = metaFor(a.def);
    const sw = meta.w * (a.def.heightWorld / meta.h);
    const hk = a.def.motion === "hover" ? 0.55 - (lift - 26) * 0.01 : 1 + bob * 0.004;
    v.shadow.position.copy(n).multiplyScalar(SURFACE + 1.2);
    v.shadow.quaternion.setFromRotationMatrix(this.tmp.m.makeBasis(E, S.clone().negate(), n));
    const along = Math.abs(v.heading.dot(E));
    v.shadow.scale.set(sw * 0.85 * hk * (0.6 + 0.4 * along), sw * 0.85 * hk * (0.6 + 0.4 * (1 - along)) * (v.model ? 1 : 0.55), 1);
    (v.shadow.material as THREE.MeshBasicMaterial).opacity = a.def.motion === "hover" ? 0.6 : 1;

    // disco glints
    if (!rm && a.def.id === "discopus" && Math.random() < dt * 6) {
      const h = a.def.heightWorld;
      const p = foot.clone().addScaledVector(n, h * (0.7 + Math.random() * 0.25)).addScaledVector(E, (Math.random() - 0.4) * h * 0.5);
      this.glintState.push({ p, up: n.clone(), life: 0 });
      if (this.glintState.length > 40) this.glintState.shift();
    }
  }

  private updateRing(t: number) {
    const v = this.selected ? this.views.get(this.selected) : null;
    if (!v || !v.visible) { this.ring.visible = false; return; }
    const a = v.actor, meta = metaFor(a.def);
    const n = v3(mapToUnit(a.x, a.y));
    const { east, south } = tangents(a.x, a.y);
    const w = (meta.w * (a.def.heightWorld / meta.h) * 0.62 + (this.reducedMotion ? 0 : Math.sin(t * 4) * 4)) * 2;
    this.ring.visible = true;
    this.ring.position.copy(n).multiplyScalar(SURFACE + 1.8);
    this.ring.quaternion.setFromRotationMatrix(this.tmp.m.makeBasis(v3(east), v3(south).negate(), n));
    this.ring.scale.set(w, w * (v.model ? 1 : 0.62), 1);
  }

  private updateFx(dt: number, t: number) {
    // strawberry milk spilling from the pond and running down the planet's flank
    const pos = this.milk.geometry.attributes.position as THREE.BufferAttribute;
    const spawn = this.reducedMotion ? 0 : dt * 70;
    let budget = spawn;
    const ox = WATERFALL.x - CX, oy = WATERFALL.y - CY, od = Math.hypot(ox, oy);
    for (let i = 0; i < this.milkState.length; i++) {
      const p = this.milkState[i];
      if (p.life >= p.max) {
        if (budget >= 1 || Math.random() < budget) {
          budget -= 1;
          const spread = (Math.random() - 0.5) * 110;
          p.x = WATERFALL.x + (-oy / od) * spread + (ox / od) * (Math.random() * 30 - 10);
          p.y = WATERFALL.y + (ox / od) * spread + (oy / od) * (Math.random() * 30 - 10);
          const sp = 40 + Math.random() * 40;
          p.vx = (ox / od) * sp + (Math.random() - 0.5) * 10;
          p.vy = (oy / od) * sp + (Math.random() - 0.5) * 10;
          p.h = 4 + Math.random() * 6;
          p.life = 0;
          p.max = 2.6 + Math.random() * 1.4;
        } else { pos.setXYZ(i, 0, 0, 0); continue; }
      }
      p.life += dt;
      const acc = 1 + dt * 1.6; // it speeds up as the flank steepens
      p.vx *= acc; p.vy *= acc;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const u = mapToUnit(p.x, p.y), r = SURFACE + p.h;
      pos.setXYZ(i, u[0] * r, u[1] * r, u[2] * r);
    }
    pos.needsUpdate = true;
    (this.milk.material as THREE.PointsMaterial).opacity = 0.85;

    const gp = this.glints.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) {
      const g = this.glintState[i];
      if (!g || g.life > 0.6) { gp.setXYZ(i, 0, 0, 0); continue; }
      g.life += dt;
      g.p.addScaledVector(g.up, 10 * dt);
      gp.setXYZ(i, g.p.x, g.p.y, g.p.z);
    }
    gp.needsUpdate = true;
    this.glintState = this.glintState.filter((g) => g.life <= 0.6);

    if (!this.reducedMotion) for (const f of this.fins) {
      const { base, axis, side, ph } = f.userData as { base: THREE.Quaternion; axis: THREE.Vector3; side: number; ph: number };
      f.quaternion.copy(base).premultiply(this.tmp.q.setFromAxisAngle(axis, Math.sin(t * 1.6 + ph) * 0.16 * side));
    }
  }

  private updateDebug() {
    if (this.debug && !this.debugObj) {
      const pts: number[] = [];
      const lift = SURFACE + 3;
      for (const nd of NAV) for (const e of nd.edges) if (e > nd.id) {
        const a = mapToUnit(nd.x, nd.y), b = mapToUnit(NAV[e].x, NAV[e].y);
        pts.push(a[0] * lift, a[1] * lift, a[2] * lift, b[0] * lift, b[1] * lift, b[2] * lift);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      this.debugObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x00ffaa, depthTest: false }));
      this.scene.add(this.debugObj);
    }
    if (this.debugObj) this.debugObj.visible = this.debug;
  }

  private updateBubbles() {
    const live = new Set<string>();
    const placed: { x0: number; y0: number; x1: number; y1: number }[] = [];
    // speech bubbles only once you're down in the city
    const bubbles = this.cam.dist > 2600 ? [] : [...this.sim.bubbles].sort((p, q) => q.prio - p.prio);
    for (const b of bubbles) {
      const v = this.views.get(b.actor);
      if (!v || !v.visible) continue;
      const a = v.actor;
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(v.root.quaternion);
      const top = v.model ? a.def.heightWorld * 0.98 : v.boardDims.ay * v.boardDims.h * 1.02;
      const head = v.root.position.clone().addScaledVector(up, top + (a.def.motion === "hover" ? 34 : 0));
      const scr = this.project(head);
      if (scr.z > 1 || scr.x < -40 || scr.x > this.vw + 40 || scr.y < -40 || scr.y > this.vh + 40) continue;
      let el = this.bubbleEls.get(b.key);
      if (!el) {
        el = document.createElement("div");
        el.className = "bubble" + (b.prio >= 2 ? " bubble--scene" : "");
        el.setAttribute("role", "status");
        el.innerHTML = `<span class="bubble__who"></span><span class="bubble__text"></span>`;
        (el.firstChild as HTMLElement).textContent = a.def.name;
        (el.lastChild as HTMLElement).textContent = b.text;
        this.overlay.appendChild(el);
        this.bubbleEls.set(b.key, el);
      }
      live.add(b.key);
      const w = el.offsetWidth || 180, h = el.offsetHeight || 48;
      const x = Math.max(8, Math.min(this.vw - w - 8, scr.x - w / 2));
      let y = scr.y - h - 10;
      for (let guard = 0; guard < 6; guard++) {
        const hit = placed.find((r) => x < r.x1 && x + w > r.x0 && y < r.y1 && y + h > r.y0);
        if (!hit) break;
        y = hit.y0 - h - 6;
      }
      y = Math.max(8, y);
      placed.push({ x0: x, y0: y, x1: x + w, y1: y + h });
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
      el.style.setProperty("--tail", `${Math.round(Math.max(14, Math.min(w - 14, scr.x - x)))}px`);
    }
    for (const [k, el] of this.bubbleEls) {
      if (!live.has(k)) { el.remove(); this.bubbleEls.delete(k); }
    }
    this.stats.bubbles = live.size;
  }

  destroy() {
    this.destroyed = true;
    this.cleanup.forEach((f) => f());
    for (const el of this.bubbleEls.values()) el.remove();
    if (this.renderer) {
      this.renderer.setAnimationLoop(null);
      this.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
        for (const mt of mats) {
          for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose();
          mt.dispose();
        }
      });
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
