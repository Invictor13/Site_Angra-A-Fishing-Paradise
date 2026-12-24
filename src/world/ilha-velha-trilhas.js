import {
  BoxGeometry, BufferGeometry, CanvasTexture, CatmullRomCurve3, Color, DoubleSide,
  Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshDepthMaterial, MeshLambertMaterial, MeshStandardMaterial, NoColorSpace,
  Object3D, PlaneGeometry, Points, RepeatWrapping, RGBADepthPacking,
  ShaderMaterial, SRGBColorSpace, TextureLoader, Vector2, Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise, randomAt } from './seabed-field.js';
import { riverRows } from './ilha-velha-aguas.js';
import { buildTrailsAndClimbs } from './ilha-velha-escalada.js';
import { getSharedTexture } from './shared-textures.js';

// 8 dedicated high-resolution Atlantic Forest botanical textures (zero white halo!)
import fernUrl from '../../modelos/Ambientes/ilha-velha/mata/samambaia-xaxim.png';
import calatheaUrl from '../../modelos/Ambientes/ilha-velha/mata/caete-calateia.png';
import shrubUrl from '../../modelos/Ambientes/ilha-velha/mata/arbusto-mata.png';
import canopyUrl from '../../modelos/Ambientes/ilha-velha/mata/dossel-manaca.png';
import groundUrl from '../../modelos/Ambientes/ilha-velha/mata/rasteira-bromelia.png';
import taquaraUrl from '../../modelos/Ambientes/ilha-velha/mata/taquara-bambu.png';
import jucaraUrl from '../../modelos/Ambientes/ilha-velha/mata/palmeira-jucara.png';
import barkUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-musgo.jpg';
import soloBarroUrl from '../../modelos/Ambientes/ilha-velha/mata/solo-barro-raizes.jpg';
import soloSerapilheiraUrl from '../../modelos/Ambientes/ilha-velha/mata/solo-serapilheira.jpg';
import soloMusgoUrl from '../../modelos/Ambientes/ilha-velha/mata/solo-musgo-humus.jpg';
import raboUrl from '../../modelos/Ambientes/ilha-velha/mata/rabo-de-gato.png';
import peperomiaUrl from '../../modelos/Ambientes/ilha-velha/mata/peperomia-listrada.png';

const { sin, cos, abs, min, max, hypot, atan2, PI, sqrt, floor } = Math;

export const FOREST_TRAILS = [
  {
    id: 'oeste',
    hasRibbon: true,
    baseWidth: 1.60,
    pts: [
      [382, 105], [368, 110], [352, 116], [334, 124], [312, 135],
      [288, 149], [262, 165], [236, 178], [220, 184], [209, 187.8],
    ],
    cobble: [[0.44, 0.62]],
    bamboo: [[0.12, 0.42], [0.74, 0.88]],
    clay: [[0.56, 0.94]],
    mossCenter: [[0.20, 0.40], [0.68, 0.82]],
    blazes: [0.07, 0.36, 0.68, 0.88],
    clearing: [0.0, 0.06, 0.92, 1.0],
  },
  {
    // Follows the existing rustic wooden lakeside boardwalk (keep planks unobstructed!).
    id: 'margem',
    hasRibbon: false,
    baseWidth: 2.25,
    pts: [
      [165, 215], [174, 216], [186, 221.5], [199, 223], [212, 221], [218, 220], [218, 227],
    ],
    cobble: [], bamboo: [], clay: [], mossCenter: [], blazes: [], clearing: [0.0, 1.0],
  },
  {
    id: 'leste',
    hasRibbon: true,
    baseWidth: 1.50,
    pts: [
      [536, 136], [547, 143], [558, 150], [574, 160], [594, 171],
      [616, 184], [632, 191.5], [642, 195],
      [656, 204], [672, 216], [690, 224], [708, 232], [722, 246], [728, 262],
    ],
    cobble: [[0.28, 0.42]],
    bamboo: [[0.14, 0.34], [0.58, 0.80]],
    clay: [[0.36, 0.92]],
    mossCenter: [[0.16, 0.32]],
    blazes: [0.08, 0.34, 0.62, 0.86],
    clearing: [0.0, 0.05, 0.92, 1.0],
  },
  {
    // Trilha da Foz do Mangue -> Mirante do Mangue (west coastal headland)
    id: 'mangue',
    hasRibbon: true,
    baseWidth: 1.45,
    pts: [
      [153.5, 193], [144, 189], [132, 186], [124, 180],
    ],
    cobble: [], bamboo: [], clay: [[0.1, 0.9]], mossCenter: [[0.2, 0.7]], blazes: [0.5], clearing: [0.0, 0.1, 0.82, 1.0],
  },
  {
    // Trilha da Ponta Nordeste -> Mirante dos Pescadores (coastal bluff east of village)
    id: 'costa_leste',
    hasRibbon: true,
    baseWidth: 1.42,
    pts: [
      [536, 136], [552, 140], [568, 144], [584, 146], [600, 148], [614, 154],
    ],
    cobble: [[0.25, 0.45]], bamboo: [[0.55, 0.82]], clay: [[0.15, 0.92]], mossCenter: [], blazes: [0.32, 0.74], clearing: [0.0, 0.08, 0.88, 1.0],
  },
  {
    // Loop da Serra: behind the chapel -> gentle ridge (max 12°, 100% dry!) -> Ponte da Serra!
    id: 'serra',
    hasRibbon: true,
    baseWidth: 1.48,
    pts: [
      [449, 158], [449, 174], [444, 192], [428, 208], [404, 222],
      [376, 236], [352, 248], [334, 258], [320, 268],
    ],
    cobble: [[0.12, 0.28]], bamboo: [[0.34, 0.56]], clay: [[0.20, 0.95]], mossCenter: [[0.42, 0.78]], blazes: [0.15, 0.45, 0.76], clearing: [0.0, 0.06, 0.92, 1.0],
  },
  {
    // Waterfall Trail Patamar 1: dry south-east bank (max 18°, ZERO river wading!) -> Ponte da Serra / Passarela do Cânion
    id: 'cachoeira_base',
    hasRibbon: true,
    baseWidth: 1.48,
    pts: [
      [217.5, 224], [228, 228], [239, 232], [249, 238], [254, 248], [260, 259],
      [270, 268], [284, 276], [299, 283], [314, 292],
    ],
    cobble: [[0.16, 0.34], [0.68, 0.86]], bamboo: [[0.38, 0.58]], clay: [[0.12, 0.92]], mossCenter: [[0.28, 0.72]], blazes: [0.14, 0.50, 0.86], clearing: [0.0, 0.05, 0.94, 1.0],
  },
  {
    // Waterfall Trail Patamar 2: flat dry terrace (~38-39m) -> Ponte da Queda do Cipó
    id: 'cachoeira_m2',
    hasRibbon: true,
    baseWidth: 1.48,
    pts: [[342, 314], [339, 319], [335, 323], [331, 326]],
    cobble: [[0.2, 0.8]], bamboo: [], clay: [], mossCenter: [[0.2, 0.8]], blazes: [0.5], clearing: [0.0, 0.15, 0.85, 1.0],
  },
  {
    // Waterfall Trail Patamar 3: flat dry west terrace (~59-61m!) -> Ponte das Bromélias
    id: 'cachoeira_m3',
    hasRibbon: true,
    baseWidth: 1.48,
    pts: [[298, 355], [300, 360], [302, 364], [303, 368]],
    cobble: [[0.15, 0.75]], bamboo: [], clay: [], mossCenter: [[0.25, 0.8]], blazes: [0.5], clearing: [0.0, 0.15, 0.85, 1.0],
  },
  {
    // Waterfall Summit Trail: gentle dry ridge (107-110m, max 17°!) -> Mirante do Topo da Cachoeira
    id: 'cachoeira_topo',
    hasRibbon: true,
    baseWidth: 1.55,
    pts: [[336, 404], [335, 409], [334, 415], [332, 420]],
    cobble: [[0.2, 0.8]], bamboo: [], clay: [], mossCenter: [], blazes: [], clearing: [0.0, 1.0],
  },
];

const BRIDGE_CORRIDOR = [[165, 197.5], [165, 216.5]];
const RAMP_A_CORRIDOR = [[152.5, 192.5], [155.5, 194.2], [165, 198.5]];
const RAMP_B_CORRIDOR = [
  [165, 198.5], [172, 198.8], [178.5, 197.2], [184.5, 194.2],
  [190.5, 190.8], [196.5, 188.5], [202.5, 187.5], [209.5, 187.8],
];
const SERRA_BRIDGE = [[320, 268], [320, 276], [318, 284], [314, 292]];
const CANYON_WALK = [[314, 292], [328, 294], [338, 299], [342, 306]];
const CIPO_BRIDGE = [[331, 326], [316, 330], [302, 335], [296, 340]];
const BROM_BRIDGE = [[303, 368], [316, 369], [328, 369], [333, 370]];

function distToPolyline(u, v, pts) {
  let best2 = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const x0 = pts[i - 1][0], z0 = pts[i - 1][1];
    const dx = pts[i][0] - x0, dz = pts[i][1] - z0;
    const d2 = dx * dx + dz * dz;
    const t = d2 > 1e-6 ? max(0, min(1, ((u - x0) * dx + (v - z0) * dz) / d2)) : 0;
    const px = u - x0 - t * dx, pz = v - z0 - t * dz;
    const dist2 = px * px + pz * pz;
    if (dist2 < best2) best2 = dist2;
  }
  return sqrt(best2);
}

function computeBBox(pts) {
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const u = pts[i][0], v = pts[i][1];
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  return { pts, minU, maxU, minV, maxV };
}

const TRAIL_BBOXES = [
  computeBBox(BRIDGE_CORRIDOR),
  computeBBox(RAMP_A_CORRIDOR),
  computeBBox(RAMP_B_CORRIDOR),
  computeBBox(SERRA_BRIDGE),
  computeBBox(CANYON_WALK),
  computeBBox(CIPO_BRIDGE),
  computeBBox(BROM_BRIDGE),
  ...FOREST_TRAILS.map(t => computeBBox(t.pts)),
];

function bboxLowerBound(u, v, b) {
  const dx = u < b.minU ? b.minU - u : u > b.maxU ? u - b.maxU : 0;
  const dz = v < b.minV ? b.minV - v : v > b.maxV ? v - b.maxV : 0;
  return dx * dx + dz * dz;
}

/** Shortest horizontal distance (metres) in survey (u,v) space to any trail, bridge, boardwalk or veranda. */
export function distToForestTrail(u, v) {
  let best2 = Infinity;
  for (let i = 0; i < TRAIL_BBOXES.length; i++) {
    const b = TRAIL_BBOXES[i];
    if (bboxLowerBound(u, v, b) >= best2) continue;
    const pts = b.pts;
    for (let j = 1; j < pts.length; j++) {
      const x0 = pts[j - 1][0], z0 = pts[j - 1][1];
      const dx = pts[j][0] - x0, dz = pts[j][1] - z0;
      const d2 = dx * dx + dz * dz;
      const t = d2 > 1e-6 ? max(0, min(1, ((u - x0) * dx + (v - z0) * dz) / d2)) : 0;
      const px = u - x0 - t * dx, pz = v - z0 - t * dz;
      const dist2 = px * px + pz * pz;
      if (dist2 < best2) best2 = dist2;
    }
  }
  const best = sqrt(best2);
  const padD = hypot(u - 211.5, v - 225.5) - 4.6;
  return padD < best ? max(0, padD) : best;
}

function distToRiverChannel(u, v) {
  let best = Infinity;
  for (let i = 0; i < riverRows.length; i++) {
    const row = riverRows[i];
    const d = hypot(u - row[0], v - row[1]) - row[5];
    if (d < best) best = d;
  }
  return best;
}

function rangeWeight(t, ranges, feather = 0.05) {
  let best = 0;
  for (let i = 0; i < (ranges?.length ?? 0); i++) {
    const a = ranges[i][0], b = ranges[i][1];
    const wIn = max(0, min(1, (t - (a - feather)) / max(0.001, feather)));
    const wOut = max(0, min(1, ((b + feather) - t) / max(0.001, feather)));
    const w = min(wIn, wOut);
    if (w > best) best = w;
  }
  return best * best * (3 - 2 * best);
}

function clearingWeight(t, clearing) {
  if (!clearing) return 0;
  let best = 0;
  for (let i = 0; i < clearing.length; i += 2) {
    const a = clearing[i], b = clearing[i + 1];
    if (t >= a && t <= b) {
      const m = (a + b) * 0.5, half = max(0.01, (b - a) * 0.5);
      const w = 1 - abs(t - m) / half;
      if (w > best) best = w;
    }
  }
  return best * best * (3 - 2 * best);
}

