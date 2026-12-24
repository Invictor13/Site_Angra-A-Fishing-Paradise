import {
  Box3, BoxGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PerspectiveCamera, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry,
  Vector3, WebGLRenderer,
} from 'three';
import { loadProtagonist } from '../player/protagonist.js';
import { attachProtagonistGear } from '../player/gear-visuals.js';

const NO_COLLISION = { blocksView: () => false };

/**
 * Builds crisp procedural 3D studio miniatures for the 8 equipment items that
 * reuse Victor's body/limbs instead of standalone attached bone meshes
 * (rods, fins, boots, UV shirt, caiçara linen shirt).
 */
function buildExtraItemMesh(itemId) {
  const mat = (hex, opts = {}) => new MeshLambertMaterial({ color: hex, ...opts });
  const g = new Group();
  if (itemId === 'rod_bamboo' || itemId === 'rod_fiber' || itemId === 'rod_carbon') {
    const shaftHex = itemId === 'rod_carbon' ? 0x334155 : itemId === 'rod_fiber' ? 0x0ea5e9 : 0xc69852;
    const accentHex = itemId === 'rod_carbon' ? 0xfbbf24 : itemId === 'rod_fiber' ? 0xe0f2fe : 0x7c5326;
    const rod = new Mesh(new CylinderGeometry(0.012, 0.026, 1.35, 10), mat(shaftHex));
    rod.rotation.z = -0.62;
    g.add(rod);
    const grip = new Mesh(new CylinderGeometry(0.032, 0.034, 0.28, 10), mat(0x5c3a21));
    grip.position.set(-0.34, -0.45, 0);
    grip.rotation.z = -0.62;
    g.add(grip);
    const reel = new Mesh(new CylinderGeometry(0.078, 0.078, 0.055, 14), mat(accentHex));
    reel.position.set(-0.22, -0.34, 0.05);
    reel.rotation.x = Math.PI * 0.5;
    g.add(reel);
    const line = new Mesh(new CylinderGeometry(0.004, 0.004, 0.65, 5), new MeshBasicMaterial({ color: 0xe2e8f0 }));
    line.position.set(0.39, 0.22, 0);
    g.add(line);
    return g;
  }
  if (itemId === 'fins_short' || itemId === 'fins_long') {
    const len = itemId === 'fins_long' ? 0.88 : 0.58;
    const hex = itemId === 'fins_long' ? 0x0284c7 : 0x2dd4bf;
    for (const sx of [-0.17, 0.17]) {
      const blade = new Mesh(new BoxGeometry(0.22, 0.035, len), mat(hex));
      blade.position.set(sx, 0, len * 0.2);
      blade.rotation.y = sx > 0 ? -0.1 : 0.1;
      g.add(blade);
      const pocket = new Mesh(new BoxGeometry(0.18, 0.13, 0.28), mat(0x1e293b));
      pocket.position.set(sx, 0.05, -len * 0.15);
      g.add(pocket);
      const rib = new Mesh(new BoxGeometry(0.03, 0.05, len * 0.88), mat(0x0f172a));
      rib.position.set(sx + (sx > 0 ? 0.095 : -0.095), 0.01, len * 0.2);
      g.add(rib);
    }
    return g;
  }
  if (itemId === 'boots_sand') {
    for (const sx of [-0.16, 0.16]) {
      const sole = new Mesh(new BoxGeometry(0.18, 0.045, 0.42), mat(0x4a2f1d));
      sole.position.set(sx, -0.04, 0);
      g.add(sole);
      const upper = new Mesh(new BoxGeometry(0.17, 0.12, 0.26), mat(0x9c6a3e));
      upper.position.set(sx, 0.04, -0.05);
      g.add(upper);
      const toe = new Mesh(new SphereGeometry(0.09, 10, 8), mat(0xb07c4b));
      toe.scale.set(0.95, 0.65, 1.15);
      toe.position.set(sx, 0.02, 0.11);
      g.add(toe);
    }
    return g;
  }
  if (itemId === 'shirt_uv' || itemId === 'shirt_caicara') {
    const mainHex = itemId === 'shirt_uv' ? 0x2c7a8c : 0xe6d9bf;
    const trimHex = itemId === 'shirt_uv' ? 0x67e8f9 : 0x9c7b52;
    const body = new Mesh(new BoxGeometry(0.46, 0.56, 0.14), mat(mainHex));
    g.add(body);
    for (const sx of [-1, 1]) {
      const sleeve = new Mesh(new BoxGeometry(0.24, 0.22, 0.13), mat(mainHex));
      sleeve.position.set(sx * 0.30, 0.14, 0);
      sleeve.rotation.z = sx * -0.45;
      g.add(sleeve);
    }
    const collar = new Mesh(new TorusGeometry(0.11, 0.026, 8, 16), mat(trimHex));
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.29, 0);
    g.add(collar);
    if (itemId === 'shirt_caicara') {
      const placket = new Mesh(new BoxGeometry(0.05, 0.32, 0.02), mat(trimHex));
      placket.position.set(0, 0.10, 0.075);
      g.add(placket);
    } else {
      const stripe = new Mesh(new BoxGeometry(0.46, 0.04, 0.15), mat(trimHex));
      stripe.position.set(0, 0.12, 0);
      g.add(stripe);
    }
    return g;
  }
  return null;
}

