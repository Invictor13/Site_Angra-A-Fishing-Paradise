import {
  Color, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedBufferAttribute,
  InstancedMesh, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial,
  Object3D, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector3
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { riverRows } from './ilha-velha-aguas.js';
import { distToForestTrail } from './ilha-velha-trilhas.js';
import { randomAt } from './seabed-field.js';
import granitoCracasUrl from '../../modelos/Ambientes/ilha-velha/mata/granito-cracas.jpg';
import seixosRioUrl from '../../modelos/Ambientes/ilha-velha/mata/seixos-rio.jpg';

function loadRockExtraTex(url) {
  if (typeof document === 'undefined' || typeof TextureLoader === 'undefined') return null;
  const t = new TextureLoader().load(url);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  return t;
}

const { sin, cos, abs, pow, max, min, sqrt } = Math;

function fracturePlanes(seed, count, minD = 0.56, spanD = 0.36) {
  const planes = [];
  for (let i = 0; i < count; i++) {
    const a = randomAt(seed, i * 3 + 1, 711) * Math.PI * 2;
    const z = randomAt(seed, i * 3 + 2, 712) * 1.72 - 0.86;
    const r = sqrt(max(0, 1 - z * z));
    const d = minD + spanD * randomAt(seed, i * 3 + 3, 713);
    planes.push([cos(a) * r, z, sin(a) * r, d]);
  }
  return planes;
}

export function sculptBlock(opts) {
  const {
    detail = 1, rx = 1, ry = 1, rz = 1, seed = 1,
    strataFreq = 4.5, strataAmp = 0.09,
    fluteAmp = 0.0, planeCount = 8, baseFlare = 0.18,
    topFlatten = 0.25, exponent = 3.4, bottomFlat = true,
    biasX = 0, biasZ = 0, originDrop = 0.42,
  } = opts;
  const raw = new IcosahedronGeometry(1, detail);
  raw.deleteAttribute('normal');
  raw.deleteAttribute('uv');
  const geo = mergeVertices(raw);
  const pos = geo.attributes.position;
  const planes = fracturePlanes(seed, planeCount);
  const p = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const r = pow(pow(abs(p.x), exponent) + pow(abs(p.y), exponent) + pow(abs(p.z), exponent), -1 / exponent);
    p.multiplyScalar(r);
    for (let k = 0; k < planes.length; k++) {
      const [nx, ny, nz, d] = planes[k];
      const dot = p.x * nx + p.y * ny + p.z * nz;
      if (dot > d) {
        const push = (dot - d) * 0.86;
        p.x -= nx * push;
        p.y -= ny * push;
        p.z -= nz * push;
      }
    }
    p.x += biasX * p.y;
    p.z += biasZ * p.y;
    const strataWave = p.y * strataFreq + p.x * 0.48 + p.z * 0.29 + 0.42 * sin(p.x * 2.6 + seed);
    const step = sin(strataWave * Math.PI) * 0.52 + sin(strataWave * Math.PI * 2) * 0.24;
    const ledgeCut = Math.exp(-abs(sin(strataWave * 1.45)) * 14) * strataAmp * 0.95;
    const micro = 0.058 * sin(p.x * 5.7 + p.z * 4.9 + seed) * cos(p.y * 4.3 - seed)
                + 0.032 * cos(p.z * 10.3 + p.y * 8.1 + seed * 1.7);
    const flute = fluteAmp * sin(Math.atan2(p.z, p.x) * 8.0 + seed * 2.1 + p.y * 0.35) * (1 - abs(p.y));
    const scale = 1 + step * strataAmp * 0.62 - ledgeCut + micro + flute;
    q.copy(p).multiplyScalar(scale);
    if (baseFlare > 0 && q.y < 0.15) {
      const fl = 1 + baseFlare * pow(max(0, 0.15 - q.y), 1.35);
      q.x *= fl;
      q.z *= fl;
    }
    if (topFlatten > 0 && q.y > 0.32) {
      q.y = 0.32 + (q.y - 0.32) * (1 - topFlatten);
    }
    if (bottomFlat && q.y < -0.52) {
      q.y = -0.52 + (q.y + 0.52) * 0.22;
    }
    pos.setXYZ(i, q.x * rx, q.y * ry, q.z * rz);
  }
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const shiftY = -bb.min.y * originDrop;
  geo.translate(0, shiftY, 0);
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;
  const colors = [];
  const ySpan = max(0.01, bb.max.y - bb.min.y);
  for (let i = 0; i < pos.count; i++) {
    const py = pos.getY(i) - shiftY;
    const ny = norm.getY(i);
    const px = pos.getX(i), pz = pos.getZ(i);
    const strataShade = 0.94 + 0.08 * sin((py / max(0.1, ry)) * strataFreq * Math.PI + px * 0.45);
    const upAO = 0.82 + 0.20 * max(0, ny * 0.72 + 0.28);
    const baseAO = 0.82 + 0.18 * min(1, max(0, (py - bb.min.y) / (ySpan * 0.40)));
    const corner = 0.95 + 0.07 * cos(px * 2.1 + pz * 1.8 + seed);
    const ao = min(1.06, max(0.72, strataShade * upAO * baseAO * corner));
    colors.push(ao, ao * 0.995, ao * 0.985);
  }
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geo;
}

// === NEW MONUMENTAL MOUNTAIN-ONLY ARCHETYPES (Serra do Mar / Pão de Açúcar style!) ===

// Broad exfoliated granite shield / dome face (wide, monumental, fluted — NOT rounded gravel balls!).
function makeMountainSlabGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 9.2, ry: 8.6, rz: 4.8, seed: 307,
      strataFreq: 3.4, strataAmp: 0.12, fluteAmp: 0.12, planeCount: 10,
      baseFlare: 0.42, topFlatten: 0.46, exponent: 4.2, biasX: 0.18, originDrop: 0.22,
    }),
    sculptBlock({
      detail: 1, rx: 6.4, ry: 5.8, rz: 3.8, seed: 311,
      strataFreq: 3.8, strataAmp: 0.11, fluteAmp: 0.08, planeCount: 8,
      baseFlare: 0.34, topFlatten: 0.50, exponent: 3.9, originDrop: 0.22,
    }).rotateY(-0.35).rotateZ(0.18).translate(5.8, -1.6, -1.1),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

// Tall sharp fractured ridge crag / cliff spire (angular layered peak silhouette, ref. crista-rochosa-cume!).
function makeMountainSpireGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 5.8, ry: 9.4, rz: 4.2, seed: 331,
      strataFreq: 4.6, strataAmp: 0.16, fluteAmp: 0.14, planeCount: 12,
      baseFlare: 0.48, topFlatten: 0.18, exponent: 3.0, biasX: -0.22, originDrop: 0.22,
    }),
    sculptBlock({
      detail: 1, rx: 4.4, ry: 6.2, rz: 3.6, seed: 337,
      strataFreq: 5.0, strataAmp: 0.15, planeCount: 10,
      baseFlare: 0.38, topFlatten: 0.28, exponent: 3.4, originDrop: 0.22,
    }).rotateZ(-0.26).rotateY(0.45).translate(-4.1, -1.4, 0.9),
    sculptBlock({
      detail: 1, rx: 5.2, ry: 3.8, rz: 3.5, seed: 347,
      strataFreq: 4.8, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.44, exponent: 3.8, originDrop: 0.22,
    }).rotateY(0.6).translate(3.4, -2.5, 1.3),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

// === COASTAL MEGA-SCALE & MEDIUM ARCHETYPES (kept lush on coast & village sea-wall!) ===

function makeMegaButtressGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 4.8, ry: 5.6, rz: 3.8, seed: 211,
      strataFreq: 5.0, strataAmp: 0.16, fluteAmp: 0.09, planeCount: 11,
      baseFlare: 0.36, topFlatten: 0.38, exponent: 3.8, biasX: 0.14, originDrop: 0.25,
    }).translate(0, 0.2, 0),
    sculptBlock({
      detail: 1, rx: 3.9, ry: 4.2, rz: 3.2, seed: 223,
      strataFreq: 5.4, strataAmp: 0.15, fluteAmp: 0.07, planeCount: 9,
      baseFlare: 0.30, topFlatten: 0.44, exponent: 3.6, originDrop: 0.25,
    }).rotateZ(-0.18).rotateY(0.35).translate(-3.4, -0.6, 0.8),
    sculptBlock({
      detail: 1, rx: 3.6, ry: 3.8, rz: 3.0, seed: 229,
      strataFreq: 4.8, strataAmp: 0.14, planeCount: 9,
      baseFlare: 0.32, topFlatten: 0.48, exponent: 3.7, originDrop: 0.25,
    }).rotateZ(0.22).rotateY(-0.28).translate(3.2, -0.8, -0.6),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeMegaBoulderGeometry() {
  const main = sculptBlock({
    detail: 2, rx: 3.9, ry: 2.8, rz: 3.3, seed: 239,
    strataFreq: 3.8, strataAmp: 0.12, planeCount: 11,
    baseFlare: 0.30, topFlatten: 0.32, exponent: 3.2, originDrop: 0.22,
  });
  const shoulder = sculptBlock({
    detail: 1, rx: 2.6, ry: 1.9, rz: 2.4, seed: 241,
    strataFreq: 4.2, strataAmp: 0.12, planeCount: 9,
    baseFlare: 0.26, topFlatten: 0.42, exponent: 3.5, originDrop: 0.22,
  }).rotateY(0.95).rotateZ(-0.20).translate(2.5, -0.5, 1.1);
  const m = mergeGeometries([main, shoulder]);
  main.dispose(); shoulder.dispose();
  return m;
}

function makeMegaShelfGeometry() {
  const parts = [
    sculptBlock({
      detail: 1, rx: 4.6, ry: 1.05, rz: 3.4, seed: 251,
      strataFreq: 6.0, strataAmp: 0.16, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.72, exponent: 4.3, originDrop: 0.25,
    }),
    sculptBlock({
      detail: 1, rx: 3.2, ry: 0.88, rz: 2.5, seed: 257,
      strataFreq: 5.4, strataAmp: 0.14, planeCount: 7,
      baseFlare: 0.28, topFlatten: 0.70, exponent: 4.0, originDrop: 0.25,
    }).rotateY(0.65).translate(2.6, -0.35, 1.1),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeShelfGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 2.55, ry: 0.56, rz: 1.85, seed: 13,
    strataFreq: 6.2, strataAmp: 0.15, planeCount: 7,
    baseFlare: 0.28, topFlatten: 0.74, exponent: 4.4, originDrop: 0.25,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.75, ry: 0.48, rz: 1.35, seed: 19,
    strataFreq: 5.5, strataAmp: 0.13, planeCount: 6,
    baseFlare: 0.22, topFlatten: 0.70, exponent: 3.9, originDrop: 0.25,
  }).rotateY(0.55).translate(1.45, -0.16, 0.55);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

function makeSlabGeometry() {
  return sculptBlock({
    detail: 1, rx: 1.95, ry: 0.54, rz: 1.48, seed: 27,
    strataFreq: 5.8, strataAmp: 0.14, planeCount: 8,
    baseFlare: 0.26, topFlatten: 0.68, exponent: 4.2, originDrop: 0.24,
  });
}

function makeWedgeGeometry() {
  const main = sculptBlock({
    detail: 1, rx: 2.65, ry: 1.25, rz: 1.95, seed: 39,
    strataFreq: 5.0, strataAmp: 0.15, planeCount: 9,
    baseFlare: 0.36, topFlatten: 0.44, exponent: 3.8, biasX: 0.22, originDrop: 0.24,
  });
  const lip = sculptBlock({
    detail: 1, rx: 1.8, ry: 0.88, rz: 1.35, seed: 43,
    strataFreq: 5.4, strataAmp: 0.13, planeCount: 7,
    baseFlare: 0.24, topFlatten: 0.50, exponent: 4.0, originDrop: 0.24,
  }).rotateZ(0.28).translate(-1.2, 0.22, 0.35);
  const m = mergeGeometries([main, lip]);
  main.dispose(); lip.dispose();
  return m;
}

function makeWallGeometry() {
  const parts = [
    sculptBlock({
      detail: 1, rx: 2.35, ry: 1.75, rz: 1.35, seed: 53,
      strataFreq: 5.6, strataAmp: 0.16, fluteAmp: 0.06, planeCount: 10,
      baseFlare: 0.34, topFlatten: 0.40, exponent: 4.0, originDrop: 0.24,
    }).translate(0, 0.1, 0),
    sculptBlock({
      detail: 1, rx: 2.05, ry: 1.45, rz: 1.25, seed: 59,
      strataFreq: 5.2, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.30, topFlatten: 0.46, exponent: 3.8, originDrop: 0.24,
    }).rotateZ(-0.18).translate(-1.75, -0.2, 0.32),
    sculptBlock({
      detail: 1, rx: 1.95, ry: 1.55, rz: 1.28, seed: 67,
      strataFreq: 5.4, strataAmp: 0.14, planeCount: 8,
      baseFlare: 0.32, topFlatten: 0.44, exponent: 3.7, originDrop: 0.24,
    }).rotateZ(0.22).translate(1.68, -0.15, -0.24),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeBoulderAGeometry() {
  return sculptBlock({
    detail: 1, rx: 1.55, ry: 0.92, rz: 1.32, seed: 73,
    strataFreq: 3.6, strataAmp: 0.10, planeCount: 10,
    baseFlare: 0.28, topFlatten: 0.32, exponent: 3.1, bottomFlat: true, originDrop: 0.24,
  });
}

function makeBoulderBGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 1.35, ry: 0.96, rz: 1.22, seed: 89,
    strataFreq: 4.0, strataAmp: 0.11, planeCount: 9,
    baseFlare: 0.28, topFlatten: 0.34, exponent: 3.3, originDrop: 0.24,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.05, ry: 0.72, rz: 0.95, seed: 97,
    strataFreq: 4.4, strataAmp: 0.12, planeCount: 8,
    baseFlare: 0.24, topFlatten: 0.40, exponent: 3.5, originDrop: 0.24,
  }).rotateY(1.1).rotateZ(-0.22).translate(1.0, -0.12, 0.38);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

function makePinnacleGeometry() {
  const parts = [
    sculptBlock({
      detail: 2, rx: 1.65, ry: 2.65, rz: 1.32, seed: 103,
      strataFreq: 5.5, strataAmp: 0.16, fluteAmp: 0.10, planeCount: 11,
      baseFlare: 0.66, topFlatten: 0.24, exponent: 3.2, biasX: -0.18, originDrop: 0.24,
    }),
    sculptBlock({
      detail: 1, rx: 1.15, ry: 1.68, rz: 0.98, seed: 109,
      strataFreq: 5.0, strataAmp: 0.14, planeCount: 9,
      baseFlare: 0.50, topFlatten: 0.32, exponent: 3.5, originDrop: 0.24,
    }).rotateZ(-0.24).translate(1.25, -0.25, 0.32),
    sculptBlock({
      detail: 1, rx: 2.45, ry: 0.68, rz: 1.98, seed: 113,
      strataFreq: 5.2, strataAmp: 0.14, planeCount: 7,
      baseFlare: 0.38, topFlatten: 0.68, exponent: 4.2, originDrop: 0.24,
    }).translate(-0.25, -0.35, -0.16),
  ];
  const m = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return m;
}

