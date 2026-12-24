import {
  BufferGeometry, Color, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, InstancedMesh,
  LinearFilter, LinearMipmapLinearFilter, MeshLambertMaterial, MeshStandardMaterial,
  Object3D, PlaneGeometry, RepeatWrapping, SRGBColorSpace, TextureLoader,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise, randomAt } from './seabed-field.js';
import { distToForestTrail } from './ilha-velha-trilhas.js';
import { getSharedTexture } from './shared-textures.js';

import ipeFlorUrl from '../../modelos/Ambientes/ilha-velha/mata/ipe-amarelo-flor.png';
import quaresmeiraRoxaUrl from '../../modelos/Ambientes/ilha-velha/mata/quaresmeira-roxa.png';
import costelaAdaoUrl from '../../modelos/Ambientes/ilha-velha/mata/costela-adao.png';
import lirioBrejoUrl from '../../modelos/Ambientes/ilha-velha/mata/lirio-do-brejo.png';
import orquideaBegoniaUrl from '../../modelos/Ambientes/ilha-velha/mata/orquidea-begonia.png';
import cascaEmbaubaUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-embauba.jpg';
import cascaJequitibaUrl from '../../modelos/Ambientes/ilha-velha/mata/casca-jequitiba.jpg';
import sapeMusgoUrl from '../../modelos/Ambientes/ilha-velha/mata/sape-musgo.jpg';
import granitoCracasUrl from '../../modelos/Ambientes/ilha-velha/mata/granito-cracas.jpg';
import madeiraLimoUrl from '../../modelos/Ambientes/ilha-velha/mata/madeira-limo.jpg';
import areiaMolhadaUrl from '../../modelos/Ambientes/ilha-velha/mata/areia-molhada-conchas.jpg';
import arbustoMataUrl from '../../modelos/Ambientes/ilha-velha/mata/arbusto-mata.png';
import samambaiaUrl from '../../modelos/Ambientes/ilha-velha/mata/samambaia-xaxim.png';

const { sin, cos, PI, max, min, hypot } = Math;

export const EXTRA_TEXTURES = {
  sapeMusgoUrl,
  granitoCracasUrl,
  madeiraLimoUrl,
  areiaMolhadaUrl,
  cascaEmbaubaUrl,
  cascaJequitibaUrl,
};

function loadTex(url, repeat = false) {
  return getSharedTexture(url, { srgb: true, repeat, anisotropy: 4 });
}

function prep(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const attr of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv'].includes(attr)) g.deleteAttribute(attr);
  }
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

/**
 * Curved volumetric 3D clump (replaces flat paper cards) with spherical canopy normals
 * so photorealistic botanical cutouts catch rounded sunlight from every angle.
 */
function buildCurvedClump(cards, w, h, dome = 0.24, tilt = 0.24, upBias = 0.55) {
  const parts = [];
  for (let i = 0; i < cards; i++) {
    const yaw = (i / cards) * PI + (i % 2) * 0.22;
    const p = new PlaneGeometry(w, h, 2, 2);
    const pos = p.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v) / (w * 0.5);
      const ly = pos.getY(v) / (h * 0.5);
      pos.setZ(v, dome * (1 - min(1, lx * lx * 0.55 + ly * ly * 0.5)));
    }
    p.translate(0, h * 0.45, 0);
    p.rotateX(-tilt);
    p.rotateY(yaw);
    parts.push(prep(p));
    p.dispose();
  }
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  // Apply soft spherical normals pointing outward from clump center
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i) - h * 0.22, z = pos.getZ(i);
    const sx = x, sy = y + h * upBias, sz = z;
    const l = hypot(sx, sy, sz) || 1;
    norm.setXYZ(i, sx / l, sy / l, sz / l);
  }
  norm.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Curved dome crown made of arched botanical cutout shells with spherical normals.
 * Used for photorealistic flowering Atlantic Forest trees (Ipê-amarelo, Quaresmeira, Pau-brasil, Guapuruvu).
 */
