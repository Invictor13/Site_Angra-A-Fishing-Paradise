import { baits, lines, reels } from './tackle.js';

export const EQUIPMENT_SLOTS = [
  { id: 'head', label: 'Cabeça', side: 'left', emptyLabel: 'Sem proteção' },
  { id: 'face', label: 'Rosto', side: 'right', emptyLabel: 'Sem visor' },
  { id: 'torso', label: 'Torso', side: 'left', emptyLabel: 'Sem veste' },
  { id: 'back', label: 'Costas', side: 'right', emptyLabel: 'Sem cilindro' },
  { id: 'waist', label: 'Cintura', side: 'left', emptyLabel: 'Sem cinto' },
  { id: 'hands', label: 'Mãos', side: 'left', emptyLabel: 'Sem vara' },
  { id: 'feet', label: 'Pés', side: 'right', emptyLabel: 'Sem nadadeira' },
  { id: 'accessory', label: 'Acessórios', side: 'right', emptyLabel: 'Sem acessório' },
];

export const EQUIPMENT_ITEMS = [
  // Cabeça (Máscaras, Chapéus e Bandana)
  { id: 'mask_basic', slot: 'head', name: 'Máscara Básica', rarity: 'Comum', desc: 'Vedação simples com visor de vidro para mergulhos rasos.', stats: { airBonus: 0, maskClarity: 0.18 } },
  { id: 'mask_panoramic', slot: 'head', name: 'Máscara Panorâmica', rarity: 'Raro', desc: 'Lente ampla antiembaçante com menor arrasto e ótima visão submersa.', unlock: { catches: 2 }, stats: { airBonus: 20, finSpeedBonus: 0.04, maskClarity: 0.34 } },
  { id: 'mask_pro_gold', slot: 'head', name: 'Máscara Dourada de Angra', rarity: 'Lendário', desc: 'Aro de latão polido e silicone ultramacio. Visão cristalina no abismo.', unlock: { level: 5 }, stats: { airBonus: 36, finSpeedBonus: 0.06, maskClarity: 0.50 } },
  { id: 'hat_straw', slot: 'head', name: 'Chapéu de Palha', rarity: 'Comum', desc: 'Sombra leve caiçara para pescar sob o sol forte da baía.', stats: { attractionBonus: 0.03 } },
  { id: 'cap_bonfim', slot: 'head', name: 'Boné da Bonfim', rarity: 'Raro', desc: 'Aba curva que corta o reflexo na água e melhora a mira.', unlock: { catches: 3 }, stats: { attractionBonus: 0.05, reachBonus: 0.6 } },
  { id: 'bandana_caicara', slot: 'head', name: 'Bandana Caiçara', rarity: 'Raro', desc: 'Tecido leve tingido à mão dado pela Dona Lourdes.', unlock: { quest: 'lourdes', catches: 4 }, stats: { attractionBonus: 0.04, windowBonus: 0.08 } },

  // Rosto (Snorkels, Óculos e Lenço)
  { id: 'snorkel_basic', slot: 'face', name: 'Snorkel Simples', rarity: 'Comum', desc: 'Tubo clássico J para respirar livre na superfície e rasos.', stats: { airBonus: 6, snorkelTier: 1 } },
  { id: 'snorkel_dry', slot: 'face', name: 'Snorkel Seco', rarity: 'Raro', desc: 'Válvula seca amarela que impede entrada d’água e poupa fôlego.', unlock: { catches: 3 }, stats: { airBonus: 20, finSpeedBonus: 0.03, snorkelTier: 2 } },
  { id: 'snorkel_valve_pro', slot: 'face', name: 'Respirador de Dupla Válvula', rarity: 'Lendário', desc: 'Válvula dupla profissional de baixa resistência para apneia.', unlock: { level: 6 }, stats: { airBonus: 34, finSpeedBonus: 0.05, snorkelTier: 3 } },
  { id: 'glasses_polarized', slot: 'face', name: 'Óculos Polarizados', rarity: 'Raro', desc: 'Lente azulada que destaca cardumes sob a espuma.', unlock: { catches: 2 }, stats: { attractionBonus: 0.05, windowBonus: 0.06 } },
  { id: 'neck_scarf', slot: 'face', name: 'Lenço de Maresia', rarity: 'Comum', desc: 'Protege do vento salgado nas travessias de canoa.', stats: { airBonus: 4, windowBonus: 0.03 } },

  // Torso (Roupas Caiçaras, Capa e Neoprene)
  { id: 'shirt_uv', slot: 'torso', name: 'Camisa UV Azul', rarity: 'Comum', desc: 'Malha leve azul-baía para pescar e nadar sem peso.', stats: {} },
  { id: 'shirt_caicara', slot: 'torso', name: 'Camisa de Linho Caiçara', rarity: 'Raro', desc: 'Costurada em Vila Velha após o luau de Dona Zefa.', unlock: { quest: 'zefa', catches: 2 }, stats: { attractionBonus: 0.04, reserveBonus: 1.0 } },
  { id: 'raincoat_yellow', slot: 'torso', name: 'Capa de Chuva de Angra', rarity: 'Raro', desc: 'Amarelo-farol impermeável para dias de tempestade.', unlock: { catches: 3 }, stats: { loadFactor: 0.94, windowBonus: 0.08 } },
  { id: 'vest_fishing', slot: 'torso', name: 'Colete de Pesca', rarity: 'Raro', desc: 'Bolsos táticos com reserva extra de linha e anzóis.', unlock: { catches: 3 }, stats: { reachBonus: 0.9, reserveBonus: 1.6 } },
  { id: 'wetsuit_neo', slot: 'torso', name: 'Neoprene Angra', rarity: 'Lendário', desc: 'Traje hidrodinâmico de mergulho profundo com selos térmicos.', unlock: { level: 5 }, stats: { airBonus: 28, finSpeedBonus: 0.09 } },

  // Costas
  { id: 'tank_std', slot: 'back', name: 'Cilindro Padrão', rarity: 'Comum', desc: 'Reserva confiável de 150 s de ar comprimido.', stats: { capacity: 150 } },
  { id: 'tank_double', slot: 'back', name: 'Cilindro Duplo', rarity: 'Raro', desc: 'Tanque duplo para longas explorações nos recifes.', unlock: { catches: 5, legacyMod: 'tank' }, stats: { capacity: 215 } },
  { id: 'pack_canvas', slot: 'back', name: 'Mochila de Lona', rarity: 'Comum', desc: 'Alças de couro com reserva extra de linha para trilhas.', stats: { capacity: 120, reserveBonus: 2.0, reachBonus: 0.4 } },
  { id: 'creel_bamboo', slot: 'back', name: 'Cesto de Bambu Caiçara', rarity: 'Raro', desc: 'Trançado à mão por Seu Firmino para conservar capturas.', unlock: { quest: 'firmino', catches: 4 }, stats: { capacity: 135, reserveBonus: 2.8, attractionBonus: 0.04 } },

  // Cintura
  { id: 'belt_web', slot: 'waist', name: 'Cinto de Lona', rarity: 'Comum', desc: 'Ajuste básico na cintura com fivela de latão.', stats: { loadFactor: 1.0 } },
  { id: 'belt_ballast', slot: 'waist', name: 'Cinto de Lastro', rarity: 'Raro', desc: 'Blocos de chumbo que equilibram o mergulho.', unlock: { catches: 4 }, stats: { airBonus: 14, finSpeedBonus: 0.06 } },
  { id: 'belt_leather', slot: 'waist', name: 'Cinto de Couro Náutico', rarity: 'Raro', desc: 'Couro curtido com suporte para alicate e linha.', unlock: { quest: 'firmino', catches: 3 }, stats: { loadFactor: 0.94, reachBonus: 0.6 } },

  // Mãos (Vara)
  { id: 'rod_bamboo', slot: 'hands', name: 'Vara de Bambu', rarity: 'Comum', desc: 'Clássica da Bonfim, leve e equilibrada.', stats: { reachBonus: 0, loadFactor: 1.0, windowBonus: 0 } },
  { id: 'rod_fiber', slot: 'hands', name: 'Vara de Fibra', rarity: 'Raro', desc: 'Mais alcance de arremesso e menor tensão na linha.', unlock: { catches: 3 }, stats: { reachBonus: 2.4, loadFactor: 0.89, windowBonus: 0.14 } },
  { id: 'rod_carbon', slot: 'hands', name: 'Vara de Carbono', rarity: 'Lendário', desc: 'Ação rápida de alta performance para grandes troféus.', unlock: { level: 6 }, stats: { reachBonus: 4.2, loadFactor: 0.80, windowBonus: 0.24 } },

  // Pés
  { id: 'fins_short', slot: 'feet', name: 'Nadadeira Curta', rarity: 'Comum', desc: 'Propulsão padrão para recifes rasos.', stats: { finSpeed: 1.0 } },
  { id: 'fins_long', slot: 'feet', name: 'Nadadeira Longa', rarity: 'Raro', desc: 'Impulso elevado para grandes travessias submersas.', unlock: { catches: 4, legacyMod: 'fins' }, stats: { finSpeed: 1.24 } },
  { id: 'boots_sand', slot: 'feet', name: 'Sandália de Trilha', rarity: 'Comum', desc: 'Conforto extra nas pedras do rio e areia quente.', stats: { finSpeed: 0.96, attractionBonus: 0.02 } },

  // Acessórios
  { id: 'light_common', slot: 'accessory', name: 'Lanterna Comum', rarity: 'Comum', desc: 'Feixe padrão para grutas e crepúsculo.', stats: { lightStrength: 1.0 } },
  { id: 'light_halogen', slot: 'accessory', name: 'Lanterna Halógena', rarity: 'Raro', desc: 'Feixe intenso para águas profundas e pesca noturna.', unlock: { catches: 5, legacyMod: 'light' }, stats: { lightStrength: 1.55 } },
  { id: 'dive_computer', slot: 'accessory', name: 'Relógio de Mergulho', rarity: 'Lendário', desc: 'Otimiza o ritmo respiratório e inclui luz auxiliar.', unlock: { level: 5 }, stats: { airBonus: 22, lightStrength: 1.32, finSpeedBonus: 0.05 } },
  { id: 'amulet_shell', slot: 'accessory', name: 'Amuleto de Concha', rarity: 'Raro', desc: 'Presente de Marina: dizem que atrai peixes raros da maré.', unlock: { quest: 'marina', catches: 3 }, stats: { attractionBonus: 0.08, windowBonus: 0.08, lightStrength: 1.15 } },
];

