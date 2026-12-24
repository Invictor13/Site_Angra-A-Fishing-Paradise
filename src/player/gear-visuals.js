import {
  BoxGeometry, CatmullRomCurve3, Color, CylinderGeometry, DoubleSide,
  Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial,
  SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three';

/**
 * Attaches real 3D diving & caiçara equipment directly to Victor's skeleton
 * (`Cabeca`, `Torax`, `Pelve`, `Antebraco.L`) and tints his clothing materials
 * so every mask, snorkel, hat, bandana, shirt, vest, raincoat, wetsuit, scuba
 * tank, backpack, creel, belt, torch, dive computer, and shell amulet is
 * genuinely visible in 3rd-person view and shadows!
 */
export function attachProtagonistGear(protagonist) {
  const root = protagonist.root;
  const bone = name => root.getObjectByName(name);
  const headBone = bone('Cabeca');
  const chestBone = bone('Torax');
  const pelvisBone = bone('Pelve');
  const wristBone = bone('Antebraco.L');

  // Shared materials cached lightly (Lambert for matte gear, sleek tinted glass for visors)
  const mat = (hex, opts = {}) => new MeshLambertMaterial({ color: hex, ...opts });
  const glassMat = (hex, opacity = 0.42) => new MeshPhysicalMaterial({
    color: hex, transparent: true, opacity, roughness: 0.08, metalness: 0.1,
    reflectivity: 0.9, side: DoubleSide, depthWrite: false,
  });

  const makeBox = (w, h, d, m, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };
  const makeCyl = (rt, rb, h, seg, m, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(new CylinderGeometry(rt, rb, h, seg), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // Remember original shirt/pants/bag references for clean outfit swaps
  const shirtMeshes = [];
  const bagMeshes = [];
  const pantsMeshes = [];
  const shirtOrigColors = new Map();
  const pantsOrigColors = new Map();
  root.traverse(obj => {
    if (!obj.isMesh) return;
    if (/^Bolsa/.test(obj.name)) bagMeshes.push(obj);
    if (/^(Camisa|Camiseta)/.test(obj.name) && obj.material) {
      shirtMeshes.push(obj);
      if (!shirtOrigColors.has(obj.material)) shirtOrigColors.set(obj.material, obj.material.color.clone());
    }
    if (/^(Calça|Barra)/.test(obj.name) && obj.material) {
      pantsMeshes.push(obj);
      if (!pantsOrigColors.has(obj.material)) pantsOrigColors.set(obj.material, obj.material.color.clone());
    }
  });

  const groups = {};
  const register = (id, parent) => {
    if (!parent) return null;
    const g = new Group();
    g.name = 'Gear_' + id;
    g.visible = false;
    parent.add(g);
    groups[id] = g;
    return g;
  };

  // --- HEAD GEAR (local to Cabeca bone; head center ~ (0, 0.14, 0.01), face +Z ≈ 0.12) ---
  if (headBone) {
    // 1. Máscara Básica (black silicone skirt + split glass visor + elastic strap)
    const mb = register('mask_basic', headBone);
    mb.add(makeBox(0.155, 0.068, 0.022, mat(0x1b2024), 0, 0.135, 0.118));
    mb.add(makeBox(0.138, 0.052, 0.010, glassMat(0x5ec9e8, 0.45), 0, 0.135, 0.132));
    mb.add(makeBox(0.012, 0.052, 0.016, mat(0x2a3136), 0, 0.135, 0.133)); // bridge
    mb.add(makeBox(0.038, 0.032, 0.026, mat(0x1b2024), 0, 0.098, 0.126)); // nose pocket
    const strap = new Mesh(new TorusGeometry(0.105, 0.010, 6, 18), mat(0x1e2429));
    strap.rotation.x = Math.PI * 0.5;
    strap.position.set(0, 0.136, 0.008);
    strap.scale.set(0.95, 1.12, 1.0);
    mb.add(strap);

    // 2. Máscara Panorâmica (wide curved cyan lens + silver frame)
    const mp = register('mask_panoramic', headBone);
    mp.add(makeBox(0.172, 0.078, 0.024, mat(0x2b3640), 0, 0.135, 0.118));
    mp.add(makeBox(0.158, 0.064, 0.012, glassMat(0x38bdf8, 0.48), 0, 0.135, 0.133));
    mp.add(makeBox(0.040, 0.034, 0.026, mat(0x1a2228), 0, 0.096, 0.128));
    const mpRim = new Mesh(new BoxGeometry(0.176, 0.010, 0.016), mat(0x67e8f9));
    mpRim.position.set(0, 0.174, 0.129);
    mp.add(mpRim);
    const mpStrap = strap.clone();
    mpStrap.material = mat(0x0ea5e9);
    mp.add(mpStrap);

    // 3. Máscara Dourada de Angra (legendary brass-bezel full visor!)
    const mg = register('mask_pro_gold', headBone);
    mg.add(makeBox(0.180, 0.086, 0.026, mat(0x1c2026), 0, 0.134, 0.118));
    mg.add(makeBox(0.164, 0.070, 0.012, glassMat(0xfde68a, 0.42), 0, 0.134, 0.134));
    mg.add(makeBox(0.178, 0.012, 0.018, mat(0xd4a238), 0, 0.175, 0.130));
    mg.add(makeBox(0.178, 0.012, 0.018, mat(0xd4a238), 0, 0.093, 0.130));
    const mgStrap = strap.clone();
    mgStrap.material = mat(0xd4a238);
    mg.add(mgStrap);

    // 4. Chapéu de Palha Caiçara
    const hs = register('hat_straw', headBone);
    hs.add(makeCyl(0.245, 0.255, 0.016, 18, mat(0xd8b86a), 0, 0.228, 0.0));
    hs.add(makeCyl(0.098, 0.116, 0.098, 16, mat(0xe3c87e), 0, 0.278, 0.0));
    hs.add(makeCyl(0.112, 0.117, 0.026, 16, mat(0x9c3d24), 0, 0.242, 0.0));

    // 5. Boné da Bonfim
    const cb = register('cap_bonfim', headBone);
    const dome = new Mesh(new SphereGeometry(0.112, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mat(0x114b5f));
    dome.position.set(0, 0.178, 0.002);
    dome.scale.set(0.95, 0.98, 1.08);
    dome.castShadow = true;
    cb.add(dome);
    const bill = makeCyl(0.105, 0.112, 0.014, 12, mat(0x0b3544), 0, 0.184, 0.115);
    bill.scale.set(0.96, 1.0, 1.05);
    bill.rotation.x = 0.08;
    cb.add(bill);
    cb.add(makeBox(0.042, 0.024, 0.008, mat(0x7ce0c3), 0, 0.228, 0.112));

    // 6. Bandana Caiçara
    const bd = register('bandana_caicara', headBone);
    const bdWrap = new Mesh(new TorusGeometry(0.104, 0.024, 6, 16), mat(0xb8462c));
    bdWrap.rotation.x = Math.PI * 0.5;
    bdWrap.position.set(0, 0.194, 0.004);
    bdWrap.scale.set(0.96, 1.12, 0.85);
    bd.add(bdWrap);
    const knot = new Mesh(new SphereGeometry(0.028, 8, 6), mat(0x9e341d));
    knot.position.set(0, 0.186, -0.118);
    bd.add(knot);
    bd.add(makeBox(0.022, 0.085, 0.012, mat(0xb8462c), -0.018, 0.145, -0.128));
    bd.add(makeBox(0.022, 0.075, 0.012, mat(0xb8462c), 0.018, 0.148, -0.128));

    // --- FACE GEAR (Snorkels, Sunglasses, Scarf) ---
    const makeSnorkel = (id, tubeHex, accentHex, topValve = false) => {
      const sn = register(id, headBone);
      const curve = new CatmullRomCurve3([
        new Vector3(0.016, 0.068, 0.130),
        new Vector3(0.095, 0.062, 0.118),
        new Vector3(0.122, 0.088, 0.078),
        new Vector3(0.126, 0.205, 0.036),
        new Vector3(0.122, 0.345, 0.018),
      ]);
      const tube = new Mesh(new TubeGeometry(curve, 14, 0.015, 7, false), mat(tubeHex));
      tube.castShadow = true;
      sn.add(tube);
      sn.add(makeBox(0.044, 0.024, 0.022, mat(0x1f262b), 0.005, 0.068, 0.128)); // mouthpiece
      sn.add(makeCyl(0.019, 0.019, 0.032, 8, mat(accentHex), 0.122, 0.348, 0.018));
      if (topValve) {
        sn.add(makeBox(0.034, 0.046, 0.032, mat(accentHex), 0.122, 0.372, 0.018));
      }
    };
    makeSnorkel('snorkel_basic', 0xdde5e9, 0x2563eb, false);
    makeSnorkel('snorkel_dry', 0xfacc15, 0xf97316, true);
    makeSnorkel('snorkel_valve_pro', 0x334155, 0xfbbf24, true);

    const gp = register('glasses_polarized', headBone);
    gp.add(makeBox(0.060, 0.034, 0.010, glassMat(0x0c4a6e, 0.85), -0.038, 0.134, 0.118));
    gp.add(makeBox(0.060, 0.034, 0.010, glassMat(0x0c4a6e, 0.85), 0.038, 0.134, 0.118));
    gp.add(makeBox(0.148, 0.009, 0.012, mat(0x111827), 0, 0.148, 0.119));
    gp.add(makeBox(0.008, 0.008, 0.115, mat(0x111827), -0.070, 0.140, 0.062));
    gp.add(makeBox(0.008, 0.008, 0.115, mat(0x111827), 0.070, 0.140, 0.062));

    const ns = register('neck_scarf', headBone);
    const scarfRing = new Mesh(new TorusGeometry(0.088, 0.026, 7, 16), mat(0x3f6e7d));
    scarfRing.rotation.x = Math.PI * 0.5;
    scarfRing.position.set(0, 0.008, 0.006);
    ns.add(scarfRing);
    ns.add(makeBox(0.048, 0.125, 0.018, mat(0x2f5966), 0.024, -0.045, 0.095));
  }

  // --- TORSO & BACK GEAR (local to Torax bone at y=1.00; shoulders ~ y=0.45, back z≈-0.14) ---
  if (chestBone) {
    // Colete de Pesca overlay pockets & straps
    const vf = register('vest_fishing', chestBone);
    vf.add(makeBox(0.115, 0.115, 0.032, mat(0x55643c), -0.092, 0.185, 0.124));
    vf.add(makeBox(0.115, 0.115, 0.032, mat(0x55643c), 0.092, 0.185, 0.124));
    vf.add(makeBox(0.095, 0.068, 0.028, mat(0x465432), -0.095, 0.312, 0.120));
    vf.add(makeBox(0.095, 0.068, 0.028, mat(0x465432), 0.095, 0.312, 0.120));
    vf.add(makeBox(0.32, 0.38, 0.026, mat(0x4d5b37), 0, 0.22, -0.118));

    // Neoprene collar & seam stripes
    const wn = register('wetsuit_neo', chestBone);
    const collar = new Mesh(new TorusGeometry(0.088, 0.018, 6, 16), mat(0x0f172a));
    collar.rotation.x = Math.PI * 0.5;
    collar.position.set(0, 0.455, 0.005);
    wn.add(collar);
    wn.add(makeBox(0.016, 0.36, 0.012, mat(0x38bdf8), 0, 0.22, 0.132));
    wn.add(makeBox(0.34, 0.018, 0.014, mat(0x38bdf8), 0, 0.345, 0.126));

    // Capa de Chuva hood collar
    const rc = register('raincoat_yellow', chestBone);
    const hood = new Mesh(new TorusGeometry(0.118, 0.036, 6, 14, Math.PI * 1.4), mat(0xdca014));
    hood.rotation.x = Math.PI * 0.45;
    hood.rotation.z = Math.PI * 0.8;
    hood.position.set(0, 0.445, -0.035);
    rc.add(hood);
    rc.add(makeBox(0.026, 0.42, 0.014, mat(0xb88410), 0, 0.20, 0.133));

    // Cilindro Padrão
    const ts = register('tank_std', chestBone);
    ts.add(makeCyl(0.088, 0.088, 0.42, 12, mat(0xb8c4cf), 0, 0.23, -0.205));
    const tsCap = new Mesh(new SphereGeometry(0.088, 12, 8), mat(0xb8c4cf));
    tsCap.position.set(0, 0.44, -0.205);
    ts.add(tsCap);
    ts.add(makeCyl(0.028, 0.032, 0.08, 8, mat(0x475569), 0, 0.515, -0.205));
    ts.add(makeBox(0.32, 0.042, 0.040, mat(0x1f2933), 0, 0.31, -0.135));
    ts.add(makeBox(0.32, 0.042, 0.040, mat(0x1f2933), 0, 0.14, -0.135));

    // Cilindro Duplo
    const td = register('tank_double', chestBone);
    for (const sx of [-0.092, 0.092]) {
      td.add(makeCyl(0.076, 0.076, 0.44, 12, mat(0xd1dae2), sx, 0.23, -0.205));
      const cap = new Mesh(new SphereGeometry(0.076, 12, 8), mat(0xd1dae2));
      cap.position.set(sx, 0.45, -0.205);
      td.add(cap);
      td.add(makeCyl(0.024, 0.028, 0.07, 8, mat(0xd4a238), sx, 0.515, -0.205));
    }
    td.add(makeBox(0.22, 0.028, 0.032, mat(0x334155), 0, 0.515, -0.205));
    td.add(makeBox(0.34, 0.052, 0.046, mat(0x1e293b), 0, 0.28, -0.132));

    // Mochila de Lona
    const pk = register('pack_canvas', chestBone);
    pk.add(makeBox(0.30, 0.36, 0.14, mat(0x7c5e3a), 0, 0.22, -0.19));
    pk.add(makeBox(0.31, 0.08, 0.15, mat(0x63482b), 0, 0.37, -0.19));
    pk.add(makeCyl(0.052, 0.052, 0.28, 10, mat(0x4f6d5a), 0, 0.45, -0.195)).rotation.z = Math.PI * 0.5;
    pk.add(makeBox(0.034, 0.28, 0.022, mat(0x4b331e), -0.09, 0.22, -0.265));
    pk.add(makeBox(0.034, 0.28, 0.022, mat(0x4b331e), 0.09, 0.22, -0.265));

    // Cesto de Bambu Caiçara
    const cr = register('creel_bamboo', chestBone);
    cr.add(makeCyl(0.14, 0.11, 0.30, 10, mat(0xb89652), 0, 0.20, -0.205));
    cr.add(makeCyl(0.145, 0.145, 0.04, 10, mat(0x8c6d36), 0, 0.36, -0.205));
    cr.add(makeCyl(0.125, 0.125, 0.02, 10, mat(0x735728), 0, 0.20, -0.205));

    // Amuleto de Concha (neck pendant resting on chest!)
    const am = register('amulet_shell', chestBone);
    const cord = new Mesh(new TorusGeometry(0.10, 0.005, 5, 16), mat(0xc7aa72));
    cord.rotation.x = Math.PI * 0.38;
    cord.position.set(0, 0.415, 0.045);
    am.add(cord);
    const shell = new Mesh(new SphereGeometry(0.026, 8, 6), mat(0xf6c9be));
    shell.scale.set(1.0, 1.15, 0.45);
    shell.position.set(0, 0.325, 0.132);
    am.add(shell);
  }

  // --- WAIST & TORCH GEAR (local to Pelve bone at y=0.82) ---
  if (pelvisBone) {
    const addBelt = (id, hex, withWeights = false, buckleHex = 0xd4a238) => {
      const b = register(id, pelvisBone);
      const ring = new Mesh(new TorusGeometry(0.148, 0.022, 6, 18), mat(hex));
      ring.rotation.x = Math.PI * 0.5;
      ring.scale.set(1.22, 0.86, 1.0);
      ring.position.set(0, 0.105, 0.005);
      b.add(ring);
      b.add(makeBox(0.056, 0.048, 0.022, mat(buckleHex), 0, 0.105, 0.132));
      if (withWeights) {
        for (const [wx, wz] of [[-0.14, 0.06], [0.14, 0.06], [-0.14, -0.06], [0.14, -0.06]]) {
          b.add(makeBox(0.048, 0.056, 0.036, mat(0x64748b), wx, 0.105, wz));
        }
      }
    };
    addBelt('belt_web', 0x6b4f35, false, 0xd4a238);
    addBelt('belt_ballast', 0x1e293b, true, 0x94a3b8);
    addBelt('belt_leather', 0x5c341d, false, 0xfbbf24);

    // Belt-mounted diving flashlights (snug against Victor's right hip!)
    const lc = register('light_common', pelvisBone);
    lc.add(makeCyl(0.022, 0.020, 0.14, 8, mat(0x64748b), 0.148, 0.105, 0.055)).rotation.x = Math.PI * 0.5;
    lc.add(new Mesh(new CylinderGeometry(0.020, 0.020, 0.012, 8), new MeshBasicMaterial({ color: 0xfff3c4 })).rotateX(Math.PI * 0.5)).position.set(0.148, 0.105, 0.128);

    const lh = register('light_halogen', pelvisBone);
    lh.add(makeCyl(0.028, 0.024, 0.16, 10, mat(0xd99b1e), 0.150, 0.105, 0.055)).rotation.x = Math.PI * 0.5;
    lh.add(new Mesh(new CylinderGeometry(0.026, 0.026, 0.014, 10), new MeshBasicMaterial({ color: 0xffffff })).rotateX(Math.PI * 0.5)).position.set(0.150, 0.105, 0.138);
  }

  // --- WRIST DIVE COMPUTER ---
  if (wristBone) {
    const dc = register('dive_computer', wristBone);
    dc.add(makeCyl(0.036, 0.036, 0.024, 10, mat(0x1e293b), 0, 0.19, 0));
    dc.add(makeBox(0.036, 0.012, 0.036, new MeshBasicMaterial({ color: 0x38bdf8 }), 0, 0.19, 0.030));
  }

  const SHIRT_PALETTE = {
    shirt_uv: 0x2c7a8c,
    shirt_caicara: 0xe6d9bf,
    raincoat_yellow: 0xe0aa1e,
    vest_fishing: 0x5c6b45,
    wetsuit_neo: 0x182534,
  };
  const PANTS_PALETTE = {
    wetsuit_neo: 0x14202e,
    raincoat_yellow: 0x2c3b47,
  };

  let currentEq = {};
  // Hide ALL head, face, upper-torso collar & back-pack/tank meshes in 1st-person view
  // so NO mask lens, snorkel, hood, collar, or tank cap can EVER clip into the eye camera!
  const FIRST_PERSON_HIDE_IDS = new Set([
    'mask_basic', 'mask_panoramic', 'mask_pro_gold',
    'hat_straw', 'cap_bonfim', 'bandana_caicara',
    'snorkel_basic', 'snorkel_dry', 'snorkel_valve_pro',
    'glasses_polarized', 'neck_scarf',
    'wetsuit_neo', 'raincoat_yellow', 'vest_fishing', 'amulet_shell',
    'tank_std', 'tank_double', 'pack_canvas', 'creel_bamboo',
  ]);
  let showHeadGear = false;

  function applyVisibility() {
    for (const g of Object.values(groups)) g.visible = false;
    for (const id of Object.values(currentEq)) {
      if (!id || !groups[id]) continue;
      if (FIRST_PERSON_HIDE_IDS.has(id) && !showHeadGear) continue;
      groups[id].visible = true;
    }
    const hasBack = Boolean(currentEq.back && groups[currentEq.back] && showHeadGear);
    for (const bm of bagMeshes) bm.visible = showHeadGear && !hasBack;
  }

  function apply(equipment = {}) {
    currentEq = { ...equipment };
    applyVisibility();

    // Tint shirt & pants materials cleanly to reflect equipped clothes!
    const sHex = SHIRT_PALETTE[equipment.torso];
    for (const sm of shirtMeshes) {
      if (sHex !== undefined) sm.material.color.setHex(sHex);
      else if (shirtOrigColors.has(sm.material)) sm.material.color.copy(shirtOrigColors.get(sm.material));
    }
    const pHex = PANTS_PALETTE[equipment.torso];
    for (const pm of pantsMeshes) {
      if (pHex !== undefined) pm.material.color.setHex(pHex);
      else if (pantsOrigColors.has(pm.material)) pm.material.color.copy(pantsOrigColors.get(pm.material));
    }
  }

  function setFirstPerson(isFirstPerson) {
    const next = !isFirstPerson;
    if (next === showHeadGear) return;
    showHeadGear = next;
    applyVisibility();
  }

  protagonist.gearVisuals = { apply, setFirstPerson, groups };
  return { apply, setFirstPerson, groups };
}
