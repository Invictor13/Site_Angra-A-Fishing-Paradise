// Ambientação sonora 100% procedural (WebAudio): nenhum sample, nenhum asset.
// Camadas contínuas (mar, vento, folhas, chuva) com crossfade por contexto,
// passos por superfície, pulo/aterrissagem, aves diurnas e sons de interação.
// Tecla O liga/desliga tudo. Qualquer falha de áudio vira silêncio, nunca erro.
export class WorldAudio {
  constructor() {
    this.muted = false;
    this.hushed = true;
    this.stepDistance = 0;
    this.wasGrounded = true;
    this.fallSpeed = 0;
    this.nextBird = 0;
    this.nextSnap = 0;
    this.previousCaught = 0;
    this.seaLevel = 0;
    this.music = null;
    this.musicTarget = null;
    this.musicUnlocked = false;
    this.initMusic();
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.musicUnlocked = true;
        if (this.musicTarget) this.ensureMusicPlaying(this.musicTarget);
      };
      window.addEventListener('pointerdown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', unlock, { once: true, passive: true });
      window.addEventListener('keydown', event => {
        if (event.code !== 'KeyO' || event.repeat) return;
        this.muted = !this.muted;
        if (this.master && this.context) {
          this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.context.currentTime, .05);
        }
        this.syncMusicMute();
        this.badge(this.muted ? '🔇 Som desligado (O)' : '🔊 Som ligado (O)');
      });
    }
  }

  badge(text) {
    try {
      if (!this.badgeEl) {
        this.badgeEl = document.createElement('div');
        this.badgeEl.style.cssText = 'position:fixed;left:50%;bottom:84px;transform:translateX(-50%);'
          + 'background:rgba(8,32,38,.82);color:#f3e9d2;padding:6px 14px;border-radius:999px;'
          + 'font:600 14px system-ui,sans-serif;pointer-events:none;z-index:60;transition:opacity .4s;opacity:0';
        document.body.appendChild(this.badgeEl);
      }
      this.badgeEl.textContent = text;
      this.badgeEl.style.opacity = '1';
      clearTimeout(this.badgeTimer);
      this.badgeTimer = setTimeout(() => { this.badgeEl.style.opacity = '0'; }, 1600);
    } catch { /* sem badge, sem problema */ }
  }

  initMusic() {
    if (typeof Audio === 'undefined') return;
    const makeTrack = (src, preloadMode = 'auto') => {
      try {
        const el = new Audio(src);
        el.loop = true;
        el.preload = preloadMode;
        el.volume = 0;
        return { el, vol: 0 };
      } catch {
        return null;
      }
    };
    const menu = makeTrack('./modelos/Audio/tema-menu.mp3', 'auto');
    const island = makeTrack('./modelos/Audio/tema-ilha-velha.mp3', 'none');
    if (menu || island) this.music = { menu, island };
  }

  ensureMusicPlaying(name) {
    const track = this.music?.[name];
    if (!track || this.muted || track.playPending) return;
    if (track.el.paused) {
      track.playPending = true;
      track.el.play().catch(() => { /* aguardando interação do usuário (autoplay) */ }).finally(() => { track.playPending = false; });
    }
  }

  syncMusicMute() {
    if (!this.music) return;
    for (const key of ['menu', 'island']) {
      const tr = this.music[key];
      if (!tr) continue;
      if (this.muted) {
        tr.el.volume = 0;
      } else if (key === this.musicTarget) {
        tr.el.volume = tr.vol;
        this.ensureMusicPlaying(key);
      }
    }
  }

  updateMusic(dt, targetName, submerged = false) {
    if (!this.music) return;
    this.musicTarget = targetName;
    const safeDt = Math.min(0.25, Math.max(0.0, dt || 0.016));
    const maxVol = submerged ? 0.22 : 0.40;
    const fadeRate = 1 - Math.exp(-safeDt * 1.45);
    for (const key of ['menu', 'island']) {
      const tr = this.music[key];
      if (!tr) continue;
      const goal = !this.muted && key === targetName ? maxVol : 0;
      tr.vol += (goal - tr.vol) * fadeRate;
      if (Math.abs(goal - tr.vol) < 0.002) tr.vol = goal;
      tr.el.volume = this.muted ? 0 : Math.max(0, Math.min(1, tr.vol));
      if (goal > 0 && tr.el.paused && !tr.playPending) {
        tr.playPending = true;
        tr.el.play().catch(() => { /* autoplay bloqueado até primeiro clique/tecla */ }).finally(() => { tr.playPending = false; });
      } else if (goal === 0 && tr.vol <= 0.002 && !tr.el.paused && !tr.playPending) {
        tr.el.pause();
      }
    }
  }

  start() {
    try {
      if (!this.context && typeof AudioContext !== 'undefined') {
        this.context = new AudioContext();
        const { context } = this;
        this.master = context.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(context.destination);
        const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = buffer.getChannelData(0);
        // Ruído rosa aproximado: menos chiado, mais corpo pra mar/vento/passos.
        let pink = 0;
        for (let i = 0; i < samples.length; i++) {
          pink = pink * .94 + (Math.random() * 2 - 1) * .06;
          samples[i] = pink * 3.2;
        }
        this.noiseBuffer = buffer;
        const foam = context.createBufferSource();
        const low = context.createBiquadFilter();
        low.type = 'lowpass';
        low.frequency.value = 175;
        this.filter = context.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.frequency.value = 18000;
        this.filter.connect(this.master);
        this.breath = context.createGain();
        this.breath.gain.value = 0;
        const hiss = context.createBiquadFilter();
        hiss.type = 'bandpass';
        hiss.frequency.value = 645;
        foam.connect(hiss).connect(this.breath).connect(this.master);
        this.water = context.createGain();
        this.water.gain.value = 0;
        this.rumble = context.createGain();
        this.rumble.gain.value = 0;
        low.connect(this.rumble).connect(this.filter);
        foam.buffer = buffer;
        foam.loop = true;
        foam.connect(low).connect(this.water).connect(this.master);
        foam.start();
        this.buildLayers();
      }
      this.context?.resume().catch(() => {});
    } catch { this.context = null; }
  }

  // Camadas de ambiente: cada uma é ruído em loop + filtro + ganho próprio.
  layer(type, frequency, q = .7) {
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    source.playbackRate.value = .85 + Math.random() * .3;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    return { filter, gain };
  }

  lfo(target, base, depth, rate) {
    const { context } = this;
    const osc = context.createOscillator();
    osc.frequency.value = rate;
    const amount = context.createGain();
    amount.gain.value = depth;
    osc.connect(amount).connect(target);
    target.value = base;
    osc.start();
  }

  buildLayers() {
    // Mar: grave e lento, respiração de onda via swell no ambience().
    this.sea = this.layer('lowpass', 420);
    // Vento aberto: banda média que passeia.
    this.wind = this.layer('bandpass', 480, .5);
    this.lfo(this.wind.filter.frequency, 480, 190, .07);
    // Vento nas árvores: chiado de folha, mais agudo e irregular.
    this.leaves = this.layer('bandpass', 2600, .45);
    this.lfo(this.leaves.filter.frequency, 2600, 700, .11);
    // Chuva: banda alta contínua, só aparece com o clima.
    this.rainLayer = this.layer('bandpass', 3400, .35);
    // === FASE 3: Camadas espaciais 3D (cachoeira, corredeira sob a ponte e estuário do mangue) ===
    this.waterfallLow = this.layer('lowpass', 280, .6);
    this.waterfallHigh = this.layer('bandpass', 1650, .42);
    this.rapidsLayer = this.layer('bandpass', 980, .55);
    this.lfo(this.rapidsLayer.filter.frequency, 980, 260, .45);
    this.mangroveLayer = this.layer('bandpass', 520, .52);
    this.lfo(this.mangroveLayer.filter.frequency, 520, 140, .18);
  }

  // Rajada curta de ruído filtrado: passo, splash, papel, arremesso.
  burst({ type = 'bandpass', from = 800, to = null, duration = .15, volume = .05, q = .8, attack = .008 }) {
    if (this.context?.state !== 'running' || this.muted) return;
    try {
      const { context } = this;
      const time = context.currentTime;
      const source = context.createBufferSource();
      source.buffer = this.noiseBuffer;
      source.playbackRate.value = .9 + Math.random() * .25;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, time);
      if (to) filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), time + duration);
      const gain = context.createGain();
      gain.gain.setValueAtTime(.0001, time);
      gain.gain.exponentialRampToValueAtTime(volume, time + attack);
      gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
      source.connect(filter).connect(gain).connect(this.master);
      source.start(time, Math.random() * 1.5);
      source.stop(time + duration + .05);
    } catch { /* silêncio */ }
  }

  tone(from, to, duration, volume, type = 'sine') {
    if (this.context?.state !== 'running') return;
    const audio = this.context;
    const time = audio.currentTime;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, time);
    oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    oscillator.connect(gain).connect(this.filter);
    oscillator.start(time);
    oscillator.stop(time + duration);
  }

  footstep(surface, pace) {
    const run = pace > 3.2;
    const v = (run ? .085 : .055) * (.85 + Math.random() * .3);
    if (surface === 'areia') {
      this.burst({ from: 900, to: 380, duration: .16, volume: v * .8, q: .5 });
    } else if (surface === 'mata') {
      this.burst({ from: 1500, to: 600, duration: .13, volume: v * .75, q: .6 });
      this.burst({ from: 3200, duration: .07, volume: v * .35, q: .7 });
    } else if (surface === 'pedra') {
      this.burst({ from: 2100, to: 900, duration: .07, volume: v * .9, q: 1.4 });
      this.tone(150 + Math.random() * 40, 90, .06, v * .35, 'triangle');
    } else if (surface === 'madeira') {
      this.tone(190 + Math.random() * 50, 120, .09, v * .8, 'triangle');
      this.burst({ from: 1200, duration: .05, volume: v * .4, q: 1 });
    } else { // água rasa
      this.burst({ from: 1100, to: 500, duration: .22, volume: v, q: .55 });
    }
  }

  splash(size = 1) {
    this.burst({ from: 1400, to: 420, duration: .32 * size, volume: .07 * size, q: .5, attack: .02 });
    this.burst({ from: 2600, to: 900, duration: .18 * size, volume: .035 * size, q: .6, attack: .03 });
  }

  paper() {
    this.burst({ type: 'highpass', from: 1800, duration: .22, volume: .028, q: .4, attack: .03 });
  }

  bird(forest) {
    if (this.context?.state !== 'running' || this.muted) return;
    try {
      const { context } = this;
      const notes = 2 + Math.floor(Math.random() * 3);
      const base = 2400 + Math.random() * 1600;
      let at = context.currentTime + .02;
      for (let i = 0; i < notes; i++) {
        const osc = context.createOscillator();
        const gain = context.createGain();
        const dur = .07 + Math.random() * .09;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base * (1 + Math.random() * .15), at);
        osc.frequency.exponentialRampToValueAtTime(base * (.75 + Math.random() * .5), at + dur);
        gain.gain.setValueAtTime(.0001, at);
        gain.gain.exponentialRampToValueAtTime(.012 + forest * .012, at + .015);
        gain.gain.exponentialRampToValueAtTime(.0001, at + dur);
        osc.connect(gain).connect(this.master);
        osc.start(at);
        osc.stop(at + dur + .02);
        at += dur + .05 + Math.random() * .12;
      }
    } catch { /* silêncio */ }
  }

  // Chamado a cada frame em jogo. env traz contexto; tudo com crossfade suave.
  ambience(dt, env) {
    if (this.context?.state !== 'running' || !this.sea) return;
    this.hushed = false;
    const now = this.context.currentTime;
    const clamp01 = v => Math.max(0, Math.min(1, v || 0));
    const sea = clamp01(env.sea), forest = clamp01(env.forest);
    const rain = clamp01(env.rain), gust = clamp01(env.gust);
    const daylight = clamp01(env.daylight);
    const under = env.submerged ? .15 : 1;
    // Onda respirando: swell lento sobre o nível do mar.
    this.seaLevel += (sea - this.seaLevel) * Math.min(1, dt * .8);
    const swell = .72 + .28 * Math.sin(now * .45) * Math.sin(now * .13 + 1.7);
    this.sea.gain.gain.setTargetAtTime(this.seaLevel * .055 * swell * under, now, .25);
    this.wind.gain.gain.setTargetAtTime((.012 + gust * .05 + sea * .012) * under, now, .4);
    this.leaves.gain.gain.setTargetAtTime(forest * (.014 + gust * .045) * under, now, .4);
    this.rainLayer.gain.gain.setTargetAtTime(rain * .05 * under, now, .5);
    // Camadas espaciais da Ilha Velha (atenuação natural por distância + reforço real na chuva/cheia + abafamento submerso)
    const wf = Math.max(0, Math.min(1.85, Number.isFinite(env.waterfall) ? env.waterfall : 0));
    const rp = Math.max(0, Math.min(1.85, Number.isFinite(env.rapids) ? env.rapids : 0));
    const mg = clamp01(env.mangrove);
    const rainBoost = 1 + rain * 0.45;
    this.waterfallLow?.gain.gain.setTargetAtTime(wf * .105 * rainBoost * (env.submerged ? .32 : 1), now, .22);
    this.waterfallHigh?.gain.gain.setTargetAtTime(wf * .054 * rainBoost * under, now, .22);
    this.rapidsLayer?.gain.gain.setTargetAtTime(rp * .048 * rainBoost * under, now, .22);
    this.mangroveLayer?.gain.gain.setTargetAtTime(mg * .026 * under, now, .3);
    if (mg > .25 && !env.submerged && now >= this.nextSnap) {
      this.burst({ type: 'highpass', from: 2600 + Math.random() * 1400, duration: .035, volume: .012 * mg, q: 1.6, attack: .003 });
      this.nextSnap = now + 1.4 + Math.random() * 3.8;
    }

    // Passos sincronizados com a distância percorrida.
    if (env.grounded && !env.swimming && env.pace > .35) {
      this.stepDistance += env.pace * dt;
      const stride = env.pace > 3.2 ? 1.05 : .72;
      if (this.stepDistance >= stride) {
        this.stepDistance = 0;
        this.footstep(env.surface, env.pace);
      }
    } else if (env.swimming && !env.submerged && env.pace > .5) {
      this.stepDistance += env.pace * dt;
      if (this.stepDistance >= 1.6) {
        this.stepDistance = 0;
        this.splash(.55);
      }
    } else {
      this.stepDistance = Math.min(this.stepDistance, .4);
    }

    // Pulo e aterrissagem.
    if (this.wasGrounded && !env.grounded && env.verticalVelocity > 2) {
      this.burst({ from: 700, to: 1400, duration: .16, volume: .03, q: .7 });
    }
    if (!env.grounded) this.fallSpeed = Math.max(this.fallSpeed, -env.verticalVelocity);
    if (!this.wasGrounded && env.grounded) {
      const hard = Math.min(1.6, .5 + this.fallSpeed * .16);
      if (env.surface === 'agua') this.splash(hard);
      else this.footstep(env.surface, 2 + hard * 1.6);
      this.fallSpeed = 0;
    }
    this.wasGrounded = env.grounded;

    // Aves diurnas ocasionais, mais presentes na mata e na vila.
    if (daylight > .45 && !env.submerged && rain < .35 && now >= this.nextBird) {
      this.bird(forest);
      const density = .35 + forest * .65;
      this.nextBird = now + (4 + Math.random() * 11) / density;
    }
  }

  update(time, fishing, depth, stroke, dive) {
    const { state, reeling, tension } = fishing;
    if (state === 'casting' && state !== this.previous) {
      this.burst({ from: 500, to: 1900, duration: .3, volume: .04, q: .8 });
    }
    if (state === 'waiting' && this.previous === 'casting') this.splash(.8);
    if (fishing.caught > this.previousCaught) this.splash(1.25);
    this.previousCaught = fishing.caught;
    if (state === 'bite' && state !== this.previous) this.tone(420, 110, .13, .055, 'triangle');
    if ((state === 'hooked' || state === 'waiting') && reeling && time > (this.nextClick ?? 0)) {
      this.tone(140 + tension * 340, 105 + tension * 190, .045, .022, 'triangle');
      this.nextClick = time + (state === 'waiting' ? .17 : .072) + tension * .035;
    }
    if (this.context) {
      const now = this.context.currentTime;
      if (this.submerged !== dive.submerged || time >= (this.nextMix ?? 0)) {
        this.submerged = dive.submerged;
        this.filter.frequency.setTargetAtTime(dive.submerged ? 220 + 530 * Math.exp(-depth * .16) : 18000, now, .085);
        this.water.gain.setTargetAtTime(dive.submerged ? .16 + Math.min(2, stroke) * .026 : 0, now, .16);
        this.nextMix = time + .12;
      }
      if (dive.exhale) {
        const g = this.breath.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(.001, now);
        g.linearRampToValueAtTime(.068, now + .18);
        g.exponentialRampToValueAtTime(.001, now + .92);
        this.tone(118, 49, .55, .03);
        this.tone(280, 460, .15, .021);
      }
      if (dive.warning) this.tone(340, 165, .54, .062);
    }
    this.previous = state;
  }

  thunder() {
    if (!this.rumble) return;
    const gain = this.rumble.gain, now = this.context.currentTime;
    gain.setValueAtTime(0, now);
    gain.linearRampToValueAtTime(.95, now + .09);
    gain.linearRampToValueAtTime(.36, now + .48);
    gain.linearRampToValueAtTime(.64, now + .67);
    gain.exponentialRampToValueAtTime(.001, now + 3.6);
  }

  quiet() {
    this.hushed = true;
    if (!this.context) return;
    const now = this.context.currentTime;
    if (this.rumble) {
      this.rumble.gain.cancelScheduledValues(now);
      this.rumble.gain.setTargetAtTime(0, now, .07);
    }
    this.nextMix = 0;
    if (this.breath) {
      this.breath.gain.cancelScheduledValues(now);
      this.breath.gain.setTargetAtTime(0, now, .05);
    }
    this.water?.gain.setTargetAtTime(0, now, .12);
    for (const layer of [this.sea, this.wind, this.leaves, this.rainLayer, this.waterfallLow, this.waterfallHigh, this.rapidsLayer, this.mangroveLayer]) {
      layer?.gain.gain.setTargetAtTime(0, now, .18);
    }
    this.seaLevel = 0;
  }
}