export const DEFAULT_EQUIPMENT = {
  head: 'mask_basic',
  face: 'snorkel_basic',
  torso: 'shirt_uv',
  back: 'tank_std',
  waist: 'belt_web',
  hands: 'rod_bamboo',
  feet: 'fins_short',
  accessory: 'light_common',
};

export const DEFAULT_LOADOUTS = {
  pier: {
    id: 'pier',
    name: 'Pesca no Píer',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'hat_straw', torso: 'shirt_uv', back: 'pack_canvas', hands: 'rod_bamboo' },
    setup: { bait: 1, line: 0, reel: 0 },
  },
  dive: {
    id: 'dive',
    name: 'Mergulho Profundo',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'mask_panoramic', face: 'snorkel_dry', torso: 'wetsuit_neo', back: 'tank_double', waist: 'belt_ballast', feet: 'fins_long', accessory: 'light_halogen' },
    setup: { bait: 0, line: 0, reel: 0 },
  },
  night: {
    id: 'night',
    name: 'Pesca Noturna',
    equipment: { ...DEFAULT_EQUIPMENT, head: 'cap_bonfim', face: 'glasses_polarized', torso: 'vest_fishing', hands: 'rod_fiber', accessory: 'light_halogen' },
    setup: { bait: 3, line: 1, reel: 1 },
  },
};

