import {
  DEFAULT_LOADOUTS,
  EQUIPMENT_ITEMS,
  EQUIPMENT_SLOTS,
  applyLoadout,
  equipItem,
  findItem,
  isItemUnlocked,
  itemsForSlot,
  saveLoadout,
  unequipSlot,
} from '../fishing/equipment.js';
import { computeAttributes, progress } from '../fishing/progression.js';
import { HeroGearViewer } from './hero-gear-viewer.js';

const RARITY_CLASS = {
  Comum: 'rarity-common',
  Raro: 'rarity-rare',
  Lendário: 'rarity-legendary',
};

export function rarityClass(rarity) {
  return RARITY_CLASS[rarity] ?? 'rarity-common';
}

function slotSilhouetteSvg(slotId) {
  const shapes = {
    head: '<path d="M10 18a10 10 0 0 1 20 0v3H10z"/><path d="M8 21h24v3H8z"/>',
    face: '<rect x="8" y="13" width="24" height="10" rx="5"/><path d="M29 18h4v9a3 3 0 0 1-3 3h-3"/>',
    torso: '<path d="M12 8l4-3h8l4 3 5 6-4 4-2-2v17H13V16l-2 2-4-4z"/>',
    back: '<rect x="11" y="9" width="8" height="22" rx="4"/><rect x="21" y="9" width="8" height="22" rx="4"/><path d="M13 7h14v3H13z"/>',
    waist: '<rect x="7" y="15" width="26" height="8" rx="2"/><rect x="16" y="14" width="8" height="10" rx="1"/>',
    hands: '<path d="M11 32L29 8"/><circle cx="14" cy="28" r="3.5"/><path d="M27 11l4-2"/>',
    feet: '<path d="M12 8h6l3 22H9z"/><path d="M22 8h6l3 22H19z"/>',
    accessory: '<path d="M11 22l12-10 5 5-12 10z"/><path d="M25 10l6-3-3 6z"/>',
  };
  return `<svg class="slot-silhouette" viewBox="0 0 40 40" aria-hidden="true">${shapes[slotId] ?? ''}</svg>`;
}

function itemIconSvg(item) {
  if (!item) return '';
  const slot = item.slot;
  const color = item.rarity === 'Lendário' ? '#fbbf24' : item.rarity === 'Raro' ? '#67e8f9' : '#c6e5dd';
  return `<svg class="slot-item-icon" viewBox="0 0 40 40" style="color:${color}" aria-hidden="true">${slotSilhouetteSvg(slot).replace('<svg class="slot-silhouette" viewBox="0 0 40 40" aria-hidden="true">', '').replace('</svg>', '')}</svg>`;
}

