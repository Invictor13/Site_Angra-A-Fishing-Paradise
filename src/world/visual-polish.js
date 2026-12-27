// Visual polish pass (2026-12-26) — techniques from Victor's reference reels,
// adapted to the low-segment Ocarina-3D direction. Everything here is cheap,
// procedural (zero downloaded assets) and can be disabled with ?polish=0.
// Already present elsewhere and intentionally NOT duplicated: ACES tone
// mapping + shadows (core/view.js), planar sea reflection (world/mirror.js),
// PBR dressing (bonfim-pbr/chapel-pbr/reef-pbr), sector vegetation culling
// (ilha-velha-mata), frustum culling (three.js default + shoreVisibility).
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color,
  ConeGeometry, DataTexture, DoubleSide, Mesh, MeshBasicMaterial, PCFSoftShadowMap,
  PlaneGeometry, Points, PointsMaterial, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, Vector3, BackSide,
} from 'three';

const enabled = () => new URLSearchParams(location.search).get('polish') !== '0';

// Deterministic value-noise texture: used as a tiling normal map (surface
// relief) and roughness variation so flat materials stop looking like plastic.
function noiseNormalTexture(size = 256) {
  const height = new Float32Array(size * size);
  let seed = 1337;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const grid = [];
  for (let octave = 0, cells = 4; octave < 4; octave++, cells *= 2) {
    const g = new Float32Array((cells + 1) * (cells + 1));
    for (let i = 0; i < g.length; i++) g[i] = rand();
    grid.push({ g, cells, amp: 1 / (octave + 1) });
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const { g, cells, amp } of grid) {
      const fx = x / size * cells, fy = y / size * cells;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (a, b) => g[(b % cells) * (cells + 1) + (a % cells)];
      v += amp * ((at(ix, iy) * (1 - sx) + at(ix + 1, iy) * sx) * (1 - sy)
        + (at(ix, iy + 1) * (1 - sx) + at(ix + 1, iy + 1) * sx) * sy);
    }
    height[y * size + x] = v;
  }
  const data = new Uint8Array(size * size * 4);
  const strength = 2.2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const l = height[y * size + (x - 1 + size) % size], r = height[y * size + (x + 1) % size];
    const d = height[((y - 1 + size) % size) * size + x], u = height[((y + 1) % size) * size + x];
    const nx = (l - r) * strength, ny = (d - u) * strength, nz = 1;
    const inv = 1 / Math.hypot(nx, ny, nz), i = (y * size + x) * 4;
    data[i] = (nx * inv * .5 + .5) * 255; data[i + 1] = (ny * inv * .5 + .5) * 255;
    data[i + 2] = (nz * inv * .5 + .5) * 255; data[i + 3] = 255;
  }
  const tex = new DataTexture(data, size, size);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function installVisualPolish({ renderer, scene, camera, lighting, waterY = 0 }) {
  if (!enabled()) return { update() {}, stats: () => ({}) };
  const limited = renderer.userData.limited || renderer.userData.light;
  const stats = { env: false, materials: 0, cones: 0, culled: 0 };

  // 1) Soft shadows (PCFSoft + radius) on top of the existing shadow setup.
  renderer.shadowMap.type = PCFSoftShadowMap;
  if (lighting?.sun?.shadow) lighting.sun.shadow.radius = limited ? 2 : 4;

  // 2) Color grade: subtle saturation/contrast lift over the ACES output.
  //    CSS filter on the canvas is GPU-composited and toggleable.
  if (!limited) renderer.domElement.style.filter = 'saturate(1.07) contrast(1.03)'; // full-screen CSS filter compositing is costly on mobile GPUs

  // 3) Environment light from a procedural sky (PMREM), low intensity so the
  //    stylized look survives; standard materials get envMapIntensity capped.
  if (!limited) import('three').then(({ PMREMGenerator }) => {
    try {
      const sky = new Scene();
      const geo = new SphereGeometry(50, 16, 12);
      const mat = new ShaderMaterial({
        side: BackSide, depthWrite: false,
        uniforms: {
          top: { value: new Color('#7fb8d8') }, horizon: { value: new Color('#dff2ee') },
          ground: { value: new Color('#5d7052') },
          sunDir: { value: lighting?.sun?.position.clone().normalize() ?? new Vector3(-.4, .7, .5) },
          sunCol: { value: new Color('#fff0d5') },
        },
        vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 vP; uniform vec3 top,horizon,ground,sunDir,sunCol;
          void main(){ vec3 d=normalize(vP); float h=d.y;
            vec3 c=h>0.?mix(horizon,top,pow(h,.55)):mix(horizon,ground,pow(-h,.6));
            c+=sunCol*pow(max(dot(d,sunDir),0.),180.)*3. + sunCol*pow(max(dot(d,sunDir),0.),6.)*.25;
            gl_FragColor=vec4(c,1.); }`,
      });
      sky.add(new Mesh(geo, mat));
      const pmrem = new PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(sky, .04).texture;
      pmrem.dispose(); geo.dispose(); mat.dispose();
      stats.env = true;
    } catch (e) { console.warn('visual-polish: environment skipped', e); }
  }).catch(() => {});

  // 4) Material pass (deferred, chunked): procedural normal relief where a
  //    standard material has none, coherent roughness by name (wet rock
  //    shines, wood stays matte), leaf translucency fake (subsurface), and a
  //    Fresnel rim on transparent water-like materials (refraction feel is
  //    approximated by the existing ocean shader + this rim highlight).
  const normalTex = noiseNormalTexture(limited ? 128 : 256);
  const seen = new WeakSet();
  const leafRe = /folh|leaf|bananeira|palmeira|samambaia|grama|grass|mata|arvore|árvore/i;
  const wetRe = /rocha|rock|pedra|granito|molhad|wet|laje/i;
  const woodRe = /madeira|wood|pier|píer|barco|boat|tronco/i;
  function polishMaterial(mat, name) {
    if (!mat || seen.has(mat)) return;
    seen.add(mat);
    if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
      if ('envMapIntensity' in mat) mat.envMapIntensity = Math.min(mat.envMapIntensity ?? 1, .45);
      if (!mat.normalMap && mat.map) {
        mat.normalMap = normalTex;
        mat.normalScale?.set?.(.35, .35);
        stats.materials++;
      }
      if (wetRe.test(name)) mat.roughness = Math.min(mat.roughness ?? .8, .38);
      else if (woodRe.test(name)) mat.roughness = Math.max(mat.roughness ?? .8, .82);
      if (leafRe.test(name) && mat.emissive) {
        // Fake subsurface: faint green backlight so leaves glow against sun.
        mat.emissive = new Color('#1d3a14');
        mat.emissiveIntensity = Math.max(mat.emissiveIntensity ?? 0, .18);
      }
      mat.needsUpdate = true;
    }
    if (mat.transparent && /agua|água|water|mar|ocean|lago|rio|river/i.test(name) && !mat.userData.__fresnel) {
      mat.userData.__fresnel = true;
      const prev = mat.onBeforeCompile;
      mat.onBeforeCompile = (shader, r) => {
        prev?.(shader, r);
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `#include <dithering_fragment>
           { vec3 V = normalize(vViewPosition); vec3 N = normalize(normal);
             float fres = pow(1.0 - abs(dot(V, N)), 3.0);
             gl_FragColor.rgb += fres * vec3(0.10, 0.16, 0.18); }`);
      };
      mat.needsUpdate = true;
    }
  }

  // 5) Volumetric light cones (fake god rays): a few additive cones that
  //    follow the camera at a distance, angled along the sun, very faint.
  const coneGroup = new Mesh(new ConeGeometry(1, 1, 12, 1, true),
    new MeshBasicMaterial({ color: '#fff3cf', transparent: true, opacity: 0,
      blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false }));
  coneGroup.visible = false;
  const cones = [];
  if (!limited) {
    for (let i = 0; i < 5; i++) {
      const cone = new Mesh(coneGroup.geometry, coneGroup.material.clone());
      cone.scale.set(6 + i * 2.5, 46, 6 + i * 2.5);
      cone.renderOrder = 8;
      cone.frustumCulled = false;
      scene.add(cone); cones.push(cone);
    }
    stats.cones = cones.length;
  }

  // 6) Caustics sheet: animated procedural light-dance just above the water
  //    surface around the camera, faint additive — reads as shallow caustics
  //    and sun glitter without touching the ocean shader.
  const caustics = new Mesh(new PlaneGeometry(90, 90), new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: limited ? 0 : .10 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float uTime,uOpacity;
      float caust(vec2 p,float t){ vec2 i=p; float c=1.; float inten=.005;
        for(int n=0;n<4;n++){ float tt=t*(1.-(3.5/float(n+1)));
          i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
          c+=1./length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten))); }
        c/=4.; c=1.17-pow(c,1.4); return pow(abs(c),7.); }
      void main(){ vec2 p=vUv*22.; float c=caust(p,uTime*.55);
        float edge=smoothstep(.5,.18,length(vUv-.5));
        gl_FragColor=vec4(vec3(.75,.95,1.)*c, c*uOpacity*edge); }`,
  }));
  caustics.rotation.x = -Math.PI / 2;
  caustics.position.y = waterY + .06;
  caustics.renderOrder = 7;
  caustics.frustumCulled = false;
  if (!limited) scene.add(caustics);

  // 7) Ambient particles: drifting motes/spray around the camera (mist over
  //    water, light dust in the forest) — one Points draw call.
  let points = null, pointGeo = null;
  if (!limited) {
    const N = 420, pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - .5) * 70;
      pos[i * 3 + 1] = Math.random() * 9;
      pos[i * 3 + 2] = (Math.random() - .5) * 70;
    }
    pointGeo = new BufferGeometry();
    pointGeo.setAttribute('position', new BufferAttribute(pos, 3));
    const sprite = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 32;
      const g = c.getContext('2d'), grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,.9)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
      return new CanvasTexture(c);
    })();
    points = new Points(pointGeo, new PointsMaterial({ size: .14, map: sprite, transparent: true,
      opacity: .35, depthWrite: false, blending: AdditiveBlending, color: '#eaf6ff' }));
    points.frustumCulled = false;
    points.renderOrder = 9;
    scene.add(points);
  }

  // 8) Distance LOD / sector occlusion: periodically hide small static
  //    meshes far beyond their visual relevance and restore them on approach.
  //    Only objects WE hid are restored; gameplay visibility is never fought.
  const hiddenByUs = new Set();
  const tmpV = new Vector3();
  let cullTimer = 0, scanTimer = 2;
  function distanceCull(cam) {
    let culled = 0;
    scene.traverse(obj => {
      if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh) return;
      if (!obj.geometry?.boundingSphere) obj.geometry?.computeBoundingSphere?.();
      const r = obj.geometry?.boundingSphere?.radius ?? 0;
      if (r > 14) return; // landmarks/terrain always stay
      obj.getWorldPosition(tmpV);
      const dist = tmpV.distanceTo(cam.position);
      const limit = 240 + r * 26; // small props vanish first, trees later
      if (dist > limit && obj.visible) { obj.visible = false; hiddenByUs.add(obj); culled++; }
      else if (dist <= limit && hiddenByUs.has(obj)) { obj.visible = true; hiddenByUs.delete(obj); }
    });
    stats.culled = hiddenByUs.size;
    return culled;
  }

  let time = 0;
  return {
    stats: () => ({ ...stats }),
    update(dt, cam = camera) {
      time += dt;
      // Deferred material scan (world loads in stages): a few seconds in,
      // then occasionally, chunked by the traverse itself being one pass.
      scanTimer -= dt;
      if (scanTimer <= 0) {
        scanTimer = limited ? 30 : 12;
        scene.traverse(obj => {
          const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
          for (const m of mats) polishMaterial(m, `${obj.name ?? ''} ${m.name ?? ''}`);
        });
      }
      cullTimer -= dt;
      if (cullTimer <= 0) { cullTimer = limited ? 2.5 : .8; distanceCull(cam); }

      // Hour-of-day grade: exposure follows sun height subtly.
      const sunY = lighting?.sun?.position?.y ?? 34;
      renderer.toneMappingExposure = 1.02 + Math.min(Math.max(sunY, 0), 40) / 40 * .10;

      if (caustics.parent) {
        caustics.material.uniforms.uTime.value = time;
        caustics.position.x = cam.position.x;
        caustics.position.z = cam.position.z;
        caustics.visible = cam.position.y > waterY + .4;
      }
      if (points) {
        points.position.set(cam.position.x, waterY + .4, cam.position.z);
        points.rotation.y = time * .01;
        const arr = pointGeo.attributes.position.array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] += Math.sin(time * .7 + i) * .0016;
        }
        pointGeo.attributes.position.needsUpdate = true;
      }
      // God-ray cones: ring around camera, tilted along sun direction,
      // opacity tied to sun height (stronger morning/afternoon).
      if (cones.length) {
        const sunPos = lighting?.sun?.position ?? new Vector3(-19, 34, 24);
        const tilt = Math.atan2(Math.hypot(sunPos.x, sunPos.z), Math.max(sunPos.y, 1));
        const day = Math.min(Math.max(sunPos.y / 34, 0), 1);
        cones.forEach((cone, i) => {
          const a = i / cones.length * Math.PI * 2 + .6;
          cone.position.set(cam.position.x + Math.cos(a) * 34, waterY + 20,
            cam.position.z + Math.sin(a) * 34);
          cone.rotation.set(Math.sin(a) * tilt * .7, 0, Math.cos(a) * tilt * .7);
          cone.material.opacity = .028 * day * (1 - Math.abs(day - .55));
          cone.visible = cam.position.y > waterY + 1;
        });
      }
    },
  };
}