export function findItem(itemId) {
  return EQUIPMENT_ITEMS.find(item => item.id === itemId) ?? null;
}

export function itemsForSlot(slotId) {
  return EQUIPMENT_ITEMS.filter(item => item.slot === slotId);
}

export function isItemUnlocked(item, records, stats) {
  if (!item?.unlock) return true;
  const { catches, level, legacyMod, quest } = item.unlock;
  if (quest && records?.quests?.[quest]) return true;
  if (legacyMod && (records?.mods?.[legacyMod] ?? 0) >= 1) return true;
  if (catches !== undefined && (stats?.catches ?? 0) >= catches) return true;
  if (level !== undefined && (stats?.level ?? 1) >= level) return true;
  return false;
}

export function equipItem(records, slotId, itemId, stats) {
  const validSlot = EQUIPMENT_SLOTS.some(s => s.id === slotId);
  if (!validSlot) return false;
  records.equipment ??= { ...DEFAULT_EQUIPMENT };
  if (itemId === null) {
    records.equipment[slotId] = null;
    return true;
  }
  const item = findItem(itemId);
  if (!item || item.slot !== slotId) return false;
  if (!isItemUnlocked(item, records, stats)) return false;
  records.equipment[slotId] = item.id;
  return true;
}

export function unequipSlot(records, slotId) {
  return equipItem(records, slotId, null);
}