function renderPaperDollSvg(eq) {
  const head = eq.head;
  const face = eq.face;
  const torso = eq.torso;
  const back = eq.back;
  const waist = eq.waist;
  const hands = eq.hands;
  const feet = eq.feet;
  const acc = eq.accessory;

  const torsoColor = torso === 'wetsuit_neo' ? '#172536'
    : torso === 'vest_fishing' ? '#5c6b45'
    : torso === 'raincoat_yellow' ? '#d99e1a'
    : torso === 'shirt_caicara' ? '#e5d6ba'
    : torso === 'shirt_uv' ? '#2c7a8c'
    : '#243c44';
  const torsoStroke = torso === 'shirt_caicara' ? 'rgba(90,68,42,0.5)' : torso === 'raincoat_yellow' ? '#fde68a' : 'rgba(255,255,255,0.22)';
  const pantsColor = torso === 'wetsuit_neo' ? '#14202e' : torso === 'raincoat_yellow' ? '#293845' : '#1e3a4c';
  const rodColor = hands === 'rod_carbon' ? '#e5e7eb' : hands === 'rod_fiber' ? '#38bdf8' : '#d6a760';
  const finColor = feet === 'fins_long' ? '#0ea5e9' : feet === 'boots_sand' ? '#8c5e3a' : '#4ecdc4';
  const beamOpacity = acc === 'light_halogen' ? '0.50' : acc === 'dive_computer' ? '0.28' : acc === 'amulet_shell' ? '0.18' : '0.18';

  return `
  <svg id="paper-doll-figure" class="paper-doll-svg" viewBox="0 0 220 340" role="img" aria-label="Pescador equipado">
    <defs>
      <radialGradient id="dollGlow" cx="50%" cy="42%" r="54%">
        <stop offset="0%" stop-color="rgba(242,204,133,0.26)"/>
        <stop offset="55%" stop-color="rgba(78,205,196,0.12)"/>
        <stop offset="100%" stop-color="rgba(124,224,195,0)"/>
      </radialGradient>
      <linearGradient id="lightBeam" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="rgba(255,243,176,${beamOpacity})"/>
        <stop offset="100%" stop-color="rgba(255,243,176,0)"/>
      </linearGradient>
    </defs>
    <ellipse cx="110" cy="170" rx="88" ry="145" fill="url(#dollGlow)"/>
    <ellipse cx="110" cy="306" rx="58" ry="12" fill="rgba(0,0,0,0.42)" stroke="rgba(212,169,98,0.45)" stroke-width="1.2"/>

    <!-- Costas (Cilindro / Mochila / Cesto) -->
    ${back === 'tank_double' ? `
      <rect x="74" y="96" width="16" height="68" rx="7" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.4"/>
      <rect x="130" y="96" width="16" height="68" rx="7" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.4"/>
      <rect x="78" y="89" width="64" height="8" rx="3" fill="#d4a238"/>
    ` : back === 'tank_std' ? `
      <rect x="125" y="98" width="20" height="66" rx="9" fill="#cbd5e1" stroke="#f8fafc" stroke-width="1.4"/>
      <rect x="130" y="91" width="10" height="9" rx="2" fill="#475569"/>
    ` : back === 'pack_canvas' ? `
      <rect x="72" y="102" width="76" height="64" rx="12" fill="#7c5d3b" stroke="#d4b483" stroke-width="1.5"/>
      <rect x="82" y="90" width="56" height="14" rx="7" fill="#4f6d5a" stroke="#9fc4aa" stroke-width="1"/>
    ` : back === 'creel_bamboo' ? `
      <ellipse cx="110" cy="134" rx="36" ry="26" fill="#b89652" stroke="#e2c275" stroke-width="1.5"/>
      <path d="M78 128h64M80 140h60M95 110v48M125 110v48" stroke="#7a5e2b" stroke-width="1.2"/>
    ` : ''}

    <!-- Corpo base -->
    <circle cx="110" cy="56" r="21" fill="#d19a72"/>
    <path d="M90 50c2-15 38-15 40 0-6-5-14-7-20-7s-14 2-20 7z" fill="#3a2518"/>
    <rect x="102" y="75" width="16" height="14" rx="5" fill="#c58b62"/>
    <path d="M77 95c-11 8-18 30-19 66h14c2-25 7-42 13-50z" fill="#d19a72"/>
    <path d="M143 95c11 8 18 30 19 66h-14c-2-25-7-42-13-50z" fill="#d19a72"/>
    <rect x="88" y="176" width="18" height="96" rx="8" fill="${pantsColor}"/>
    <rect x="114" y="176" width="18" height="96" rx="8" fill="${pantsColor}"/>

    <!-- Torso equipado -->
    <path d="M79 92c0-5 6-8 14-8h34c8 0 14 3 14 8l3 78c0 5-4 9-9 9H85c-5 0-9-4-9-9z" fill="${torsoColor}" stroke="${torsoStroke}" stroke-width="1.5"/>
    ${torso === 'vest_fishing' ? `
      <rect x="86" y="122" width="18" height="22" rx="3" fill="#465233" stroke="#a3b18a" stroke-width="1"/>
      <rect x="116" y="122" width="18" height="22" rx="3" fill="#465233" stroke="#a3b18a" stroke-width="1"/>
    ` : torso === 'raincoat_yellow' ? `
      <path d="M110 85v94" stroke="#9e6d0c" stroke-width="3"/>
      <path d="M88 86q22 14 44 0" fill="none" stroke="#fef08a" stroke-width="2.5"/>
    ` : torso === 'shirt_caicara' ? `
      <path d="M110 86v42" stroke="#8c7250" stroke-width="2"/>
      <circle cx="110" cy="100" r="2.2" fill="#8c7250"/><circle cx="110" cy="112" r="2.2" fill="#8c7250"/>
    ` : torso === 'wetsuit_neo' ? `
      <path d="M110 85v94" stroke="#38bdf8" stroke-width="2.2" opacity="0.82"/>
      <path d="M82 104h56" stroke="#38bdf8" stroke-width="1.6" opacity="0.5"/>
    ` : ''}

    <!-- Cintura -->
    ${waist === 'belt_ballast' ? `
      <rect x="83" y="168" width="54" height="11" rx="3" fill="#1e293b" stroke="#64748b" stroke-width="1.2"/>
      <rect x="90" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
      <rect x="105" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
      <rect x="120" y="167" width="10" height="13" rx="2" fill="#94a3b8"/>
    ` : waist === 'belt_leather' ? `
      <rect x="83" y="169" width="54" height="10" rx="2" fill="#5c341d" stroke="#fbbf24" stroke-width="1.2"/>
      <rect x="104" y="168" width="12" height="12" rx="2" fill="#fbbf24"/>
    ` : waist === 'belt_web' ? `
      <rect x="84" y="170" width="52" height="9" rx="2" fill="#6b4f35" stroke="#d4b483" stroke-width="1"/>
      <rect x="105" y="169" width="10" height="11" rx="1.5" fill="#e2c275"/>
    ` : ''}

    <!-- Cabeça -->
    ${head === 'hat_straw' ? `
      <ellipse cx="110" cy="41" rx="36" ry="7.5" fill="#e4c686" stroke="#9e7a3c" stroke-width="1.5"/>
      <path d="M90 40c2-14 38-14 40 0z" fill="#edd396" stroke="#9e7a3c" stroke-width="1.5"/>
      <rect x="90" y="36" width="40" height="4.5" fill="#9c4221"/>
    ` : head === 'cap_bonfim' ? `
      <path d="M89 48c0-15 42-15 42 0z" fill="#114b5f" stroke="#7ce0c3" stroke-width="1.2"/>
      <path d="M90 48h46c0 4-8 6-22 6H90z" fill="#0c3645"/>
    ` : head === 'bandana_caicara' ? `
      <path d="M89 46q21-8 42 0v9q-21-5-42 0z" fill="#b8462c" stroke="#f2cc85" stroke-width="1"/>
      <path d="M130 50l11 8-6 6-8-9z" fill="#9e341d"/>
    ` : (head === 'mask_basic' || head === 'mask_panoramic' || head === 'mask_pro_gold') ? `
      <rect x="87" y="45" width="46" height="16" rx="6" fill="${head === 'mask_pro_gold' ? 'rgba(253,230,138,0.42)' : 'rgba(56,189,248,0.38)'}" stroke="${head === 'mask_pro_gold' ? '#fbbf24' : head === 'mask_panoramic' ? '#67e8f9' : '#e2e8f0'}" stroke-width="2.2"/>
      ${head === 'mask_basic' ? '<line x1="110" y1="45" x2="110" y2="61" stroke="#e2e8f0" stroke-width="2"/>' : ''}
    ` : ''}

    <!-- Rosto -->
    ${face === 'glasses_polarized' ? `
      <rect x="92" y="49" width="15" height="9" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>
      <rect x="113" y="49" width="15" height="9" rx="3" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>
      <line x1="107" y1="53" x2="113" y2="53" stroke="#38bdf8" stroke-width="1.5"/>
    ` : face === 'neck_scarf' ? `
      <rect x="93" y="74" width="34" height="11" rx="5" fill="#3f6e7d" stroke="#7ce0c3" stroke-width="1"/>
      <path d="M114 82l8 20-8 2-6-20z" fill="#2f5966"/>
    ` : (face === 'snorkel_basic' || face === 'snorkel_dry' || face === 'snorkel_valve_pro') ? `
      <path d="M114 66h18v-36" fill="none" stroke="${face === 'snorkel_dry' ? '#facc15' : face === 'snorkel_valve_pro' ? '#475569' : '#e2e8f0'}" stroke-width="4.5" stroke-linecap="round"/>
      ${face !== 'snorkel_basic' ? `<rect x="128" y="25" width="8" height="9" rx="2" fill="${face === 'snorkel_valve_pro' ? '#fbbf24' : '#f97316'}"/>` : ''}
    ` : ''}

    <!-- Mãos (Vara de Pesca) -->
    ${hands ? `
      <line x1="64" y1="168" x2="38" y2="50" stroke="${rodColor}" stroke-width="3.6" stroke-linecap="round"/>
      <circle cx="62" cy="156" r="5" fill="#d4a238" stroke="#fef08a" stroke-width="1"/>
      <line x1="38" y1="50" x2="34" y2="128" stroke="rgba(226,232,240,0.58)" stroke-width="1" stroke-dasharray="2 2"/>
    ` : ''}

    <!-- Acessório -->
    ${acc === 'dive_computer' ? `
      <rect x="148" y="152" width="13" height="11" rx="2.5" fill="#0f172a" stroke="#38bdf8" stroke-width="1.6"/>
    ` : acc === 'amulet_shell' ? `
      <path d="M96 86q14 26 28 0" fill="none" stroke="#c7aa72" stroke-width="1.5"/>
      <ellipse cx="110" cy="108" rx="7" ry="8" fill="#f6c9be" stroke="#fde68a" stroke-width="1.2"/>
    ` : acc ? `
      <polygon points="164,154 214,138 214,174 164,162" fill="url(#lightBeam)"/>
      <rect x="150" y="152" width="16" height="10" rx="3" fill="${acc === 'light_halogen' ? '#fbbf24' : '#94a3b8'}" stroke="#f8fafc" stroke-width="1"/>
    ` : ''}

    <!-- Pés -->
    ${feet === 'boots_sand' ? `
      <ellipse cx="97" cy="274" rx="12" ry="6" fill="#8c5e3a" stroke="#d4b483" stroke-width="1.2"/>
      <ellipse cx="123" cy="274" rx="12" ry="6" fill="#8c5e3a" stroke="#d4b483" stroke-width="1.2"/>
    ` : feet ? `
      <path d="M88 268h18l6 ${feet === 'fins_long' ? 42 : 26}H82z" fill="${finColor}" stroke="rgba(255,255,255,0.38)" stroke-width="1.2"/>
      <path d="M114 268h18l6 ${feet === 'fins_long' ? 42 : 26}h-30z" fill="${finColor}" stroke="rgba(255,255,255,0.38)" stroke-width="1.2"/>
    ` : `
      <ellipse cx="97" cy="274" rx="10" ry="5" fill="#c58b62"/>
      <ellipse cx="123" cy="274" rx="10" ry="5" fill="#c58b62"/>
    `}
  </svg>`;
}

