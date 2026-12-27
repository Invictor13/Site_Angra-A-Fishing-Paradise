import { atualizarVentoNatureza } from './world/natureza/carregador.js';
import { FreeFlight } from './player/free-flight.js';
import { Color, Vector3 } from 'three';
import { installClock } from './ui/sea-clock.js';
import { IlhaVelha } from './world/ilha-velha.js';
import {riverChart} from './world/ilha-velha-aguas.js';
import foliageUrl from '../modelos/Ambientes/ilha-velha/folhagem.webp';
import {opening} from './story/opening.js';
import {crossing,villagePort} from './navigation/crossing.js';
import { SandTracks } from './world/sand-tracks.js';
import { chunkSize, exitTunnel, bedHeight } from './world/seabed-field.js';
import { visibleWater, surfaceOceanVisibility } from './world/coastal-ocean.js';
import { residentSurfaceRadius } from './world/surface-optics.js';
import { createView, warmVisible, warmDive, divePreview, shoreVisibility } from './core/view.js';
import { SeaMirror } from './world/mirror.js';
import { Lens } from './world/lens.js';
import { DiveParticles } from './world/dive-particles.js';
import { WorldAudio } from './core/world-audio.js';
import { loadFishingGear } from './fishing/gear.js';
import { Fishing } from './fishing/fishing.js';
import { FishingJournal } from './fishing/journal.js';
import { Boat, bonfimPort, loadBoat } from './navigation/boat.js';
import { Input } from './player/input.js';
import { Dive } from './player/dive.js';
import { Player } from './player/player.js';
import { loadProtagonist } from './player/protagonist.js';
import { attachProtagonistGear } from './player/gear-visuals.js';
import { loadPlayerBody } from './player/body.js';
import { createHud } from './ui/hud.js';
import { TouchControls } from './ui/touch-controls.js';
import { loadBonfim } from './world/bonfim.js';
import { limestoneColonies, ShoreWetness } from './world/bonfim-shore.js';
import { BeachFauna } from './world/beach-fauna.js';
import { dressChapel, loadChapelPhotos } from './world/chapel-pbr.js';
import { populateBonfimNature } from './world/bonfim-pbr.js';
import { bakeCoastMap, trackIslandCoast } from './world/coast-map.js';
import { Chapel } from './world/chapel.js';
import { WorldCollision } from './world/collision.js';
import { Ocean } from './world/ocean.js';
import { Underwater } from './world/underwater.js';
import { ProceduralSeabed } from './world/procedural-seabed.js';
import { AutoTour, MenuShowcase } from './core/auto-tour.js';
import { GranitePass } from './world/granite.js';
import { ReefGarden } from './world/reef-garden.js';
import { loadReefMaps } from './world/reef-pbr.js';
import { DiveHabitats } from './world/dive-habitats.js';
import { loadFishSchool } from './world/fish-school.js';
import { Rain } from './world/rain.js';
import { Weather } from './world/weather.js';
import { installVisualPolish } from './world/visual-polish.js';

const canvas = document.getElementById('viewport');
const hud = createHud();
const fixedStep = 1 / 120;
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 16));
const reportBoot = async (percent, stage) => {
  window.dispatchEvent(new CustomEvent('afp:progress', { detail: { percent, stage } }));
  await yieldFrame();
};