function buildFloweringCrown(shells, radius, crownY, spreadY = 0.58) {
  const parts = [];
  for (let i = 0; i < shells; i++) {
    const ga = i * 2.39996;
    const tier = shells === 1 ? 0.5 : i / (shells - 1);
    const rr = radius * 0.48 * Math.sqrt(tier);
    const w = radius * 1.15;
    const h = radius * 0.96;
    const p = new PlaneGeometry(w, h, 2, 2);
    const pos = p.attributes.position;
    for (let v = 0; v < pos.count; v++) {
      const lx = pos.getX(v) / (w * 0.5);
      const ly = pos.getY(v) / (h * 0.5);
      pos.setZ(v, radius * 0.36 * (1 - min(1, lx * lx * 0.5 + ly * ly * 0.5)));
    }
    p.rotateX(-0.35 - tier * 0.65);
    p.rotateY(ga);
    p.translate(cos(ga) * rr, crownY + radius * spreadY * (1 - tier * 0.78), sin(ga) * rr);
    parts.push(prep(p));
    p.dispose();
  }
  const geo = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const sx = pos.getX(i), sy = (pos.getY(i) - crownY) + radius * 0.48, sz = pos.getZ(i);
    const l = hypot(sx, sy, sz) || 1;
    norm.setXYZ(i, sx / l, sy / l, sz / l);
  }
  norm.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Adds photorealistic GPU wind + solar translucency (SSS) to a cutout foliage material.
 */