function formatDiff(val, base, unit, higherIsBetter = true, digits = 0) {
  const diff = val - base;
  const fmt = n => (digits ? n.toFixed(digits).replace('.', ',') : String(Math.round(n)));
  if (Math.abs(diff) < 1e-4) return `<span class="attr-val">${fmt(val)} ${unit}</span>`;
  const better = higherIsBetter ? diff > 0 : diff < 0;
  const sign = diff > 0 ? '+' : '';
  return `<span class="attr-val">${fmt(val)} ${unit} <em class="${better ? 'attr-better' : 'attr-worse'}">(${sign}${fmt(diff)})</em></span>`;
}

export class BackpackGearUI {
  constructor(journal) {
    this.journal = journal;
    this.selectedSlot = 'hands';
    this.previewItemId = undefined;
    this.activeLoadout = null;
    this.viewer = new HeroGearViewer();
  }

  thumbHtml(item) {
    if (!item) return '';
    const url = this.viewer.getThumbnail(item.id);
    if (url) return `<img class="rpg-3d-thumb" src="${url}" alt="${item.name}" draggable="false">`;
    return itemIconSvg(item);
  }

  syncHero3D(eq) {
    const canvas = document.getElementById('hero-3d-canvas');
    if (!canvas) return;
    this.viewer.attachCanvas(canvas);
    this.viewer.applyEquipment(eq);
    this.viewer.startSpin();
    if (!this.viewer.ready) {
      this.viewer.ensureLoaded(() => {
        const allIds = EQUIPMENT_ITEMS.map(x => x.id);
        this.viewer.prebakeAll(allIds);
        if (this.journal.backpackPanel?.open && this.journal.bagTab === 'gear') this.render();
      });
    }
  }