function smoothstep(a, b, x) {
  const t = max(0, min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function powClamp(t, a, b) {
  return max(0, min(1, (t - a) / (b - a)));
}

function toWorldXZ(u, v, O, F) {
  return [
    O.x + (v - 46) * F.x - (u - 429) * F.z,
    O.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
}

function toSurveyUV(x, z, O, F) {
  const dx = x - O.x, dz = z - O.z;
  return [429 - F.z * dx + F.x * dz, 46 + F.x * dx + F.z * dz];
}

function makeRng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleTrail(spec, O, F, sea, survey, spacing = 1.05) {
  const controlPts = spec.pts.map(([u, v]) => new Vector3(u, 0, v));
  const curve = new CatmullRomCurve3(controlPts, false, 'catmullrom', 0.5);
  const totalLen = curve.getLength();
  const count = max(14, Math.round(totalLen / spacing));
  const samples = [];
  for (let i = 0; i <= count; i++) {
    const frac = i / count;
    const pt = curve.getPointAt(frac);
    const tg = curve.getTangentAt(frac);
    const len2 = max(1e-5, hypot(tg.x, tg.z));
    const tu = tg.x / len2, tv = tg.z / len2;
    const [wx0, wz0] = toWorldXZ(pt.x, pt.z, O, F);
    const [fx, fz] = toWorldXZ(pt.x + tu, pt.z + tv, O, F);
    const dx = fx - wx0, dz = fz - wz0;
    const wLen = max(1e-5, hypot(dx, dz));
    const tx = dx / wLen, tz = dz / wLen;
    const rx = -tz, rz = tx;
    const endMask = sin(frac * PI) * (spec.id === 'oeste' && frac > 0.78 ? 0 : 1);
    const meander = spec.hasRibbon
      ? (0.32 * sin(frac * totalLen * 0.16 + 0.9) + 0.20 * sin(frac * totalLen * 0.35 + 2.4)) * endMask
      : 0;
    const wx = wx0 + rx * meander;
    const wz = wz0 + rz * meander;
    const h = survey(wx, wz) ?? 0;
    const sand = survey(wx, wz, null, true) ?? 0;
    const [su, sv] = toSurveyUV(wx, wz, O, F);
    samples.push({
      u: su, v: sv, s: frac * totalLen, frac,
      x: wx, y: sea + h, z: wz, h, sand,
      tx, tz, rx, rz, slope: 0,
      cobble: rangeWeight(frac, spec.cobble, 0.045),
      bamboo: rangeWeight(frac, spec.bamboo, 0.06),
      clay: rangeWeight(frac, spec.clay, 0.07),
      mossCenter: rangeWeight(frac, spec.mossCenter, 0.06),
      clearing: clearingWeight(frac, spec.clearing),
    });
  }
  for (let i = 1; i < samples.length - 1; i++) {
    const ds = max(0.1, samples[i + 1].s - samples[i - 1].s);
    samples[i].slope = (samples[i + 1].h - samples[i - 1].h) / ds;
  }
  return { spec, samples, totalLen };
}

// ---------------------------------------------------------------------------
// Seamless 512x512 Soil, Leaf-Litter & Derived Normal Map Textures
// ---------------------------------------------------------------------------
function configureTex(canvas, srgb = true, repeat = false) {
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function drawTiledLeaf(ctx, size, cx, cy, ang, len, wid, r, g, b, alpha = 1, hCtx = null, hVal = 190) {
  for (let ox = -size; ox <= size; ox += size) {
    for (let oy = -size; oy <= size; oy += size) {
      const px = cx + ox, py = cy + oy;
      if (px + len < 0 || px - len > size || py + len < 0 || py - len > size) continue;
      ctx.save();
      ctx.translate(px, py); ctx.rotate(ang); ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10,6,3,0.48)';
      ctx.beginPath(); ctx.ellipse(2.2, 2.2, len * 0.54, wid * 0.54, 0, 0, PI * 2); ctx.fill();
      const grad = ctx.createLinearGradient(-len * 0.5, 0, len * 0.5, 0);
      grad.addColorStop(0, `rgb(${max(8, r - 22)},${max(5, g - 16)},${max(3, b - 12)})`);
      grad.addColorStop(0.55, `rgb(${r},${g},${b})`);
      grad.addColorStop(1, `rgb(${min(255, r + 24)},${min(255, g + 18)},${min(255, b + 10)})`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.bezierCurveTo(-len * 0.2, -wid * 0.85, len * 0.28, -wid * 0.72, len * 0.52, 0);
      ctx.bezierCurveTo(len * 0.28, wid * 0.72, -len * 0.2, wid * 0.85, -len * 0.5, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgba(${min(255, r + 32)},${min(255, g + 24)},${min(255, b + 12)},0.42)`;
      ctx.lineWidth = 0.85;
      ctx.beginPath(); ctx.moveTo(-len * 0.42, 0); ctx.lineTo(len * 0.42, 0); ctx.stroke();
      ctx.restore();
      if (hCtx) {
        hCtx.save(); hCtx.translate(px, py); hCtx.rotate(ang);
        hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
        hCtx.beginPath();
        hCtx.moveTo(-len * 0.5, 0);
        hCtx.bezierCurveTo(-len * 0.2, -wid * 0.85, len * 0.28, -wid * 0.72, len * 0.52, 0);
        hCtx.bezierCurveTo(len * 0.28, wid * 0.72, -len * 0.2, wid * 0.85, -len * 0.5, 0);
        hCtx.closePath(); hCtx.fill(); hCtx.restore();
      }
    }
  }
}

function heightCanvasToNormalCanvas(hCanvas, strength = 2.8) {
  const S = hCanvas.width;
  const hData = hCanvas.getContext('2d').getImageData(0, 0, S, S).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = nCanvas.height = S;
  const nCtx = nCanvas.getContext('2d');
  const out = nCtx.createImageData(S, S);
  const od = out.data;
  const sample = (x, y) => hData[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const inv = 1 / sqrt(dx * dx + dy * dy + 1);
      const i = (y * S + x) * 4;
      od[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      od[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      od[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      od[i + 3] = 255;
    }
  }
  nCtx.putImageData(out, 0, 0);
  return nCanvas;
}

function makeSoilTextures() {
  if (typeof document === 'undefined') return { dirtTex: null, litterTex: null, soilNormalTex: null };
  const S = 512;
  const cH = document.createElement('canvas');
  cH.width = cH.height = S;
  const h = cH.getContext('2d');
  h.fillStyle = '#555555'; h.fillRect(0, 0, S, S);
  const stamp = (ctx, x, y, rad, fill) => {
    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        const px = x + ox, py = y + oy;
        if (px + rad < 0 || px - rad > S || py + rad < 0 || py - rad > S) continue;
        ctx.fillStyle = fill;
        ctx.beginPath(); ctx.arc(px, py, rad, 0, PI * 2); ctx.fill();
      }
    }
  };
  const cDirt = document.createElement('canvas');
  cDirt.width = cDirt.height = S;
  const d = cDirt.getContext('2d');
  const rng = makeRng(0x41a7e2);
  d.fillStyle = '#4e3120'; d.fillRect(0, 0, S, S);
  for (let i = 0; i < 180; i++) {
    const x = rng() * S, y = rng() * S, rad = 18 + rng() * 54, warm = rng();
    stamp(d, x, y, rad, `rgba(${Math.round(52 + warm * 54)},${Math.round(32 + warm * 32)},${Math.round(19 + warm * 18)},0.18)`);
    const hv = Math.round(68 + warm * 46);
    stamp(h, x, y, rad * 0.7, `rgba(${hv},${hv},${hv},0.18)`);
  }
  for (let i = 0; i < 5200; i++) {
    const x = rng() * S, y = rng() * S, rad = 0.8 + rng() * 2.8, v = rng();
    if (v < 0.36) { stamp(d, x, y, rad, 'rgba(26,16,9,0.46)'); stamp(h, x, y, rad, 'rgba(30,30,30,0.42)'); }
    else if (v < 0.74) { stamp(d, x, y, rad, 'rgba(110,72,44,0.34)'); stamp(h, x, y, rad, 'rgba(165,165,165,0.34)'); }
    else { stamp(d, x, y, rad, 'rgba(154,136,112,0.36)'); stamp(h, x, y, rad, 'rgba(220,220,220,0.48)'); }
  }
  for (let i = 0; i < 190; i++) {
    const x = rng() * S, y = rng() * S, rad = 2.0 + rng() * 4.5, shade = Math.round(78 + rng() * 72);
    stamp(d, x, y, rad, `rgba(${shade},${shade - 6},${shade - 12},0.58)`);
    stamp(h, x, y, rad, 'rgba(232,232,232,0.65)');
  }
  const leafPal = [[88, 52, 26], [108, 66, 32], [68, 40, 20], [126, 80, 38], [148, 96, 44]];
  for (let i = 0; i < 130; i++) {
    const [r, g, b] = leafPal[i % leafPal.length];
    drawTiledLeaf(d, S, rng() * S, rng() * S, rng() * PI * 2, 11 + rng() * 16, 4.5 + rng() * 6, r, g, b, 0.88, h, 180 + floor(rng() * 55));
  }
  const cLit = document.createElement('canvas');
  cLit.width = cLit.height = S;
  const l = cLit.getContext('2d');
  const rngL = makeRng(0x7c93b1);
  l.fillStyle = '#24180f'; l.fillRect(0, 0, S, S);
  for (let i = 0; i < 200; i++) {
    stamp(l, rngL() * S, rngL() * S, 14 + rngL() * 40, rngL() < 0.5 ? 'rgba(20,13,8,0.40)' : 'rgba(54,36,20,0.32)');
  }
  for (let i = 0; i < 75; i++) {
    const x0 = rngL() * S, y0 = rngL() * S, a = rngL() * PI * 2, len = 24 + rngL() * 54;
    for (let ox = -S; ox <= S; ox += S) {
      for (let oy = -S; oy <= S; oy += S) {
        const px = x0 + ox, py = y0 + oy;
        if (px + len < 0 || px - len > S || py + len < 0 || py - len > S) continue;
        l.strokeStyle = i % 2 ? 'rgba(38,26,15,0.86)' : 'rgba(66,46,27,0.78)';
        l.lineWidth = 1.6 + rngL() * 2.4;
        l.beginPath(); l.moveTo(px, py); l.lineTo(px + cos(a) * len, py + sin(a) * len); l.stroke();
      }
    }
  }
  const litPal = [[72, 44, 22], [96, 58, 28], [116, 72, 34], [58, 36, 18], [136, 86, 40], [84, 52, 26], [68, 48, 24], [108, 68, 36], [156, 108, 48]];
  for (let i = 0; i < 620; i++) {
    const [r, g, b] = litPal[floor(rngL() * litPal.length)];
    drawTiledLeaf(l, S, rngL() * S, rngL() * S, rngL() * PI * 2, 13 + rngL() * 22, 5.5 + rngL() * 9, r, g, b, 0.94);
  }
  for (let i = 0; i < 28; i++) {
    drawTiledLeaf(l, S, rngL() * S, rngL() * S, rngL() * PI * 2, 14 + rngL() * 14, 6 + rngL() * 5, 58, 86, 38, 0.85);
  }
  return {
    dirtTex: configureTex(cDirt, true, true),
    litterTex: configureTex(cLit, true, true),
    soilNormalTex: configureTex(heightCanvasToNormalCanvas(cH, 2.8), false, true),
  };
}

function makeBlazeTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#e5e2d5';
  ctx.beginPath(); ctx.roundRect(14, 14, 100, 100, 10); ctx.fill();
  for (let i = 0; i < 180; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(54,68,36,0.28)' : 'rgba(84,74,58,0.20)';
    ctx.beginPath();
    ctx.arc(14 + randomAt(i, 1, 901) * 100, 14 + randomAt(i, 2, 902) * 100, 1 + randomAt(i, 3, 903) * 3.5, 0, PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#1f6da8';
  ctx.beginPath(); ctx.moveTo(64, 30); ctx.lineTo(98, 94); ctx.lineTo(30, 94); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(64, 64, 36, 64, 64, 66);
  grad.addColorStop(0, 'rgba(0,0,0,1)');
  grad.addColorStop(0.84, 'rgba(0,0,0,0.92)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
  return configureTex(c, true, false);
}

function pushQuadUV(pos, uv, a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
  pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
}

// ---------------------------------------------------------------------------
// 1. Trail Ground Ribbon (normal-mapped earth, leaf litter, moss crest & dappled sunlight)
// ---------------------------------------------------------------------------
function buildTrailRibbons(trails, sea, survey, dirtTex, litterTex, mossTex, soilNormalTex) {
  const pos = [], norm = [], uv = [], meta = [], meta2 = [], idx = [];
  const crossProfile = [-1.0, -0.76, -0.50, -0.24, 0.0, 0.24, 0.50, 0.76, 1.0];
  let baseVert = 0;

  for (let ti = 0; ti < trails.length; ti++) {
    const { spec, samples } = trails[ti];
    if (!spec.hasRibbon) continue;
    const halfBase = spec.baseWidth * 0.5;
    const cols = crossProfile.length;

    for (let i = 0; i < samples.length; i++) {
      const sp = samples[i];
      const breath = 0.88 + 0.20 * sin(sp.s * 0.16 + ti * 1.9) + 0.12 * sin(sp.s * 0.43 + ti * 0.7);
      const halfSpan = halfBase * breath * 1.85;
      const endFade = spec.id === 'oeste' && i > samples.length - 18
        ? min(1, i / 4.5)
        : min(1, i / 4.5, (samples.length - 1 - i) / 6.0);
      const beachFade = sp.h < 3.6 ? (1.0 - smoothstep(0.28, 0.68, sp.sand)) : 1.0;
      const keep = endFade * beachFade;

      for (let j = 0; j < cols; j++) {
        const tNorm = crossProfile[j];
        const absT = abs(tNorm);
        const wx = sp.x + sp.rx * (tNorm * halfSpan);
        const wz = sp.z + sp.rz * (tNorm * halfSpan);
        const rawH = sea + (survey(wx, wz) ?? sp.h);
        const centerH = sp.y;
        const clampedH = centerH + max(-0.26, min(0.26, rawH - centerH));
        const rut = Math.exp(-Math.pow((absT - 0.22) / 0.18, 2)) * 0.020;
        const crown = Math.exp(-Math.pow(absT / 0.28, 2)) * 0.024;
        const bridgeLift = spec.id === 'oeste' && sp.u < 224 ? 0.06 : 0.0;
        const lift = (0.042 + bridgeLift + crown - rut) * smoothstep(0.0, 0.3, keep);

        pos.push(wx, clampedH + lift, wz);
        norm.push(0, 1, 0);
        uv.push(tNorm * halfSpan * 0.62, sp.s * 0.62);
        meta.push(tNorm, keep, sp.mossCenter, sp.clay);
        meta2.push(sp.clearing, sp.cobble);
      }
      if (i > 0) {
        const row0 = baseVert + (i - 1) * cols;
        const row1 = baseVert + i * cols;
        for (let j = 0; j < cols - 1; j++) {
          const a = row0 + j, b = a + 1, c = row1 + j + 1, d = row1 + j;
          idx.push(a, b, c, a, c, d);
        }
      }
    }
    baseVert += samples.length * cols;
  }

  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new Float32BufferAttribute(norm, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.setAttribute('aTrail', new Float32BufferAttribute(meta, 4));
  geo.setAttribute('aTrailEx', new Float32BufferAttribute(meta2, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new MeshStandardMaterial({
    map: dirtTex,
    normalMap: soilNormalTex,
    normalScale: new Vector2(1.5, 1.5),
    roughness: 0.90,
    metalness: 0.0,
    alphaTest: 0.42,
    transparent: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });

  mat.onBeforeCompile = shader => {
    shader.uniforms.uLitterMap = { value: litterTex };
    shader.uniforms.uHasLitter = { value: litterTex ? 1.0 : 0.0 };
    shader.uniforms.uMossMap = { value: mossTex };
    shader.uniforms.uHasMoss = { value: mossTex ? 1.0 : 0.0 };
    shader.vertexShader = `
      attribute vec4 aTrail; attribute vec2 aTrailEx;
      varying vec4 vTr; varying vec2 vTrEx; varying vec3 vTrW;
    ` + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vTr = aTrail; vTrEx = aTrailEx; vTrW = (modelMatrix * vec4(transformed, 1.0)).xyz;`
    );
    shader.fragmentShader = `
      uniform sampler2D uLitterMap; uniform float uHasLitter;
      uniform sampler2D uMossMap; uniform float uHasMoss;
      varying vec4 vTr; varying vec2 vTrEx; varying vec3 vTrW;
      float ftHash(vec2 p){ vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973)); n+=dot(n,n.yzx+33.33); return fract((n.x+n.y)*n.z); }
      float ftNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(ftHash(i),ftHash(i+vec2(1.,0.)),f.x),mix(ftHash(i+vec2(0.,1.)),ftHash(i+vec2(1.,1.)),f.x),f.y); }
      float ftFbm(vec2 p){ return ftNoise(p)*.52+ftNoise(p*2.13+vec2(3.7,1.4))*.28+ftNoise(p*4.41+vec2(7.1,5.2))*.20; }
    ` + shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      vec2 wP = vTrW.xz;
      float absT = abs(vTr.x), keepMask = vTr.y, mossCW = vTr.z, clayW = vTr.w, clearW = vTrEx.x, cobbleW = vTrEx.y;
      float warpA = ftFbm(wP * 0.45) - 0.5, warpB = ftFbm(wP * 1.18 + vec2(5.3, 2.7)) - 0.5, warpC = ftNoise(wP * 4.8) - 0.5;
      float tWarp = absT + warpA * 0.34 + warpB * 0.24 + warpC * 0.14;
      diffuseColor.a = (1.0 - smoothstep(0.58, 0.96, tWarp)) * smoothstep(0.08, 0.68, keepMask + warpA * 0.35 + warpB * 0.22);

      float nMac = ftFbm(wP * 0.34 + vec2(warpA, warpB) * 0.8), nMed = ftFbm(wP * 1.85 + vec2(4.2, 1.9)), nFine = ftNoise(wP * 12.0);
      vec3 clayTint = mix(vec3(0.95, 0.88, 0.80), vec3(0.96, 0.60, 0.42), clamp(clayW * 0.72 + nMac * 0.30, 0.0, 1.0));
      vec3 soil = diffuseColor.rgb * clayTint;
      soil *= 1.0 - smoothstep(0.46, 0.82, nMac * 0.65 + nMed * 0.35) * (1.0 - clearW * 0.6) * 0.30;

      if (uHasLitter > 0.5) {
        vec3 litCol = texture2D(uLitterMap, wP * 0.66 + vec2(warpA, warpB) * 0.14).rgb;
        soil = mix(soil, litCol, clamp(max(smoothstep(0.18, 0.62, tWarp) * 0.98, smoothstep(0.36, 0.74, nMac * 0.55 + nMed * 0.45) * (0.34 + 0.62 * clayW)), 0.0, 1.0));
      }
      vec3 mossSample = uHasMoss > 0.5 ? texture2D(uMossMap, wP * 0.72 + vec2(warpA, warpB) * 0.12).rgb : vec3(0.11, 0.18, 0.04);
      float centerCrest = (1.0 - smoothstep(0.06, 0.24, absT + warpB * 0.12)) * mossCW * smoothstep(0.32, 0.72, nMed + 0.22);
      soil = mix(soil, mossSample * 1.18, centerCrest * 0.90);
      float mossNoise = nMac * 0.42 + nMed * 0.38 + nFine * 0.20;
      float mossW = max(smoothstep(0.56, 0.84, mossNoise) * smoothstep(0.30, 0.78, tWarp) * 0.72, cobbleW * smoothstep(0.38, 0.74, mossNoise) * 0.82);
      soil = mix(soil, mossSample, mossW);
      float sunSpot = smoothstep(0.48, 0.76, ftNoise(wP * 0.36 + vec2(1.3, 4.1)) * 0.48 + ftNoise(wP * 0.95 - vec2(2.7, 0.8)) * 0.34 + ftNoise(wP * 2.10 + vec2(0.4, -3.2)) * 0.18 + clearW * 0.46);
      diffuseColor.rgb = soil * mix(vec3(0.42, 0.50, 0.46), vec3(1.52, 1.30, 0.88), sunSpot);`
    ).replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      float dR = ftFbm(vTrW.xz * 0.45) * 0.65 + ftNoise(vTrW.xz * 2.3) * 0.35;
      float wetTrail = smoothstep(0.54, 0.82, dR) * (1.0 - smoothstep(0.40, 0.78, abs(vTr.x)));
      roughnessFactor = clamp(0.92 - wetTrail * 0.48, 0.42, 0.95);`
    );
  };
  mat.customProgramCacheKey = () => 'ilha-velha-forest-trail-v6';

  const mesh = new Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = false;
  mesh.name = 'Ilha Velha · Leito das Trilhas';
  return mesh;
}

// ---------------------------------------------------------------------------
// 2. Species Geometries — EACH paired with its OWN high-res cutout texture!
// ---------------------------------------------------------------------------

// Rasteira (creeping fern + shade-grass + warm rust bromeliad rosette — curved low 3D dome)
function makeGroundcoverGeo() {
  const pos = [], uv = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * PI + 0.18;
    const hw = 0.56, h = 0.62 + (i % 2) * 0.12;
    const dx = cos(a) * hw, dz = sin(a) * hw, rx = -sin(a) * 0.14, rz = cos(a) * 0.14;
    // Slight 2-segment bow so it looks full from every angle (even looking straight down!)
    pushQuadUV(pos, uv, [-dx, -0.02, -dz], [dx, -0.02, dz], [dx + rx, h * 0.55, dz + rz], [-dx + rx, h * 0.55, -dz + rz], 0, 0, 1, 0.55);
    pushQuadUV(pos, uv, [-dx + rx, h * 0.55, -dz + rz], [dx + rx, h * 0.55, dz + rz], [dx - rx * 0.3, h, dz - rz * 0.3], [-dx - rx * 0.3, h, -dz - rz * 0.3], 0, 0.55, 1, 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// 3D Atlantic Forest rainforest mushroom cluster (amber/cream/terracotta caps + slender stems!)
function makeMushroomClusterGeo() {
  const pos = [], col = [];
  const c = new Color();
  const pushTri = (a, b, d, hex) => {
    pos.push(...a, ...b, ...d);
    c.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  const caps = [
    [0.0, 0.14, 0.0, 0.068, 0.036, 0xc87d3b, 0x7c4b24],
    [0.075, 0.095, 0.045, 0.046, 0.026, 0xdfa966, 0x8f6234],
    [-0.065, 0.11, 0.055, 0.052, 0.028, 0xb55732, 0x6c3520],
    [-0.04, 0.07, -0.065, 0.036, 0.020, 0xe8d5b0, 0x9b8764],
    [0.055, 0.065, -0.055, 0.034, 0.019, 0xd48e48, 0x82552b],
  ];
  const sides = 7;
  for (const [ox, h, oz, rad, capH, topHex, gillHex] of caps) {
    // Slender curved stem
    const sr = rad * 0.22;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * PI * 2, a1 = ((i + 1) / sides) * PI * 2;
      const p0 = [ox + cos(a0) * sr, -0.01, oz + sin(a0) * sr];
      const p1 = [ox + cos(a1) * sr, -0.01, oz + sin(a1) * sr];
      const p2 = [ox + cos(a1) * sr * 0.72, h, oz + sin(a1) * sr * 0.72];
      const p3 = [ox + cos(a0) * sr * 0.72, h, oz + sin(a0) * sr * 0.72];
      pushTri(p0, p3, p2, 0xdcd1b8);
      pushTri(p0, p2, p1, 0xcabca0);
    }
    // Domed cap + darker underside gill cone
    const apex = [ox, h + capH, oz];
    const gillC = [ox, h - 0.004, oz];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * PI * 2, a1 = ((i + 1) / sides) * PI * 2;
      const m0 = [ox + cos(a0) * rad * 0.62, h + capH * 0.72, oz + sin(a0) * rad * 0.62];
      const m1 = [ox + cos(a1) * rad * 0.62, h + capH * 0.72, oz + sin(a1) * rad * 0.62];
      const r0 = [ox + cos(a0) * rad, h, oz + sin(a0) * rad];
      const r1 = [ox + cos(a1) * rad, h, oz + sin(a1) * rad];
      pushTri(apex, m1, m0, topHex);
      pushTri(m0, m1, r1, topHex);
      pushTri(m0, r1, r0, topHex);
      pushTri(gillC, r0, r1, gillHex);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// Muda / samambaia baixa (espécie nova 2026-12-22, catálogo Natureza:
// arbustos/muda-samambaia) — card cruzado baixo com a textura da samambaia,
// preenchendo o sub-bosque baixo entre a rasteira e os arbustos.
function makeSeedlingGeo() {
  const pos = [], uv = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI + 0.32;
    const hw = 0.34 + (i % 2) * 0.08, h = 0.52 + (i % 2) * 0.16;
    const dx = cos(a) * hw, dz = sin(a) * hw, rx = -sin(a) * 0.10, rz = cos(a) * 0.10;
    pushQuadUV(pos, uv, [-dx, -0.02, -dz], [dx, -0.02, dz], [dx + rx, h * 0.6, dz + rz], [-dx + rx, h * 0.6, -dz + rz], 0.08, 0.05, 0.92, 0.62);
    pushQuadUV(pos, uv, [-dx + rx, h * 0.6, -dz + rz], [dx + rx, h * 0.6, dz + rz], [dx - rx * 0.4, h, dz - rz * 0.4], [-dx - rx * 0.4, h, -dz - rz * 0.4], 0.08, 0.62, 0.92, 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// Low creeping groundcover dome (used for rabo-de-gato & silver-striped peperomia)
function makeLowCarpetGeo(height = 0.44, halfW = 0.62) {
  const pos = [], uv = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI + 0.15;
    const dx = cos(a) * halfW, dz = sin(a) * halfW;
    const rx = -sin(a) * 0.12, rz = cos(a) * 0.12;
    pushQuadUV(pos, uv, [-dx, -0.02, -dz], [dx, -0.02, dz], [dx + rx, height, dz + rz], [-dx + rx, height, -dz + rz], 0, 0, 1, 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// 3D sculpted Dichorisandra thyrsiflora (blue ginger) accent clump — royal indigo spikes!
function makeDichorisandraGeo() {
  const pos = [], col = [];
  const c = new Color();
  const pushTri = (a, b, d, hex) => {
    pos.push(...a, ...b, ...d); c.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  const stalks = [[0, 0, 0.72, 0.0], [0.16, 0.12, 0.60, 1.4], [-0.15, 0.10, 0.66, 2.7], [0.04, -0.17, 0.56, 4.1]];
  for (const [ox, oz, h, rot] of stalks) {
    // Glossy green spiraled leaves along stalk
    for (let lf = 0; lf < 5; lf++) {
      const a = rot + lf * 1.45, fy = 0.08 + lf * 0.08;
      const dx = cos(a), dz = sin(a), rx = -dz, rz = dx;
      pushTri([ox, fy, oz], [ox + dx * 0.16 + rx * 0.055, fy + 0.05, oz + dz * 0.16 + rz * 0.055], [ox + dx * 0.30, fy + 0.01, oz + dz * 0.30], lf % 2 ? 0x3b7228 : 0x4b8832);
      pushTri([ox, fy, oz], [ox + dx * 0.30, fy + 0.01, oz + dz * 0.30], [ox + dx * 0.16 - rx * 0.055, fy + 0.05, oz + dz * 0.16 - rz * 0.055], 0x316022);
    }
    // Royal-indigo-blue upright flower spike (pyramid of clustered florets)
    const sy0 = h - 0.18, sy1 = h;
    for (let f = 0; f < 6; f++) {
      const a0 = (f / 6) * PI * 2, a1 = ((f + 1) / 6) * PI * 2;
      const r = 0.052;
      const p0 = [ox + cos(a0) * r, sy0 + 0.06, oz + sin(a0) * r];
      const p1 = [ox + cos(a1) * r, sy0 + 0.06, oz + sin(a1) * r];
      pushTri([ox, sy1, oz], p1, p0, f % 2 ? 0x3d38b8 : 0x524cd6);
      pushTri([ox, sy0, oz], p0, p1, 0x2c288e);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// Layered 3D shelf bracket fungi ("orelha-de-pau") growing along mossy rotting logs!
function makeShelfFungiGeo() {
  const pos = [], col = [];
  const c = new Color();
  const pushTri = (a, b, d, hex) => {
    pos.push(...a, ...b, ...d);
    c.setHex(hex);
    for (let i = 0; i < 3; i++) col.push(c.r, c.g, c.b);
  };
  const shelves = [
    [-0.42, 0.14, 0.15, 0.14, 0xd8a866],
    [-0.28, 0.10, 0.17, 0.11, 0xc47e3c],
    [0.18,  0.16, 0.14, 0.15, 0xe5cca0],
    [0.34,  0.11, 0.16, 0.12, 0xb86630],
    [0.52,  0.14, 0.13, 0.10, 0xd49a56],
  ];
  for (const [ox, oy, oz, rad, hex] of shelves) {
    const segs = 5;
    for (let i = 0; i < segs; i++) {
      const a0 = -PI * 0.45 + (i / segs) * PI * 0.9;
      const a1 = -PI * 0.45 + ((i + 1) / segs) * PI * 0.9;
      const p0 = [ox + sin(a0) * rad, oy + 0.015, oz + cos(a0) * rad];
      const p1 = [ox + sin(a1) * rad, oy + 0.015, oz + cos(a1) * rad];
      const base = [ox, oy, oz - 0.02];
      pushTri(base, p0, p1, hex);
      pushTri([base[0], base[1] - 0.018, base[2]], p1, p0, 0x876238);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

// Calathea / Caetê understory broadleaf clump (NOT banana leaf!)
function makeCalatheaGeo() {
  const pos = [], uv = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI + 0.1;
    const hw = 0.56;
    const dx = cos(a) * hw, dz = sin(a) * hw;
    pushQuadUV(pos, uv, [-dx, 0.0, -dz], [dx, 0.0, dz], [dx, 1.08, dz], [-dx, 1.08, -dz], 0, 0, 1, 1);
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// Native Samambaia / Xaxim frond rosette (using real bipinnate samambaia-xaxim.png!)
function makeFernRosetteGeo() {
  const pos = [], uv = [];
  const fronds = 8;
  for (let i = 0; i < fronds; i++) {
    const ang = i * 2.39996 + (i % 3) * 0.14;
    const len = 0.92 + (i % 3) * 0.22;
    const arch = 0.62 + (i % 2) * 0.16;
    const halfW = 0.34 + (i % 2) * 0.06;
    const dx = cos(ang), dz = sin(ang), rx = -dz, rz = dx;
    const segs = 4;
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      const r0 = t0 * len, r1 = t1 * len;
      const y0 = 0.06 + t0 * arch - t0 * t0 * arch * 0.68;
      const y1 = 0.06 + t1 * arch - t1 * t1 * arch * 0.68;
      pushQuadUV(pos, uv,
        [dx * r0 - rx * halfW, y0, dz * r0 - rz * halfW],
        [dx * r0 + rx * halfW, y0, dz * r0 + rz * halfW],
        [dx * r1 + rx * halfW, y1, dz * r1 + rz * halfW],
        [dx * r1 - rx * halfW, y1, dz * r1 - rz * halfW],
        0, t0, 1, t1);
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

// Curved 3D bowed card helper — eliminates thin edge-on "razor line" silhouettes!
function pushBowedBranchCard(pos, uv, cx, cy, cz, dirX, dirZ, halfW, height, leanOut, bowlDepth) {
  const rx = -dirZ, rz = dirX;
  const cols = 3, rows = 3; // 2x2 curved 3D shell per branch fan
  const pt = (u, v) => {
    const su = (u - 0.5) * 2.0; // [-1..1]
    const curveBack = (1.0 - su * su) * bowlDepth;
    const arcY = sin(v * PI) * bowlDepth * 0.65;
    const reach = v * leanOut + curveBack;
    return [
      cx + dirX * reach + rx * (su * halfW),
      cy + v * height + arcY,
      cz + dirZ * reach + rz * (su * halfW),
    ];
  };
  for (let r = 0; r < rows - 1; r++) {
    const v0 = r / (rows - 1), v1 = (r + 1) / (rows - 1);
    for (let k = 0; k < cols - 1; k++) {
      const u0 = k / (cols - 1), u1 = (k + 1) / (cols - 1);
      pushQuadUV(pos, uv, pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), u0, v0, u1, v1);
    }
  }
}

// Native Understory Shrub (Miconia / Psychotria — bowed 3D volumetric cluster!)
function makeShrubGeo() {
  const pos = [], uv = [];
  const fans = 7;
  for (let i = 0; i < fans; i++) {
    const a = i * 2.39996 + 0.15;
    const w = 0.72 + (i % 3) * 0.14;
    const h = 1.38 + (i % 3) * 0.28;
    const dx = cos(a), dz = sin(a);
    pushBowedBranchCard(pos, uv, dx * 0.12, -0.04, dz * 0.12, dx, dz, w, h, 0.38, 0.24);
  }
  // Low horizontal cap crown card bowed over the shrub center so it reads full from above too!
  const topH = 0.95;
  pushQuadUV(pos, uv, [-0.55, topH, -0.55], [0.55, topH, -0.55], [0.55, topH + 0.22, 0.55], [-0.55, topH + 0.22, 0.55], 0, 0, 1, 1);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function pushAtlasQuadSimple(pos, uv, a, b, c, d) {
  pushQuadUV(pos, uv, a, b, c, d, 0, 0, 1, 1);
}

// Xaxim Tree-Fern (Dicksonia sellowiana — thick fibrous trunk + real samambaia-xaxim.png crown!)
function makeXaximGeos() {
  const trunkPos = [], trunkUv = [], leafPos = [], leafUv = [];
  const h = 3.4, segs = 7, sides = 8;
  let prev = null;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const cy = -1.45 + (h + 1.45) * t;
    const ht = max(0, cy / h);
    const cx = 0.18 * ht * ht;
    const rad = 0.18 * (1.26 - ht * 0.30);
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * PI * 2;
      ring.push([cx + cos(a) * rad, cy, sin(a) * rad, i / sides, t * 2.5]);
    }
    if (prev) {
      for (let i = 0; i < sides; i++) {
        const a = prev[i], b = prev[i + 1], cc = ring[i + 1], d = ring[i];
        trunkPos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
        trunkUv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], b[3], b[4]);
      }
    }
    prev = ring;
  }
  const crownX = 0.18, crownY = h;
  const fronds = 10;
  for (let i = 0; i < fronds; i++) {
    const ang = i * 2.39996 + 0.1;
    const len = 1.95 + (i % 3) * 0.28;
    const arch = 0.92 + (i % 2) * 0.22;
    const halfW = 0.56;
    const dx = cos(ang), dz = sin(ang), rx = -dz, rz = dx;
    const fSegs = 4;
    for (let s = 0; s < fSegs; s++) {
      const t0 = s / fSegs, t1 = (s + 1) / fSegs;
      const r0 = t0 * len, r1 = t1 * len;
      const y0 = crownY + t0 * arch - t0 * t0 * arch * 0.85;
      const y1 = crownY + t1 * arch - t1 * t1 * arch * 0.85;
      pushQuadUV(leafPos, leafUv,
        [crownX + dx * r0 - rx * halfW, y0, dz * r0 - rz * halfW],
        [crownX + dx * r0 + rx * halfW, y0, dz * r0 + rz * halfW],
        [crownX + dx * r1 + rx * halfW, y1, dz * r1 + rz * halfW],
        [crownX + dx * r1 - rx * halfW, y1, dz * r1 - rz * halfW],
        0, t0, 1, t1);
    }
  }
  const trunkGeo = new BufferGeometry();
  trunkGeo.setAttribute('position', new Float32BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('uv', new Float32BufferAttribute(trunkUv, 2));
  trunkGeo.computeVertexNormals();
  const leafGeo = new BufferGeometry();
  leafGeo.setAttribute('position', new Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('uv', new Float32BufferAttribute(leafUv, 2));
  leafGeo.computeVertexNormals();
  return { trunkGeo, leafGeo };
}

// Juçara Palm (Euterpe edulis — slender ringed stipe + real palmeira-jucara.png fronds!)
function makeJucaraGeos() {
  const trunkPos = [], trunkUv = [], leafPos = [], leafUv = [];
  const h = 5.4, segs = 8, sides = 8;
  let prev = null;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const cy = -1.85 + (h + 1.85) * t;
    const ht = max(0, cy / h);
    const cx = 0.42 * ht * ht;
    const rad = 0.088 * (1.34 - ht * 0.52);
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * PI * 2;
      ring.push([cx + cos(a) * rad, cy, sin(a) * rad, i / sides, t * 3.5]);
    }
    if (prev) {
      for (let i = 0; i < sides; i++) {
        const a = prev[i], b = prev[i + 1], cc = ring[i + 1], d = ring[i];
        trunkPos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
        trunkUv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], b[3], b[4]);
      }
    }
    prev = ring;
  }
  const crownX = 0.42, crownY = h;
  const fronds = 11;
  for (let i = 0; i < fronds; i++) {
    const ang = i * 2.39996 + 0.1;
    const len = 2.45 + (i % 3) * 0.35;
    const arch = 1.15 + (i % 2) * 0.25;
    const halfW = 0.62;
    const dx = cos(ang), dz = sin(ang), rx = -dz, rz = dx;
    const fSegs = 4;
    for (let s = 0; s < fSegs; s++) {
      const t0 = s / fSegs, t1 = (s + 1) / fSegs;
      const r0 = t0 * len, r1 = t1 * len;
      const y0 = crownY + t0 * arch - t0 * t0 * arch * 0.88;
      const y1 = crownY + t1 * arch - t1 * t1 * arch * 0.88;
      pushQuadUV(leafPos, leafUv,
        [crownX + dx * r0 - rx * halfW, y0, dz * r0 - rz * halfW],
        [crownX + dx * r0 + rx * halfW, y0, dz * r0 + rz * halfW],
        [crownX + dx * r1 + rx * halfW, y1, dz * r1 + rz * halfW],
        [crownX + dx * r1 - rx * halfW, y1, dz * r1 - rz * halfW],
        0, t0, 1, t1);
    }
  }
  const trunkGeo = new BufferGeometry();
  trunkGeo.setAttribute('position', new Float32BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('uv', new Float32BufferAttribute(trunkUv, 2));
  trunkGeo.computeVertexNormals();
  const leafGeo = new BufferGeometry();
  leafGeo.setAttribute('position', new Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('uv', new Float32BufferAttribute(leafUv, 2));
  leafGeo.computeVertexNormals();
  return { trunkGeo, leafGeo };
}

// Wild Taquara / Bamboo clump (using real taquara-bambu.png!)
function makeTaquaraGeos() {
  const stemPos = [], stemUv = [], leafPos = [], leafUv = [];
  const culms = 5;
  for (let k = 0; k < culms; k++) {
    const ox = (k - 2) * 0.14, oz = ((k * 3) % 5 - 2) * 0.09;
    const h = 5.4 + (k % 3) * 0.85, archX = 1.85 + (k % 2) * 0.55, archZ = ((k % 3) - 1) * 0.30;
    const segs = 8, sides = 6;
    let prev = null;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const cy = -1.25 + (h + 1.25) * t - max(0, t - 0.18) * max(0, t - 0.18) * 0.72;
      const ht = max(0, cy / h);
      const cx = ox + archX * ht * ht, cz = oz + archZ * ht;
      const rad = 0.032 * (1.12 - ht * 0.58);
      const ring = [];
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * PI * 2;
        ring.push([cx + cos(a) * rad, cy, cz + sin(a) * rad, i / sides, t * 4.0]);
      }
      if (prev) {
        for (let i = 0; i < sides; i++) {
          const a = prev[i], b = prev[i + 1], cc = ring[i + 1], d = ring[i];
          stemPos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
          stemUv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], b[3], b[4]);
        }
      }
      if (s >= 4) {
        const fans = s === segs ? 3 : 2;
        for (let lf = 0; lf < fans; lf++) {
          const la = lf * 2.1 + k * 1.4 + s * 0.7;
          const dx = cos(la), dz = sin(la), rx = -dz, rz = dx;
          const hw = 0.80, len = 1.40;
          pushQuadUV(leafPos, leafUv,
            [cx - rx * hw, cy - 0.1, cz - rz * hw],
            [cx + rx * hw, cy - 0.1, cz + rz * hw],
            [cx + dx * len + rx * hw, cy + 0.55, cz + dz * len + rz * hw],
            [cx + dx * len - rx * hw, cy + 0.55, cz + dz * len - rz * hw],
            0, 0, 1, 1);
        }
      }
      prev = ring;
    }
  }
  const stemGeo = new BufferGeometry();
  stemGeo.setAttribute('position', new Float32BufferAttribute(stemPos, 3));
  stemGeo.setAttribute('uv', new Float32BufferAttribute(stemUv, 2));
  stemGeo.computeVertexNormals();
  const leafGeo = new BufferGeometry();
  leafGeo.setAttribute('position', new Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('uv', new Float32BufferAttribute(leafUv, 2));
  leafGeo.computeVertexNormals();
  return { stemGeo, leafGeo };
}

// TALL Grand & Medium Native Canopy Trees (cathedral height + bowed 3D volumetric crowns — zero flat lines!)
function makeCanopyTreeGeos(medium = false) {
  const trunkPos = [], trunkUv = [], leafPos = [], leafUv = [];
  const h = medium ? 10.2 : 15.2;
  const segs = 8, sides = 8;
  const leanX = medium ? 0.58 : 1.05;
  let prev = null;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const cy = -2.25 + (h * 0.90 + 2.25) * t;
    const ht = max(0, cy / (h * 0.90));
    const cx = leanX * ht * ht + 0.18 * sin(ht * PI * 1.9);
    const cz = 0.20 * sin(ht * PI * 1.3);
    const flare = cy < 0.35 ? (0.35 - cy) * 0.22 : 0;
    const rad = (medium ? 0.16 : 0.28) * (1.42 - ht * 0.68 + flare);
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * PI * 2;
      ring.push([cx + cos(a) * rad, cy, cz + sin(a) * rad, i / sides, t * (medium ? 4.8 : 7.0)]);
    }
    if (prev) {
      for (let i = 0; i < sides; i++) {
        const a = prev[i], b = prev[i + 1], cc = ring[i + 1], d = ring[i];
        trunkPos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
        trunkUv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], b[3], b[4]);
      }
    }
    prev = ring;
  }
  const crownX = leanX * 0.85, crownY = h * 0.80;
  const radius = medium ? 2.95 : 4.55;
  // 4 organic inner forked boughs connecting trunk directly into the crown core (zero floating foliage from below!)
  const boughCount = medium ? 3 : 4;
  for (let b = 0; b < boughCount; b++) {
    const ba = (b / boughCount) * PI * 2 + 0.42;
    const bStartY = h * 0.62;
    const bStartX = leanX * 0.48, bStartZ = 0.08 * sin(b * 2.1);
    const bEndX = crownX + cos(ba) * radius * 0.56;
    const bEndY = crownY + radius * (0.28 + 0.14 * (b % 2));
    const bEndZ = sin(ba) * radius * 0.56;
    const bSegs = 3, bSides = 5;
    let bPrev = null;
    for (let s = 0; s <= bSegs; s++) {
      const bt = s / bSegs;
      const bx = bStartX + (bEndX - bStartX) * bt;
      const by = bStartY + (bEndY - bStartY) * bt + sin(bt * PI) * 0.22;
      const bz = bStartZ + (bEndZ - bStartZ) * bt;
      const br = (medium ? 0.085 : 0.14) * (1 - bt * 0.58);
      const ring = [];
      for (let i = 0; i <= bSides; i++) {
        const a = (i / bSides) * PI * 2;
        ring.push([bx + cos(a) * br, by, bz + sin(a) * br, i / bSides, bt * 2.0]);
      }
      if (bPrev) {
        for (let i = 0; i < bSides; i++) {
          const a = bPrev[i], bb = bPrev[i + 1], cc = ring[i + 1], d = ring[i];
          trunkPos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], bb[0], bb[1], bb[2]);
          trunkUv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], bb[3], bb[4]);
        }
      }
      bPrev = ring;
    }
  }
  // Bowed 3D vertical/tilted domes anchored tightly around the upper trunk (ZERO floating detached stems!)
  const domeFans = medium ? 10 : 15;
  for (let i = 0; i < domeFans; i++) {
    const angle = i * 2.39996;
    const dx = cos(angle), dz = sin(angle);
    const tierY = ((i % 3) - 0.5) * radius * 0.20;
    pushBowedBranchCard(
      leafPos, leafUv,
      crownX + dx * radius * 0.06,
      crownY - radius * 0.12 + tierY,
      dz * radius * 0.06,
      dx, dz,
      radius * 0.72,
      radius * 1.15,
      radius * 0.34,
      radius * 0.42
    );
  }
  // Curved outer canopy clusters pulled snugly onto the trunk crown
  const outer = medium ? 8 : 12;
  for (let i = 0; i < outer; i++) {
    const a = i * 2.39996 + 0.65;
    const dx = cos(a), dz = sin(a);
    pushBowedBranchCard(
      leafPos, leafUv,
      crownX + dx * radius * 0.20,
      crownY - radius * 0.18 + ((i % 2) * 0.36),
      dz * radius * 0.20,
      dx, dz,
      radius * 0.60,
      radius * 0.94,
      radius * 0.56,
      radius * 0.36
    );
  }
  // Arched upper cap shells so crowns read lush & volumetric even from flight mode!
  const capCount = medium ? 3 : 4;
  for (let c = 0; c < capCount; c++) {
    const ca = (c / capCount) * PI * 2 + 0.3;
    const dx = cos(ca), dz = sin(ca), rx = -dz, rz = dx;
    const hw = radius * 0.66, cy = crownY + radius * 0.62 + (c % 2) * 0.22;
    const ox = crownX + dx * radius * 0.16, oz = dz * radius * 0.16;
    pushQuadUV(leafPos, leafUv,
      [ox - dx * hw - rx * hw, cy - 0.32, oz - dz * hw - rz * hw],
      [ox + dx * hw - rx * hw, cy + 0.12, oz + dz * hw - rz * hw],
      [ox + dx * hw + rx * hw, cy + 0.12, oz + dz * hw + rz * hw],
      [ox - dx * hw + rx * hw, cy - 0.32, oz - dz * hw + rz * hw],
      0, 0, 1, 1);
  }
  const trunkGeo = new BufferGeometry();
  trunkGeo.setAttribute('position', new Float32BufferAttribute(trunkPos, 3));
  trunkGeo.setAttribute('uv', new Float32BufferAttribute(trunkUv, 2));
  trunkGeo.computeVertexNormals();
  const leafGeo = new BufferGeometry();
  leafGeo.setAttribute('position', new Float32BufferAttribute(leafPos, 3));
  leafGeo.setAttribute('uv', new Float32BufferAttribute(leafUv, 2));
  leafGeo.computeVertexNormals();
  // Soft outward spherical canopy normals so every curved leaf shell catches rounded 3D sunlight!
  const lp = leafGeo.attributes.position, ln = leafGeo.attributes.normal;
  for (let i = 0; i < lp.count; i++) {
    const sx = lp.getX(i) - crownX;
    const sy = (lp.getY(i) - (crownY + radius * 0.22)) + radius * 0.45;
    const sz = lp.getZ(i);
    const len = hypot(sx, sy, sz) || 1;
    ln.setXYZ(i, sx / len, sy / len, sz / len);
  }
  ln.needsUpdate = true;
  return { trunkGeo, leafGeo };
}

// ---------------------------------------------------------------------------
// Materials: Interactive Wind + Player-Proximity Push & Real Mossy Bark!
// ---------------------------------------------------------------------------
function makeInteractiveFoliageMat(map, amp, speed, pushStr, cacheKey, alphaTest = 0.42) {
  const mat = new MeshLambertMaterial({ map, alphaTest, transparent: false, side: DoubleSide });
  const clock = { value: 0 };
  const player = { value: new Vector3(0, -999, 0) };
  mat.userData.clock = clock;
  mat.userData.player = player;
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTrailWind = clock;
    shader.uniforms.uPlayerPos = player;
    shader.vertexShader = 'uniform float uTrailWind; uniform vec3 uPlayerPos;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float twH = smoothstep(0.05, 1.5, transformed.y);
      #ifdef USE_INSTANCING
        vec3 instOrig = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      #else
        vec3 instOrig = vec3(0.0);
      #endif
      float twP = instOrig.x * 0.37 + instOrig.z * 0.33;
      float twS = sin(uTrailWind * ${speed.toFixed(2)} + twP) * ${amp.toFixed(3)}
                + sin(uTrailWind * ${(speed * 1.9).toFixed(2)} + twP * 1.7) * ${(amp * 0.45).toFixed(3)};
      transformed.x += twS * twH;
      transformed.z += twS * 0.58 * twH;
      ${pushStr > 0 ? `
      vec2 toInst = instOrig.xz - uPlayerPos.xz;
      float pDist = length(toInst);
      float pDy = abs(instOrig.y - (uPlayerPos.y - 1.2));
      float push = (1.0 - smoothstep(0.25, 1.85, pDist)) * (1.0 - smoothstep(1.6, 3.2, pDy)) * smoothstep(0.04, 1.25, transformed.y);
      vec2 pDir = pDist > 0.01 ? toInst / pDist : vec2(1.0, 0.0);
      float rustle = sin(uTrailWind * 15.0 + pDist * 10.0 + twP) * 0.06 * push;
      transformed.xz += (pDir * push * ${pushStr.toFixed(2)} + vec2(-pDir.y, pDir.x) * rustle);
      transformed.y -= push * ${(pushStr * 0.28).toFixed(2)};
      ` : ''}`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float magSpill = max(0.0, min(diffuseColor.r, diffuseColor.b) - diffuseColor.g * 0.96);
      diffuseColor.r -= magSpill;
      diffuseColor.b -= magSpill;`
    ).replace(
      '#include <fog_fragment>',
      `float haze=.00028+.065*max(0.,fogDensity-.0032);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));`
    );
  };
  mat.customProgramCacheKey = () => 'ilha-mat-foliage-shared';
  return mat;
}

function makePhotoBarkMat(barkTex, tintHex, cacheKey) {
  const mat = new MeshLambertMaterial({ map: barkTex, color: tintHex });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float magSpill = max(0.0, min(diffuseColor.r, diffuseColor.b) - diffuseColor.g * 0.96);
      diffuseColor.r -= magSpill;
      diffuseColor.b -= magSpill;`
    ).replace(
      '#include <fog_fragment>',
      `float haze=.00028+.065*max(0.,fogDensity-.0032);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));`
    );
  };
  mat.customProgramCacheKey = () => 'ilha-bark-shared';
  return mat;
}

function makeTimberStepGeo() {
  const pos = [], col = [];
  const c = new Color();
  const addBox = (cx, cy, cz, wx, wy, wz, hex) => {
    const g = new BoxGeometry(wx, wy, wz).toNonIndexed();
    g.translate(cx, cy, cz);
    const p = g.attributes.position;
    c.setHex(hex);
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); col.push(c.r, c.g, c.b); }
    g.dispose();
  };
  addBox(0, 0.03, 0, 1.38, 0.14, 0.14, 0x5c4632);
  addBox(0, 0.105, -0.02, 1.34, 0.025, 0.10, 0x4f6132);
  addBox(-0.56, 0.02, 0.09, 0.07, 0.22, 0.07, 0x413224);
  addBox(0.56, 0.02, 0.09, 0.07, 0.22, 0.07, 0x413224);
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function makeCobbleGeo() {
  const geo = new BoxGeometry(0.34, 0.12, 0.26, 3, 2, 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ex = abs(x) / 0.17, ez = abs(z) / 0.13;
    const round = max(0, ex * ex + ez * ez - 0.65);
    if (y > 0) y -= round * 0.042;
    p.setXYZ(i, x + 0.015 * sin(x * 19 + z * 13), y + 0.008 * sin(x * 15 - z * 11), z + 0.012 * cos(z * 23 - y * 9));
  }
  geo.computeVertexNormals();
  return geo;
}

function makeMossyBoulderGeo() {
  const raw = new IcosahedronGeometry(0.55, 1);
  raw.deleteAttribute('normal'); raw.deleteAttribute('uv');
  const geo = mergeVertices(raw);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + 0.18 * sin(x * 4.5 + z * 3.1) * cos(y * 3.9) + 0.09 * sin(z * 8.2 - x * 6.4);
    p.setXYZ(i, x * n * 1.18, y * n * 0.68, z * n * 0.96);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeCobbleOrBoulderMat(maps, mossTex, key) {
  const mat = new MeshLambertMaterial({ vertexColors: false });
  mat.onBeforeCompile = shader => {
    shader.uniforms.graniteTex = { value: maps?.albedo ?? null };
    shader.uniforms.hasGranite = { value: maps?.albedo ? 1.0 : 0.0 };
    shader.uniforms.uRockMoss = { value: mossTex ?? null };
    shader.uniforms.uHasRockMoss = { value: mossTex ? 1.0 : 0.0 };
    shader.vertexShader = 'varying vec3 cW; varying vec3 cN;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      cW = (instanceMatrix * vec4(position, 1.0)).xyz;
      cN = normalize(mat3(instanceMatrix) * objectNormal);`
    );
    shader.fragmentShader = `
      uniform sampler2D graniteTex; uniform float hasGranite;
      uniform sampler2D uRockMoss; uniform float uHasRockMoss;
      varying vec3 cW; varying vec3 cN;
      float cbHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cbNoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(cbHash(i),cbHash(i+vec2(1.,0.)),f.x),mix(cbHash(i+vec2(0.,1.)),cbHash(i+vec2(1.,1.)),f.x),f.y); }
    ` + shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      float nA = cbNoise(cW.xz * 2.8), nB = cbNoise(cW.xz * 9.2 + 3.1);
      vec3 stoneCol = mix(vec3(0.18, 0.165, 0.145), vec3(0.36, 0.33, 0.28), nA * 0.55 + nB * 0.45);
      if (hasGranite > 0.5) stoneCol *= 0.62 + 2.4 * texture2D(graniteTex, cW.xz * 0.85).rgb;
      vec3 mossTexCol = uHasRockMoss > 0.5 ? texture2D(uRockMoss, cW.xz * 0.88).rgb : vec3(0.10, 0.16, 0.04);
      // Organic patchy moss hugging rock crevices & top edges (real stone shows clearly through!)
      float moss = smoothstep(0.56, 0.88, cN.y * 0.52 + nA * 0.42 + nB * 0.30);
      diffuseColor.rgb = mix(stoneCol, mossTexCol * 1.12, moss * 0.88);`
    );
  };
  mat.customProgramCacheKey = () => 'ilha-cobble-shared';
  return mat;
}

function makeFallenLogGeo() {
  const pos = [], uv = [];
  const segs = 7, sides = 8, len = 2.6;
  let prev = null;
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const cx = (t - 0.5) * len, cy = 0.06 * sin(t * PI * 1.4), cz = 0.08 * sin(t * PI * 2.1);
    const r = (0.16 + 0.05 * (1 - t)) * (0.88 + 0.16 * sin(t * 9.3));
    const ring = [];
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * PI * 2;
      ring.push([cx, cy + sin(a) * r, cz + cos(a) * r, t * 2.5, i / sides]);
    }
    if (prev) {
      for (let i = 0; i < sides; i++) {
        const a = prev[i], b = prev[i + 1], cc = ring[i + 1], d = ring[i];
        pos.push(a[0], a[1], a[2], d[0], d[1], d[2], cc[0], cc[1], cc[2], a[0], a[1], a[2], cc[0], cc[1], cc[2], b[0], b[1], b[2]);
        uv.push(a[3], a[4], d[3], d[4], cc[3], cc[4], a[3], a[4], cc[3], cc[4], b[3], b[4]);
      }
    }
    prev = ring;
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function makeStaticMat(cacheKey) {
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float magSpill = max(0.0, min(diffuseColor.r, diffuseColor.b) - diffuseColor.g * 0.96);
      diffuseColor.r -= magSpill;
      diffuseColor.b -= magSpill;`
    ).replace(
      '#include <fog_fragment>',
      `float haze=.00028+.065*max(0.,fogDensity-.0032);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,1.-exp(-haze*haze*vFogDepth*vFogDepth));`
    );
  };
  mat.customProgramCacheKey = () => 'ilha-static-shared';
  return mat;
}