/**
 * Dedicated studio viewer hosting Victor's REAL 3D GLB model + live equipped 3D gear
 * AND generating crisp 128x128 3D miniature thumbnails for every equipment item!
 */
export class HeroGearViewer {
  constructor() {
    this.canvas = null;
    this.renderer = null;
    this.hero = null;
    this.gearVisuals = null;
    this.loading = null;
    this.ready = false;
    this.currentEq = {};
    this.thumbs = new Map();
    this.yaw = 0.22;
    this.autoYaw = 0.22;
    this.dragging = false;
    this.raf = 0;

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(32, 0.72, 0.05, 20);
    const key = new DirectionalLight(0xfff5dc, 2.5);
    key.position.set(2.2, 3.6, 3.4);
    const rim = new DirectionalLight(0x6ee7f7, 1.45);
    rim.position.set(-2.8, 1.8, -2.5);
    const fill = new HemisphereLight(0xdff8ff, 0x163845, 1.65);
    this.scene.add(key, rim, fill);

    this.thumbScene = new Scene();
    this.thumbCam = new PerspectiveCamera(32, 1, 0.05, 15);
    const tk = new DirectionalLight(0xfff6e0, 2.8);
    tk.position.set(2, 3, 3.5);
    const tr = new DirectionalLight(0x67e8f9, 1.3);
    tr.position.set(-2.5, 1.2, -2);
    this.thumbScene.add(tk, tr, new HemisphereLight(0xe6ffff, 0x1a3e4d, 1.85));
  }

  attachCanvas(canvas) {
    if (!canvas) return;
    if (this.canvas === canvas && this.renderer) return;
    this.canvas = canvas;
    if (!this.renderer) {
      this.renderer = new WebGLRenderer({
        canvas, alpha: true, antialias: true, preserveDrawingBuffer: true,
      });
      this.renderer.outputColorSpace = SRGBColorSpace;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    }
    canvas.onpointerdown = e => {
      canvas.setPointerCapture(e.pointerId);
      this.dragging = true;
      this.dragX = e.clientX;
    };
    canvas.onpointermove = e => {
      if (!this.dragging || !canvas.hasPointerCapture(e.pointerId)) return;
      this.yaw += (e.clientX - this.dragX) * 0.014;
      this.dragX = e.clientX;
      this.renderHero();
    };
    const endDrag = () => { this.dragging = false; };
    canvas.onpointerup = endDrag;
    canvas.onpointercancel = endDrag;
  }

  ensureLoaded(onReady) {
    if (this.ready) { onReady?.(); return Promise.resolve(); }
    if (this.loading) return this.loading.then(() => onReady?.());
    this.loading = (async () => {
      const dummyCam = new PerspectiveCamera();
      const hero = await loadProtagonist(this.scene, dummyCam, NO_COLLISION);
      hero.thirdPerson = true;
      hero.root.visible = true;
      // Ensure every body/head mesh is visible in studio portrait
      for (const m of hero.headMeshes ?? []) m.visible = true;
      for (const m of hero.swimMeshes ?? []) m.visible = true;
      hero.root.traverse(obj => {
        if (!obj.isMesh) return;
        obj.visible = true;
        obj.castShadow = false;
        obj.receiveShadow = false;
        if (obj.material) obj.material.side = DoubleSide;
      });
      const gearVisuals = attachProtagonistGear(hero);
      gearVisuals.setFirstPerson(false);
      this.hero = hero;
      this.gearVisuals = gearVisuals;
      // Natural standing hero pose facing camera
      this.poseHeroIdle();
      this.ready = true;
      this.applyEquipment(this.currentEq);
      onReady?.();
    })().catch(err => {
      console.warn('HeroGearViewer load failed:', err);
      this.loading = null;
    });
    return this.loading;
  }