  render() {
    const records = this.journal.records;
    const stats = progress(records);
    const eq = records.equipment ?? {};
    const setup = records.setup ?? {};

    const loadoutsBar = document.getElementById('bag-loadouts');
    if (loadoutsBar) {
      loadoutsBar.replaceChildren();
      for (const id of Object.keys(DEFAULT_LOADOUTS)) {
        const preset = records.loadouts?.[id] ?? DEFAULT_LOADOUTS[id];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'loadout-btn' + (this.activeLoadout === id ? ' is-active' : '');
        btn.textContent = preset.name;
        btn.onclick = () => {
          applyLoadout(records, id, stats);
          this.activeLoadout = id;
          this.previewItemId = undefined;
          this.journal.syncTackleSelects?.();
          this.journal.applyMods();
          this.journal.save();
          this.render();
        };
        loadoutsBar.append(btn);
      }
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'loadout-save-btn';
      saveBtn.textContent = 'Salvar loadout';
      saveBtn.title = 'Salva a configuração atual no preset selecionado';
      saveBtn.onclick = () => {
        const target = this.activeLoadout ?? 'pier';
        saveLoadout(records, target);
        this.activeLoadout = target;
        this.journal.save();
        const note = document.getElementById('backpack-save');
        if (note) note.textContent = `Loadout "${(records.loadouts?.[target] ?? DEFAULT_LOADOUTS[target]).name}" salvo`;
        this.render();
      };
      loadoutsBar.append(saveBtn);
    }

    const kept = this.journal.keptCount?.() ?? 0;
    const catMeta = document.getElementById('rpg-meta-catches');
    const keptMeta = document.getElementById('rpg-meta-kept');
    if (catMeta) catMeta.textContent = `🐟 ${stats.catches} capt.`;
    if (keptMeta) keptMeta.textContent = `⚖ ${kept} viveiro`;
    const lvlEl = document.getElementById('rpg-hub-lvl');
    const xpFill = document.getElementById('rpg-hub-xp-fill');
    const xpText = document.getElementById('rpg-hub-xp-text');
    if (lvlEl) lvlEl.textContent = String(stats.level);
    if (xpFill) xpFill.style.width = `${Math.round((stats.xp % 30) / 30 * 100)}%`;
    if (xpText) xpText.textContent = `XP: ${stats.xp % 30} / 30`;

    // Category filter tabs & sort
    this.activeCat ??= 'all';
    this.sortBy ??= 'slot';
    const catBar = document.getElementById('rpg-cat-tabs');
    const catLabel = document.getElementById('rpg-cat-label');
    const CAT_LABELS = {
      all: 'ROUPAS & EQUIPAMENTOS',
      dive: 'MERGULHO & APNÉIA',
      clothes: 'VESTUÁRIO CAIÇARA',
      fish: 'PESCA & ACESSÓRIOS',
    };
    const CAT_SLOTS = {
      all: null,
      dive: new Set(['head', 'face', 'back', 'feet', 'waist']),
      clothes: new Set(['head', 'face', 'torso', 'waist', 'feet']),
      fish: new Set(['hands', 'back', 'torso', 'accessory']),
    };
    if (catBar) {
      for (const btn of catBar.querySelectorAll('[data-cat]')) {
        btn.setAttribute('aria-pressed', String(btn.dataset.cat === this.activeCat));
        btn.onclick = () => {
          this.activeCat = btn.dataset.cat;
          this.render();
        };
      }
    }
    if (catLabel) catLabel.textContent = CAT_LABELS[this.activeCat] ?? CAT_LABELS.all;
    const sortSel = document.getElementById('rpg-sort-select');
    if (sortSel) {
      sortSel.value = this.sortBy;
      sortSel.onchange = () => { this.sortBy = sortSel.value; this.render(); };
    }

    // 2x4 Equipped Gear Slot Grid (center-right) + Live 3D Victor preview!
    const equipGrid = document.getElementById('rpg-equip-grid');
    const outfitLbl = document.getElementById('rpg-hero-outfit-label');
    const previewEq = this.previewItemId !== undefined
      ? { ...eq, [this.selectedSlot]: this.previewItemId }
      : eq;
    this.syncHero3D(previewEq);
    if (outfitLbl) {
      const torsoItem = findItem(previewEq.torso);
      outfitLbl.textContent = torsoItem ? torsoItem.name : 'Visual Caiçara';
    }
    const ORDERED_SLOTS = ['head', 'torso', 'face', 'back', 'waist', 'feet', 'hands', 'accessory'];
    if (equipGrid) {
      equipGrid.replaceChildren();
      for (const sId of ORDERED_SLOTS) {
        const slot = EQUIPMENT_SLOTS.find(s => s.id === sId);
        if (!slot) continue;
        const item = findItem(eq[slot.id]);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'rpg-eq-tile ' + (item ? rarityClass(item.rarity) : 'is-empty') + (this.selectedSlot === slot.id ? ' is-selected' : '');
        card.dataset.slot = slot.id;
        card.title = item ? `${slot.label}: ${item.name}` : slot.emptyLabel;
        card.innerHTML = `
          <div class="rpg-eq-icon">${item ? this.thumbHtml(item) : slotSilhouetteSvg(slot.id)}</div>
          <span class="rpg-eq-caption">${slot.label}</span>
        `;
        card.onclick = () => {
          this.selectedSlot = slot.id;
          this.previewItemId = undefined;
          this.hoverItem = item ?? null;
          this.render();
        };
        equipGrid.append(card);
      }
    }

    const unequipBtn = document.getElementById('rpg-unequip-btn');
    if (unequipBtn) {
      const hasEq = Boolean(eq[this.selectedSlot]);
      unequipBtn.disabled = !hasEq;
      unequipBtn.onclick = () => {
        unequipSlot(records, this.selectedSlot);
        this.previewItemId = undefined;
        this.hoverItem = null;
        this.journal.applyMods();
        this.journal.save();
        this.render();
      };
    }

    // Tackle quick bar stays clean & visible when fishing
    const tackleBox = document.getElementById('tackle');
    if (tackleBox) tackleBox.hidden = this.activeCat !== 'fish' && this.selectedSlot !== 'hands';

    // 5x5 Square RPG Item Grid (far right)
    const itemGrid = document.getElementById('rpg-item-grid');
    if (itemGrid) {
      itemGrid.replaceChildren();
      const allowed = CAT_SLOTS[this.activeCat];
      let pool = itemsForSlot(this.selectedSlot);
      const allOthers = EQUIPMENT_SLOTS.flatMap(s => itemsForSlot(s.id)).filter(it => !allowed || allowed.has(it.slot));
      if (this.activeCat !== 'all' || this.sortBy === 'rarity') {
        pool = allOthers;
      } else {
        // Show selected slot items first, then remaining equipment so the 5x5 grid looks rich like the reference!
        const rest = allOthers.filter(it => it.slot !== this.selectedSlot);
        pool = [...pool, ...rest];
      }
      if (this.sortBy === 'rarity') {
        const order = { Lendário: 0, Raro: 1, Comum: 2 };
        pool = [...pool].sort((a, b) => (order[a.rarity] ?? 3) - (order[b.rarity] ?? 3));
      }
      const gridItems = pool.slice(0, 20);
      const activeTip = this.hoverItem && gridItems.some(x => x.id === this.hoverItem.id)
        ? this.hoverItem
        : findItem(eq[this.selectedSlot]) ?? gridItems[0] ?? null;

      for (const item of gridItems) {
        const unlocked = isItemUnlocked(item, records, stats);
        const equipped = eq[item.slot] === item.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `rpg-grid-cell ${rarityClass(item.rarity)}${equipped ? ' is-equipped' : ''}${unlocked ? '' : ' is-locked'}${activeTip?.id === item.id ? ' is-focused' : ''}`;
        btn.title = item.name;
        btn.innerHTML = `
          ${this.thumbHtml(item)}
          ${equipped ? '<span class="rpg-cell-eq" title="Equipado">✓</span>' : unlocked ? '' : '<span class="rpg-cell-lock" aria-hidden="true">🔒</span>'}
        `;
        btn.onmouseenter = () => {
          this.hoverItem = item;
          this.selectedSlot = item.slot;
          this.previewItemId = unlocked ? item.id : undefined;
          this.renderTooltip(item, records, stats, eq);
          this.renderAttrsOnly();
        };
        btn.onmouseleave = () => {
          this.previewItemId = undefined;
          this.renderAttrsOnly();
        };
        btn.onclick = () => {
          this.selectedSlot = item.slot;
          this.hoverItem = item;
          if (unlocked && equipItem(records, item.slot, item.id, stats)) {
            this.previewItemId = undefined;
            this.activeLoadout = null;
            this.journal.applyMods();
            this.journal.save();
          }
          this.render();
        };
        itemGrid.append(btn);
      }
      // Pad empty cells to complete a crisp 5x4 grid (20 tiles!)
      for (let i = gridItems.length; i < 20; i++) {
        const empty = document.createElement('div');
        empty.className = 'rpg-grid-cell is-empty';
        itemGrid.append(empty);
      }
      this.renderTooltip(activeTip, records, stats, eq);
    }

    this.renderAttrsOnly();
  }