function enhanceFoliageMaterial(mat, clock, key) {
  mat.customProgramCacheKey = () => 'flora-avancada-shared';
  mat.onBeforeCompile = shader => {
    shader.uniforms.uWind = clock;
    shader.vertexShader = 'uniform float uWind; varying vec3 vFaW; varying vec3 vFaN;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      float swayH = smoothstep(0.08, 4.5, position.y);
      #ifdef USE_INSTANCING
        float ph = instanceMatrix[3].x * 0.22 + instanceMatrix[3].z * 0.19;
      #else
        float ph = 0.0;
      #endif
      float g = sin(uWind * 1.05 + ph + position.x * 0.28) * 0.10 + cos(uWind * 2.1 + ph * 1.5) * 0.04;
      transformed.x += g * swayH;
      transformed.z += g * 0.6 * swayH;
      #ifdef USE_INSTANCING
        vFaW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vFaN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
      #else
        vFaW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vFaN = normalize(mat3(modelMatrix) * objectNormal);
      #endif
    `);
    shader.fragmentShader = 'varying vec3 vFaW; varying vec3 vFaN;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `
      #include <color_fragment>
      diffuseColor.rgb *= mix(0.72, 1.12, clamp(vFaN.y * 0.5 + 0.5, 0.0, 1.0));
    `)
      .replace('#include <lights_fragment_end>', `
      #include <lights_fragment_end>
      vec3 vD = normalize(cameraPosition - vFaW);
      float sss = pow(max(0.0, dot(-vD, normalize(vec3(0.48, 0.72, -0.45)))), 3.0);
      reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.56, 0.76, 0.18) * (sss * 0.36);
    `);
  };
  return mat;
}

/**
 * Builds the photorealistic extra Atlantic Forest flora layer for Ilha Velha:
 * - Flowering hero trees (Ipê-amarelo, Quaresmeira-roxa) with real photo blossoms + custom bark
 * - Coastal/humid medium shrubs (Costela-de-adão, Filodendro/Imbé, Clúsia, Hibisco-da-praia, Pata-de-vaca)
 * - Small woodland & streamside plants (Lírio-do-brejo, Begônia-da-mata, Orquídea-da-pedra, Avenca, Samambaia-de-metro)
 * Uses spatial sectors for native Three.js frustum culling (zero manual camera dot/cooldown bugs!).
 */
export function buildAdvancedFlora(forest) {
  const root = new Group();
  root.name = 'Ilha Velha · Flora Avançada Mata Atlântica';
  const { origin: O, forward: F, sea, survey } = forest;
  const clock = { value: 0 };

  const ipeTex = loadTex(ipeFlorUrl);
  const quarTex = loadTex(quaresmeiraRoxaUrl);
  const costelaTex = loadTex(costelaAdaoUrl);
  const lirioTex = loadTex(lirioBrejoUrl);
  const orqTex = loadTex(orquideaBegoniaUrl);
  const barkEmbauba = loadTex(cascaEmbaubaUrl, true);
  const barkJequitiba = loadTex(cascaJequitibaUrl, true);
  const arbustoTex = loadTex(arbustoMataUrl);
  const samambaiaTex = loadTex(samambaiaUrl);

  const toW = (u, v) => [
    O.x + (v - 46) * F.x - (u - 429) * F.z,
    O.z + (v - 46) * F.z + (u - 429) * F.x,
  ];
  const validGround = (x, z, minH = 1.6, maxH = 85, maxSlope = 0.85) => {
    const h = survey(x, z);
    if (h === null || h < minH || h > maxH) return null;
    const dx = x - O.x, dz = z - O.z;
    const u = 429 - F.z * dx + F.x * dz;
    const v = 46 + F.x * dx + F.z * dz;
    if (distToForestTrail(u, v) < 1.8) return null;
    const slope = hypot(survey(x + 1.2, z) - survey(x - 1.2, z), survey(x, z + 1.2) - survey(x, z - 1.2)) / 2.4;
    if (slope > maxSlope) return null;
    return { h, u, v, slope };
  };

  // Sample natural ecological clusters around trails, hills & river valley (lean total count = fast FPS!)
  const ipeSites = [], quarSites = [];
  const costelaSites = [], clusiaSites = [], lirioSites = [], orqSites = [], avencaSites = [];

  for (let i = 0; i < 420; i++) {
    const u = 148 + randomAt(i, 1, 2101) * 440;
    const v = 90 + randomAt(i, 2, 2102) * 205;
    const [x, z] = toW(u, v);
    const info = validGround(x, z, 2.2, 78, 0.56);
    if (!info) continue;
    const n = noise(x / 38, z / 38, 2111);
    const dTr = distToForestTrail(u, v);
    const inVillage = u > 382 && u < 538 && v > 58 && v < 156;
    if (inVillage) continue;

    // 1. Ipê-amarelo (sunlit ridges & forest breaks — iconic golden pops on green hills!)
    if (ipeSites.length < 34 && info.h > 10 && info.slope < 0.44 && n > 0.56 && randomAt(i, 3, 2103) < 0.42) {
      ipeSites.push([x, sea + info.h - 0.55, z, 0.85 + randomAt(i, 4, 2104) * 0.45, randomAt(i, 5, 2105) * PI * 2]);
      continue;
    }
    // 2. Quaresmeira roxa (mid-elevation gentler slopes matching Serra do Mar!)
    if (quarSites.length < 38 && info.h > 6 && info.h < 54 && info.slope < 0.42 && n < 0.52 && randomAt(i, 6, 2106) < 0.42) {
      quarSites.push([x, sea + info.h - 0.55, z, 0.82 + randomAt(i, 7, 2107) * 0.42, randomAt(i, 8, 2108) * PI * 2]);
      continue;
    }
    // 3. Costela-de-adão / Imbé (humid trail edges & valley floor)
    if (costelaSites.length < 95 && dTr < 28 && info.h > 2.5 && info.h < 42) {
      costelaSites.push([x, sea + info.h - 0.14, z, 0.85 + randomAt(i, 9, 2109) * 0.55, randomAt(i, 10, 2110) * PI * 2]);
    }
    // 4. Clúsia / Hibisco / Pata-de-vaca (coastal slopes & sunny edges)
    if (clusiaSites.length < 85 && info.h < 22 && info.slope < 0.65 && randomAt(i, 11, 2111) < 0.55) {
      clusiaSites.push([x, sea + info.h - 0.16, z, 0.90 + randomAt(i, 12, 2112) * 0.55, randomAt(i, 13, 2113) * PI * 2]);
    }
  }

  // Humid river & Lago da Mata margins: Lírio-do-brejo, Begônia/Orquídea & Avenca!
  for (let i = 0; i < 240; i++) {
    const u = 152 + randomAt(i, 1, 2201) * 105;
    const v = 180 + randomAt(i, 2, 2202) * 58;
    const [x, z] = toW(u, v);
    const info = validGround(x, z, 2.2, 24, 0.88);
    if (!info) continue;
    const s = 0.72 + randomAt(i, 3, 2203) * 0.52;
    const yaw = randomAt(i, 4, 2204) * PI * 2;
    const pick = i % 3;
    if (pick === 0 && lirioSites.length < 62) lirioSites.push([x, sea + info.h - 0.12, z, s, yaw]);
    else if (pick === 1 && orqSites.length < 70) orqSites.push([x, sea + info.h - 0.10, z, s * 0.9, yaw]);
    else if (avencaSites.length < 64) avencaSites.push([x, sea + info.h - 0.10, z, s * 0.78, yaw]);
  }

  const makeInst = (name, geo, mat, sites, tintFn = null, shadow = false) => {
    if (!sites.length) return null;
    const mesh = new InstancedMesh(geo, mat, sites.length);
    const obj = new Object3D(), col = new Color();
    sites.forEach(([x, y, z, s, yaw], i) => {
      obj.position.set(x, y, z);
      obj.rotation.set(0, yaw, 0);
      obj.scale.setScalar(s);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
      if (tintFn) { tintFn(col, i); mesh.setColorAt(i, col); }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    mesh.name = name;
    root.add(mesh);
    return mesh;
  };

  // Hero flowering trees: real tapered 3D cylindrical trunk + forked Y-branches + lush rounded blossom crown!
  const buildFloweringTree = (label, sites, tex, barkTex, key, trunkH, crownR, barkTint, tintFn) => {
    if (!sites.length) return null;
    const tParts = [];
    const main = new CylinderGeometry(0.14, 0.31, trunkH, 7, 2);
    main.translate(0, trunkH * 0.45, 0);
    tParts.push(prep(main));
    main.dispose();
    // 3 natural forked branches rising into the flowering canopy (eliminates "lollipop on a stick"!)
    for (let b = 0; b < 3; b++) {
      const ba = (b / 3) * PI * 2 + 0.45;
      const bLen = crownR * 0.72;
      const br = new CylinderGeometry(0.065, 0.13, bLen, 5);
      br.translate(0, bLen * 0.5, 0);
      br.rotateZ(-0.56);
      br.rotateY(ba);
      br.translate(0, trunkH * 0.76, 0);
      tParts.push(prep(br));
      br.dispose();
    }
    const trunkGeo = mergeGeometries(tParts);
    for (const g of tParts) g.dispose();
    const tMat = new MeshStandardMaterial({ map: barkTex, color: barkTint, roughness: 0.90 });
    const cGeo = buildFloweringCrown(16, crownR, trunkH * 0.84, 0.66);
    const cMat = enhanceFoliageMaterial(new MeshLambertMaterial({
      map: tex, alphaTest: 0.48, side: DoubleSide,
    }), clock, key);
    const grp = new Group();
    grp.name = label;
    const tMesh = new InstancedMesh(trunkGeo, tMat, sites.length);
    const cMesh = new InstancedMesh(cGeo, cMat, sites.length);
    const obj = new Object3D(), col = new Color();
    sites.forEach(([x, y, z, s, yaw], i) => {
      obj.position.set(x, y, z);
      obj.rotation.set(0, yaw, 0);
      obj.scale.setScalar(s);
      obj.updateMatrix();
      tMesh.setMatrixAt(i, obj.matrix);
      cMesh.setMatrixAt(i, obj.matrix);
      if (tintFn) { tintFn(col, i); cMesh.setColorAt(i, col); }
    });
    tMesh.instanceMatrix.needsUpdate = true;
    cMesh.instanceMatrix.needsUpdate = true;
    if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
    tMesh.computeBoundingSphere();
    cMesh.computeBoundingSphere();
    tMesh.receiveShadow = true;
    cMesh.receiveShadow = true;
    grp.add(tMesh, cMesh);
    root.add(grp);
    return grp;
  };

  // Keep natural neutral tint so green leaves stay GREEN while blossoms stay true yellow/purple!
  buildFloweringTree('Ilha Velha · Ipês Amarelos', ipeSites, ipeTex, barkJequitiba, 'ipe', 8.6, 4.4, 0x6b5a4a, (c, i) => {
    c.setHex(i % 2 ? 0xffffff : 0xf4f2e6);
  });
  buildFloweringTree('Ilha Velha · Quaresmeiras Roxas', quarSites, quarTex, barkJequitiba, 'quaresmeira', 7.2, 4.0, 0x7a6d5e, (c, i) => {
    c.setHex(i % 2 ? 0xffffff : 0xf2f4ee);
  });

  // Medium & small curved photorealistic clumps using fast MeshLambertMaterial (cuts 5 PBR shader loops!)
  const costelaGeo = buildCurvedClump(3, 1.85, 1.55, 0.28, 0.22);
  const costelaMat = enhanceFoliageMaterial(new MeshLambertMaterial({ map: costelaTex, alphaTest: 0.48, side: DoubleSide }), clock, 'costela');
  const costelaMesh = makeInst('Ilha Velha · Costelas-de-adão', costelaGeo, costelaMat, costelaSites, (c, i) => c.setHex(i % 2 ? 0xeaf5df : 0xd4e8c4));

  const clusiaGeo = buildCurvedClump(3, 2.05, 1.65, 0.30, 0.26);
  const clusiaMat = enhanceFoliageMaterial(new MeshLambertMaterial({ map: arbustoTex, alphaTest: 0.46, side: DoubleSide }), clock, 'clusia');
  const clusiaMesh = makeInst('Ilha Velha · Clúsias e Hibiscos', clusiaGeo, clusiaMat, clusiaSites, (c, i) => c.setHex(i % 3 === 0 ? 0xcfe4a8 : i % 2 ? 0xbdd69c : 0xe4efd2));

  // Small humid woodland & river-margin plants (Lírio-do-brejo, Begônia/Orquídea, Avenca)
  const lirioGeo = buildCurvedClump(2, 1.15, 1.25, 0.16, 0.14);
  const lirioMat = enhanceFoliageMaterial(new MeshLambertMaterial({ map: lirioTex, alphaTest: 0.48, side: DoubleSide }), clock, 'lirio');
  const lirioMesh = makeInst('Ilha Velha · Lírios-do-brejo', lirioGeo, lirioMat, lirioSites);

  const orqGeo = buildCurvedClump(2, 0.92, 0.78, 0.14, 0.18);
  const orqMat = enhanceFoliageMaterial(new MeshLambertMaterial({ map: orqTex, alphaTest: 0.48, side: DoubleSide }), clock, 'orq');
  const orqMesh = makeInst('Ilha Velha · Orquídeas e Begônias', orqGeo, orqMat, orqSites);

  const avencaGeo = buildCurvedClump(3, 0.85, 0.68, 0.14, 0.34);
  const avencaMat = enhanceFoliageMaterial(new MeshLambertMaterial({ map: samambaiaTex, alphaTest: 0.42, side: DoubleSide }), clock, 'avenca');
  const avencaMesh = makeInst('Ilha Velha · Avencas e Samambaias', avencaGeo, avencaMat, avencaSites, (c, i) => c.setHex(i % 2 ? 0xc4e0a2 : 0xdcf0be));

  const [cenX, cenZ] = toW(250, 180);
  const [rivX, rivZ] = toW(205, 210);
  root.tick = (time, _daylight, eye) => {
    clock.value = time;
    const dCen = hypot(eye.x - cenX, eye.z - cenZ);
    root.visible = dCen < 1250;
    if (!root.visible) return;
    // Small/medium understory hides beyond ~150 m while flowering Ipês & Quaresmeiras stay visible!
    const showMed = dCen < 280;
    if (costelaMesh) costelaMesh.visible = showMed;
    if (clusiaMesh) clusiaMesh.visible = showMed;
    const showRiv = hypot(eye.x - rivX, eye.z - rivZ) < 150;
    if (lirioMesh) lirioMesh.visible = showRiv;
    if (orqMesh) orqMesh.visible = showRiv;
    if (avencaMesh) avencaMesh.visible = showRiv;
  };
  root.dispose = () => {
    // Shared textures are managed globally by shared-textures.js; only dispose geo/mat!
    root.traverse(obj => {
      if (obj.isMesh || obj.isInstancedMesh) {
        obj.geometry?.dispose();
        obj.material?.dispose();
      }
    });
  };
  return root;
}