function makeCragGeometry() {
  const a = sculptBlock({
    detail: 1, rx: 1.55, ry: 0.82, rz: 1.24, seed: 127,
    strataFreq: 4.4, strataAmp: 0.17, planeCount: 11,
    baseFlare: 0.32, topFlatten: 0.24, exponent: 2.8, biasZ: 0.16, originDrop: 0.24,
  });
  const b = sculptBlock({
    detail: 1, rx: 1.08, ry: 0.64, rz: 0.96, seed: 131,
    strataFreq: 4.8, strataAmp: 0.15, planeCount: 9,
    baseFlare: 0.24, topFlatten: 0.28, exponent: 2.9, originDrop: 0.24,
  }).rotateY(0.85).rotateX(0.18).translate(-0.92, -0.1, 0.45);
  const m = mergeGeometries([a, b]);
  a.dispose(); b.dispose();
  return m;
}

// Monumental, rock-solid hero coastal sea arch (~28m wide x ~16m tall, pillars plunged down to y=-7.0!).
// Uses originDrop=0 so every block coordinate is exact and the vaulted span locks SOLIDLY inside both pillars.
function makeArchGeometry() {
  const parts = [];
  // Left massive pillar (y: -7.0 -> +11.8)
  parts.push(sculptBlock({
    detail: 2, rx: 4.8, ry: 9.6, rz: 4.4, seed: 141,
    strataFreq: 3.6, strataAmp: 0.14, fluteAmp: 0.08, planeCount: 10,
    baseFlare: 0.48, topFlatten: 0.25, exponent: 3.6, bottomFlat: false, originDrop: 0,
  }).rotateZ(-0.08).translate(-10.5, 2.2, 0));
  // Right massive pillar (y: -7.0 -> +11.4)
  parts.push(sculptBlock({
    detail: 2, rx: 4.5, ry: 9.4, rz: 4.2, seed: 149,
    strataFreq: 3.8, strataAmp: 0.14, fluteAmp: 0.08, planeCount: 10,
    baseFlare: 0.50, topFlatten: 0.28, exponent: 3.5, bottomFlat: false, originDrop: 0,
  }).rotateZ(0.09).translate(10.5, 2.0, 0.4));
  // Continuous parabolic vaulted arch bridge (7 tightly overlapping slabs starting & ending INSIDE both pillars!)
  const archSpan = [
    [-9.2, 9.8, 0.05, 0.28, 3.8, 2.8, 3.4, 151],
    [-6.6, 11.4, 0.15, 0.22, 3.9, 2.6, 3.2, 157],
    [-3.4, 12.6, 0.22, 0.12, 4.0, 2.4, 3.1, 163],
    [0.0,  13.1, 0.25, 0.00, 4.2, 2.4, 3.2, 167],
    [3.4,  12.5, 0.22, -0.12, 4.0, 2.4, 3.1, 173],
    [6.6,  11.3, 0.15, -0.22, 3.9, 2.6, 3.2, 179],
    [9.2,  9.6, 0.05, -0.28, 3.8, 2.8, 3.4, 181],
  ];
  for (const [ax, ay, az, tilt, rx, ry, rz, seed] of archSpan) {
    parts.push(sculptBlock({
      detail: 1, rx, ry, rz, seed,
      strataFreq: 4.4, strataAmp: 0.15, planeCount: 9,
      topFlatten: 0.42, exponent: 3.8, bottomFlat: false, originDrop: 0,
    }).rotateZ(tilt).translate(ax, ay, az));
  }
  // Wide reef plinths & heavy coastal flank boulders solidly anchoring both pillars into the seabed
  const bases = [
    [-12.8, -1.8, 1.4, 4.6, 4.8, 4.0, 191],
    [-9.2,  -2.2, 3.2, 3.8, 3.8, 3.4, 193],
    [12.6,  -1.9, -1.1, 4.4, 4.6, 3.9, 197],
    [9.0,   -2.4, 3.1, 3.7, 3.6, 3.3, 199],
  ];
  for (const [bx, by, bz, rx, ry, rz, seed] of bases) {
    parts.push(sculptBlock({
      detail: 1, rx, ry, rz, seed,
      strataFreq: 4.8, strataAmp: 0.13, planeCount: 8,
      baseFlare: 0.42, topFlatten: 0.52, exponent: 4.0, bottomFlat: false, originDrop: 0,
    }).translate(bx, by, bz));
  }
  const merged = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return merged;
}

export const islandAerialFogGLSL = `
  float dFog=max(0.,vFogDepth-45.);
  float baseHaze=.00054+.048*max(0.,fogDensity-.0022);
  float altClear=1.-.24*smoothstep(25.,130.,vAerialWorld.y-uAerialLevel);
  float ridgeMist=1.-smoothstep(0.,36.,abs(vAerialWorld.y-uAerialLevel-48.-10.*sin(vAerialWorld.z*.031)));
  float effHaze=baseHaze*altClear+.00014*ridgeMist*smoothstep(360.,1050.,vFogDepth);
  float fogAmt=clamp(1.-exp(-effHaze*effHaze*dFog*dFog),0.,.94);
  float isDayBlue=smoothstep(.05,.22,fogColor.b-fogColor.r)*(1.-smoothstep(.0022,.0036,fogDensity));
  vec3 aerialTint=mix(fogColor,clamp(fogColor*vec3(.84,.96,1.15),0.,1.),.55*isDayBlue*(1.-fogAmt*.45));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,aerialTint,fogAmt);
`;