export function buildForestTrails(forest, maps) {
  const { origin: O, forward: F, sea, survey } = forest;
  const group = new Group();
  group.name = 'Ilha Velha · Trilhas da Mata';

  const trails = FOREST_TRAILS.map(spec => sampleTrail(spec, O, F, sea, survey, 1.05));
  const disposables = [];
  const track = (item) => { if (item) disposables.push(item); return item; };

  const loadTex = (url, srgb = true, repeat = false) => getSharedTexture(url, { srgb, repeat, anisotropy: 4 });
  const makeDepth = tex => tex ? track(new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex, alphaTest: 0.42, side: DoubleSide })) : null;

  const fernTex = loadTex(fernUrl, true, false);
  const calatheaTex = loadTex(calatheaUrl, true, false);
  const shrubTex = loadTex(shrubUrl, true, false);
  const canopyTex = loadTex(canopyUrl, true, false);
  const groundTex = loadTex(groundUrl, true, false);
  const taquaraTex = loadTex(taquaraUrl, true, false);
  const jucaraTex = loadTex(jucaraUrl, true, false);
  const barkTex = loadTex(barkUrl, true, true);
  const raboTex = loadTex(raboUrl, true, false);
  const peperomiaTex = loadTex(peperomiaUrl, true, false);

  const minGround = (wx, wz, rad = 0.6) => min(
    survey(wx, wz) ?? 0, survey(wx + rad, wz) ?? 99, survey(wx - rad, wz) ?? 99,
    survey(wx, wz + rad) ?? 99, survey(wx, wz - rad) ?? 99
  );
  const isClearOfVillageAndBeach = (wx, wz, minH = 1.0) => {
    const h = survey(wx, wz);
    if (h === null || h < minH) return false;
    const sand = survey(wx, wz, null, true) ?? 0;
    if (h < 4.0 && sand > 0.32) return false;
    const [u, v] = toSurveyUV(wx, wz, O, F);
    if (distToRiverChannel(u, v) < 1.35) return false;
    if (u > 382 && u < 538 && v > 52 && v < 146) return false;
    return true;
  };
  const isPlaceable = (wx, wz, minTrailDist, minH = 1.0) => {
    if (!isClearOfVillageAndBeach(wx, wz, minH)) return false;
    const [u, v] = toSurveyUV(wx, wz, O, F);
    return distToForestTrail(u, v) >= minTrailDist;
  };

  const { soilNormalTex } = makeSoilTextures();
  track(soilNormalTex);
  const dirtTex = loadTex(soloBarroUrl, true, true);
  const litterTex = loadTex(soloSerapilheiraUrl, true, true);
  const mossTex = loadTex(soloMusgoUrl, true, true);
  const ribbon = buildTrailRibbons(trails, sea, survey, dirtTex, litterTex, mossTex, soilNormalTex);
  track(ribbon.geometry); track(ribbon.material);
  group.add(ribbon);

  const steps = [], cobbles = [], boulders = [], logs = [], mushrooms = [], shelfFungi = [];
  const groundcovers = [], calatheas = [], ferns = [], shrubs = [], rabos = [], peperomias = [], blues = [];
  const xaxims = [], jucaras = [], taquaras = [], medTrees = [], bigTrees = [], blazes = [], dustPts = [], seedlings = [];

  // 1) Trail framing pass (dormentes & dirt bed stay 100% clear!)
  for (let ti = 0; ti < trails.length; ti++) {
    const { spec, samples } = trails[ti];
    const halfBase = spec.baseWidth * 0.5;
    const boardwalkOnly = !spec.hasRibbon;

    for (let i = 1; i < samples.length - 1; i++) {
      const sp = samples[i];
      const rnd = k => randomAt(i * 7 + ti * 193, k, 913);
      const yaw = atan2(sp.tx, sp.tz);
      const groveL = noise(sp.x * 0.14 + 3.1, sp.z * 0.14 - 1.7, 921);
      const groveR = noise(sp.x * 0.14 - 4.5, sp.z * 0.14 + 2.8, 922);

      for (const side of [-1, 1]) {
        const grove = side < 0 ? groveL : groveR;

        // Dense creeping groundcover carpet right along the trail border (leaner overlap with 10 trails!)
        if (!boardwalkOnly) {
          const gCount = 2 + floor(rnd(12 + side) * 2.4);
          for (let k = 0; k < gCount; k++) {
            const sp2 = powClamp(rnd(14 + k), 0, 1);
            const off = side * (halfBase + 0.30 + Math.pow(sp2, 1.6) * 3.4);
            const gx = sp.x + sp.rx * off + sp.tx * (rnd(16 + k) - 0.5) * 2.2;
            const gz = sp.z + sp.rz * off + sp.tz * (rnd(18 + k) - 0.5) * 2.2;
            if (!isPlaceable(gx, gz, halfBase + 0.26, 1.0)) continue;
            const gy = sea + (survey(gx, gz) ?? sp.h) - 0.04;
            const roll = rnd(23 + k);
            if (roll < 0.42) groundcovers.push({ x: gx, y: gy, z: gz, ry: rnd(20 + k) * PI * 2, s: 0.52 + rnd(22 + k) * 0.72, tint: 0.84 + rnd(24 + k) * 0.28 });
            else if (roll < 0.74) peperomias.push({ x: gx, y: gy + 0.01, z: gz, ry: rnd(20 + k) * PI * 2, s: 0.65 + rnd(22 + k) * 0.68, tint: 0.86 + rnd(24 + k) * 0.24 });
            else rabos.push({ x: gx, y: gy + 0.01, z: gz, ry: rnd(20 + k) * PI * 2, s: 0.68 + rnd(22 + k) * 0.62, tint: 0.88 + rnd(24 + k) * 0.22 });
          }
          // Extra lush groundcover in humid shaded corners (replaces untextured 3D Dichorisandra)
          if (rnd(33 + side) < 0.42) {
            const off = side * (halfBase + 0.75 + rnd(34 + side) * 2.4);
            const dx = sp.x + sp.rx * off, dz = sp.z + sp.rz * off;
            if (isPlaceable(dx, dz, halfBase + 0.65, 1.0)) {
              const gy = sea + (survey(dx, dz) ?? sp.h) - 0.02;
              if (rnd(37 + side) < 0.5) peperomias.push({ x: dx, y: gy, z: dz, ry: rnd(35 + side) * PI * 2, s: 0.72 + rnd(36 + side) * 0.52, tint: 0.88 + rnd(38 + side) * 0.20 });
              else rabos.push({ x: dx, y: gy, z: dz, ry: rnd(35 + side) * PI * 2, s: 0.74 + rnd(36 + side) * 0.50, tint: 0.88 + rnd(38 + side) * 0.20 });
            }
          }
        }
        // Mudas e samambaia baixa (espécie nova 2026-12-22) coladas na borda
        if (!boardwalkOnly && rnd(130 + side) < 0.55) {
          const off = side * (halfBase + 0.55 + powClamp(rnd(131 + side), 0, 1) * 2.6);
          const mx = sp.x + sp.rx * off + sp.tx * (rnd(132 + side) - 0.5) * 2.0;
          const mz = sp.z + sp.rz * off + sp.tz * (rnd(133 + side) - 0.5) * 2.0;
          if (isPlaceable(mx, mz, halfBase + 0.45, 1.0)) {
            seedlings.push({ x: mx, y: sea + (survey(mx, mz) ?? sp.h) - 0.03, z: mz, ry: rnd(134 + side) * PI * 2, s: 0.7 + rnd(135 + side) * 0.7, tint: 0.84 + rnd(136 + side) * 0.28 });
          }
        }
        // Clustered Atlantic Forest mushrooms tucked in damp shaded borders
        if (!boardwalkOnly && rnd(27 + side) < 0.34) {
          const off = side * (halfBase + 0.55 + rnd(28 + side) * 2.6);
          const mx = sp.x + sp.rx * off + sp.tx * (rnd(29 + side) - 0.5) * 1.6;
          const mz = sp.z + sp.rz * off + sp.tz * (rnd(30 + side) - 0.5) * 1.6;
          if (isPlaceable(mx, mz, halfBase + 0.45, 1.0)) {
            mushrooms.push({ x: mx, y: sea + (survey(mx, mz) ?? sp.h), z: mz, ry: rnd(31 + side) * PI * 2, s: 0.85 + rnd(32 + side) * 0.75 });
          }
        }
        // Calathea / Caetê broadleaf clusters
        if (!boardwalkOnly && rnd(35 + side) < (0.38 + grove * 0.54)) {
          const off = side * (halfBase + 0.78 + powClamp(rnd(37), 0, 1) * 4.2);
          const bx = sp.x + sp.rx * off + sp.tx * (rnd(38) - 0.5) * 2.0;
          const bz = sp.z + sp.rz * off + sp.tz * (rnd(39) - 0.5) * 2.0;
          if (isPlaceable(bx, bz, halfBase + 0.68, 1.0)) {
            calatheas.push({ x: bx, y: sea + (survey(bx, bz) ?? sp.h) - 0.05, z: bz, ry: rnd(41) * PI * 2, s: 0.76 + rnd(42) * 0.58, tint: 0.82 + rnd(43) * 0.30 });
          }
        }
        // Samambaia rosettes (real bipinnate fern!)
        if (rnd(44 + side) < (boardwalkOnly ? 0.52 : (0.44 + grove * 0.48))) {
          const off = side * (halfBase + 0.72 + powClamp(rnd(48), 0, 1) * (boardwalkOnly ? 3.5 : 5.5));
          const fx = sp.x + sp.rx * off + sp.tx * (rnd(50) - 0.5) * 2.2;
          const fz = sp.z + sp.rz * off + sp.tz * (rnd(55) - 0.5) * 2.2;
          if (isPlaceable(fx, fz, halfBase + 0.62, 1.0)) {
            ferns.push({ x: fx, y: sea + (survey(fx, fz) ?? sp.h) - 0.04, z: fz, ry: rnd(60) * PI * 2, s: 0.72 + rnd(65) * 0.68, tint: 0.84 + rnd(70) * 0.30 });
          }
        }
        // Native Miconia/Psychotria shrubs
        if (rnd(80 + side) < (boardwalkOnly ? 0.38 : (0.42 + grove * 0.50))) {
          const far = rnd(85);
          const off = side * (halfBase + 1.15 + far * far * (boardwalkOnly ? 4.8 : 8.5));
          const sx = sp.x + sp.rx * off + sp.tx * (rnd(90) - 0.5) * 2.6;
          const sz = sp.z + sp.rz * off + sp.tz * (rnd(95) - 0.5) * 2.6;
          if (isPlaceable(sx, sz, halfBase + 0.92, 1.05)) {
            shrubs.push({ x: sx, y: sea + (survey(sx, sz) ?? sp.h) - 0.06, z: sz, ry: rnd(100) * PI * 2, s: 0.68 + rnd(105) * 0.92, tint: 0.82 + rnd(110) * 0.34 });
          }
        }
        // Xaxim tree-fern & Juçara palm accents
        if (!boardwalkOnly && rnd(112 + side) < 0.24 && sp.clearing < 0.65) {
          const off = side * (halfBase + 1.65 + rnd(114 + side) * 4.2);
          const px = sp.x + sp.rx * off + sp.tx * (rnd(115 + side) - 0.5) * 2.0;
          const pz = sp.z + sp.rz * off + sp.tz * (rnd(116 + side) - 0.5) * 2.0;
          if (isPlaceable(px, pz, halfBase + 1.35, 1.1)) {
            const inwardYaw = atan2(side * sp.rz, -side * sp.rx);
            const item = { x: px, y: sea + (survey(px, pz) ?? sp.h) - 0.12, z: pz, ry: inwardYaw + (rnd(117 + side) - 0.5) * 1.2, s: 0.78 + rnd(118 + side) * 0.52, tint: 0.86 + rnd(119 + side) * 0.26 };
            if (rnd(121 + side) < 0.48) xaxims.push(item);
            else jucaras.push(item);
          }
        }
      }

      if (boardwalkOnly) continue;
      if (!isClearOfVillageAndBeach(sp.x, sp.z, 1.0)) continue;

      if (abs(sp.slope) > 0.11 && sp.cobble < 0.25 && sp.sand < 0.35) {
        steps.push({ x: sp.x, y: sp.y - 0.015, z: sp.z, ry: yaw, s: 0.88 + rnd(119) * 0.24 });
      }
      if (sp.cobble > 0.28 && sp.sand < 0.35) {
        const rows = sp.cobble > 0.6 ? 4 : 2;
        const stepOff = [-0.46, -0.15, 0.15, 0.46];
        for (let r = 0; r < rows; r++) {
          if (rnd(120 + r) > sp.cobble * 0.86 + 0.10) continue;
          const side = stepOff[r % stepOff.length] + (rnd(125 + r) - 0.5) * 0.16;
          const sx = sp.x + sp.rx * side + sp.tx * (rnd(130 + r) - 0.5) * 0.34;
          const sz = sp.z + sp.rz * side + sp.tz * (rnd(130 + r) - 0.5) * 0.34;
          if (!isClearOfVillageAndBeach(sx, sz, 1.0)) continue;
          cobbles.push({
            x: sx, y: sea + (survey(sx, sz) ?? sp.h) + 0.008 + (rnd(135 + r) - 0.5) * 0.014, z: sz,
            ry: yaw + (rnd(140 + r) - 0.5) * 0.45, sx: 0.72 + rnd(145 + r) * 0.56, sy: 0.80 + rnd(150 + r) * 0.42, sz: 0.72 + rnd(155 + r) * 0.52,
          });
        }
      }
      if (rnd(160) < 0.36) {
        const side = rnd(161) < 0.5 ? -1 : 1;
        const off = side * (halfBase + 1.15 + rnd(162) * 3.8);
        const bx = sp.x + sp.rx * off, bz = sp.z + sp.rz * off;
        if (isPlaceable(bx, bz, halfBase + 0.98, 1.05)) {
          const [bu, bv] = toSurveyUV(bx, bz, O, F);
          if (bu > 151 && bu < 215 && bv > 183.5 && bv < 202.5) continue;
          const sc = 0.55 + rnd(165) * 0.95;
          boulders.push({ x: bx, y: sea + minGround(bx, bz, sc * 0.62) - 0.14 * sc, z: bz, ry: rnd(166) * PI * 2, rx: (rnd(167) - 0.5) * 0.22, rz: (rnd(168) - 0.5) * 0.22, sx: sc * (0.85 + rnd(169) * 0.5), sy: sc * (0.72 + rnd(170) * 0.4), sz: sc * (0.85 + rnd(171) * 0.5) });
        }
      }
      if (rnd(180) < 0.16) {
        const side = rnd(181) < 0.5 ? -1 : 1;
        const off = side * (halfBase + 1.45 + rnd(182) * 4.2);
        const lx = sp.x + sp.rx * off, lz = sp.z + sp.rz * off;
        if (isPlaceable(lx, lz, halfBase + 1.32, 1.1)) {
          const ly = sea + (survey(lx, lz) ?? sp.h) + 0.05;
          const lry = yaw + (rnd(183) - 0.5) * 2.2;
          const ls = 0.75 + rnd(184) * 0.72;
          logs.push({ x: lx, y: ly, z: lz, ry: lry, s: ls });
          // Bracket shelf fungi sprouting right off the mossy rotting logs!
          if (rnd(186) < 0.72) shelfFungi.push({ x: lx, y: ly, z: lz, ry: lry, s: ls });
          if (rnd(187) < 0.65) mushrooms.push({ x: lx + (rnd(188) - 0.5) * 0.9, y: ly - 0.05, z: lz + (rnd(189) - 0.5) * 0.9, ry: rnd(190) * PI * 2, s: 0.9 + rnd(191) * 0.65 });
        }
      }
      if (sp.bamboo > 0.22 && rnd(230) < sp.bamboo * 0.70) {
        const side = rnd(231) < 0.5 ? -1 : 1;
        const off = side * (halfBase + 1.50 + rnd(235) * 3.8);
        const bx = sp.x + sp.rx * off, bz = sp.z + sp.rz * off;
        if (isPlaceable(bx, bz, halfBase + 1.30, 1.2)) {
          taquaras.push({ x: bx, y: sea + (survey(bx, bz) ?? sp.h) - 0.12, z: bz, ry: atan2(side * sp.rz, -side * sp.rx) + (rnd(244) - 0.5) * 1.15, s: 0.85 + rnd(247) * 0.45, tint: 0.86 + rnd(250) * 0.24 });
        }
      }
      for (const side of [-1, 1]) {
        if (rnd(260 + side) < (sp.clearing > 0.7 ? 0.18 : 0.46)) {
          const off = side * (halfBase + 2.85 + rnd(262 + side) * 6.8);
          const tx = sp.x + sp.rx * off + sp.tx * (rnd(263 + side) - 0.5) * 2.6;
          const tz = sp.z + sp.rz * off + sp.tz * (rnd(264 + side) - 0.5) * 2.6;
          if (isPlaceable(tx, tz, halfBase + 2.55, 1.15)) {
            const entry = { x: tx, y: sea + (survey(tx, tz) ?? sp.h) - 0.25, z: tz, ry: atan2(side * sp.rz, -side * sp.rx) + (rnd(265 + side) - 0.5) * 1.4, s: 0.88 + rnd(266 + side) * 0.46, tint: 0.84 + rnd(267 + side) * 0.30 };
            if (rnd(270 + side) < 0.42) medTrees.push(entry);
            else bigTrees.push(entry);
          }
        }
      }
      if ((sp.clearing > 0.25 || noise(sp.x * 0.08, sp.z * 0.08, 919) > 0.58) && i % 2 === 0) {
        for (let m = 0; m < 3; m++) dustPts.push(sp.x + (rnd(300 + m) - 0.5) * 3.8, sp.y + 0.6 + rnd(305 + m) * 2.8, sp.z + (rnd(310 + m) - 0.5) * 3.8);
      }
    }

    for (let bi = 0; bi < (spec.blazes?.length ?? 0); bi++) {
      const idx = min(samples.length - 2, max(1, Math.round(spec.blazes[bi] * (samples.length - 1))));
      const sp = samples[idx];
      const side = bi % 2 === 0 ? -1 : 1;
      const off = side * (halfBase + 1.35);
      const tx = sp.x + sp.rx * off, tz = sp.z + sp.rz * off;
      if (!isPlaceable(tx, tz, halfBase + 1.10, 1.05)) continue;
      const ty = sea + (survey(tx, tz) ?? sp.h);
      const inwardYaw = atan2(side * sp.rz, -side * sp.rx) + side * 0.18;
      const sc = 0.92;
      bigTrees.push({ x: tx, y: ty - 0.22, z: tz, ry: inwardYaw, s: sc, tint: 0.94 });
      const t = 0.16;
      const localX = 1.05 * t * t + 0.18 * sin(t * PI * 1.9);
      const localY = (15.2 * 0.80 * t) * sc - 0.22;
      const localZ = 0.20 * sin(t * PI * 1.3);
      const cosY = cos(inwardYaw), sinY = sin(inwardYaw);
      const barkCX = tx + (localX * cosY + localZ * sinY) * sc;
      const barkCZ = tz + (-localX * sinY + localZ * cosY) * sc;
      const barkRad = 0.28 * (1.42 - t * 0.68) * sc + 0.024;
      const faceYaw = atan2(-sp.tx, -sp.tz) + side * 0.24;
      blazes.push({ x: barkCX + sin(faceYaw) * barkRad, y: ty + localY, z: barkCZ + cos(faceYaw) * barkRad, ry: faceYaw });
    }
  }

  // 2) Island-wide Atlantic Forest ecosystem scatter (soil zones only — excludes sand, cliffs, peaks, river, village & trails!)
  const isIslandForestSoil = (wx, wz) => {
    const h = survey(wx, wz);
    if (h === null || h < 2.2 || h > 64.0) return false;
    const sand = survey(wx, wz, null, true) ?? 0;
    if (sand > 0.25) return false;
    const dx = (survey(wx + 2, wz) ?? h) - (survey(wx - 2, wz) ?? h);
    const dz = (survey(wx, wz + 2) ?? h) - (survey(wx, wz - 2) ?? h);
    if (hypot(dx, dz) * 0.25 > 0.72) return false;
    const [u, v] = toSurveyUV(wx, wz, O, F);
    if (u > 378 && u < 542 && v > 52 && v < 158) return false;
    if (distToRiverChannel(u, v) < 2.2) return false;
    if (distToForestTrail(u, v) < 2.0) return false;
    return true;
  };
  for (let v = 64; v <= 445; v += 4.6) {
    for (let u = 28; u <= 764; u += 4.6) {
      const rnd = k => randomAt(Math.round(u * 3) + 17, Math.round(v * 5) + k, 977);
      const [wx, wz] = toWorldXZ(u + (rnd(1) - 0.5) * 5.6, v + (rnd(2) - 0.5) * 5.6, O, F);
      if (!isIslandForestSoil(wx, wz)) continue;
      const h = survey(wx, wz) ?? 0;
      const grove = noise(wx * 0.05, wz * 0.05, 983);

      const [cu, cv] = toSurveyUV(wx, wz, O, F);
      const dTrailCell = distToForestTrail(cu, cv);
      const trailBoost = dTrailCell < 8 ? 1 : 0;
      const subCount = 4 + trailBoost + floor(rnd(4) * (2.6 + grove * 2.4));
      for (let k = 0; k < subCount; k++) {
        const sx = wx + (rnd(10 + k) - 0.5) * 4.8, sz = wz + (rnd(16 + k) - 0.5) * 4.8;
        if (!isIslandForestSoil(sx, sz)) continue;
        const sy = sea + (survey(sx, sz) ?? h);
        const pick = rnd(22 + k);
        if (pick < 0.30) groundcovers.push({ x: sx, y: sy - 0.05, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.60 + rnd(34 + k) * 0.82, tint: 0.84 + rnd(40 + k) * 0.30 });
        else if (pick < 0.50) peperomias.push({ x: sx, y: sy - 0.03, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.70 + rnd(34 + k) * 0.72, tint: 0.86 + rnd(40 + k) * 0.24 });
        else if (pick < 0.62) rabos.push({ x: sx, y: sy - 0.03, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.72 + rnd(34 + k) * 0.68, tint: 0.88 + rnd(40 + k) * 0.22 });
        else if (pick < 0.74) seedlings.push({ x: sx, y: sy - 0.03, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.7 + rnd(34 + k) * 0.7, tint: 0.84 + rnd(40 + k) * 0.28 });
        else if (pick < 0.84) calatheas.push({ x: sx, y: sy - 0.05, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.78 + rnd(34 + k) * 0.65, tint: 0.82 + rnd(40 + k) * 0.30 });
        else if (pick < 0.94) ferns.push({ x: sx, y: sy - 0.04, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.74 + rnd(34 + k) * 0.70, tint: 0.84 + rnd(40 + k) * 0.30 });
        else shrubs.push({ x: sx, y: sy - 0.06, z: sz, ry: rnd(28 + k) * PI * 2, s: 0.72 + rnd(34 + k) * 0.98, tint: 0.80 + rnd(40 + k) * 0.34 });
      }
      if (rnd(46) < 0.14 && h < 38) {
        blues.push({ x: wx + (rnd(47) - 0.5) * 3.0, y: sea + h - 0.02, z: wz + (rnd(48) - 0.5) * 3.0, ry: rnd(49) * PI * 2, s: 0.80 + rnd(50) * 0.55 });
      }
      if (rnd(47) < 0.28) {
        mushrooms.push({ x: wx + (rnd(48) - 0.5) * 2.4, y: sea + h, z: wz + (rnd(49) - 0.5) * 2.4, ry: rnd(50) * PI * 2, s: 0.85 + rnd(51) * 0.80 });
      }

      const wy = sea + h, accent = rnd(50);
      if (accent < 0.16 && h < 42) xaxims.push({ x: wx, y: wy - 0.12, z: wz, ry: rnd(51) * PI * 2, s: 0.82 + rnd(52) * 0.52, tint: 0.86 + rnd(53) * 0.26 });
      else if (accent < 0.30 && h < 40) jucaras.push({ x: wx, y: wy - 0.12, z: wz, ry: rnd(51) * PI * 2, s: 0.82 + rnd(52) * 0.58, tint: 0.84 + rnd(53) * 0.26 });
      else if (accent < 0.42 && h < 34 && grove > 0.36) taquaras.push({ x: wx, y: wy - 0.12, z: wz, ry: rnd(54) * PI * 2, s: 0.86 + rnd(55) * 0.48, tint: 0.84 + rnd(56) * 0.26 });
      else if (accent < 0.50) {
        const lry = rnd(57) * PI * 2, ls = 0.80 + rnd(58) * 0.75;
        logs.push({ x: wx, y: wy + 0.05, z: wz, ry: lry, s: ls });
        if (rnd(59) < 0.70) shelfFungi.push({ x: wx, y: wy + 0.05, z: wz, ry: lry, s: ls });
      }
      else if (accent < 0.59) {
        const sc = 0.62 + rnd(59) * 0.95;
        boulders.push({ x: wx, y: sea + minGround(wx, wz, sc * 0.62) - 0.14 * sc, z: wz, ry: rnd(60) * PI * 2, rx: (rnd(61) - 0.5) * 0.22, rz: (rnd(62) - 0.5) * 0.22, sx: sc * (0.85 + rnd(63) * 0.5), sy: sc * (0.72 + rnd(64) * 0.4), sz: sc * (0.85 + rnd(65) * 0.5) });
      }

      if (rnd(75) < 0.48 && h < 56) {
        const entry = { x: wx, y: wy - 0.25, z: wz, ry: rnd(76) * PI * 2, s: 0.80 + rnd(77) * 0.52, tint: 0.82 + rnd(78) * 0.30 };
        if (rnd(79) < 0.42) medTrees.push(entry);
        else bigTrees.push(entry);
      }
    }
  }

  const obj = new Object3D();
  const cTmp = new Color();
  const interactiveMats = [];

  // Culling por trecho (2026-12-22): listas grandes são fatiadas em células
  // de 64 m; cada fatia tem boundingSphere própria (frustum culling real) e
  // some por distância no tick — o adensamento não vira custo permanente.
  const cullChunks = [];
  function spawn(name, geo, mat, list, applyFn, castShadow = false, depthMat = null, maxDist = 175) {
    if (!list.length) { geo.dispose(); mat?.dispose?.(); return null; }
    track(geo); track(mat);
    const buckets = new Map();
    for (const p of list) {
      const key = list.length > 240 ? Math.floor(p.x / 64) + ':' + Math.floor(p.z / 64) : 'all';
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(p);
    }
    let first = null;
    for (const chunk of buckets.values()) {
      const im = new InstancedMesh(geo, mat, chunk.length);
      im.name = name;
      im.castShadow = castShadow;
      im.receiveShadow = true;
      if (castShadow && depthMat) im.customDepthMaterial = depthMat;
      let cx = 0, cz = 0;
      for (let i = 0; i < chunk.length; i++) {
        applyFn(chunk[i], obj, cTmp);
        obj.updateMatrix();
        im.setMatrixAt(i, obj.matrix);
        if (chunk[i].tint !== undefined) im.setColorAt(i, cTmp);
        cx += chunk[i].x; cz += chunk[i].z;
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere();
      im.userData.cull = { x: cx / chunk.length, z: cz / chunk.length, maxDist };
      cullChunks.push(im);
      group.add(im);
      if (!first) first = im;
    }
    return first;
  }

  spawn('Ilha Velha · Dormentes da Trilha', makeTimberStepGeo(), makeStaticMat('ilha-trail-step-v6'), steps,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.set(p.s, 1.0, 1.0); }, false, null, 75);
  spawn('Ilha Velha · Calçamento Musgoso', makeCobbleGeo(), makeCobbleOrBoulderMat(maps, mossTex, 'ilha-trail-cobble-v7'), cobbles,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.set(p.sx, p.sy, p.sz); }, false, null, 85);
  spawn('Ilha Velha · Matacões Musgosos', makeMossyBoulderGeo(), makeCobbleOrBoulderMat(maps, mossTex, 'ilha-trail-boulder-v7'), boulders,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx, p.ry, p.rz); o.scale.set(p.sx, p.sy, p.sz); }, false, null, 125);
  spawn('Ilha Velha · Troncos Caídos', makeFallenLogGeo(), makePhotoBarkMat(barkTex, 0x8f8a78, 'ilha-bark-log-v7'), logs,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); }, false, null, 95);
  spawn('Ilha Velha · Cogumelos da Mata', makeMushroomClusterGeo(), makeStaticMat('ilha-mush-v7'), mushrooms,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); }, false, null, 45);
  spawn('Ilha Velha · Orelhas-de-pau', makeShelfFungiGeo(), makeStaticMat('ilha-shelf-fungi-v7'), shelfFungi,
    (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); }, false, null, 45);

  if (groundTex) {
    const m = makeInteractiveFoliageMat(groundTex, 0.020, 2.05, 0.36, 'ilha-mat-ground-v7', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Rasteira e Bromélia', makeGroundcoverGeo(), m, groundcovers,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 58);
  }
  if (peperomiaTex) {
    const m = makeInteractiveFoliageMat(peperomiaTex, 0.016, 2.15, 0.34, 'ilha-mat-peperomia-v7', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Peperômia Listrada', makeLowCarpetGeo(0.42, 0.56), m, peperomias,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 52);
  }
  if (raboTex) {
    const m = makeInteractiveFoliageMat(raboTex, 0.018, 2.10, 0.36, 'ilha-mat-rabo-v7', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Rabo-de-gato Rasteiro', makeLowCarpetGeo(0.46, 0.62), m, rabos,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 52);
  }
  if (calatheaTex) {
    const m = makeInteractiveFoliageMat(calatheaTex, 0.026, 1.55, 0.44, 'ilha-mat-calathea-v6', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Caetê / Calatéia', makeCalatheaGeo(), m, calatheas,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 85);
  }
  if (fernTex) {
    const m = makeInteractiveFoliageMat(fernTex, 0.032, 1.85, 0.46, 'ilha-mat-fern-v6', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Samambaias Nativas', makeFernRosetteGeo(), m, ferns,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 82);
  }
  if (fernTex && seedlings.length) {
    const m = makeInteractiveFoliageMat(fernTex, 0.024, 1.95, 0.40, 'ilha-mat-muda-samambaia-v1', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Mudas e Samambaia Baixa', makeSeedlingGeo(), m, seedlings,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 60);
  }
  if (shrubTex) {
    const m = makeInteractiveFoliageMat(shrubTex, 0.026, 1.40, 0.34, 'ilha-mat-shrub-v6', 0.42);
    interactiveMats.push(m);
    spawn('Ilha Velha · Arbustos da Mata', makeShrubGeo(), m, shrubs,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.set(p.s, p.s * (0.86 + (p.ry % 0.32)), p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 98);
  }
  if (xaxims.length) {
    const { trunkGeo, leafGeo } = makeXaximGeos();
    spawn('Ilha Velha · Troncos de Xaxim', trunkGeo, makePhotoBarkMat(barkTex, 0x5c4f3d, 'ilha-bark-xaxim-v6'), xaxims,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 150);
    if (fernTex) {
      const m = makeInteractiveFoliageMat(fernTex, 0.044, 1.15, 0.0, 'ilha-mat-xaxim-leaf-v6', 0.42);
      interactiveMats.push(m);
      spawn('Ilha Velha · Frondes de Xaxim', leafGeo, m, xaxims,
        (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 150);
    } else leafGeo.dispose();
  }
  if (jucaras.length) {
    const { trunkGeo, leafGeo } = makeJucaraGeos();
    spawn('Ilha Velha · Estipes de Juçara', trunkGeo, makePhotoBarkMat(barkTex, 0xa8a496, 'ilha-bark-jucara-v6'), jucaras,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 165);
    if (jucaraTex) {
      const m = makeInteractiveFoliageMat(jucaraTex, 0.048, 1.05, 0.0, 'ilha-mat-jucara-leaf-v6', 0.42);
      interactiveMats.push(m);
      spawn('Ilha Velha · Frondes de Juçara', leafGeo, m, jucaras,
        (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 165);
    } else leafGeo.dispose();
  }
  if (taquaras.length) {
    const { stemGeo, leafGeo } = makeTaquaraGeos();
    spawn('Ilha Velha · Colmos de Taquara', stemGeo, makePhotoBarkMat(barkTex, 0x8ea05a, 'ilha-bark-taquara-v6'), taquaras,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 110);
    if (taquaraTex) {
      const m = makeInteractiveFoliageMat(taquaraTex, 0.038, 1.18, 0.0, 'ilha-mat-taquara-leaf-v6', 0.42);
      interactiveMats.push(m);
      spawn('Ilha Velha · Folhas de Taquara', leafGeo, m, taquaras,
        (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, false, null, 110);
    } else leafGeo.dispose();
  }
  for (const [label, isMed, list] of [['Médias', true, medTrees], ['Grandes', false, bigTrees]]) {
    if (!list.length) continue;
    const { trunkGeo, leafGeo } = makeCanopyTreeGeos(isMed);
    spawn(`Ilha Velha · Troncos ${label}`, trunkGeo, makePhotoBarkMat(barkTex, isMed ? 0xd2d0c2 : 0xffffff, `ilha-bark-${isMed ? 'med' : 'big'}-v6`), list,
      (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, !isMed, null, 1100);
    if (canopyTex) {
      const m = makeInteractiveFoliageMat(canopyTex, 0.028, 0.88, 0.0, `ilha-mat-canopy-${isMed ? 'med' : 'big'}-v6`, 0.42);
      interactiveMats.push(m);
      spawn(`Ilha Velha · Copas ${label}`, leafGeo, m, list,
        (p, o, col) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(p.s); col.setRGB(p.tint, p.tint, p.tint); }, !isMed, isMed ? null : makeDepth(canopyTex), 1100);
    } else leafGeo.dispose();
  }

  const blazeTex = makeBlazeTexture();
  if (blazeTex && blazes.length) {
    track(blazeTex);
    spawn('Ilha Velha · Marcas de Trilha', new PlaneGeometry(0.18, 0.18),
      new MeshBasicMaterial({ map: blazeTex, transparent: true, alphaTest: 0.15, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }),
      blazes, (p, o) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.scale.setScalar(1.0); }, false, null, 55);
  }

  let dustMat = null;
  if (dustPts.length) {
    const dustGeo = track(new BufferGeometry());
    dustGeo.setAttribute('position', new Float32BufferAttribute(dustPts, 3));
    dustMat = track(new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uDay: { value: 1 } },
      vertexShader: `
        uniform float uTime; varying float vAlpha;
        void main() {
          vec3 p = position;
          float phase = p.x * 0.7 + p.z * 0.9 + p.y * 1.3;
          p.x += sin(uTime * 0.35 + phase) * 0.25; p.y += sin(uTime * 0.28 + phase * 1.7) * 0.18; p.z += cos(uTime * 0.31 + phase * 1.2) * 0.22;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = length(mv.xyz);
          gl_PointSize = clamp(22.0 / max(1.0, d), 1.5, 5.0);
          vAlpha = (1.0 - smoothstep(18.0, 52.0, d)) * smoothstep(0.6, 2.0, d) * (0.45 + 0.55 * sin(uTime * 1.1 + phase));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform float uDay; varying float vAlpha;
        void main() {
          float r = length(gl_PointCoord - 0.5); if (r > 0.5) discard;
          gl_FragColor = vec4(mix(vec3(0.55, 0.72, 0.45), vec3(1.0, 0.90, 0.58), uDay), pow(1.0 - r * 2.0, 1.8) * vAlpha * (0.14 + 0.44 * uDay));
        }
      `,
    }));
    const pts = new Points(dustGeo, dustMat);
    pts.name = 'Ilha Velha · Partículas da Mata';
    group.add(pts);
  }

  const climbsAndDecks = buildTrailsAndClimbs(forest);
  group.add(climbsAndDecks.group);
  group.climbs = climbsAndDecks.climbs;
  group.landmarks = climbsAndDecks.landmarks;
  group.interaction = climbsAndDecks.interaction;

  group.tick = (time, daylight, eye) => {
    if (eye) {
      for (const im of cullChunks) {
        const c = im.userData.cull;
        const dx = c.x - eye.x, dz = c.z - eye.z;
        im.visible = dx * dx + dz * dz < (c.maxDist + 46) * (c.maxDist + 46);
      }
    }
    for (let i = 0; i < interactiveMats.length; i++) {
      interactiveMats[i].userData.clock.value = time;
      if (eye) interactiveMats[i].userData.player.value.copy(eye);
    }
    if (dustMat) { dustMat.uniforms.uTime.value = time; dustMat.uniforms.uDay.value = daylight; }
    climbsAndDecks.tick(daylight, eye);
  };

  group.dispose = () => {
    climbsAndDecks.dispose();
    for (const d of disposables) d.dispose?.();
    disposables.length = 0;
  };

  return group;
}
