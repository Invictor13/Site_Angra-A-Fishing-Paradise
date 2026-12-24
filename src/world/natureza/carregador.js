import { DoubleSide, Matrix4, MeshDepthMaterial, MeshLambertMaterial, RGBADepthPacking } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { NATUREZA, resolveNatureId } from './registro.js';

const cache = new Map();
const resolved = new Map();
const loader = new GLTFLoader();
const sharedOpaqueDepth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, side: DoubleSide });
const ventoGrama = { value: 0 };

export function atualizarVentoNatureza(tempo) {
  ventoGrama.value = tempo;
}

function normalizeGeometry(source, matrix) {
  const src = source.index ? source.toNonIndexed() : source.clone();
  src.applyMatrix4(matrix);
  if (!src.attributes.normal) src.computeVertexNormals();
  // Keep consistent attribute set across sub-meshes so mergeGeometries never fails.
  for (const name of Object.keys(src.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'color') {
      src.deleteAttribute(name);
    }
  }
  return src;
}

function buildDepthMaterial(mat) {
  if (!mat?.map || (!mat.transparent && !(mat.alphaTest > 0))) {
    return sharedOpaqueDepth;
  }
  const depth = new MeshDepthMaterial({
    depthPacking: RGBADepthPacking,
    map: mat.map,
    alphaTest: mat.alphaTest > 0 ? mat.alphaTest : 0.35,
    side: mat.side ?? DoubleSide,
  });
  return depth;
}