  poseHeroIdle() {
    if (!this.hero) return;
    const h = this.hero;
    h.root.position.set(0, 0, 0);
    h.root.rotation.set(0, this.yaw, 0);
    // Relax arms naturally down alongside Victor's torso instead of T-pose!
    for (const side of ['L', 'R']) {
      const s = side === 'L' ? 1 : -1;
      const upper = h.joint('Braco.' + side);
      const fore = h.joint('Antebraco.' + side);
      if (upper) { upper.rotateZ(s * 1.18); upper.rotateX(0.08); }
      if (fore) { fore.rotateX(-0.22); }
    }
    const chest = h.joint('Torax');
    const head = h.joint('Cabeca');
    if (chest && h.torsoRest) chest.quaternion.copy(h.torsoRest);
    if (head && h.headRest) head.quaternion.copy(h.headRest);
    h.root.updateMatrixWorld(true);
  }

  applyEquipment(eq = {}) {
    this.currentEq = { ...eq };
    if (!this.ready || !this.gearVisuals) return;
    this.gearVisuals.setFirstPerson(false);
    this.gearVisuals.apply(this.currentEq);
    this.renderHero();
  }

  renderHero() {
    if (!this.renderer || !this.canvas || !this.ready || !this.hero) return;
    const w = this.canvas.clientWidth || 300;
    const h = this.canvas.clientHeight || 420;
    if (this.canvas.width !== Math.round(w) || this.canvas.height !== Math.round(h)) {
      this.renderer.setSize(w, h, false);
    }
    this.hero.root.rotation.set(0, this.yaw, 0);
    this.hero.root.position.set(0, -0.96, 0);
    this.hero.root.updateMatrixWorld(true);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.position.set(0, 0.08, 4.05);
    this.camera.lookAt(0, -0.02, 0);
    this.camera.updateProjectionMatrix();
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.render(this.scene, this.camera);
  }

  getThumbnail(itemId) {
    if (this.thumbs.has(itemId)) return this.thumbs.get(itemId);
    if (!this.ready || !this.renderer) return null;

    const src = this.gearVisuals?.groups?.[itemId];
    const obj = src ? src.clone(true) : buildExtraItemMesh(itemId);
    if (!obj) return null;
    obj.visible = true;
    obj.traverse(n => {
      if (n.isMesh) {
        n.visible = true;
        n.castShadow = false;
        n.receiveShadow = false;
      }
    });

    const wrap = new Group();
    wrap.add(obj);
    const box = new Box3().setFromObject(wrap);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const scale = 1.48 / maxDim;
    obj.scale.multiplyScalar(scale);
    obj.position.copy(center).multiplyScalar(-scale);
    wrap.rotation.set(0.22, -0.52, 0);

    this.thumbScene.add(wrap);
    const prevW = this.canvas?.width || 300;
    const prevH = this.canvas?.height || 420;
    const S = 112;
    this.renderer.setSize(S, S, false);
    this.thumbCam.aspect = 1;
    this.thumbCam.position.set(0, 0.12, 2.55);
    this.thumbCam.lookAt(0, 0, 0);
    this.thumbCam.updateProjectionMatrix();
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.render(this.thumbScene, this.thumbCam);

    let url = null;
    try { url = this.canvas.toDataURL('image/png'); } catch { url = null; }
    this.thumbScene.remove(wrap);
    if (url) this.thumbs.set(itemId, url);
    // Restore hero canvas size & immediately re-render Victor so user never sees flicker!
    this.renderer.setSize(prevW, prevH, false);
    this.renderHero();
    return url;
  }

  prebakeAll(itemIds) {
    if (!this.ready || !this.renderer) return;
    for (const id of itemIds) {
      if (!this.thumbs.has(id)) this.getThumbnail(id);
    }
  }

  startSpin() {
    if (this.raf) return;
    let last = performance.now();
    const tick = now => {
      this.raf = requestAnimationFrame(tick);
      if (!this.canvas || !this.canvas.closest('dialog[open]')) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!this.dragging) {
        this.yaw += dt * 0.28;
        this.renderHero();
      }
    };
    this.raf = requestAnimationFrame(tick);
  }
}