async function start() {
  await reportBoot(66, 'Desempacotando ilha do Bonfim e embarcação…');
  const { scene, camera, renderer, lighting, adjustResolution, finishFrame } = createView(canvas);
  const visualPolish = installVisualPolish({ renderer, scene, camera, lighting });
  const [bonfim, gear, school, boatModel, photos] = await Promise.all([
    loadBonfim(scene, renderer.capabilities.getMaxAnisotropy()), loadFishingGear(scene, camera), loadFishSchool(scene), loadBoat(scene),
    loadChapelPhotos(renderer.capabilities.getMaxAnisotropy()).catch(error=>{
      console.warn('Mantendo os materiais originais da Bonfim.',error);
      return null;
    }),
  ]);
  await reportBoot(74, 'Gerando recifes, cardumes e leito marinho…');
  const { markers, mixer } = bonfim;
  if(photos)dressChapel(bonfim.model,photos);
  const collision = new WorldCollision([bonfim.collision]);
  const chapel=new Chapel(scene,bonfim.model,collision);
  const weather = new Weather(renderer, lighting);
  const coast = bakeCoastMap(renderer, scene, markers.datum.y);
  const ocean = new Ocean(scene, markers.datum.y, camera.far, weather, coast, renderer.userData.limited, renderer.userData.light);
  const shoreline=new ShoreWetness();
  ocean.shoreline=shoreline;
  ocean.stoneMaps=photos?.rock;
  const rain = new Rain(scene, markers.datum.y, ocean.uniforms);
  const underwater = new Underwater(scene, ocean);
  const ilhaVelha = new IlhaVelha(scene, markers, collision);
  ilhaVelha.forest.url=foliageUrl;
  ilhaVelha.photos=photos;
  gear.usePhotoFish(underwater);
  const seabed = new ProceduralSeabed(scene, underwater);
  collision.reefRelief = seabed.relief;
  const habitats = new DiveHabitats(scene, underwater, gear.fishModels, collision);
  // Parse assets and construct static colliders once before interaction.
  await Promise.all([seabed.prepare(), habitats.load(), loadReefMaps(underwater,renderer)
    .then(()=>habitats.loadReference())]);
  ilhaVelha.setSurfaceMaps(underwater.reefMaps,underwater);
ilhaVelha.rendererRef=renderer;
const fallMistHud=typeof document!=='undefined'?Object.assign(document.createElement('div'),{style:'position:fixed;inset:0;pointer-events:none;z-index:12;opacity:0;transition:opacity .25s ease;background:radial-gradient(circle at 50% 50%,rgba(235,248,252,0) 42%,rgba(215,240,246,.34) 100%);'}):null;
if(fallMistHud)document.body.appendChild(fallMistHud);
const biomeDiveHud=typeof document!=='undefined'?Object.assign(document.createElement('div'),{style:'position:fixed;inset:0;pointer-events:none;z-index:11;opacity:0;transition:opacity .12s linear;'}):null;
if(biomeDiveHud)document.body.appendChild(biomeDiveHud);
const lakeFogCol=new Color(0x0b4c3b);
const riverFogCol=new Color(0x145e4e);
const stormFreshFogCol=new Color(0x313a1e);
const mangroveFogCol=new Color(0x1d2611);
const nightDiveCol=new Color(0x030c0a);
const tmpDiveCol=new Color();
  const vilaWelcome=typeof document!=='undefined'?document.getElementById('vila-velha-welcome'):null;
  const vilaWelcomeSub=vilaWelcome?.querySelector('.vila-welcome-sub');
  let vilaState='idle'; // 'idle' | 'loading' | 'leaving' | 'done'
  let vilaShownAt=0, vilaLeaveAt=0;
  const updateCoast=trackIslandCoast(ocean,ilhaVelha.survey);
  await reportBoot(84, 'Modelando vegetação costeira e prainha…');
  const selectShoreDetails=populateBonfimNature(bonfim.model, ocean, underwater);
  const colonies=limestoneColonies(bonfim.model,ocean.seaLevel);
  if(colonies)underwater.shadeScene(colonies);
  const beachFauna=new BeachFauna(scene,ocean);
  await reportBoot(89, 'Preparando oceano e reflexos costeiros…');
  const granite = new GranitePass(scene,underwater,seabed.templates,collision);
  const coastView=shoreVisibility(bonfim.model);
  const garden = new ReefGarden(habitats.reference,underwater,renderer.userData.limited);
  const audio = new WorldAudio();
  const dive = new Dive(document.getElementById('air'));
  const journal = new FishingJournal(gear.fishModels, () => underwater.reefMaps);
  // Observação da fauna de cenário destrava verbetes da Enciclopédia.
  seabed.encounters.onObserve=id=>journal.observe(id);
  beachFauna.onObserve=id=>journal.observe(id);
  journal.river=riverChart(ilhaVelha.forest);
  const spawnYaw = Math.atan2(markers.spawn.x - markers.spawnView.x, markers.spawn.z - markers.spawnView.z);
  const player = new Player(camera, collision, markers.spawn, markers.datum.y, spawnYaw);
  const showcase = new MenuShowcase(camera, ocean, weather, renderer.userData.limited);
  const boat = new Boat(boatModel, [bonfimPort(markers),villagePort(markers)], collision, ocean);
  const mirror=new SeaMirror(ocean,bonfim.model,boat.model);
  const lens=new Lens(scene,ocean);
  const particles=new DiveParticles(scene,ocean,underwater.lamp);
  const fishing = new Fishing(markers, collision, gear, school, boat);
  const [playerBody, protagonist] = await Promise.all([
    loadPlayerBody(scene, camera, gear, boat),
    loadProtagonist(scene, camera, collision),
  ]);
  underwater.shadeScene(protagonist.root);
  protagonist.attachFishingArm(playerBody);
  underwater.shadeScene(protagonist.fishingArm);
  const gearVisuals = attachProtagonistGear(protagonist);
  journal.gearVisuals = gearVisuals;
  const story=await opening({scene,boat,collision,chapel,player,markers});
  journal.questProvider = () => story.questSnapshot();
  journal.onTrackQuest = id => story.trackQuest(id);
  const trip=crossing(boat,player,protagonist,camera,weather);
  let destination=null;
  const locationName=document.querySelector('#hud-journal-btn span');
  journal.travel=index=>{
    if(story.stage<8)return;
    if(mode!=='journal'||!journal.chartPanel.open)return;
    destination=index;
    journal.chartPanel.close();
  };
  const tracks = new SandTracks(scene);
  underwater.shadeScene(playerBody.compass);
  underwater.shadeScene(playerBody.handCamera);
  journal.equip(fishing.session,dive,player,boat);
  const clock=installClock(journal,weather);
  let mode = 'menu';
  let pausedFromFlight = false;
  let flightHudHidden = false;
  const flightControlsEl = document.getElementById('flight-controls');
  let firstPlay = true;
  let savedAtmosphere = null;
  let previousTime;
  let elapsed = 0;
  let anchorNotice = '';
  let anchorNoticeFor = 0;
  let offeredInteraction = null;
  let activeClimb = null;
  let habitatNotice = '';
  let habitatUntil = 0;
  let photoHintUntil = 0;
  let modalReturnMode = 'play';

  function openModal(openFn) {
    if (mode !== 'play' && mode !== 'flight') return;
    modalReturnMode = mode;
    mode = 'journal';
    input.setActive(false);
    touchControls?.sync({ mode });
    document.body.classList.add('modal-open');
    audio.quiet();
    audio.paper();
    clock.sync();
    openFn();
  }

  hud.onActions({
    onMap: () => (story.stage>=4 || mode==='flight') && openModal(() => journal.showChart(camera)),
    onBackpack: () => (story.stage>=4 || mode==='flight') && openModal(() => journal.showBackpack(camera)),
    onJournal: () => mode==='play' ? story.journal() : openModal(() => journal.show(camera)),
    onPause: () => pause(),
    onSlot: slot => {
      if (mode !== 'play' || story.busy || story.stage<4 || fishing.session.controlsRod) return;
      hud.select(slot);
      fishing.select(slot === 1);
      if (slot === 4) openModal(() => clock.open());
    },
  });

  function savePlayAtmosphere() {
    savedAtmosphere = {
      climate: weather.climate,
      sea: weather.sea,
      hour: weather.hour,
      fixed: weather.fixed !== null,
      elapsed: weather.elapsed,
    };
  }

  function restorePlayAtmosphere() {
    if (!savedAtmosphere) return;
    weather.climate = savedAtmosphere.climate;
    weather.sea = savedAtmosphere.sea;
    weather.elapsed = savedAtmosphere.elapsed;
    weather.setHour(savedAtmosphere.hour, savedAtmosphere.fixed);
    ocean.uniforms.opticalDensity.value = 1;
    renderer.shadowMap.needsUpdate = true;
  }

  function pause() {
    if(mode==='crossing')return;
    if (mode === 'flight') {
      mode = 'menu';
      pausedFromFlight = true;
      document.body.classList.remove('modal-open');
      input.setActive(false);
      touchControls?.sync({ mode });
      hud.flying(false);
      if (flightOpen) flightOpen.textContent = 'Continuar voo';
      return;
    }
    if (mode === 'menu' || mode === 'journal' || mode === 'tour') return;
    mode = 'menu';
    offeredInteraction = null;
    document.body.classList.remove('modal-open');
    input.setActive(false);
    touchControls?.sync({ mode });
    audio.quiet();
    hud.playing(false);
  }

  let touchControls;
  const applyTouchMode = on => {
    hud.setTouch(on);
    fishing.touch = on;
    touchControls?.setEnabled(on);
  };

  const input = new Input(canvas, pause, () => {
    player.reset();
    dive.reset();
    fishing.reset();
    boat.reset();
    story.recover();
    chapel.reset();
    hud.select(0);
    anchorNoticeFor = 0;
    offeredInteraction = null;
    elapsed = 0;
  }, applyTouchMode);
  touchControls = new TouchControls(input);
  touchControls.onExitFlight = () => pause();
  let mealView=null;
  story.connect({
    reset(){boat.reset();fishing.reset();hud.select(0);gear.hide()},
    active(on){
      if(on)mealView=null;
      input.setActive(on);
      if(on)input.capture();
    },
    meal(table,host){
      mealView=camera.clone(false);
      mealView.fov=49;
      mealView.updateProjectionMatrix();
      mealView.position.copy(table.localToWorld(new Vector3(.35,1.83,1.42)));
      mealView.lookAt(host.localToWorld(new Vector3(0,.85,.15)));
      mealView.updateMatrixWorld();
    },
    records:()=>openModal(()=>journal.show(camera)),
    backpack:()=>openModal(()=>{journal.bagTab='gear';journal.showBackpack(camera);}),
    openQuestsHub:()=>openModal(()=>journal.showQuests(camera)),
    questDone:id=>journal.unlockQuest(id),
    equip(){hud.select(1);fishing.select(true)},
    travel(){
      destination=1;mode='crossing';offeredInteraction=null;
      input.setActive(false);fishing.session.cancel();fishing.select(false);
      gear.hide();hud.select(0);dive.reset();elapsed=0;
      document.getElementById('hud').hidden=true;
      trip.begin(1);
    }
  });
  applyTouchMode(input.touchUi);
  for (const [panel, closeKey] of [
    [journal.panel, 'KeyJ'],
    [journal.backpackPanel, 'KeyB'],
    [journal.chartPanel, 'KeyM'],
    [clock.modal, 'Digit4'],
  ]) {
    panel.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      if((panel===journal.chartPanel || panel===journal.backpackPanel) && destination!==null){
        mode='crossing';
        offeredInteraction=null;
        fishing.session.cancel();
        fishing.select(false);
        gear.hide();
        hud.select(0);
        journal.chart.target=null;
        dive.reset();
        elapsed=habitatUntil=anchorNoticeFor=0;
        document.getElementById('hud').hidden=true;
        trip.begin(destination);
        return;
      }
      input.capture();
      mode = modalReturnMode;
      if (mode === 'flight') {
        hud.flying(true);
        if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
      }
      elapsed = 0;
      input.setActive(true);
    });
    panel.addEventListener('keydown', event => {
      if (event.code === closeKey && !event.repeat) {
        event.preventDefault();
        panel.close();
      }
    });
  }

  camera.position.set(25.875, 12.5, 30.25);
  camera.lookAt(0.1, 2.0, 4.3);
  // Prepare the starting coast while the existing initial loader is still
  // active. Subsequent tiles stream incrementally during land/sea gameplay.
  const startX=Math.floor(player.eye.x/chunkSize),startZ=Math.floor(player.eye.z/chunkSize);
  seabed.build(startX,startZ);
  seabed.group.visible=true;
  habitats.model.visible=true;
  habitats.reference.visible=true;
  await reportBoot(94, 'Compilando shaders, nuvens e iluminação…');
  await warmVisible(renderer,scene,camera,false,async fraction=>{
    await reportBoot(94+fraction*5, 'Compilando shaders, nuvens e iluminação…');
  });
  habitats.model.visible = habitats.reference.visible = seabed.group.visible = false;
  savePlayAtmosphere();
  const tourOpen = document.getElementById('tour-open');
  const flightOpen = document.getElementById('flight-open');
  const freeFlight = new FreeFlight(camera, new Vector3(0, 4, 0), ocean.seaLevel, (x, z) => {
    const bed = bedHeight(x, z);
    const isle = ilhaVelha.survey ? ilhaVelha.survey(x, z) : null;
    const h = Number.isFinite(isle) && isle > bed ? isle : bed;
    return ocean.seaLevel + h;
  });
  const autoTour = new AutoTour(camera, ocean, weather, renderer, active => {
    if (active && !firstPlay) savePlayAtmosphere();
    mode = active ? 'tour' : 'menu';
    document.getElementById('menu').hidden = active;
    if (!active) {
      if (firstPlay) showcase.index = -1;
      else restorePlayAtmosphere();
      tourOpen?.focus();
    }
  });
  tourOpen?.addEventListener('click', () => autoTour.open());
  flightOpen?.addEventListener('click', () => {
    if (mode !== 'menu') return;
    if (firstPlay) restorePlayAtmosphere();
    if (!pausedFromFlight) {
      freeFlight.reset();
      flightHudHidden = false;
    }
    pausedFromFlight = false;
    mode = 'flight';
    showcase.active = false;
    hud.flying(true);
    if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
    input.setActive(true);
    input.capture();
  });
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyH' && !event.repeat && mode === 'flight') {
      flightHudHidden = !flightHudHidden;
      if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
    }
  });
  window.dispatchEvent(new Event('afp:ready'));
  hud.ready(() => {
    audio.start();
    mode = 'play';
    pausedFromFlight = false;
    if (flightOpen) flightOpen.textContent = 'Voo Livre';
    elapsed = 0;
    showcase.active = false;
    if (firstPlay) {
      restorePlayAtmosphere();
      player.reset();
      story.recover();
      firstPlay = false;
    }
    hud.playing(true);
    input.setActive(true);
    story.resume();
    if(!story.busy)input.capture();
  });

  let inIlhaMusic = false;
  const perfEl = document.createElement('div');
  perfEl.style.cssText = 'position:fixed;bottom:52px;left:10px;z-index:9999;padding:8px 10px;border-radius:8px;background:rgba(10,16,20,0.82);color:#d7f3e3;font:11px/1.4 monospace;pointer-events:none;white-space:pre;display:none;';
  document.body.appendChild(perfEl);
  let perfVisible = false, lastSpikeLog = 0;
  const perfStats = { fps: 0, frameMs: 0, maxSpikeMs: 0, spikes: 0, calls: 0, triangles: 0, textures: 0, geometries: 0, programs: 0, renderMs: 0, ilhaMs: 0, mirrorMs: 0, mode: 'menu', pos: [0,0,0] };
  window.__ANGRA_PERF__ = perfStats;
  window.addEventListener('keydown', e => {
    if (e.code === 'F3') { e.preventDefault(); perfVisible = !perfVisible; perfEl.style.display = perfVisible ? 'block' : 'none'; }
  });
  let perfFrames = 0, perfAcc = 0;
  let nextFrame=0,lastMode,shadowFrame=0,lastShX=1e9,lastShY=1e9,lastShZ=1e9,lastShHour=-99;
  let backgroundWarmup;
  const preview=divePreview(renderer,scene);
  document.addEventListener('visibilitychange',()=>{
    previousTime=undefined;
    nextFrame=0;
  });
  renderer.setAnimationLoop(now => {
    const _perfStart = performance.now();
    const cpuStart = mode === "tour" ? _perfStart : 0;
    if(document.hidden)return;
    const interval=1000/(mode==='menu'?(firstPlay?30:12):60);
    if(mode===lastMode && now+.5<nextFrame)return;
    nextFrame=mode!==lastMode || now-nextFrame>interval ? now+interval : nextFrame+interval;
    lastMode=mode;
    const dt = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, 0.067);
    previousTime = now;
    if (mode === 'journal') {
      const mapOpen = journal.chartPanel.open;
      if(clock.preview || mapOpen){
        adjustResolution(dt);
        const fromPlay = modalReturnMode === 'play';
        if (fromPlay) {
          gear.rod.visible = false;
          playerBody.update(dt, {
            mode:'play', holdingMap:mapOpen, mapRect:mapOpen ? journal.chartPanel.getBoundingClientRect() : null,
            player, boat, gear, slot:0, fishing, chart:journal.chart, oceanTime:ocean.time,
          });
          protagonist.update(dt, player, true, ocean.time, playerBody, true);
        }
        const previewCamera = !fromPlay ? freeFlight.camera : protagonist.thirdPerson ? protagonist.cameraFor(dt) : camera;
        // Animate the preview without advancing fishing, physiology or world time.
        ocean.uniforms.time.value+=dt; ocean.updateTide(dt);
        weather.advanceSky(dt,previewCamera,true);
        ocean.follow(previewCamera);
        rain.update();
        atualizarVentoNatureza(ocean.time);
        chapel.illuminate(weather.uniforms.daylight.value);
        mirror.update(renderer,previewCamera,now);
        renderer.render(scene,previewCamera);
        finishFrame?.();
      }
      return;
    }
    let photograph=false;
    if (mode === 'play'||mode==='crossing') weather.advance(dt, camera);
    else if (mode === 'tour' || mode === 'flight' || (mode === 'menu' && firstPlay)) weather.advanceSky(dt, mode === 'flight' ? freeFlight.camera : camera, true);
    ocean.advance(dt);
    mixer.update(dt);
    school.update(dt, weather);

    if (mode === 'play') {
      chapel.update(dt,player);
      const rodActive = fishing.session.controlsRod;
      const look = input.look(dt, rodActive);
      if (!rodActive) player.look(look);
      const commands = input.commands();
      if (commands.journal) {
        audio.paper();
        story.journal();
        return;
      }
      if (commands.backpack && story.stage>=4) {
        openModal(() => journal.showBackpack(camera));
        return;
      }
      if (commands.map && story.stage>=4) {
        openModal(() => journal.showChart(camera));
        return;
      }
      if (commands.leaveBoat && boat.leave(player, true)) fishing.session.cancel();
      if (commands.slot && story.stage>=4 && !rodActive) {
        hud.select(commands.slot);
        fishing.select(commands.slot === 1);
        if (commands.slot === 4) {
          openModal(() => clock.open());
          return;
        }
      }
      anchorNoticeFor = Math.max(0, anchorNoticeFor - dt);
      player.seaLevel = ocean.seaLevel;
      const riverHit = !boat.aboard ? ilhaVelha.waterAt?.(player.eye.x, player.eye.z) : null;
      const seaSurface = ocean.surface(player.eye.x, player.eye.z);
      const waterSurface = riverHit && riverHit.level > seaSurface ? riverHit.level : seaSurface;
      player.waterLevel = riverHit && riverHit.level > ocean.seaLevel ? riverHit.level : ocean.seaLevel;
      if (riverHit && riverHit.level > ocean.seaLevel) {
        player.current.x = riverHit.flowX * riverHit.speed;
        player.current.z = riverHit.flowZ * riverHit.speed;
      } else {
        player.current.x = 0;
        player.current.z = 0;
      }
      const movement = input.movement();
      protagonist.controls(commands, movement, player, rodActive);
      const depth = boat.aboard ? 0 : waterSurface - player.eye.y;
      dive.update(dt,depth,movement,player.pace,commands.lamp);
      if (commands.photo) {
        if (hud.selectedSlot === 3) {
          photograph = true;
          hud.flashCamera();
        } else {
          photoHintUntil = ocean.time + 1.8;
        }
      }
      if(dive.rescue && player.swimming)exitTunnel(player.eye,player.yaw,ocean.seaLevel,movement);
      if(dive.rescue && fishing.session.controlsRod) fishing.session.cancel();
      const fishingLocked = fishing.session.controlsRod;
      if (!fishingLocked && commands.anchor && boat.toggleAnchor()) {
        anchorNotice = boat.anchored ? 'Âncora baixada' : 'Âncora recolhida';
        anchorNoticeFor = 1.4;
      }
      if (!fishingLocked && commands.jump) player.requestJump();
      elapsed += dt;
      while (elapsed >= fixedStep) {
        if (boat.anchored) boat.pilot(fixedStep, movement, boat.aboard ? player : null);
        if (activeClimb) {
          activeClimb.t += fixedStep / activeClimb.duration;
          const u = Math.min(1, activeClimb.t);
          const ease = u * u * (3 - 2 * u);
          const frac = activeClimb.dir > 0 ? ease : (1 - ease);
          const { bottom, top, curve } = activeClimb.climb;
          if (curve) {
            curve.getPointAt(frac, player.feet);
            player.feet.y = Math.min(top.y + 0.12, Math.max(bottom.y, player.feet.y - 0.95 * frac - 0.25 * (1 - frac)));
          } else player.feet.lerpVectors(bottom, top, frac);
          player.feet.y += Math.sin(u * Math.PI * 6) * 0.04;
          player.eye.set(player.feet.x, player.feet.y + 1.65, player.feet.z);
          player.velocity.set(0, 0, 0);
          player.pace = 1.6;
          player.grounded = u >= 1;
          player.swimming = false;
          if (u >= 1) {
            const end = activeClimb.dir > 0 ? top : bottom;
            player.place(end, activeClimb.climb.yaw + (activeClimb.dir > 0 ? 0 : Math.PI), true);
            activeClimb = null;
          }
        } else if (fishingLocked || story.waiting) { if (!boat.anchored) boat.snapshotStep();
          player.velocity.set(0, 0, 0);
          player.pace = 0;
          player.sprinting = false;
        } else if (boat.aboard) {
          if (!boat.anchored) boat.pilot(fixedStep, movement, player);
        } else {
          if (!boat.anchored && Math.abs(boat.speed) > .02) {
            boat.pilot(fixedStep, { forward: 0, strafe: 0, brake: true });
          }
          if (!boat.anchored && Math.abs(boat.speed) <= .02) boat.snapshotStep();
          const stepRiver = ilhaVelha.waterAt?.(player.eye.x, player.eye.z);
          const stepSea = ocean.surface(player.eye.x, player.eye.z);
          const stepSurface = stepRiver && stepRiver.level > stepSea ? stepRiver.level : stepSea;
          player.waterLevel = stepRiver && stepRiver.level > ocean.seaLevel ? stepRiver.level : ocean.seaLevel;
          if (stepRiver && stepRiver.level > ocean.seaLevel) {
            player.current.x = stepRiver.flowX * stepRiver.speed;
            player.current.z = stepRiver.flowZ * stepRiver.speed;
          } else {
            player.current.x = 0;
            player.current.z = 0;
          }
          player.move(fixedStep, movement, stepSurface);
          boat.keepPlayerOutside(player);
        }
        elapsed -= fixedStep;
      }
      boat.pose(dt, elapsed / fixedStep);
      if (boat.aboard) boat.syncRider(player);
      player.syncCamera(dt);
      camera.updateMatrixWorld();

      let interaction = activeClimb || story.stage < 8 || (fishingLocked && !boat.aboard) ? null : boat.interaction(player, camera);
      if(!activeClimb && !fishingLocked && !boat.aboard)
        interaction = ilhaVelha.village?.interaction(camera) ?? ilhaVelha.trails?.interaction?.(camera) ?? chapel.interaction(camera) ?? interaction;
      if(!activeClimb && !fishingLocked && !boat.aboard)interaction=story.interaction(interaction);
      if (commands.interact && interaction && interaction.label === offeredInteraction?.label
          && interaction.door === offeredInteraction.door
          && interaction.villageDoor === offeredInteraction.villageDoor
          && interaction.climb === offeredInteraction.climb
          && interaction.port === offeredInteraction.port) {
        if(interaction.trade){
          offeredInteraction=null;
          openModal(()=>journal.showBackpack(camera,true));
          return;
        }
        if(interaction.villageDoor){
          const isOpen = ilhaVelha.village?.toggleDoor(interaction.villageDoor);
          habitatNotice = (isOpen ? 'Abriu: ' : 'Fechou: ') + interaction.villageDoor.name;
          habitatUntil = ocean.time + 2.2;
        }else if(interaction.climb){
          activeClimb = { climb: interaction.climb, dir: interaction.climbDir, t: 0, duration: interaction.climb.duration };
          fishing.session.cancel();
        }else if(interaction.inspect){
          habitatNotice = interaction.title + ' — ' + interaction.text;
          habitatUntil = ocean.time + 6.5;
        }else if(interaction.act){
          interaction.act();
          if(mode==='crossing')return;
        }else if(interaction.door){
          playerBody.reachDoor(interaction.door.door,interaction.hit);
          interaction.door.open=!interaction.door.open;
        }
        else boat.interact(player, interaction);
        if (!boat.aboard) fishing.session.cancel();
        interaction = null;
        anchorNoticeFor = 0;
      }
      offeredInteraction = interaction;

      const previousCatchCount = fishing.session.caught;
      fishing.update(dt, commands.fishing, player, ocean, rodActive ? look : undefined);
      if (fishing.session.caught > previousCatchCount) {
        journal.record(fishing.session.fish, fishing.session.cast.habitat.name);
        story.catchFish(fishing.session.fish);
      }
      audio.update(ocean.time, fishing.session, depth, player.pace, dive);
      {
        const h = player.feet.y - ocean.seaLevel;
        const ilhaVelhaAqui = player.feet.x > 635;
        const surface = boat.aboard ? 'madeira'
          : player.mode === 'wade' || player.mode === 'swim' ? 'agua'
          : h < 1.1 ? 'areia'
          : ilhaVelhaAqui ? (h > 30 ? 'pedra' : 'mata')
          : 'pedra';
        const rAudio = ilhaVelha.river?.audioWeights?.(player.eye);
        const mgAudio = ilhaVelha.mangrove?.audioWeight?.(player.eye) ?? 0;
        audio.ambience(dt, {
          surface,
          pace: boat.aboard ? 0 : player.pace,
          grounded: player.grounded || boat.aboard,
          verticalVelocity: player.verticalVelocity || 0,
          swimming: player.swimming,
          submerged: dive.submerged,
          sea: boat.aboard ? 1 : Math.max(0, Math.min(1, 1.15 - h / 16)),
          forest: ilhaVelhaAqui ? (h > 2 ? 1 : .45) : .35,
          waterfall: rAudio?.waterfall ?? 0,
          rapids: rAudio?.rapids ?? 0,
          mangrove: mgAudio,
          daylight: ocean.uniforms.daylight.value,
          rain: ocean.uniforms.rain.value,
          gust: weather.uniforms.gust?.value ?? 0,
        });
      }
      if(journal.chart?.target)journal.chart.update();
      const pitch = camera.rotation.x;
      const speaking=story.busy;
      const message = fishing.feedback(pitch) || (anchorNoticeFor > 0 ? anchorNotice : boat.feedback(pitch))
        || (ocean.time < photoHintUntil ? 'Selecione a câmera [3] para fotografar' : '')
        || (ocean.time < habitatUntil ? habitatNotice : '');
      const pull = fishing.session.state === 'hooked' ? fishing.session.tension : null;
      const visibleInteraction = interaction?.overboard && message ? null : interaction;
      hud.update(fishing.session.controlsRod ? null : visibleInteraction, message, pull,
        fishing.session, {
          speaking,
          dive,
          player,
          boat,
          chart: journal.chart,
          camera,
          albumCount: journal.album.photos.length,
          bagCount: journal.keptCount(),
          hour: weather.hour,
        });
      touchControls.sync({
        mode,
        interaction: visibleInteraction,
        player,
        boat,
        dive,
        fishing,
        slot: hud.selectedSlot,
      });
    } else if (mode === 'flight') {
      const look = input.look(dt, false);
      const commands = input.commands();
      if (commands.slot === 4) {
        openModal(() => clock.open());
        return;
      }
      freeFlight.update(dt, look, input.movement());
      boat.pose(dt);
      touchControls.sync({ mode });
    } else {
      boat.pose(dt);
      touchControls.sync({ mode });
    }

    if(mode==='play')tracks.update(dt,player,ocean);
    playerBody.update(dt, {
      mode,
      player,
      boat,
      gear,
      slot: hud.selectedSlot,
      fishing,
      chart: journal.chart,
      oceanTime: ocean.time,
      takingPhoto: photograph,
    });
    if(mode==='crossing'){audio.update(ocean.time,fishing.session,0,0,dive);
      audio.ambience(dt,{surface:'madeira',pace:0,grounded:true,verticalVelocity:0,swimming:false,
        submerged:false,sea:1,forest:.2,daylight:ocean.uniforms.daylight.value,
        rain:ocean.uniforms.rain.value,gust:weather.uniforms.gust?.value ?? 0});}
    if(mode==='crossing' && trip.frame(now,dt,!destination || (ilhaVelha.ready && ilhaVelha.village))){
      destination=null;
      mode='play';
      elapsed=0;
      hud.playing(true);
      input.setActive(true);
      story.land();
      if(!story.busy)input.capture();
    }
    if(mode==='play'){
      const region=camera.position.x>635?'Ilha Velha':'Bonfim';
      if(locationName.textContent!==region){
        locationName.textContent=region;
        document.title=`Angra-A Fishing Paradise — ${region}`;
      }
    }

    const showProtagonist = mode === 'play' && !photograph && !mealView;
    const externalView = showProtagonist && protagonist.thirdPerson;
    if (mode !== 'crossing') protagonist.update(dt, player, showProtagonist, ocean.time, playerBody, false, activeClimb);
    const activeCamera = mealView ?? (externalView ? protagonist.cameraFor(dt) : mode === 'tour'
      ? autoTour.frame(now, dt)
      : (mode === 'flight' || (mode === 'menu' && pausedFromFlight))
        ? freeFlight.camera
        : (mode === 'menu' && firstPlay ? showcase.frame(dt) : camera));
    updateCoast(activeCamera.position);
    ocean.trackBoat(boat.model.position, boat.renderYaw, boat.speed, boat.model);
    ocean.trackSchool(school.center);
    if (mode === 'play') ocean.trackSwimmer(player);
    ocean.follow(activeCamera);
    const ilhaTarget = destination===1 ? {position:boat.ports[1].landing} : activeCamera;
    const ilhaDist = Math.hypot(ilhaTarget.position.x - 1504, ilhaTarget.position.z - 64);
    const isSubmerged = ocean.uniforms.immersed.value > 0.34;
    const activeArrival = (mode === 'play' || mode === 'flight') && !isSubmerged;
    // Trigger full-island preload + wind-blown welcome banner on approaching Ilha Velha / igrejinha!
    if (ilhaDist > 1260 && vilaState === 'done') vilaState = 'idle';
    if (activeArrival && ilhaDist < 1070 && vilaState === 'idle' && !ilhaVelha.allLoaded) {
      vilaState = 'loading';
      vilaShownAt = now;
      if (vilaWelcome) {
        vilaWelcome.hidden = false;
        vilaWelcome.classList.remove('is-blowing-away');
        void vilaWelcome.offsetWidth;
        vilaWelcome.classList.add('is-visible');
      }
      if (vilaWelcomeSub) vilaWelcomeSub.textContent = 'Carregando a mata, o rio e a vila…';
    }
    // Let the crisp banner paint and start its wind animation for ~220ms before heavy preload starts!
    const forcePreload = destination === 1 || (vilaState === 'loading' && (now - vilaShownAt) > 220);
    const _tIlha0 = performance.now();
    ilhaVelha.update(ilhaTarget,
      ocean.uniforms.immersed.value,ocean.time,ocean.uniforms.daylight.value,weather.hour,forcePreload);
    const _ilhaMs = performance.now() - _tIlha0;
    if (vilaState === 'loading' && (ilhaVelha.allLoaded || (now - vilaShownAt) > 9000) && (now - vilaShownAt) > 1550) {
      vilaState = 'leaving';
      vilaLeaveAt = now;
      if (vilaWelcomeSub) vilaWelcomeSub.textContent = 'Boa estadia';
      vilaWelcome?.classList.remove('is-visible');
      vilaWelcome?.classList.add('is-blowing-away');
    } else if (vilaState === 'leaving' && (now - vilaLeaveAt) > 1200) {
      vilaState = 'done';
      if (vilaWelcome) {
        vilaWelcome.hidden = true;
        vilaWelcome.classList.remove('is-blowing-away');
      }
    }
    if(fallMistHud){
      const fm=(mode==='play'||mode==='flight') && ilhaVelha.river?.inFallMist ? ilhaVelha.river.inFallMist(activeCamera.position) : 0;
      fallMistHud.style.opacity=(fm*0.85).toFixed(3);
    }
    // === FASE 1: Biome-specific underwater color, fog & visibility (Lago da Mata, Rio & Mangue!) ===
    const oceanImm = ocean.uniforms.immersed.value;
    const camPos = activeCamera.position;
    const camRiver = ilhaVelha.waterAt ? ilhaVelha.waterAt(camPos.x, camPos.z) : null;
    const riverDepth = camRiver ? camRiver.level - camPos.y : -99;
    const freshImm = camRiver && riverDepth > -0.05 ? Math.min(1, Math.max(0, (riverDepth + 0.05) / 0.14)) : 0;
    const effectiveImm = Math.max(oceanImm, freshImm);
    const dl = ocean.uniforms.daylight.value;
    const rn = ocean.uniforms.rain.value;
    // Detect mangrove estuary zone in Ilha Velha survey coordinates (matches ocean-surface.js!)
    let mgBlend = 0;
    if (oceanImm > 0.005 && ilhaVelha.forest?.origin && ilhaVelha.forest?.forward) {
      const O = ilhaVelha.forest.origin, F = ilhaVelha.forest.forward;
      const dx = camPos.x - O.x, dz = camPos.z - O.z;
      const sU = 429 - F.z * dx + F.x * dz;
      const sV = 46 + F.x * dx + F.z * dz;
      const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      mgBlend = ss(48, 66, sU) * (1 - ss(136, 158, sU)) * ss(162, 178, sV) * (1 - ss(220, 238, sV));
    }
    if (freshImm > 0.001) {
      const isCalmLake = camRiver && camRiver.speed < 0.35 && camRiver.fall < 0.15;
      const fSurge = camRiver?.surge ?? rn;
      tmpDiveCol.copy(isCalmLake ? lakeFogCol : riverFogCol)
        .lerp(stormFreshFogCol, fSurge * 0.72)
        .lerp(nightDiveCol, (1 - dl) * 0.80);
      scene.fog.color.lerp(tmpDiveCol, freshImm);
      const targetDen = (isCalmLake ? 0.095 : 0.125) + fSurge * 0.115 + Math.min(0.05, Math.max(0, riverDepth) * 0.015);
      scene.fog.density = scene.fog.density + (targetDen - scene.fog.density) * freshImm;
      if (biomeDiveHud) {
        const r = Math.round(tmpDiveCol.r * 255), g = Math.round(tmpDiveCol.g * 255), b = Math.round(tmpDiveCol.b * 255);
        biomeDiveHud.style.background = `radial-gradient(circle at 50% 45%, rgba(${r},${g},${b},${(0.32 * freshImm).toFixed(3)}) 0%, rgba(${Math.round(r * 0.55)},${Math.round(g * 0.65)},${Math.round(b * 0.62)},${(0.58 * freshImm).toFixed(3)}) 100%)`;
        biomeDiveHud.style.opacity = freshImm.toFixed(3);
      }
    } else if (mgBlend > 0.01 && oceanImm > 0.005) {
      const mFactor = oceanImm * mgBlend;
      tmpDiveCol.copy(mangroveFogCol).lerp(nightDiveCol, (1 - dl) * 0.82);
      scene.fog.color.lerp(tmpDiveCol, mFactor * 0.92);
      const mgDen = 0.21 + rn * 0.07;
      scene.fog.density = scene.fog.density + (mgDen - scene.fog.density) * mFactor;
      if (biomeDiveHud) {
        const r = Math.round(tmpDiveCol.r * 255), g = Math.round(tmpDiveCol.g * 255), b = Math.round(tmpDiveCol.b * 255);
        biomeDiveHud.style.background = `radial-gradient(circle at 50% 45%, rgba(${r},${g},${b},${(0.46 * mFactor).toFixed(3)}) 0%, rgba(${Math.round(r * 0.5)},${Math.round(g * 0.5)},${Math.round(b * 0.4)},${(0.72 * mFactor).toFixed(3)}) 100%)`;
        biomeDiveHud.style.opacity = mFactor.toFixed(3);
      }
    } else if (biomeDiveHud) {
      biomeDiveHud.style.opacity = '0';
    }
    story.update(dt,mode==='play'&&!photograph,activeCamera,ilhaVelha.village,ocean.uniforms.daylight.value);
    shoreline.update(ocean,activeCamera.position);
    beachFauna.update(activeCamera,ocean.time);
    colonies?.selectNear(activeCamera.position,activeCamera);
    selectShoreDetails(activeCamera.position);

    if (mode === 'play' && !boat.aboard) underwater.walker.copy(player.feet);
    else underwater.walker.set(0,1000,0);
    underwater.lamp.value = mode === 'tour'
      ? autoTour.lamp
      : mode === 'menu' && firstPlay && !pausedFromFlight
        ? showcase.lamp
        : mode === 'flight' && (activeCamera.position.y < ocean.seaLevel - 2.5 || freshImm > 0.5)
          ? 0.72
          : mode === 'play' && (dive.submerged || freshImm > 0.5) && dive.lamp ? dive.strength : 0;
    underwater.update(activeCamera);
    const immersed=ocean.uniforms.immersed.value>.34;
    if (mode === 'menu' || mode === 'tour') {
      audio.updateMusic(dt, 'menu', false);
    } else if (mode === 'play' || mode === 'flight' || mode === 'crossing') {
      if (destination === 1 || vilaState === 'loading' || ilhaDist < 960) inIlhaMusic = true;
      else if (ilhaDist > 1120) inIlhaMusic = false;
      audio.updateMusic(dt, inIlhaMusic ? 'island' : null, effectiveImm > 0.35);
    } else {
      audio.updateMusic(dt, null, false);
    }
    const surfaceVisibility=!immersed && visibleWater(activeCamera,ocean.seaLevel,coast.coastFloor.value)
      ? surfaceOceanVisibility(activeCamera.position,ocean.seaLevel,bedHeight,ilhaVelha.survey) : 0;
    const offshore = seabed.update(activeCamera, immersed, ocean.time, canvas.height,surfaceVisibility);
    const targetVisibility=surfaceVisibility;
    const display=ocean.uniforms.surfaceVisibility;
    display.value+=(targetVisibility-display.value)*Math.min(1,dt*5);
    ocean.uniforms.surfaceCoverage.value=residentSurfaceRadius(activeCamera.position,seabed.chunks,chunkSize,seabed.group.visible);
    granite.update(activeCamera, ocean.time, false);

    const swimming = mode === 'play' && player.swimming && !boat.aboard;
    if(mode!=='menu')adjustResolution(dt,photograph);
    // Pre-warm seabed templates & shader programs smoothly while close to water before first dive!
    if (!seabed.templates && !seabed.loading && mode === 'flight' && activeCamera.position.y < ocean.seaLevel + 24 && ilhaDist > 1250) {
      seabed.prepare().catch(() => {});
    }
    const highDry = activeCamera.position.y > ocean.seaLevel + 16 && effectiveImm < 0.05;
    if (!highDry) particles.update(activeCamera, swimming, dive.exhale, canvas.height);
    const visited = habitats.update(activeCamera, ocean.time, ocean.uniforms.rain.value, ocean.uniforms.daylight.value) ?? offshore;
    if (!highDry) garden.update(activeCamera, ocean.time, swimming, canvas.height);
    if (mode === 'play' && visited && journal.discover(visited)) {
      habitatNotice = `${visited.name} · Registrado no caderno`;
      habitatUntil = ocean.time + 3;
    }
    rain.update();
    atualizarVentoNatureza(ocean.time);
    const strike=weather.strike;
    if(strike && !strike.heard && weather.stormTime>=strike.at+1.85){
      strike.heard=true;
      if(mode==='play')audio.thunder();
    }
    lens.update(swimming, effectiveImm);
    chapel.illuminate(weather.uniforms.daylight.value, activeCamera.position);
    if (mode === 'tour') autoTour.beginRender();
    const _tMir0 = performance.now();
    visualPolish.update(dt, activeCamera);
    mirror.update(renderer,activeCamera,now);
    const _mirrorMs = performance.now() - _tMir0;
    if(ocean.uniforms.immersed.value>.34)preview.queue.length=0;
    else if(mode==='menu' || (mode!=='flight' && dt>0 && dt<=.021))preview.draw(activeCamera);
    if ((mode === 'play' || mode === 'flight') && ocean.uniforms.immersed.value < 0.98) {
      const shadowPeriod = renderer.userData.light ? 5 : renderer.userData.limited ? 4 : mode === 'flight' ? 4 : 3;
      shadowFrame = (shadowFrame + 1) % shadowPeriod;
      const movedShadow = Math.hypot(activeCamera.position.x - lastShX, activeCamera.position.y - lastShY, activeCamera.position.z - lastShZ) > 0.45
        || Math.abs(weather.hour - lastShHour) > 0.012;
      if (shadowFrame === 0 && movedShadow) {
        lastShX = activeCamera.position.x; lastShY = activeCamera.position.y; lastShZ = activeCamera.position.z; lastShHour = weather.hour;
        const texel = 54 / lighting.sun.shadow.mapSize.width;
        const sx = Math.round(activeCamera.position.x / texel) * texel;
        const sz = Math.round(activeCamera.position.z / texel) * texel;
        const sy = Math.round(Math.max(ocean.seaLevel, activeCamera.position.y - 1.65) / texel) * texel;
        lighting.sun.target.position.set(sx, sy, sz);
        lighting.sun.position.copy(lighting.sun.target.position)
          .addScaledVector(weather.direction, weather.direction.y < -0.09 ? -46 : 46);
        lighting.sun.target.updateMatrixWorld();
        lighting.sun.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
      }
    } else if (lighting.sun.target.position.x !== 3 || lighting.sun.target.position.z !== 0) {
      lastShX = 1e9;
      lighting.sun.target.position.set(3, 0, 0);
      lighting.sun.position.copy(lighting.sun.target.position)
        .addScaledVector(weather.direction, weather.direction.y < -0.09 ? -46 : 46);
      lighting.sun.target.updateMatrixWorld();
      lighting.sun.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }
    // At offshore banks or inside Ilha Velha, skip rendering Bonfim!
    const islandVisible=bonfim.model.visible;
    const eye=activeCamera.position;
    const radius2=eye.x*eye.x+eye.z*eye.z;
    const remoteDive=(eye.y<ocean.seaLevel-7 && radius2>77*77) ||
      (radius2>160*160 && eye.y<ocean.seaLevel-1 && ocean.uniforms.immersed.value>.99);
    const farFromBonfim = radius2 > 760*760;
    if((activeCamera.userData.fauna || remoteDive || farFromBonfim) && !renderer.shadowMap.needsUpdate)bonfim.model.visible=false;
    if(bonfim.model.visible && !renderer.shadowMap.needsUpdate && ocean.uniforms.immersed.value>.99)
      coastView.cull(activeCamera);
    const _tRen0 = performance.now();
    renderer.render(scene, activeCamera);
    const _renderMs = performance.now() - _tRen0;
    const _frameMs = performance.now() - _perfStart;
    perfFrames++; perfAcc += Math.max(0.001, dt);
    perfStats.frameMs = +_frameMs.toFixed(1);
    perfStats.renderMs = +_renderMs.toFixed(1);
    perfStats.ilhaMs = +_ilhaMs.toFixed(1);
    perfStats.mirrorMs = +_mirrorMs.toFixed(1);
    perfStats.calls = renderer.info.render.calls;
    perfStats.triangles = renderer.info.render.triangles;
    perfStats.textures = renderer.info.memory.textures;
    perfStats.geometries = renderer.info.memory.geometries;
    perfStats.programs = renderer.info.programs?.length ?? 0;
    perfStats.mode = mode;
    perfStats.pos = [Math.round(activeCamera.position.x), Math.round(activeCamera.position.y), Math.round(activeCamera.position.z)];
    if (_frameMs > 45) {
      perfStats.spikes++;
      if (_frameMs > perfStats.maxSpikeMs) perfStats.maxSpikeMs = +_frameMs.toFixed(1);
      if (now - lastSpikeLog > 1000) {
        lastSpikeLog = now;
        console.warn(`[ANGRA SPIKE] ${_frameMs.toFixed(1)}ms | ilha:${_ilhaMs.toFixed(1)} mirror:${_mirrorMs.toFixed(1)} render:${_renderMs.toFixed(1)} calls:${perfStats.calls} tris:${perfStats.triangles} tex:${perfStats.textures} prog:${perfStats.programs} mode:${mode}`);
      }
    }
    if (perfAcc >= 0.5) {
      perfStats.fps = Math.round(perfFrames / perfAcc);
      perfFrames = 0; perfAcc = 0;
      if (perfVisible) {
        perfEl.textContent = `FPS ${perfStats.fps} | frame ${perfStats.frameMs}ms (max ${perfStats.maxSpikeMs}ms, ${perfStats.spikes} spikes)\nilha ${perfStats.ilhaMs}ms | mirror ${perfStats.mirrorMs}ms | render ${perfStats.renderMs}ms\ncalls ${perfStats.calls} | tris ${(perfStats.triangles/1000).toFixed(0)}k | tex ${perfStats.textures} | prog ${perfStats.programs}\n${mode} @ [${perfStats.pos.join(', ')}]`;
      }
    }
    finishFrame?.();
    coastView.restore();
    bonfim.model.visible=islandVisible;
    if(!backgroundWarmup){
      backgroundWarmup=yieldFrame().then(async()=>{
        // Prime a single tile, reusing it if the first dive starts at the reef.
        // Once streaming has begun only the normal streaming queue owns tiles.
        const {x,z}=habitats.reference.position;
        const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
        if(!seabed.chunks.size && !seabed.center)seabed.build(cx,cz);
        const tile=seabed.chunks.get(cx+','+cz);
        const roots=[habitats.reference,tile,habitats.model,seabed.group].filter(Boolean);
        // No loading overlay or simulation pause on crossing the waterline.
        await warmDive(renderer,scene,camera,roots,()=>false,underwater.reefMaps,preview.queue);
      })
        .catch(error=>console.warn('Preparação do mergulho em segundo plano',error));
    }
    if (mode === 'tour') autoTour.report(now,cpuStart);
    if(photograph){
      const photoPlace=visited?.name??(player.swimming?'Águas da Bonfim':'Ilha da Bonfim');
      journal.photograph(canvas,Math.max(0,ocean.seaLevel-camera.position.y),photoPlace);
    }
  });
}

start().catch(error => {
  console.error(error);
  // Only blame WebGL when WebGL is actually the problem. Asset/network
  // failures get their own message so players (and bug reports) point
  // at the real cause instead of a working graphics stack.
  const webgl2 = (() => {
    try { return !!document.createElement('canvas').getContext('webgl2'); }
    catch { return false; }
  })();
  const detail = String(error?.message || error || '');
  const assetFailure = /HTTP \d|Failed to fetch|NetworkError|load.*(texture|image|glb)|404/i.test(detail);
  const msg = !webgl2
    ? 'Não foi possível carregar a ilha: este navegador não tem WebGL 2 ativo. Ative a aceleração de hardware ou tente outro navegador.'
    : assetFailure
      ? 'Não foi possível baixar parte dos arquivos da ilha. Verifique sua conexão e recarregue a página; se persistir, tente o Modo leve.'
      : 'Não foi possível carregar a ilha. Recarregue a página; se persistir, tente o Modo leve e envie o erro do console (F12) no relato.';
  window.dispatchEvent(new CustomEvent('afp:error', { detail: msg }));
  hud.error(msg);
});