function splitSceneIntoParts(scene, meta) {
  scene.updateMatrixWorld(true);
  const buckets = new Map();
  const invRoot = new Matrix4();
  scene.traverse(obj => {
    if (!obj.isMesh || !obj.geometry) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const groups = obj.geometry.groups?.length ? obj.geometry.groups : null;
    if (groups && mats.length > 1) {
      // Single-material split is sufficient for our GLBs; merge per primary material.
      for (const mat of mats) {
        if (!buckets.has(mat)) buckets.set(mat, []);
      }
      buckets.get(mats[0]).push(normalizeGeometry(obj.geometry, obj.matrixWorld));
      return;
    }
    const mat = mats[0];
    if (!mat) return;
    if (!buckets.has(mat)) buckets.set(mat, []);
    buckets.get(mat).push(normalizeGeometry(obj.geometry, obj.matrixWorld));
  });
  void invRoot;

  const parts = [];
  for (let [material, geos] of [...buckets]) {
    if (!geos.length) continue;
    const geometria = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) for (const g of geos) g.dispose();
    if (!geometria) continue;
    geometria.computeBoundingSphere();
    geometria.computeBoundingBox();
    if (material.map) {
      material.needsUpdate = true;
    }
    if (meta?.id === 'bananeira' && !meta?.materialCompartilhado) {
      // Harmonização 2026-12-22: mesmo padrão Lambert da mata (sem PBR destoante).
      const lambert = new MeshLambertMaterial({
        name: material.name, map: material.map ?? null,
        color: material.color?.clone?.() ?? undefined,
        side: material.side ?? DoubleSide,
        alphaTest: material.alphaTest ?? 0,
        transparent: material.transparent ?? false,
      });
      buckets.delete(material); buckets.set(lambert, geos);
      material = lambert;
      if (material.name === 'FolhaMat') {
        material.onBeforeCompile = shader => {
          shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
            #include <begin_vertex>
            float rH = length(transformed.xz);
            float above = smoothstep(1.35, 2.35, transformed.y);
            transformed.y -= pow(smoothstep(0.32, 2.15, rH), 1.6) * 0.64 * above;
          `);
          shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
            #include <map_fragment>
            // Harmonização 2026-12-22: folha no verde-oliva natural da mata.
            // Dessatura forte, escurece e quebra a uniformidade do close macro
            // com manchas, sombra entre nervuras e bordas secas por ruído no UV.
            float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            vec3 desat = mix(vec3(lum), diffuseColor.rgb, 0.38);
            diffuseColor.rgb = desat * vec3(0.34, 0.44, 0.27);
            vec2 fuv = vMapUv;
            float mancha = sin(fuv.x * 37.0 + sin(fuv.y * 23.0) * 2.1) * sin(fuv.y * 41.0 + sin(fuv.x * 17.0) * 1.7);
            diffuseColor.rgb *= 0.90 + 0.10 * mancha;
            float nervura = 0.92 + 0.08 * sin(fuv.x * 220.0);
            diffuseColor.rgb *= nervura;
            float bordaSeca = smoothstep(0.86, 1.0, abs(fuv.x - 0.5) * 2.0) * (0.5 + 0.5 * mancha);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.24, 0.10), bordaSeca * 0.45);
          `);
        };
        material.customProgramCacheKey = () => 'bananeira-folha-mata-v2';
      }
    }
    if ((meta?.id === 'tufo-grama' || meta?.id === 'tufo-grama-bonfim') && !meta?.materialCompartilhado) {
      const nAttr = geometria.attributes.normal;
      if (nAttr) {
        for (let i = 0; i < nAttr.count; i++) nAttr.setXYZ(i, 0, 1, 0);
        nAttr.needsUpdate = true;
      }
      material.alphaTest = 0.36;
      material.transparent = false;
      material.side = DoubleSide;
      material.roughness = 0.88;
      material.metalness = 0.0;
      material.onBeforeCompile = shader => {
        shader.uniforms.uWindTime = ventoGrama;
        shader.vertexShader = 'uniform float uWindTime;\n' + shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float swayH = smoothstep(0.02, 0.22, transformed.y);
          #ifdef USE_INSTANCING
            float windPhase = instanceMatrix[3].x * 0.45 + instanceMatrix[3].z * 0.37;
          #else
            float windPhase = 0.0;
          #endif
          float gust = sin(uWindTime * 1.85 + windPhase) * 0.022 + sin(uWindTime * 3.1 + windPhase * 1.7) * 0.008;
          transformed.x += gust * swayH;
          transformed.z += gust * 0.55 * swayH;`
        );
      };
      material.customProgramCacheKey = () => 'tufo-grama-vento-v2';
    }
    const shared = Boolean(meta?.materialCompartilhado);
    // Apply spherical canopy normals + baked interior AO to shared-material tree/shrub GLBs
    // so LOD 0 GLB crowns share the exact same lush 3D rounded shading as curved LOD 1/2 crowns!
    if (shared && (meta?.id === 'arvore-copa' || meta?.id === 'manaca' || meta?.id === 'amendoeira' || meta?.id === 'heliconia')) {
      const pos = geometria.attributes.position;
      const uvAttr = geometria.attributes.uv;
      const normAttr = geometria.attributes.normal;
      const colAttr = geometria.attributes.color;
      if (pos && uvAttr && normAttr) {
        let minY = Infinity, maxY = -Infinity, sumX = 0, sumY = 0, sumZ = 0, leafN = 0;
        for (let i = 0; i < pos.count; i++) {
          if (uvAttr.getX(i) < 0) continue;
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          sumX += x; sumY += y; sumZ += z; leafN++;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        if (leafN > 0 && maxY > minY + 0.05) {
          const cx = sumX / leafN, cy = sumY / leafN, cz = sumZ / leafN;
          let maxR = 0.25;
          for (let i = 0; i < pos.count; i++) {
            if (uvAttr.getX(i) < 0) continue;
            const r = Math.hypot(pos.getX(i) - cx, pos.getY(i) - cy, pos.getZ(i) - cz);
            if (r > maxR) maxR = r;
          }
          const isShrub = meta.id === 'heliconia';
          const upBias = isShrub ? 0.52 : 0.40;
          const aoStr = isShrub ? 0.36 : 0.44;
          for (let i = 0; i < pos.count; i++) {
            if (uvAttr.getX(i) < 0) continue;
            const dx = (pos.getX(i) - cx) / maxR;
            const dy = (pos.getY(i) - cy) / maxR;
            const dz = (pos.getZ(i) - cz) / maxR;
            const rad = Math.hypot(dx, dy, dz);
            const sx = dx, sy = dy + upBias, sz = dz;
            const len = Math.hypot(sx, sy, sz) || 1;
            normAttr.setXYZ(i, sx / len, sy / len, sz / len);
            if (colAttr) {
              const hF = Math.max(0, Math.min(1, (pos.getY(i) - minY) / (maxY - minY)));
              const rF = Math.max(0, Math.min(1, (rad - 0.16) / 0.84));
              const shade = Math.max(0.46, Math.min(1.10, (1 - aoStr) + aoStr * (0.42 * rF + 0.58 * hF) + 0.06 * Math.max(0, sy / len)));
              colAttr.setXYZ(i, colAttr.getX(i) * shade, colAttr.getY(i) * shade, colAttr.getZ(i) * shade);
            }
          }
          normAttr.needsUpdate = true;
          if (colAttr) colAttr.needsUpdate = true;
        }
      }
    }
    parts.push({
      geometria,
      material: shared ? null : material,
      depthMaterial: shared ? null : buildDepthMaterial(material),
    });
  }
  const alturaReal = meta?.alturaMetros || 1;
  const alturaAlvo = meta?.alturaAlvoNoJogo || alturaReal;
  return {
    parts,
    scaleNorm: alturaAlvo / alturaReal,
    usarTint: meta?.usarTint ?? true,
    meta,
  };
}

/**
 * Carrega e faz cache de uma espécie do catálogo `NATUREZA`.
 * Retorna `null` (sem lançar erro) se o arquivo estiver ausente ou falhar,
 * garantindo fallback automático para a geometria procedural.
 */
export function carregarEspecie(kind) {
  const id = resolveNatureId(kind);
  if (cache.has(id)) return cache.get(id);

  const entry = NATUREZA.get(id);
  if (!entry || !entry.asset || typeof document === 'undefined') {
    if (entry && entry.meta?.arquivo && !entry.asset) {
      console.warn(`[natureza] GLB ausente para "${id}" (${entry.meta.arquivo}); usando fallback procedural.`);
    }
    resolved.set(id, null);
    const p = Promise.resolve(null);
    cache.set(id, p);
    return p;
  }

  const promise = (async () => {
    try {
      const raw = entry.asset;
      const buffer = raw.buffer
        ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
        : raw;
      const gltf = await loader.parseAsync(buffer, '');
      const data = splitSceneIntoParts(gltf.scene, entry.meta);
      if (!data.parts.length) throw new Error('GLB sem geometrias válidas');
      resolved.set(id, data);
      return data;
    } catch (err) {
      console.warn(`[natureza] Falha ao carregar GLB de "${id}"; usando fallback procedural.`, err);
      resolved.set(id, null);
      return null;
    }
  })();

  cache.set(id, promise);
  return promise;
}

/**
 * Acesso síncrono ao cache já carregado (para loops de frame como `IslandForest.update`).
 * Retorna `{ parts, scaleNorm, usarTint, meta }` ou `null`.
 */
export function obterEspecieCarregada(kind) {
  const id = resolveNatureId(kind);
  return resolved.get(id) ?? null;
}

/**
 * Utilitário genérico por LOD: no LOD 0 retorna as partes do GLB carregado quando disponível;
 * nos LODs distantes (1 e 2) ou em fallback, retorna `{ parts: [{ geometria, material: null }], scaleNorm: 1, usarTint: true }`.
 */
export function obterGeometriaPorLod(kind, lod, proceduralFn) {
  if (lod === 0) {
    const loaded = obterEspecieCarregada(kind);
    if (loaded?.parts?.length) return loaded;
  }
  const geometria = proceduralFn(kind, lod);
  return {
    parts: [{ geometria, material: null }],
    scaleNorm: 1,
    usarTint: true,
    procedural: true,
  };
}
