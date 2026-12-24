import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Euler, Group,
  LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, PlaneGeometry, PointLight, Quaternion, RepeatWrapping,
  SRGBColorSpace, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import madeiraLimoUrl from '../../modelos/Ambientes/ilha-velha/mata/madeira-limo.jpg';
import cascaMusgoUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-musgo.jpg';
import { getSharedTexture } from './shared-textures.js';

function makeRopeTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#c8a368';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = -128; i < 256; i += 16) {
    ctx.strokeStyle = '#8b6331';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 128, 128); ctx.stroke();
    ctx.strokeStyle = '#e5cb94';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(i + 5, 0); ctx.lineTo(i + 133, 128); ctx.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(1, 14);
  tex.anisotropy = 4;
  return tex;
}

function makeSignTexture(title, subtitle = '') {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 200;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  // Rich warm carved-cedar board background
  const grad = ctx.createLinearGradient(0, 0, 0, 200);
  grad.addColorStop(0, '#5a3a22');
  grad.addColorStop(0.5, '#482d19');
  grad.addColorStop(1, '#3b2414');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 200);
  // Subtle wood grain
  ctx.strokeStyle = 'rgba(20,10,4,0.28)';
  ctx.lineWidth = 2;
  for (let y = 16; y < 188; y += 14) {
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(630, y + ((y % 28) ? 3 : -3));
    ctx.stroke();
  }
  // Double painted gold border
  ctx.strokeStyle = '#e0b774';
  ctx.lineWidth = 7;
  ctx.strokeRect(10, 10, 620, 180);
  ctx.strokeStyle = 'rgba(248,230,190,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 600, 160);
  // High-contrast crisp typography with dark shadow
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(15,8,3,0.72)';
  ctx.font = 'bold 42px Georgia, serif';
  ctx.fillText(title, 322, subtitle ? 78 : 102);
  ctx.fillStyle = '#fff2ce';
  ctx.fillText(title, 320, subtitle ? 75 : 99);
  if (subtitle) {
    ctx.fillStyle = 'rgba(15,8,3,0.65)';
    ctx.font = 'italic 28px Georgia, serif';
    ctx.fillText(subtitle, 322, 136);
    ctx.fillStyle = '#f0cf8e';
    ctx.fillText(subtitle, 320, 134);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  return tex;
}

function prepGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Builds the rustic wooden overlooks, dual-post non-clipping signposts,
 * connecting boardwalks & river bridges (Ponte da Serra, Passarela do Cânion,
 * Ponte da Queda do Cipó, Ponte das Bromélias), 3D wooden cliff ladders, and
 * anchored braided hemp climbing ropes up to the Mirante do Topo da Cachoeira.
 *
 * Performance-batched: all wood, planks, rails, ropes, iron & glow bulbs merge
 * into just 5 draw calls + 1 pooled PointLight (intensity 0 by day).
 */