// 15-type multi-biome Angra rock PBR shader (ZERO extra draw calls, ONLY 5 samplers total!):
//   0  Granito Costeiro c/ Cracas   |  5  Seixo de Quartzo (Praia)  | 10 Ardósia Escura (Rio)
//   1  Arenito Dourado (Praia/Vila) |  6  Diabásio de Maré (Praia)  | 11 Granito Preto-Musgo (Cachoeira)
//   2  Gnaisse Estriado (Montanha)  |  7  Rocha Lamacenta (Mangue)  | 12 Rocha Fenda c/ Líquen (Cachoeira)
//   3  Basalto Submerso (Oceano)    |  8  Laje Salobra Oliva (Mangue) | 13 Granito Líquen Prateado (Mata)
//   4  Rocha Coralina (Oceano)      |  9  Seixo Fluvial Polido (Rio)  | 14 Rocha Laterítica Ocre (Montanha)
function createRockMaterial(photos, seaLevel, extras = {}) {
  const [rockDiff, rockNorm, rockArm] = photos?.rock ?? [null, null, null];
  const cracasTex = extras.cracasTex ?? null;
  const pebTex = extras.pebTex ?? null;
  const mat = new MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.01,
  });
  mat.customProgramCacheKey = () => 'ilha-velha-15rocks-v5-' + (rockDiff ? 't' : 'n') + (rockNorm ? 'r' : 'n') + (rockArm ? 'a' : 'n') + (cracasTex ? 'c' : 'n') + (pebTex ? 'p' : 'n');
  mat.onBeforeCompile = shader => {
    shader.uniforms.uAerialLevel = { value: seaLevel };
    if (rockDiff) shader.uniforms.rockTex = { value: rockDiff };
    if (rockNorm) shader.uniforms.rockNorm = { value: rockNorm };
    if (rockArm) shader.uniforms.rockArm = { value: rockArm };
    if (cracasTex) shader.uniforms.cracasPhoto = { value: cracasTex };
    if (pebTex) shader.uniforms.pebPhoto = { value: pebTex };
    const defs =
      (rockDiff ? '#define RK_TEX\n' : '') +
      (rockNorm ? '#define RK_NORM\n' : '') +
      (rockArm ? '#define RK_ARM\n' : '') +
      (cracasTex ? '#define RK_CRACAS\n' : '') +
      (pebTex ? '#define RK_PEB\n' : '');
    shader.vertexShader = 'varying vec3 vAerialWorld; varying vec3 vRockWNorm; varying float vRockZone;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 rkM = modelMatrix * instanceMatrix;
        vRockZone = aRockZone;
      #else
        mat4 rkM = modelMatrix;
        vRockZone = 0.0;
      #endif
      vAerialWorld = (rkM * vec4(transformed, 1.0)).xyz;
      vRockWNorm = normalize(mat3(rkM) * objectNormal);`
    );
    shader.vertexShader = '#ifdef USE_INSTANCING\nattribute float aRockZone;\n#endif\n' + shader.vertexShader;
    shader.fragmentShader = defs + `
      varying vec3 vAerialWorld;
      varying vec3 vRockWNorm;
      varying float vRockZone;
      uniform float uAerialLevel;
      #ifdef RK_TEX
        uniform sampler2D rockTex;
      #endif
      #ifdef RK_NORM
        uniform sampler2D rockNorm;
      #endif
      #ifdef RK_ARM
        uniform sampler2D rockArm;
      #endif
      #ifdef RK_CRACAS
        uniform sampler2D cracasPhoto;
      #endif
      #ifdef RK_PEB
        uniform sampler2D pebPhoto;
      #endif
      float rkHash(vec2 p){vec3 n=fract(vec3(p.xyx)*vec3(.1031,.1077,.0973));n+=dot(n,n.yzx+33.33);return fract((n.x+n.y)*n.z);}
      float rkNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rkHash(i),rkHash(i+vec2(1.,0.)),f.x),mix(rkHash(i+vec2(0.,1.)),rkHash(i+vec2(1.,1.)),f.x),f.y);}
      float rkFbm(vec2 p){return rkNoise(p)*.52+rkNoise(p*2.13+6.7)*.28+rkNoise(p*4.71-3.1)*.14+rkNoise(p*9.6+1.3)*.06;}
      vec3 rkTriplanar(sampler2D tex, vec3 p, vec3 n, float scale){
        vec3 w=pow(abs(normalize(n)),vec3(4.));
        w/=max(.0001,w.x+w.y+w.z);
        vec3 sp=p*scale;
        return texture2D(tex,sp.yz).rgb*w.x+texture2D(tex,sp.xz).rgb*w.y+texture2D(tex,sp.xy).rgb*w.z;
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec3 rN = normalize(vRockWNorm);
      vec3 rP = vAerialWorld;
      float hSea = rP.y - uAerialLevel;
      // 15 geological rock types mapped cleanly by integer ID
      int zId = int(floor(vRockZone + 0.5));
      float isCoast = (zId == 0 || zId == 3 || zId == 4 || zId == 6) ? 1.0 : 0.0;
      float isBeach = (zId == 1 || zId == 5) ? 1.0 : 0.0;
      float isMtn   = (zId == 2 || zId == 13 || zId == 14) ? 1.0 : 0.0;
      float isMangrove = (zId == 7 || zId == 8) ? 1.0 : 0.0;
      float isRiver = (zId == 9 || zId == 10) ? 1.0 : 0.0;
      float isFall  = (zId == 11 || zId == 12) ? 1.0 : 0.0;

      // Multi-scale domain-warped FBM (smooth geological variation — NO dotted aliasing lines!).
      vec2 warp = vec2(rkFbm(rP.xz * .11 + rP.y * .07), rkFbm(rP.xz * .13 - rP.y * .09));
      float rkMac  = rkFbm(rP.xz * .14 + rP.y * .09 + warp * .55);
      float rkMed  = rkFbm(rP.xz * .62 + rP.y * .46 + warp * .30);
      float rkFine = rkNoise(rP.xz * 4.2 + rP.y * 3.6);
      float rkGrit = rkNoise(rP.xz * 15.5 + rP.y * 13.5);
      float texLuma = .52;
      #ifdef RK_TEX
        vec3 tA = rkTriplanar(rockTex, rP, rN, .17);
        vec3 tB = rkTriplanar(rockTex, rP + vec3(2.9, 1.3, 4.7), rN, .64);
        texLuma = dot(tA * .60 + tB * .40, vec3(.30, .58, .12));
      #endif
      float tone = clamp(rkMac * .42 + rkMed * .26 + texLuma * .50 - .09, 0., 1.);
      float steepWall = 1. - abs(rN.y);
      float veinField = rkFbm(rP.xz * .52 + vec2(rP.y * .41, -rP.y * .28) + warp * 1.4);
      float veinW = abs(veinField - .50);
      float vAA = max(.012, fwidth(veinW) * 1.5);
      float vein = (1. - smoothstep(.008, .028 + vAA, veinW)) * smoothstep(.28, .75, rkMed);
      float strataS = sin(rP.y * 1.35 + (rkMac - .5) * 4.8 + warp.x * 2.2);
      float strataShading = smoothstep(-.45, .85, strataS) * .12 * steepWall;

      // Distinct PBR albedo + surface wetness per rock type (0..14)
      vec3 granite = vec3(.28, .25, .21);
      float extraWet = 0.0;
      float targetRough = 0.88;
      if (zId == 0) {
        // 0: Granito Costeiro c/ Cracas
        granite = mix(vec3(.095, .078, .060), mix(vec3(.255, .212, .165), vec3(.445, .382, .308), smoothstep(.42, .92, tone)), smoothstep(.08, .50, tone));
        #ifdef RK_CRACAS
          vec3 crPhoto = rkTriplanar(cracasPhoto, rP, rN, .32);
          granite = mix(granite, crPhoto * 0.95, 0.52);
        #endif
      } else if (zId == 1) {
        // 1: Arenito Dourado de Praia
        granite = mix(vec3(.28, .23, .17), mix(vec3(.50, .43, .34), vec3(.72, .63, .51), smoothstep(.38, .90, tone)), smoothstep(.06, .48, tone));
        float sandDust = smoothstep(.40, .78, rN.y + (rkMed - .5) * .25);
        granite = mix(granite, vec3(.71, .63, .48), sandDust * .46);
        targetRough = 0.95;
      } else if (zId == 2) {
        // 2: Gnaisse Estriado da Serra
        granite = mix(vec3(.115, .118, .122), mix(vec3(.315, .308, .295), vec3(.565, .545, .512), smoothstep(.46, .92, tone)), smoothstep(.08, .50, tone));
        float fluteUV = (rP.x * .72 - rP.z * .72) * .30 + (rP.x * .18 + rP.z * .26) * .12 + warp.x * .55;
        granite *= 1. - .38 * smoothstep(.48, .84, rkFbm(vec2(fluteUV, rP.y * .038))) * steepWall;
      } else if (zId == 3) {
        // 3: Basalto Vulcânico Submerso (dark blue-charcoal glossy wet rock!)
        granite = mix(vec3(.045, .052, .062), vec3(.14, .155, .172), smoothstep(.18, .86, tone));
        extraWet = 0.85; targetRough = 0.18;
      } else if (zId == 4) {
        // 4: Rocha Coralina / Calcária (porous warm ivory w/ algae spots)
        granite = mix(vec3(.42, .38, .30), vec3(.70, .64, .52), smoothstep(.20, .86, tone));
        float calg = smoothstep(.52, .80, rkMed * .6 + rkFine * .4);
        granite = mix(granite, vec3(.22, .32, .14), calg * .48);
        granite = mix(granite, vec3(.54, .30, .28), smoothstep(.76, .92, rkFine) * .28);
        targetRough = 0.78;
      } else if (zId == 5) {
        // 5: Seixo Rolado de Quartzo Claro (beach quartz cobbles w/ pale milky veins)
        granite = mix(vec3(.52, .50, .46), vec3(.84, .82, .77), smoothstep(.22, .88, tone));
        granite = mix(granite, vec3(.94, .93, .89), vein * .55);
        targetRough = 0.44;
      } else if (zId == 6) {
        // 6: Diabásio Escuro de Maré (wet charcoal wave-beaten shore stone)
        granite = mix(vec3(.07, .065, .062), vec3(.20, .185, .170), smoothstep(.16, .88, tone));
        extraWet = 0.65; targetRough = 0.24;
      } else if (zId == 7) {
        // 7: Rocha Lamacenta c/ Ostras (Mangue)
        granite = mix(vec3(.075, .062, .048), vec3(.22, .18, .14), smoothstep(.15, .85, tone));
        #ifdef RK_CRACAS
          granite = mix(granite, rkTriplanar(cracasPhoto, rP, rN, .42) * vec3(.65, .62, .56), 0.68);
        #endif
        extraWet = 0.78; targetRough = 0.28;
      } else if (zId == 8) {
        // 8: Laje Salobra c/ Algas Oliva (Mangue)
        granite = mix(vec3(.08, .10, .055), vec3(.24, .26, .14), smoothstep(.18, .85, tone));
        extraWet = 0.72; targetRough = 0.22;
      } else if (zId == 9) {
        // 9: Seixo Fluvial Polido (Rio)
        granite = mix(vec3(.24, .21, .17), vec3(.52, .45, .36), smoothstep(.15, .88, tone));
        #ifdef RK_PEB
          granite = mix(granite, rkTriplanar(pebPhoto, rP, rN, .55) * 0.92, 0.72);
        #endif
        extraWet = 0.80; targetRough = 0.20;
      } else if (zId == 10) {
        // 10: Ardósia Escura Fluvial (Rio — layered slick blue-slate!)
        float slateLayer = 0.82 + 0.22 * sin(rP.y * 8.5 + rkMed * 2.4);
        granite = mix(vec3(.07, .085, .105), vec3(.22, .25, .28), smoothstep(.15, .88, tone)) * slateLayer;
        extraWet = 0.75; targetRough = 0.22;
      } else if (zId == 11) {
        // 11: Granito Preto-Esmeralda de Cachoeira
        granite = mix(vec3(.055, .068, .052), vec3(.18, .22, .16), smoothstep(.16, .88, tone));
        float thickMoss = smoothstep(.24, .72, rN.y * .7 + rkMed * .5);
        granite = mix(granite, vec3(.08, .22, .05), thickMoss * .88);
        extraWet = 0.95; targetRough = 0.12;
      } else if (zId == 12) {
        // 12: Rocha de Fenda Úmida c/ Líquen (Cachoeira)
        granite = mix(vec3(.14, .16, .13), vec3(.34, .36, .30), smoothstep(.18, .86, tone));
        granite = mix(granite, vec3(.38, .44, .32), smoothstep(.52, .82, rkFine * .6 + rkMed * .4) * .55);
        extraWet = 0.70; targetRough = 0.26;
      } else if (zId == 13) {
        // 13: Granito Claro c/ Líquen Prateado (Floresta)
        granite = mix(vec3(.30, .29, .26), vec3(.58, .56, .51), smoothstep(.16, .88, tone));
        float silverL = smoothstep(.54, .82, rkMed * .6 + rkFine * .4);
        granite = mix(granite, vec3(.56, .60, .52), silverL * .52);
        targetRough = 0.86;
      } else {
        // 14: Rocha Laterítica / Ferrosa Ocre (Montanha & Trilhas)
        granite = mix(vec3(.24, .12, .06), vec3(.54, .29, .14), smoothstep(.15, .86, tone));
        granite = mix(granite, vec3(.16, .11, .09), vein * .55);
        targetRough = 0.90;
      }

      // Apply organic fractures, strata shading & ARM cavity AO.
      granite *= 1. - .30 * vein - strataShading;
      #ifdef RK_ARM
        vec2 rArm = rkTriplanar(rockArm, rP, rN, .24).rg;
        granite *= mix(.78, 1.06, rArm.r);
      #else
        vec2 rArm = vec2(.88, targetRough);
      #endif
      granite *= .88 + .24 * rkFine + .10 * (rkGrit - .5);

      float rkShell = rkNoise(rP.xz * 26.0 + rP.y * 22.0);
      float tideJitter = (rkMed - .5) * .42 + (rkMac - .5) * .28;
      float splashWet = max(extraWet * 0.75, (1. - smoothstep(.32, 1.48 + tideJitter * .5, hSea)) * (isCoast + isMangrove));
      float oysterZone = smoothstep(-.68, -.06, hSea + tideJitter * .35)
                       * (1. - smoothstep(.85, 1.65 + tideJitter, hSea)) * (isCoast + isMangrove);
      float shelfPocket = smoothstep(.20, .68, rkMed * .55 + rkFine * .45 + .22 * (1. - abs(rN.y)));
      float oysterMask = clamp(oysterZone * shelfPocket, 0., 1.);
      float shellRim = smoothstep(.66, .90, rkShell * .68 + rkGrit * .32) * oysterMask;
      vec3 oysterBrown = mix(vec3(.17, .098, .054), vec3(.38, .225, .122), rkFine);
      oysterBrown = mix(oysterBrown, vec3(.72, .65, .53), shellRim * .68);
      granite = mix(granite, oysterBrown, oysterMask * .88);
      float algaeBand = smoothstep(-.58, -.04, hSea) * (1. - smoothstep(.08, .48 + rkMed * .22, hSea)) * (isCoast + isMangrove);
      granite = mix(granite, vec3(.062, .088, .028) * (.68 + .62 * rkFine), algaeBand * .78);
      float barnacle = smoothstep(.70, .90, rkShell * .55 + rkGrit * .45)
                     * smoothstep(-.18, .14, hSea) * (1. - smoothstep(.75, 1.55, hSea)) * (isCoast + isMangrove);
      granite = mix(granite, vec3(.69, .64, .54), barnacle * .68);
      float saltLine = exp(-pow((hSea - 1.38 - tideJitter * .35) / .24, 2.)) * isCoast * smoothstep(.35, .78, rkFine);
      granite = mix(granite, vec3(.58, .56, .51), saltLine * .36);
      granite *= 1. - .34 * splashWet;

      float mossBase = smoothstep(.38, .78, rN.y + (rkMed - .5) * .30) * smoothstep(.24, .64, rkMac * .55 + rkMed * .45);
      float mossMask = mossBase * (isCoast * smoothstep(2.0, 6.0, hSea) * .52
                                 + isBeach * .08
                                 + isRiver * .45
                                 + isFall * .95
                                 + isMtn * .82);
      vec3 mossCol = mix(vec3(.095, .165, .038), vec3(.235, .285, .072), rkFine);
      granite = mix(granite, mossCol, mossMask);

      diffuseColor.rgb = granite * diffuseColor.rgb;
      float rkBump = .038 * (texLuma - .46) - .030 * vein + .018 * (rkFine - .5) + .010 * (rkGrit - .5)
                   + .028 * oysterMask * (.55 + rkShell * .65) + .014 * barnacle + .012 * mossMask;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = clamp(mix(targetRough, rArm.g, .42), .10, .96);
      roughnessFactor = mix(roughnessFactor, .14, splashWet * .88);
      roughnessFactor = mix(roughnessFactor, .88, oysterMask * .72);
      roughnessFactor = mix(roughnessFactor, .94, isBeach * .50);
      roughnessFactor = mix(roughnessFactor, .95, mossMask * .60);
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      #ifdef RK_NORM
        vec3 rw = pow(abs(rN), vec3(4.));
        rw /= max(.0001, rw.x + rw.y + rw.z);
        vec3 rsp = rP * .34;
        vec2 nx = texture2D(rockNorm, rsp.yz).xy * 2. - 1.;
        vec2 ny = texture2D(rockNorm, rsp.xz).xy * 2. - 1.;
        vec2 nz = texture2D(rockNorm, rsp.xy).xy * 2. - 1.;
        vec3 dN = rw.x * vec3(0., nx) + rw.y * vec3(ny.x, 0., ny.y) + rw.z * vec3(nz, 0.);
        dN -= rN * dot(rN, dN);
        float rnFade = 1. - smoothstep(130., 340., distance(cameraPosition, rP));
        normal = normalize(normal + mat3(viewMatrix) * dN * .82 * rnFade);
      #endif
      vec3 rDpX = dFdx(rP), rDpY = dFdy(rP);
      vec2 rDh = vec2(dFdx(rkBump), dFdy(rkBump));
      vec3 rRx = cross(mat3(viewMatrix) * rDpY, normal);
      vec3 rRy = cross(normal, mat3(viewMatrix) * rDpX);
      float rDet = dot(mat3(viewMatrix) * rDpX, rRx);
      vec3 rGrad = sign(rDet) * (rDh.x * rRx + rDh.y * rRy) / max(1e-8, abs(rDet));
      float rFade = 1. - smoothstep(105., 310., distance(cameraPosition, rP));
      normal = normalize(normal - rFade * rGrad / (1. + length(rGrad)));
    `).replace('#include <fog_fragment>', islandAerialFogGLSL);
  };
  return mat;
}

const seaWalls = [
  [385, 401, 103.95, 7 / 19],
  [401, 404.3, 109.84, 12 / 19],
  [407.7, 420, 114.07, 12 / 19],
  [420, 434, 121.65, 10 / 14],
  [434, 436.3, 131.65, 3 / 15],
  [439.7, 449, 132.79, 3 / 15],
  [449, 470, 134.65, -4 / 21],
  [470, 476.3, 130.84, 2 / 23],
  [479.7, 493, 131.68, 2 / 23],
  [493, 516.4, 132.84, 3 / 21],
  [519.4, 534.0, 135.42, -2 / 22],
];

const dockClearU = [406, 438, 478, 518, 536];
const walkClearU = [388, 390, 404, 418, 432, 465, 487];

export function buildIslandRocks(forest, photos, seaLevel = 0) {
  const { origin, forward: F, survey } = forest;
  const root = new Group();
  root.name = 'Ilha Velha · Rochas e Costões';

  const toWorld = (u, v) => [
    origin.x + (v - 46) * F.x - (u - 429) * F.z,
    origin.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
  const gradAt = (x, z, d = 2.0) => {
    const dx = (survey(x + d, z) - survey(x - d, z)) / (2 * d);
    const dz = (survey(x, z + d) - survey(x, z - d)) / (2 * d);
    return [dx, dz, Math.hypot(dx, dz)];
  };
  const distToRiver = (u, v) => {
    let best = Infinity;
    for (let i = 0; i < riverRows.length; i++) {
      const [ru, rv, , , , rr] = riverRows[i];
      const d = Math.hypot(u - ru, v - rv) - rr;
      if (d < best) best = d;
    }
    return best;
  };

  const lists = {
    mountainSlab: [], mountainSpire: [],
    megaButtress: [], megaBoulder: [], megaShelf: [],
    shelf: [], slab: [], wedge: [], wall: [],
    boulderA: [], boulderB: [], pinnacle: [], crag: [],
  };
  const toUV = (x, z) => {
    const dx = x - origin.x, dz = z - origin.z;
    return [429 - F.z * dx + F.x * dz, 46 + F.x * dx + F.z * dz];
  };
  // zone: 0 = coast/sea, 1 = beach/village wall, 2 = high mountain
  const push = (kind, x, y, z, sx, sy, sz, yaw, pitch, roll, hexTint, zone = 0) => {
    // Keep EVERY forest trail, bridge, lakeside boardwalk and cabin veranda completely boulder-free!
    const [u, v] = toUV(x, z);
    const big = kind.startsWith('mega') || kind.startsWith('mountain') || kind === 'wall' || kind === 'pinnacle';
    const rockR = max(sx, sz) * (big ? 4.4 : 2.3);
    if (distToForestTrail(u, v) < rockR + 2.8) return;
    lists[kind].push({ x, y, z, sx, sy, sz, yaw, pitch, roll, hexTint, zone });
  };
  const palette = [0xf2eee6, 0xe8e2d8, 0xf7f4ee, 0xdad4c8, 0xede7dc, 0xe0dad0, 0xf5efe4];
  const pickTint = s => palette[Math.floor(s * palette.length) % palette.length];

  const placeProudOnSlope = (kind, x, z, sx, sy, sz, outwardPush, sinkY, maxTilt, tintHex, yawJitter = 0, zone = 0) => {
    const [dx, dz, sl] = gradAt(x, z, 2.5);
    const len = max(0.001, sl);
    const ox = -dx / len, oz = -dz / len;
    const px = x + ox * outwardPush;
    const pz = z + oz * outwardPush;
    const centerY = survey(x, z);
    const faceYaw = Math.atan2(ox, oz) + yawJitter;
    const tilt = Math.min(maxTilt, Math.atan(sl) * 0.58);
    push(kind, px, seaLevel + centerY - sinkY, pz, sx, sy, sz, faceYaw, tilt, yawJitter * 0.2, tintHex, zone);
  };

  // 1) Village sea-wall retaining bank (zone = 1: warm sun-baked sandy granite — KEPT EXACTLY AS LOVED!).
  let wallSeed = 0;
  for (const [uStart, uEnd, v0, slope] of seaWalls) {
    for (let u = uStart + 0.5; u < uEnd - 0.4; u += 1.35) {
      wallSeed++;
      if (dockClearU.some(du => abs(u - du) < 3.4)) continue;
      if (walkClearU.some(wu => abs(u - wu) < 2.5)) continue;
      const r1 = randomAt(wallSeed, 1, 501);
      const r2 = randomAt(wallSeed, 2, 502);
      const r3 = randomAt(wallSeed, 3, 503);
      const r4 = randomAt(wallSeed, 4, 504);
      const vWall = v0 + (u - uStart) * slope;

      const [sx0, sz0] = toWorld(u + (r2 - 0.5) * 0.45, vWall - (2.7 + 0.7 * r1));
      if (survey(sx0, sz0) > -0.3) {
        const sc = 0.85 + 0.65 * r1;
        const bZone = r4 > 0.72 ? 6 : r3 > 0.65 ? 5 : 1; // Beach: Arenito (1), Quartzo (5), Diabásio de Maré (6)
        placeProudOnSlope('slab', sx0, sz0, sc * 1.15, sc * 1.05, sc * 0.95, 0.25, sc * 0.28, 0.52, pickTint(r2), (r3 - 0.5) * 0.5, bZone);
      }
      const [mx, mz] = toWorld(u + (r1 - 0.5) * 0.45, vWall - (1.45 + 0.55 * r2));
      if (survey(mx, mz) > 0.2) {
        const sc = 1.05 + 0.85 * r3;
        const kind = r4 > 0.45 ? 'boulderB' : r4 > 0.2 ? 'wedge' : 'boulderA';
        const bZone = r1 > 0.76 ? 5 : 1;
        placeProudOnSlope(kind, mx, mz, sc * 1.12, sc * (1.05 + 0.35 * r2), sc * 0.95, 0.48, sc * 0.62, 0.42, pickTint(r3), (r1 - 0.5) * 0.85, bZone);
      }
      const [ux, uz] = toWorld(u + (r3 - 0.5) * 0.55, vWall - (0.72 + 0.35 * r1));
      if (survey(ux, uz) > 0.55) {
        const sc = 0.72 + 0.58 * r2;
        const bZone = r2 > 0.74 ? 6 : r3 > 0.62 ? 5 : 1;
        placeProudOnSlope(r1 > 0.5 ? 'crag' : 'boulderA', ux, uz, sc * 1.15, sc * 0.92, sc * 0.92, 0.38, sc * 0.48, 0.35, pickTint(r1), (r2 - 0.5) * 1.1, bZone);
      }
    }
  }

  // 2) Lush dense COASTAL rocks (zone = 0: KEPT AT FULL DENSITY — loved by the user!).
  const pinnacleSites = [];
  for (let v = 16; v <= 464; v += 7) {
    for (let u = -10; u <= 818; u += 7) {
      const r1 = randomAt(u, v, 511);
      const r2 = randomAt(u, v, 512);
      const r3 = randomAt(u, v, 513);
      const r4 = randomAt(u, v, 514);
      const su = u + (r1 - 0.5) * 4.8;
      const sv = v + (r2 - 0.5) * 4.8;
      if (su > 382 && su < 544 && sv > 52 && sv < 149) continue;
      if (su < 168 && abs(sv - 185) < 22) continue;
      if (distToRiver(su, sv) < 2.6) continue;

      const [x, z] = toWorld(su, sv);
      const h = survey(x, z);
      const sand = survey(x, z, null, true);
      const [, , sl] = gradAt(x, z, 2.5);

      if (h > -1.8 && h < 19.0 && sand < 0.24 && sl > 0.20) {
        // Coastal / ocean rock variety: 0 (Granito Cracas), 3 (Basalto Submerso), 4 (Coralina), 6 (Diabásio)
        const cZone = h < 0.6 ? (r3 > 0.5 ? 3 : 4) : (r4 > 0.78 ? 6 : r4 > 0.58 ? 4 : 0);
        if (h < 3.8) {
          const sc = 1.15 + 1.15 * r1;
          placeProudOnSlope(r4 > 0.42 ? 'megaShelf' : 'shelf', x, z,
            sc * (1.05 + 0.35 * r2), sc * (1.0 + 0.45 * r3), sc * (0.95 + 0.3 * r1),
            0.35, sc * 0.55, 0.28, pickTint(r1), (r2 - 0.5) * 1.1, cZone);
        }
        if (sl > 0.42 && r2 > 0.16) {
          const sc = 1.05 + 1.05 * r3;
          placeProudOnSlope(r4 > 0.38 ? 'megaButtress' : 'wall', x, z,
            sc * (1.0 + 0.38 * r1), sc * (1.05 + 0.52 * r2), sc * (0.9 + 0.28 * r3),
            0.85, sc * 1.85, 0.36, pickTint(r3), (r1 - 0.5) * 0.65, cZone);
        } else if (r3 > 0.18) {
          const sc = 1.0 + 1.15 * r2;
          placeProudOnSlope(r4 > 0.42 ? 'megaBoulder' : 'boulderB', x, z,
            sc * (1.0 + 0.35 * r1), sc * (0.95 + 0.45 * r3), sc * (0.95 + 0.3 * r2),
            0.55, sc * 1.05, 0.30, pickTint(r2), (r3 - 0.5) * 1.4, cZone);
        }
        if (r1 > 0.35 && h > -0.6) {
          const sc2 = 1.1 + 1.2 * r4;
          const ox = x + (r2 - 0.5) * 4.5, oz = z + (r3 - 0.5) * 4.5;
          placeProudOnSlope(r3 > 0.5 ? 'wedge' : 'boulderA', ox, oz,
            sc2 * 1.25, sc2 * 1.0, sc2 * 1.1, 0.42, sc2 * 0.62, 0.38, pickTint(r4), (r1 - 0.5) * 1.2, cZone);
        }
      }

      if (h < -0.5 && h > -4.8 && sand < 0.12 && r1 > 0.72 && su > 200 && su < 760) {
        if (dockClearU.every(du => abs(su - du) > 22) && (su < 378 || su > 515 || sv < 56)) {
          let nearLand = false;
          for (const [du, dv] of [[18, 0], [-18, 0], [0, 18], [0, -18], [14, 14], [-14, 14]]) {
            const [nx, nz] = toWorld(su + du, sv + dv);
            if (survey(nx, nz) > 1.2) { nearLand = true; break; }
          }
          if (nearLand) pinnacleSites.push({ x, z, h, r1, r2, r3, su, sv });
        }
      }
    }
  }

  // 3) SPARSE, MONUMENTAL MOUNTAIN OUTCROPS (zone = 2: huge varied Serra faces, plenty of room for lush forest!).
  const mtnPlaced = [];
  for (let v = 180; v <= 460; v += 18) {
    for (let u = 40; u <= 760; u += 18) {
      const r1 = randomAt(u, v, 601);
      const r2 = randomAt(u, v, 602);
      const r3 = randomAt(u, v, 603);
      const r4 = randomAt(u, v, 604);
      const su = u + (r1 - 0.5) * 14;
      const sv = v + (r2 - 0.5) * 14;
      if (distToRiver(su, sv) < 7.0) continue;
      const [x, z] = toWorld(su, sv);
      const h = survey(x, z);
      const [, , sl] = gradAt(x, z, 3.0);
      // Only place monumental outcrops on dramatic steep slopes or high peaks — leave forest slopes GREEN!
      const steepFace = h > 26 && sl > 0.48 && r1 > 0.42;
      const highRidge = h > 72 && sl > 0.24 && r2 > 0.46;
      if (!steepFace && !highRidge) continue;
      // Enforce generous spacing so lush Atlantic Forest dominates between grand granite shields!
      const minGap = highRidge ? 30 : 38;
      if (mtnPlaced.some(p => Math.hypot(p.x - x, p.z - z) < minGap)) continue;
      mtnPlaced.push({ x, z });
      // Mountain variety: 2 (Gnaisse), 13 (Granito Líquen Prateado), 14 (Laterítica Ocre Ferrosa)
      const mZone = r4 > 0.72 ? 14 : r3 > 0.62 ? 13 : 2;
      if (highRidge && r4 > 0.45) {
        const sc = 1.05 + 0.85 * r3;
        placeProudOnSlope('mountainSpire', x, z, sc * (0.95 + 0.45 * r1), sc * (1.0 + 0.5 * r2), sc * (0.85 + 0.3 * r3),
          1.2, sc * 3.2, 0.34, pickTint(r3), (r1 - 0.5) * 0.75, mZone);
      } else {
        const sc = 1.15 + 1.05 * r2;
        placeProudOnSlope('mountainSlab', x, z, sc * (1.0 + 0.5 * r3), sc * (0.95 + 0.48 * r1), sc * (0.85 + 0.35 * r2),
          1.6, sc * 3.6, 0.42, pickTint(r2), (r3 - 0.5) * 0.65, mZone);
      }
      if (r3 > 0.48) {
        const sc2 = 1.6 + 1.5 * r4;
        const ox = x + (r1 - 0.5) * 14, oz = z + (r2 - 0.5) * 14;
        placeProudOnSlope('crag', ox, oz, sc2 * 1.2, sc2 * 0.9, sc2 * 1.05, 0.6, sc2 * 0.85, 0.32, pickTint(r4), (r2 - 0.5) * 1.2, mZone);
      }
    }
  }

  // Up to 7 well-spaced coastal sea stacks / pinnacles.
  const chosenPinnacles = [];
  for (const s of pinnacleSites) {
    if (chosenPinnacles.length >= 7) break;
    if (chosenPinnacles.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 28)) continue;
    chosenPinnacles.push(s);
    const sc = 2.6 + 2.2 * s.r2;
    push('pinnacle', s.x, seaLevel - 1.8, s.z,
      sc, sc * (0.95 + 0.42 * s.r3), sc * (0.95 + 0.25 * s.r1),
      s.r1 * 6.283, (s.r2 - 0.5) * 0.08, (s.r3 - 0.5) * 0.08, pickTint(s.r1), 0);
    const ang = s.r2 * 6.283;
    const dist = sc * 2.2 + 2.8;
    const sc2 = 1.05 + 0.75 * s.r1;
    push('megaShelf', s.x + cos(ang) * dist, seaLevel - 0.85, s.z + sin(ang) * dist,
      sc2 * 1.15, sc2 * 1.05, sc2 * 1.1, ang + 0.8, 0.04, -0.05, pickTint(s.r2), 0);
  }

  // 4) Clean, monumental waterfall side cliffs (zones 11 = Granito Preto-Musgo, 12 = Fenda c/ Líquen!)
  for (let i = 4; i < riverRows.length - 4; i += 6) {
    const [u, v, nx, nz, h, r] = riverRows[i];
    const drop = riverRows[i - 3][4] - riverRows[i + 3][4];
    const steepFall = drop > 0.75;
    if (!steepFall) continue;
    const r1 = randomAt(i, 1, 531);
    const r2 = randomAt(i, 2, 532);
    for (const side of [-1, 1]) {
      const dist = r + 5.8 + 2.5 * r1;
      const bu = u + nx * side * dist;
      const bv = v + nz * side * dist;
      if (distToRiver(bu, bv) < 3.0) continue;
      const [wx, wz] = toWorld(bu, bv);
      const sc = 0.85 + 0.55 * r1;
      placeProudOnSlope(side > 0 ? 'mountainSlab' : 'mountainSpire', wx, wz,
        sc * 0.95, sc * 1.05, sc * 0.85, 1.0, sc * 2.8, 0.38, pickTint(r2), (r1 - 0.5) * 0.5, side > 0 ? 11 : 12);
    }
  }

  // 5) Mangrove estuary mud-oyster rocks & brackish algae slabs (zones 7 & 8)
  for (let i = 0; i < 24; i++) {
    const mu = 58 + randomAt(i, 1, 641) * 76;
    const mv = 166 + randomAt(i, 2, 642) * 52;
    const [mx, mz] = toWorld(mu, mv);
    const mh = survey(mx, mz);
    if (mh < -1.4 || mh > 1.3) continue;
    const sc = 0.72 + randomAt(i, 3, 643) * 0.95;
    push(i % 2 === 0 ? 'shelf' : 'boulderA', mx, seaLevel + mh - 0.32, mz, sc * 1.25, sc * 0.72, sc * 1.05,
      randomAt(i, 4, 644) * 6.283, 0.05, -0.04, 0xf2eee6, i % 2 === 0 ? 8 : 7);
  }

  // 6) Riverbank & rapids polished cobbles and slick dark slate (zones 9 & 10)
  for (let i = 8; i < riverRows.length - 8; i += 7) {
    const [ru, rv, nx, nz, rh, rr] = riverRows[i];
    if (rh < 0.6) continue;
    const r1 = randomAt(i, 1, 651), r2 = randomAt(i, 2, 652);
    const side = i % 2 === 0 ? 1 : -1;
    const [wx, wz] = toWorld(ru + nx * side * (rr * 0.92), rv + nz * side * (rr * 0.92));
    const wh = survey(wx, wz);
    if (wh > rh + 2.2) continue;
    const sc = 0.68 + 0.78 * r1;
    push(i % 3 === 0 ? 'slab' : 'boulderB', wx, seaLevel + Math.min(rh, wh) - 0.25, wz, sc * 1.15, sc * 0.68, sc * 0.95,
      r2 * 6.283, 0.06 * side, -0.04, 0xf5f2ec, i % 2 === 0 ? 9 : 10);
  }

  const cracasTex = loadRockExtraTex(granitoCracasUrl);
  const pebTex = loadRockExtraTex(seixosRioUrl);
  const material = createRockMaterial(photos, seaLevel, { cracasTex, pebTex });
  const geometries = {
    mountainSlab: makeMountainSlabGeometry(),
    mountainSpire: makeMountainSpireGeometry(),
    megaButtress: makeMegaButtressGeometry(),
    megaBoulder: makeMegaBoulderGeometry(),
    megaShelf: makeMegaShelfGeometry(),
    shelf: makeShelfGeometry(),
    slab: makeSlabGeometry(),
    wedge: makeWedgeGeometry(),
    wall: makeWallGeometry(),
    boulderA: makeBoulderAGeometry(),
    boulderB: makeBoulderBGeometry(),
    pinnacle: makePinnacleGeometry(),
    crag: makeCragGeometry(),
  };

  const obj = new Object3D();
  const col = new Color();
  for (const [kind, items] of Object.entries(lists)) {
    if (!items.length) {
      geometries[kind].dispose();
      continue;
    }
    const geo = geometries[kind];
    const zones = new Float32Array(items.length);
    const mesh = new InstancedMesh(geo, material, items.length);
    mesh.name = 'Rochas_' + kind;
    mesh.castShadow = kind === 'pinnacle';
    mesh.receiveShadow = true;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      obj.position.set(it.x, it.y, it.z);
      obj.rotation.set(it.pitch, it.yaw, it.roll, 'YXZ');
      obj.scale.set(it.sx, it.sy, it.sz);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      mesh.setColorAt(i, col.setHex(it.hexTint));
      zones[i] = it.zone;
    }
    geo.setAttribute('aRockZone', new InstancedBufferAttribute(zones, 1));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    root.add(mesh);
  }

  let archSite = null;
  for (let v = 24; v <= 84; v += 4) {
    for (let u = 248; u <= 304; u += 4) {
      const [ax, az] = toWorld(u, v);
      const ah = survey(ax, az);
      if (ah < -0.8 && ah > -3.8) {
        const [landX, landZ] = toWorld(u + 16, v + 14);
        if (survey(landX, landZ) > 1.2) {
          archSite = { x: ax, z: az, u, v };
          break;
        }
      }
    }
    if (archSite) break;
  }
  if (archSite) {
    const archGeo = makeArchGeometry();
    const archMesh = new Mesh(archGeo, material);
    archMesh.name = 'Arco_Rochoso_Costeiro';
    // Pillars extend deeply down to y = -7.0, so seating at seaLevel anchors BOTH feet solidly into the seabed!
    archMesh.position.set(archSite.x, seaLevel, archSite.z);
    archMesh.rotation.y = Math.atan2(-F.x, -F.z) + 0.42;
    archMesh.scale.setScalar(1.0);
    archMesh.castShadow = true;
    archMesh.receiveShadow = true;
    root.add(archMesh);
  }

  root.dispose = () => {
    root.removeFromParent();
    for (const child of [...root.children]) {
      child.dispose?.();
      child.geometry?.dispose();
    }
    material.dispose();
    cracasTex?.dispose();
    pebTex?.dispose();
  };
  return root;
}