  renderTooltip(item, records, stats, eq) {
    const host = document.getElementById('slot-picker');
    if (!host) return;
    if (!item) { host.replaceChildren(); return; }
    const slotMeta = EQUIPMENT_SLOTS.find(s => s.id === item.slot);
    const unlocked = isItemUnlocked(item, records, stats);
    const equipped = eq[item.slot] === item.id;
    const reqText = !unlocked
      ? (item.unlock?.quest ? `Missão (${item.unlock.quest}) ou ${item.unlock.catches ?? 0} capt.`
        : item.unlock?.level ? `Nível requerido: ${item.unlock.level}`
        : `Requer ${item.unlock?.catches ?? 0} capturas`)
      : `Pronto para equipar`;
    const pills = [];
    const st = item.stats ?? {};
    if (st.airBonus) pills.push(`+${st.airBonus}s ar`);
    if (st.capacity) pills.push(`${st.capacity}s cilindro`);
    if (st.snorkelTier) pills.push(`Snorkel Nv.${st.snorkelTier}`);
    if (st.maskClarity) pills.push(`Visão +${Math.round(st.maskClarity * 100)}%`);
    if (st.reachBonus) pills.push(`+${st.reachBonus}m alcance`);
    if (st.attractionBonus) pills.push(`+${Math.round(st.attractionBonus * 100)}% atração`);
    if (st.windowBonus) pills.push(`+${st.windowBonus}s fisgada`);
    if (st.finSpeed && st.finSpeed !== 1) pills.push(`Nado ${Math.round(st.finSpeed * 100)}%`);
    if (st.finSpeedBonus) pills.push(`+${Math.round(st.finSpeedBonus * 100)}% nado`);
    if (st.lightStrength && st.lightStrength > 1) pills.push(`Luz ${Math.round(st.lightStrength * 100)}%`);
    if (st.reserveBonus) pills.push(`+${st.reserveBonus}m reserva`);
    host.className = `rpg-tooltip-card ${rarityClass(item.rarity)}`;
    host.innerHTML = `
      <div class="rpg-tip-head">
        ${this.thumbHtml(item)}
        <div><strong>${item.name}</strong><small>${slotMeta?.label ?? ''} · ${item.rarity}</small></div>
        <span class="rpg-tip-state${equipped ? ' is-eq' : unlocked ? '' : ' is-lk'}">${equipped ? 'EQUIPADO' : unlocked ? 'DISPONÍVEL' : 'BLOQUEADO'}</span>
      </div>
      <p class="rpg-tip-desc">${item.desc}</p>
      ${pills.length ? `<div class="picker-stat-pills">${pills.map(p => `<span>${p}</span>`).join('')}</div>` : ''}
      <small class="rpg-tip-req">${reqText}</small>
    `;
  }

