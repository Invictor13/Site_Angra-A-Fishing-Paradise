export const VIDEO_STORAGE_KEY = 'angra:video';

export const VIDEO_MODES = {
  maxima: {
    id: 'maxima',
    label: 'Máxima',
    title: 'Qualidade Máxima',
    summary: 'Resolução nativa (até 1440p) · Antialiasing · Sombras 2048px · Mar, reflexos e recifes completos',
  },
  mediana: {
    id: 'mediana',
    label: 'Mediana',
    title: 'Qualidade Mediana',
    summary: 'Resolução balanceada (720p) · Sombras 1024px · Mar e reflexos otimizados · 60 FPS estáveis',
  },
  leve: {
    id: 'leve',
    label: 'Leve',
    title: 'Qualidade Leve',
    summary: 'Resolução reduzida (540p) · Texturas compactas · Sombras 512px · Máximo FPS em PCs modestos',
  },
};

export function readSavedVideoMode() {
  try {
    const v = globalThis.localStorage?.getItem(VIDEO_STORAGE_KEY);
    return v === 'maxima' || v === 'mediana' || v === 'leve' ? v : null;
  } catch {
    return null;
  }
}

export function saveVideoMode(mode) {
  try {
    if (mode === 'maxima' || mode === 'mediana' || mode === 'leve') {
      globalThis.localStorage?.setItem(VIDEO_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage quota or file:// restrictions; URL query param still carries the choice.
  }
}

export function renderProfile(search = '', hardware = {}, savedMode = null) {
  const urlMode = new URLSearchParams(search).get('modo');
  const rawMode = urlMode || savedMode || null;
  const fullHD = rawMode === '1080p';
  const weakHardware = (hardware?.deviceMemory && hardware.deviceMemory <= 4) ||
    (hardware?.hardwareConcurrency && hardware.hardwareConcurrency <= 4);
  // Phones/tablets: a modern phone reports 8 cores and >4 GB, so the old
  // weak-hardware test let it default to Maxima (1440p budget, MSAA, 2048px
  // shadows, unlimited textures, full visual polish) and it crawled.
  // Touch-first devices with a phone/tablet-sized screen now default to
  // Mediana (Leve when also weak). Explicit ?modo=/saved choice still wins,
  // so Victor can force Maxima on the phone from video settings.
  const touchFirst = hardware?.coarsePointer === true ||
    ((hardware?.maxTouchPoints ?? 0) > 0 && (hardware?.screenMin ?? Infinity) <= 1024);
  const mobile = touchFirst && (hardware?.screenMin ?? 0) <= 1024;

  let quality;
  if (fullHD || rawMode === 'maxima') quality = 'maxima';
  else if (rawMode === 'mediana') quality = 'mediana';
  else if (rawMode === 'leve') quality = 'leve';
  else quality = mobile ? (weakHardware ? 'leve' : 'mediana') : weakHardware ? 'mediana' : 'maxima';

  const light = quality === 'leve';
  const limited = !fullHD && quality !== 'maxima';
  return {
    quality,
    limited,
    light,
    fullHD,
    budget: fullHD ? 1920 * 1080 : light ? 960 * 540 : limited ? 1280 * 720 : 2560 * 1440,
    textureLimit: light ? 1024 : limited ? 1536 : Infinity,
    mobile,
  };
}