export function saveLoadout(records, loadoutId) {
  if (!DEFAULT_LOADOUTS[loadoutId]) return false;
  records.loadouts ??= structuredClone(DEFAULT_LOADOUTS);
  const current = records.equipment ?? DEFAULT_EQUIPMENT;
  const setup = records.setup ?? {};
  records.loadouts[loadoutId] = {
    id: loadoutId,
    name: records.loadouts[loadoutId]?.name ?? DEFAULT_LOADOUTS[loadoutId].name,
    equipment: { ...current },
    setup: {
      bait: Number(setup.bait ?? 0),
      line: Number(setup.line ?? 0),
      reel: Number(setup.reel ?? 0),
    },
  };
  return true;
}

export function applyLoadout(records, loadoutId, stats) {
  const source = records.loadouts?.[loadoutId] ?? DEFAULT_LOADOUTS[loadoutId];
  if (!source) return false;
  records.equipment ??= { ...DEFAULT_EQUIPMENT };
  for (const slot of EQUIPMENT_SLOTS) {
    const candidate = findItem(source.equipment?.[slot.id]);
    if (candidate && candidate.slot === slot.id && isItemUnlocked(candidate, records, stats)) {
      records.equipment[slot.id] = candidate.id;
    } else if (!records.equipment[slot.id]) {
      records.equipment[slot.id] = DEFAULT_EQUIPMENT[slot.id];
    }
  }
  if (source.setup) {
    records.setup = {
      bait: baits[source.setup.bait] ? Number(source.setup.bait) : 0,
      line: lines[source.setup.line] ? Number(source.setup.line) : 0,
      reel: reels[source.setup.reel] ? Number(source.setup.reel) : 0,
    };
  }
  return true;
}

export function computeEquipmentStats(equipment = DEFAULT_EQUIPMENT, setup = {}) {
  const bait = baits[setup.bait] ?? baits[0];
  const line = lines[setup.line] ?? lines[0];
  const reel = reels[setup.reel] ?? reels[0];

  let reachBonus = 0;
  let reserveBonus = 0;
  let attractionBonus = 0;
  let windowBonus = 0;
  let loadFactor = 1;
  let airBonus = 0;
  let capacity = 0;
  let hasBackCapacity = false;
  let finSpeed = 1;
  let finSpeedBonus = 0;
  let lightStrength = 1;
  let hasAccessoryLight = false;
  let snorkelTier = 0;
  let maskClarity = 0;

  for (const slot of EQUIPMENT_SLOTS) {
    const item = findItem(equipment?.[slot.id]);
    if (!item) continue;
    const s = item.stats ?? {};
    if (s.reachBonus) reachBonus += s.reachBonus;
    if (s.reserveBonus) reserveBonus += s.reserveBonus;
    if (s.attractionBonus) attractionBonus += s.attractionBonus;
    if (s.windowBonus) windowBonus += s.windowBonus;
    if (s.loadFactor !== undefined) loadFactor *= s.loadFactor;
    if (s.airBonus) airBonus += s.airBonus;
    if (s.snorkelTier) snorkelTier = Math.max(snorkelTier, s.snorkelTier);
    if (s.maskClarity) maskClarity = Math.max(maskClarity, s.maskClarity);
    if (s.capacity !== undefined && slot.id === 'back') {
      capacity = s.capacity;
      hasBackCapacity = true;
    }
    if (s.finSpeed !== undefined && slot.id === 'feet') finSpeed = s.finSpeed;
    if (s.finSpeedBonus) finSpeedBonus += s.finSpeedBonus;
    if (s.lightStrength !== undefined && slot.id === 'accessory') {
      lightStrength = Math.max(hasAccessoryLight ? lightStrength : 0, s.lightStrength);
      hasAccessoryLight = true;
    }
  }

  if (!hasBackCapacity) capacity = 120;
  if (!equipment?.feet) finSpeed = 0.92;
  if (!equipment?.accessory) lightStrength = 0.75;

  return {
    reach: Number((reel.reach + reachBonus).toFixed(2)),
    lineLoad: Number((line.load * loadFactor).toFixed(3)),
    lineReserve: Number((line.reserve + reserveBonus).toFixed(2)),
    lureAttraction: Number((line.attraction + attractionBonus).toFixed(3)),
    reelSpeed: reel.speed,
    biteWindowBonus: Number(windowBonus.toFixed(2)),
    airCapacity: Math.round(capacity + airBonus),
    finSpeed: Number((finSpeed + finSpeedBonus).toFixed(3)),
    lightStrength: Number(lightStrength.toFixed(3)),
    snorkelTier,
    maskClarity,
    baitName: bait.name,
    lineName: line.name,
    reelName: reel.name,
  };
}
