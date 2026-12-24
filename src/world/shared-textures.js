import {
  LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping,
  SRGBColorSpace, TextureLoader,
} from 'three';

const loader = typeof TextureLoader !== 'undefined' ? new TextureLoader() : null;
const cache = new Map();

/**
 * Shared global Texture cache so the same image URL is decoded and uploaded
 * to VRAM ONLY ONCE across all Ilha Velha subsystems (eliminating 13+ duplicate
 * GPU textures and major flight/load stalls).
 *
 * NOTE: Never dispose a texture returned by getSharedTexture() inside an
 * individual subsystem's dispose() — call disposeSharedTextures() only on
 * full app teardown.
 */
export function getSharedTexture(url, opts = {}) {
  if (!url || !loader || typeof document === 'undefined') return null;
  const srgb = opts.srgb !== false;
  const repeat = Boolean(opts.repeat);
  const anisotropy = opts.anisotropy ?? 4;
  const key = `${url}|${srgb ? 's' : 'l'}|${repeat ? 'r' : 'c'}`;
  let tex = cache.get(key);
  if (tex) {
    if (anisotropy > (tex.anisotropy || 1)) tex.anisotropy = Math.min(8, anisotropy);
    return tex;
  }
  tex = loader.load(url, t => {
    t.needsUpdate = true;
  });
  tex.colorSpace = srgb ? SRGBColorSpace : NoColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, anisotropy);
  if (repeat) tex.wrapS = tex.wrapT = RepeatWrapping;
  cache.set(key, tex);
  return tex;
}

export function sharedTextureCount() {
  return cache.size;
}