  renderAttrsOnly() {
    const host = document.getElementById('bag-attrs');
    if (!host) return;
    const records = this.journal.records;
    const eq = records.equipment ?? {};
    const base = computeAttributes(records);
    const previewEq = this.previewItemId !== undefined
      ? { ...eq, [this.selectedSlot]: this.previewItemId }
      : eq;
    const next = computeAttributes(records, previewEq, records.setup);

    // Update real 3D Victor preview live during hover
    this.viewer.applyEquipment(previewEq);

    const resNext = 100 / Math.max(0.2, next.lineLoad);
    const delta = (v, b, fmt) => {
      const d = v - b;
      if (Math.abs(d) < 1e-4) return '';
      return ` <em class="${d > 0 ? 'attr-better' : 'attr-worse'}">${d > 0 ? '+' : ''}${fmt(d)}</em>`;
    };
    const ring = (cls, icon, label, valText) => `
      <div class="rpg-stat-ring ${cls}">
        <span class="rpg-ring-icon">${icon}</span>
        <div><small>${label}</small><strong>${valText}</strong></div>
      </div>`;

    host.innerHTML = [
      ring('ring-air', '◔', 'Fôlego', `${Math.round(next.airCapacity)} s${delta(next.airCapacity, base.airCapacity, n => Math.round(n))}`),
      ring('ring-swim', '≈', 'Nado', `${Math.round(next.finSpeed * 100)}%${delta(next.finSpeed * 100, base.finSpeed * 100, n => Math.round(n) + '%')}`),
      ring('ring-reach', '↗', 'Alcance', `${next.reach.toFixed(1).replace('.', ',')} m${delta(next.reach, base.reach, n => n.toFixed(1))}`),
      ring('ring-line', '✦', 'Linha', `${Math.round(resNext)}%${delta(resNext, 100 / Math.max(0.2, base.lineLoad), n => Math.round(n) + '%')}`),
      ring('ring-light', '☀', 'Snorkel / Luz', `${next.snorkelTier ? 'Nv.' + next.snorkelTier + ' · ' : ''}${Math.round(next.lightStrength * 100)}%`),
    ].join('');
  }
}