export function buildTrailsAndClimbs(forest) {
  const { origin: O, forward: F, sea, survey } = forest;
  const group = new Group();
  group.name = 'Ilha Velha · Mirantes, Pontes, Escadas e Cordas';
  const disposables = [];
  const track = (x) => { if (x) disposables.push(x); return x; };

  const toW = (u, v) => [
    O.x + (v - 46) * F.x - (u - 429) * F.z,
    O.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
  const ptAt = (u, v, yOff = 0) => {
    const [wx, wz] = toW(u, v);
    return new Vector3(wx, sea + (survey(wx, wz) ?? 0) + yOff, wz);
  };

  const deckTex = getSharedTexture(madeiraLimoUrl, { srgb: true, repeat: true, anisotropy: 4 });
  const barkTex = getSharedTexture(cascaMusgoUrl, { srgb: true, repeat: true, anisotropy: 4 });
  const ropeTex = track(makeRopeTexture());

  // Rich photorealistic cedar/mossy timber matching ilha-velha-rio.js (zero flat untextured brown!)
  const woodDarkMat = track(new MeshLambertMaterial({ color: 0xd9c2a4, map: barkTex ?? deckTex ?? null }));
  const woodDeckMat = track(new MeshLambertMaterial({ color: 0xf0dcc2, map: deckTex ?? null }));
  const ropeMat = track(new MeshLambertMaterial({ color: 0xf3e0b8, map: ropeTex ?? null }));
  const ironMat = track(new MeshLambertMaterial({ color: 0x5c6066 }));
  const glowMat = track(new MeshBasicMaterial({ color: 0xffd278 }));

  const batches = new Map([
    [woodDarkMat, []],
    [woodDeckMat, []],
    [ropeMat, []],
    [ironMat, []],
    [glowMat, []],
  ]);

  const unitBox = new BoxGeometry(1, 1, 1).toNonIndexed();
  const unitCyl = new CylinderGeometry(1, 1, 1, 6).toNonIndexed();
  const unitSign = track(new PlaneGeometry(1.78, 0.56));
  const tmpMat = new Matrix4();
  const tmpQuat = new Quaternion();
  const tmpEuler = new Euler(0, 0, 0, 'YXZ');
  const tmpScale = new Vector3();
  const tmpDir = new Vector3();
  const tmpMid = new Vector3();
  const upVec = new Vector3(0, 1, 0);
  const lanternPositions = [];

  const addBox = (mat, pos, sx, sy, sz, yaw = 0, rx = 0) => {
    const g = unitBox.clone();
    tmpEuler.set(rx, yaw, 0, 'YXZ');
    tmpQuat.setFromEuler(tmpEuler);
    tmpScale.set(sx, sy, sz);
    tmpMat.compose(pos, tmpQuat, tmpScale);
    g.applyMatrix4(tmpMat);
    batches.get(mat).push(g);
  };

  const addPost = (p0, p1, radius, mat = woodDarkMat) => {
    tmpDir.subVectors(p1, p0);
    const len = tmpDir.length();
    if (len < 0.02) return;
    tmpMid.copy(p0).add(p1).multiplyScalar(0.5);
    tmpQuat.setFromUnitVectors(upVec, tmpDir.normalize());
    tmpScale.set(radius, len, radius);
    tmpMat.compose(tmpMid, tmpQuat, tmpScale);
    const g = unitCyl.clone();
    g.applyMatrix4(tmpMat);
    batches.get(mat).push(g);
  };

  const addLanternOnPost = (pos, yaw = 0) => {
    const top = pos.clone().add(new Vector3(0, 2.25, 0));
    addPost(pos.clone().add(new Vector3(0, -0.45, 0)), top, 0.072, woodDarkMat);
    const arm = top.clone().add(new Vector3(Math.sin(yaw) * 0.42, -0.05, Math.cos(yaw) * 0.42));
    addPost(top.clone().add(new Vector3(0, -0.05, 0)), arm, 0.044, woodDarkMat);
    addBox(woodDarkMat, arm.clone().add(new Vector3(0, -0.10, 0)), 0.20, 0.05, 0.20);
    addBox(glowMat, arm.clone().add(new Vector3(0, -0.22, 0)), 0.14, 0.20, 0.14);
    addBox(woodDarkMat, arm.clone().add(new Vector3(0, -0.34, 0)), 0.18, 0.04, 0.18);
    lanternPositions.push(arm.clone().add(new Vector3(0, -0.25, 0)));
  };

  // Fixed dual-post rustic signpost: posts flank the board (NEVER pierce the text!),
  // and front/back faces sit cleanly 0.032 m outside the board (ZERO z-fighting!).
  const addSignpost = (pos, yaw, title, subtitle = '') => {
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const boardY = 1.32;
    const halfSpan = 0.98;
    // Two sturdy flanking timber posts
    for (const s of [-1, 1]) {
      const px = pos.x + cosY * (halfSpan * s);
      const pz = pos.z - sinY * (halfSpan * s);
      const gY = sea + (survey(px, pz) ?? (pos.y - sea)) - 0.55;
      addPost(new Vector3(px, gY, pz), new Vector3(px, pos.y + boardY + 0.42, pz), 0.075, woodDarkMat);
    }
    // Backing board + small rain cap rooflet
    addBox(woodDarkMat, pos.clone().add(new Vector3(0, boardY, 0)), 1.92, 0.64, 0.08, yaw);
    addBox(woodDeckMat, pos.clone().add(new Vector3(0, boardY + 0.36, 0)), 2.12, 0.08, 0.24, yaw);
    const tex = makeSignTexture(title, subtitle);
    if (tex) {
      track(tex);
      const sMat = track(new MeshBasicMaterial({
        map: tex,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }));
      // Normal vectors matching BoxGeometry Y-rotation `yaw`: local +Z -> (sin(yaw), 0, cos(yaw))
      for (const s of [-1, 1]) {
        const face = new Mesh(unitSign, sMat);
        face.position.set(
          pos.x + sinY * 0.072 * s,
          pos.y + boardY,
          pos.z + cosY * 0.072 * s
        );
        face.rotation.set(0, s > 0 ? yaw : yaw + Math.PI, 0);
        group.add(face);
      }
    }
  };

  // Builds a sturdy elevated rustic wooden bridge/walkway spanning rivers or rough steps
  function addBridgeSpan(waypoints, width = 2.05, arch = 0.22, addLantern = true) {
    const pts = waypoints.map(([u, v, yOff]) => {
      const [wx, wz] = toW(u, v);
      const gy = sea + (survey(wx, wz) ?? 0);
      return new Vector3(wx, yOff !== undefined ? sea + yOff : gy + 0.35, wz);
    });
    const curve = new CatmullRomCurve3(pts);
    const totalLen = curve.getLength();
    const plankStep = 0.52;
    const n = Math.max(4, Math.ceil(totalLen / plankStep));
    const railH = 0.96;
    const prevL = new Vector3(), prevR = new Vector3();

    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = curve.getPointAt(t);
      p.y += Math.sin(t * Math.PI) * arch;
      const tg = curve.getTangentAt(t);
      const yaw = Math.atan2(tg.x, tg.z);
      const perp = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const slopePitch = -Math.atan2(tg.y, Math.max(0.01, Math.hypot(tg.x, tg.z)));

      addBox(woodDeckMat, p, width, 0.14, plankStep + 0.08, yaw, slopePitch);
      // Side stringer rails & posts every ~2.6 m
      const L = p.clone().addScaledVector(perp, -width * 0.46);
      const R = p.clone().addScaledVector(perp, width * 0.46);
      if (i % 5 === 0 || i === n) {
        for (const side of [L, R]) {
          const gY = sea + (survey(side.x, side.z) ?? (side.y - sea - 1.8)) - 1.45;
          addPost(new Vector3(side.x, Math.min(gY, side.y - 1.25), side.z), new Vector3(side.x, side.y + railH + 0.08, side.z), 0.072, woodDarkMat);
        }
      }
      if (i > 0) {
        for (const [a, b] of [[prevL, L], [prevR, R]]) {
          addPost(a.clone().add(new Vector3(0, railH, 0)), b.clone().add(new Vector3(0, railH, 0)), 0.044, woodDarkMat);
          addPost(a.clone().add(new Vector3(0, railH * 0.52, 0)), b.clone().add(new Vector3(0, railH * 0.52, 0)), 0.032, woodDarkMat);
        }
      }
      prevL.copy(L);
      prevR.copy(R);
    }
    if (addLantern) {
      const mid = curve.getPointAt(0);
      const tg = curve.getTangentAt(0);
      const yaw = Math.atan2(tg.x, tg.z);
      const perp = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      addLanternOnPost(mid.clone().addScaledVector(perp, width * 0.52), yaw + Math.PI * 0.5);
    }
  }

  // --- 1. Rustic Timber Landmarks / Overlook Decks ---
  const landmarks = [];
  function addOverlookDeck(id, u, v, yaw, width, depth, title, subtitle, text, label) {
    const center = ptAt(u, v, 0.42);
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const lx = sx * (width * 0.5 - 0.16), lz = sz * (depth * 0.5 - 0.16);
      const px = center.x + lx * cosY + lz * sinY;
      const pz = center.z - lx * sinY + lz * cosY;
      const gY = sea + (survey(px, pz) ?? (center.y - sea - 0.42)) - 0.9;
      addPost(new Vector3(px, gY, pz), new Vector3(px, center.y + 0.95, pz), 0.095, woodDarkMat);
    }
    addBox(woodDeckMat, center, width, 0.18, depth, yaw);
    const railSides = [
      [[0, 0.92, depth * 0.5 - 0.12], [width, 0.08, 0.08]],
      [[0, 0.50, depth * 0.5 - 0.12], [width, 0.06, 0.06]],
      [[-width * 0.5 + 0.12, 0.92, 0], [0.08, 0.08, depth]],
      [[-width * 0.5 + 0.12, 0.50, 0], [0.06, 0.06, depth]],
      [[width * 0.5 - 0.12, 0.92, 0], [0.08, 0.08, depth]],
      [[width * 0.5 - 0.12, 0.50, 0], [0.06, 0.06, depth]],
    ];
    for (const [[lx, ly, lz], [sx, sy, sz]] of railSides) {
      const rp = new Vector3(
        center.x + lx * cosY + lz * sinY,
        center.y + ly,
        center.z - lx * sinY + lz * cosY
      );
      addBox(woodDarkMat, rp, sx, sy, sz, yaw);
    }
    const benchOff = new Vector3(-cosY * (width * 0.24), 0.44, sinY * (width * 0.24));
    addBox(woodDeckMat, center.clone().add(benchOff), 1.45, 0.09, 0.42, yaw);
    addBox(woodDarkMat, center.clone().add(benchOff).add(new Vector3(0, -0.22, 0)), 1.25, 0.36, 0.30, yaw);
    const lxOff = new Vector3(cosY * (width * 0.36) + sinY * (depth * 0.32), 0.06, -sinY * (width * 0.36) + cosY * (depth * 0.32));
    addLanternOnPost(center.clone().add(lxOff), yaw + Math.PI);
    const sxOff = new Vector3(-cosY * (width * 0.18) - sinY * (depth * 0.36), 0.06, sinY * (width * 0.18) - cosY * (depth * 0.36));
    addSignpost(center.clone().add(sxOff), yaw, title, subtitle);

    landmarks.push({
      id, pos: center.clone().add(new Vector3(0, 1.0, 0)), radius: Math.max(width, depth) * 0.85,
      title, text, label,
    });
  }

  addOverlookDeck(
    'mangue', 132, 186, -0.58, 3.8, 3.4,
    'MIRANTE DO MANGUE', 'Foz do Estuário',
    'Daqui se vê o encontro das águas escuras do manguezal com a baía. As raízes de mangue-vermelho servem de berçário para os peixes.',
    'para ler a placa do Mirante do Mangue'
  );
  addOverlookDeck(
    'pescadores', 614, 154, 0.42, 3.4, 3.0,
    'MIRANTE DOS PESCADORES', 'Ponta Nordeste',
    'Antigo ponto de vigia das canoas que retornam de Angra antes da brisa da tarde.',
    'para ler a placa do Mirante dos Pescadores'
  );
  addOverlookDeck(
    'sol-nascente', 728, 262, 1.15, 4.0, 3.4,
    'PONTA LESTE', 'Mirante do Sol Nascente',
    'O ponto mais oriental da ilha: daqui os primeiros raios iluminam os costões de granito e toda a enseada.',
    'para ler a placa da Ponta Leste'
  );
  addOverlookDeck(
    'topo-cachoeira', 332, 420, Math.PI, 4.8, 4.0,
    'TOPO DA CACHOEIRA', '110 m de altitude',
    'Você venceu as pontes, escadas e cordas do cânion! Lá embaixo, o Lago da Mata, a igrejinha e toda Vila Velha descansam entre a mata e o mar.',
    'para ler a placa do Topo da Cachoeira'
  );

  // Clean dual-post trailhead signposts right alongside boardwalk & bridge entrances
  addSignpost(ptAt(321.5, 266.0, 0.02), -0.45, 'PONTE DA SERRA', 'Cachoeira ← | Vila →');
  addSignpost(ptAt(219.8, 223.2, 0.02), -0.25, 'TRILHA DA CACHOEIRA', 'Pontes, escadas e cordas');
  // Welcoming boardwalk connection from Lago da Mata end -> dry trailhead (wide flush deck, ZERO gap!)
  addBox(woodDeckMat, ptAt(217.5, 219.5, 0.08).setY(sea + 6.50), 2.55, 0.16, 2.35, 0);
  addBridgeSpan([[217.5, 219.5, 6.58], [217.5, 224.2]], 2.15, 0.04, false);

  // --- 2. Rustic Textured Bridges (100% OUTSIDE waterfall curtains — ZERO bridges dying inside falls!) ---
  // Ponte da Serra: dry Serra ridge (320, 268) -> dry east bank (314, 292)
  addBridgeSpan([[320, 268], [320, 276, 23.8], [318, 284, 24.4], [314, 292]], 2.15, 0.32, true);

  // Passarela do Cânion: bypasses Salto 1 cleanly along dry east bank -> base of Escada 1 at (342, 306)!
  addBridgeSpan([[314, 292], [328, 294, 25.2], [338, 299, 27.6], [342, 306]], 2.10, 0.22, true);

  // Ponte da Queda do Cipó: crosses the CALM 38m pool IN FRONT of Salto 2 -> dry west cliff base (296, 340)!
  addBridgeSpan([[331, 326], [316, 330, 40.5], [302, 335, 42.4], [296, 340]], 2.08, 0.34, true);

  // Ponte das Bromélias: crosses the CALM 60m pool WELL AHEAD (v=368..370) of Salto 3's v=379 curtain -> dry east rock (333, 370)!
  addBridgeSpan([[303, 368], [316, 369, 62.6], [328, 369, 62.8], [333, 370]], 2.08, 0.30, true);

  // --- 3. 3D Wooden Cliff Ladders & Anchored Climbing Ropes ---
  const climbs = [];

  function addLanding(pos, yaw) {
    const gY = pos.y - 2.6;
    addBox(woodDeckMat, pos, 2.35, 0.16, 2.15, yaw);
    for (const sx of [-0.96, 0.96]) for (const sz of [-0.86, 0.86]) {
      const px = pos.x + sx * Math.cos(yaw) + sz * Math.sin(yaw);
      const pz = pos.z - sx * Math.sin(yaw) + sz * Math.cos(yaw);
      // Cap pilings BELOW deck surface so ZERO stumps poke through the planks!
      addPost(new Vector3(px, gY, pz), new Vector3(px, pos.y - 0.08, pz), 0.078, woodDarkMat);
    }
  }

  function addLadderClimb(id, u0, v0, u1, v1, title) {
    const bot = ptAt(u0, v0, 0.12);
    const top = ptAt(u1, v1, 0.12);
    const yaw = Math.atan2(top.x - bot.x, top.z - bot.z);
    const perp = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const railHalf = 0.42;
    const len = bot.distanceTo(top);
    const rungs = Math.max(8, Math.round(len / 0.42));

    addLanding(bot, yaw);
    addLanding(top, yaw);

    for (const s of [-1, 1]) {
      const off = perp.clone().multiplyScalar(railHalf * s);
      addPost(bot.clone().add(off).add(new Vector3(0, -0.15, 0)), top.clone().add(off).add(new Vector3(0, 1.05, 0)), 0.068, woodDarkMat);
    }
    for (let i = 1; i < rungs; i++) {
      const mid = new Vector3().lerpVectors(bot, top, i / rungs);
      addPost(mid.clone().addScaledVector(perp, -railHalf), mid.clone().addScaledVector(perp, railHalf), 0.036, woodDeckMat);
    }
    addLanternOnPost(bot.clone().addScaledVector(perp, 0.98), yaw);
    addLanternOnPost(top.clone().addScaledVector(perp, -0.98), yaw + Math.PI);

    climbs.push({
      id, kind: 'ladder', bottom: bot, top, yaw,
      labelUp: `para subir a escada — ${title}`,
      labelDown: `para descer a escada — ${title}`,
      duration: Math.max(2.1, Math.min(4.8, len * 0.28)),
    });
  }

  function addRopeClimb(id, u0, v0, u1, v1, title, botYOff = 0.12) {
    const bot = ptAt(u0, v0, botYOff);
    const top = ptAt(u1, v1, 0.12);
    const yaw = Math.atan2(top.x - bot.x, top.z - bot.z);
    const perp = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const len = bot.distanceTo(top);

    addLanding(bot, yaw);
    addLanding(top, yaw);

    for (const s of [-0.62, 0.62]) {
      const stake = top.clone().addScaledVector(perp, s);
      addPost(stake.clone().add(new Vector3(0, -0.6, 0)), stake.clone().add(new Vector3(0, 1.35, 0)), 0.09, woodDarkMat);
    }
    addPost(
      top.clone().addScaledVector(perp, -0.72).add(new Vector3(0, 1.18, 0)),
      top.clone().addScaledVector(perp, 0.72).add(new Vector3(0, 1.18, 0)),
      0.072, woodDarkMat
    );

    const pts = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const p = new Vector3().lerpVectors(bot, top, t);
      p.y += 0.95 + Math.sin(t * Math.PI) * 0.55;
      p.x += Math.sin(t * Math.PI * 2.0) * 0.12;
      pts.push(p);
    }
    pts[7].y = top.y + 1.18;
    const curve = new CatmullRomCurve3(pts);
    const ropeRaw = new TubeGeometry(curve, 30, 0.070, 8, false);
    batches.get(ropeMat).push(prepGeo(ropeRaw));
    ropeRaw.dispose();

    const knots = Math.max(6, Math.round(len / 1.75));
    for (let i = 1; i < knots; i++) {
      const kp = curve.getPointAt(i / knots);
      addBox(ironMat, kp.clone().add(new Vector3(0, -0.04, 0)), 0.16, 0.14, 0.16);
    }
    addPost(bot.clone().add(new Vector3(0, -0.4, 0)), bot.clone().add(new Vector3(0, 1.25, 0)), 0.095, woodDarkMat);
    addLanternOnPost(bot.clone().addScaledVector(perp, -1.04), yaw);
    addLanternOnPost(top.clone().addScaledVector(perp, 1.04), yaw + Math.PI);

    climbs.push({
      id, kind: 'rope', bottom: bot, top, yaw, curve,
      labelUp: `para escalar pela corda — ${title}`,
      labelDown: `para descer pela corda — ${title}`,
      duration: Math.max(2.6, Math.min(6.2, len * 0.25)),
    });
  }

  // Dry-anchored climbing pitches 100% OUTSIDE all 3 waterfall curtains (zero drowning, zero clipping!)
  addLadderClimb('escada-1', 342, 306, 342, 314, 'Patamar da Corredeira');
  addRopeClimb('corda-1', 296, 340, 298, 355, 'Queda do Cipó', 0.4);
  addRopeClimb('corda-2', 333, 370, 336, 404, 'Grande Salto (Topo)', 0.4);

  // Merge EVERY geometry batch by material (turns hundreds of pieces into JUST 5 draw calls!)
  for (const [mat, list] of batches) {
    if (!list.length) continue;
    const merged = track(mergeGeometries(list, false));
    for (const g of list) g.dispose();
    const m = new Mesh(merged, mat);
    m.receiveShadow = mat !== glowMat;
    m.castShadow = false;
    group.add(m);
  }
  unitBox.dispose();
  unitCyl.dispose();

  // Single pooled PointLight (ALWAYS visible = ZERO shader recompilation!)
  const poolLight = new PointLight(0xffbe68, 0, 18, 1.8);
  poolLight.visible = true;
  group.add(poolLight);

  const look = new Vector3(), toward = new Vector3();

  function interaction(camera) {
    if (!group.visible) return null;
    const camPos = camera.position;
    camera.getWorldDirection(look);
    let best = null, bestD2 = 16.0;
    for (const c of climbs) {
      for (const isTop of [false, true]) {
        const anchor = isTop ? c.top : c.bottom;
        const d2 = camPos.distanceToSquared(anchor);
        if (d2 > bestD2) continue;
        toward.subVectors(anchor, camPos);
        if (Math.abs(toward.y) > 3.4) continue;
        toward.y = 0;
        const dot = toward.lengthSq() > 0.04 ? look.dot(toward.normalize()) : 1;
        if (dot > 0.25) {
          bestD2 = d2;
          best = {
            climb: c,
            climbDir: isTop ? -1 : 1,
            label: isTop ? c.labelDown : c.labelUp,
          };
        }
      }
    }
    if (best) return best;
    for (const lm of landmarks) {
      const d2 = camPos.distanceToSquared(lm.pos);
      if (d2 > lm.radius * lm.radius) continue;
      toward.subVectors(lm.pos, camPos);
      if (Math.abs(toward.y) > 2.6) continue;
      toward.y = 0;
      if (toward.lengthSq() < 0.04 || look.dot(toward.normalize()) > 0.35) {
        return { inspect: true, title: lm.title, text: lm.text, label: lm.label };
      }
    }
    return null;
  }

  function tick(daylight, eye) {
    const night = 1 - Math.max(0, Math.min(1, daylight));
    if (!group.visible || night < 0.05 || !eye || !lanternPositions.length) {
      poolLight.intensity = 0;
      return;
    }
    let nearest = null, bestD2 = 42 * 42;
    for (const lp of lanternPositions) {
      const d2 = lp.distanceToSquared(eye);
      if (d2 < bestD2) { bestD2 = d2; nearest = lp; }
    }
    if (nearest) {
      poolLight.position.copy(nearest);
      poolLight.intensity = night * 18;
    } else {
      poolLight.intensity = 0;
    }
  }

  function dispose() {
    for (const d of disposables) d.dispose?.();
    disposables.length = 0;
  }

  return { group, climbs, landmarks, interaction, tick, dispose };
}
