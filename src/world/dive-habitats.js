import { photoFish } from './reef-fish.js';
import { Group, Mesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import previousReef from '../../modelos/Ambientes/recife-referencia/3-Fases no Blender/recife-fase-luz.glb';
import { reefChannel } from './reef-channel.js';
import { IslandCollision } from './collision.js';
import { islandScale, offshoreSite } from './seabed-field.js';
import { coastalShelter } from './coastal-reef.js';

export const sites = [
  { id: 'Prainha', name: 'Prainha da Bonfim', x: 7.2, z: -6.2, radius: 7.5, fish: 'Parati' },
  { id: 'Estacas', name: 'Estacas do píer', x: 12.5, z: 7.8, radius: 6.0, fish: 'Carapau' },
  { id: 'Costao', name: 'Abrigo do costão', x: 8, z: -19, radius: 8.2, fish: 'Garoupa' },
].map(s => ({ ...s, x:s.x*islandScale, z:s.z*islandScale, radius:s.radius*islandScale }));

export const referenceReef = { id: 'Recife', name: 'Recife de referência', x: 44, z: -15, radius: 16, fish: 'Sargo' };

export const islandHabitats = [
  { id: 'LagoMata', name: 'Lago da Mata', x: 1390.7, z: -155.8, radius: 28, fish: 'Parati' },
  { id: 'Mangue', name: 'Estuário do Mangue', x: 1372.8, z: -266.8, radius: 48, fish: 'Robalo' },
];

export function fishingSite(point) {
  return [...sites, referenceReef, ...islandHabitats].find(site => Math.hypot(point.x - site.x, point.z - site.z) < site.radius)
    ?? offshoreSite(point.x, point.z) ?? { name: 'Águas da Bonfim', fish: null };
}

export class DiveHabitats {
  constructor(scene, underwater, fishModels, collision) {
    this.scene = scene;
    this.underwater = underwater;
    this.fishModels = fishModels;
    this.collision = collision;
    this.groups = [];
    this.probe = new Vector3();
  }

  async load() {
    const scene=new Group();scene.name='Recifes costeiros Bonfim';
    const shelter=coastalShelter(sites.find(site=>site.id==='Costao'));
    const spotted=photoFish(this.underwater,6,'Fauna_GaroupaPintada',true);
    const grouper=new Mesh(spotted.geometry,spotted.material);
    grouper.geometry.scale(1.7,1.7,1.7);
    for (const site of sites) {
      const group=site.id==='Costao'?shelter.group:new Group();
      group.name='Habitat_'+site.id;scene.add(group);
      const fish = [];
      if (site.id !== 'Estacas') {
        for (let i = 0; i < (site.id === 'Costao' ? 2 : 5); i++) {
          const mesh = (site.id==='Costao'?grouper:this.fishModels.get(site.fish)).clone();
          mesh.visible = true;
          mesh.scale.setScalar(.60 + (i % 3) * .11);
          scene.add(mesh);
          fish.push(mesh);
        }
      }
      this.groups.push({ site, group, fish });
    }
    scene.visible = false;
    this.scene.add(scene);
    scene.updateMatrixWorld(true);
    if (shelter.rocks.children.length) {
      this.rockCollision = new IslandCollision(shelter.rocks);
      this.rockCollision.enabled = false;
      this.collision.islands.push(this.rockCollision);
    }
    this.model = scene;
    this.underwater.shadeScene(scene);
  }

  // The old geometry is only decoded on first comparison. Never register
  // its rocks with the physics world or include it in normal gameplay.
  async prepareComparison() {
    if (this.original) return;
    const {scene} = await new GLTFLoader().parseAsync(previousReef.buffer, '');
    scene.position.copy(this.reference.position);
    scene.visible = false;
    this.underwater.shadeScene(scene);
    this.scene.add(scene);
    this.original = scene;
  }

  async loadReference() {
    const scene=reefChannel(38,referenceReef.z,this.underwater.reef.reefAtlas.value);
    if(this.underwater.reefMaps){
      const {albedo,normal,arm}=this.underwater.reefMaps;
      const stone=scene.children[0].material;
      stone.map=albedo;
      stone.normalMap=normal;
      stone.normalScale.setScalar(.72);
      stone.roughnessMap=stone.aoMap=arm;
      stone.aoMapIntensity=.78;
      stone.color.setScalar(2.9);
    }
    scene.position.set(38, this.underwater.ocean.seaLevel, referenceReef.z);
    scene.visible = false;
    this.scene.add(scene);
    scene.updateMatrixWorld(true);
    this.underwater.shadeScene(scene);
    this.reference = scene;
    this.referenceCollisions = scene.children
      .filter(object => object.name.startsWith('Colisao_Recife'))
      .map(object => {
        const collider = new IslandCollision(object);
        collider.enabled = false;
        this.collision.islands.push(collider);
        return collider;
      });
  }

  update(camera, time, rainy, daylight) {
    const underwater = this.underwater.ocean.uniforms.immersed.value > .42;
    const surfaceView=(this.underwater.ocean.uniforms.surfaceVisibility?.value??0)>.015;
    const visible=underwater||surfaceView;
    const referenceDistance = Math.hypot(camera.position.x - referenceReef.x, camera.position.z - referenceReef.z);
    const nearReference = referenceDistance < 47;
    if (underwater && nearReference && !this.reference && !this.loadingReference) {
      this.loadingReference = true;
      this.loadReference().catch(error => console.warn('Não foi possível carregar o recife de referência.', error));
    }
    if (this.reference) {
      const showOriginal = !!this.original && this.underwater.reef.reefStrength.value === 0;
      this.reference.visible = visible && referenceDistance<(underwater?47:24) && !showOriginal;
      if (this.original) this.original.visible = underwater && nearReference && showOriginal;
      for (const collider of this.referenceCollisions) collider.enabled = this.reference.visible;
    }
    const nearBonfim = Math.hypot(camera.position.x - 8, camera.position.z + 5) < 49;
    if (underwater && nearBonfim && !this.model && !this.loading) {
      this.loading = true;
      this.load().catch(error => console.warn('Não foi possível carregar os recifes da Bonfim.', error));
    }
    if (this.model) this.model.visible = visible && nearBonfim;
    if (this.rockCollision) this.rockCollision.enabled = visible && nearBonfim;
    for (const { site, group, fish } of this.groups) {
      const distance = Math.hypot(camera.position.x - site.x, camera.position.z - site.z);
      group.visible = visible && distance < (underwater?23:18);
      for (const [i, mesh] of fish.entries()) {
        mesh.visible = group.visible && distance < (underwater?17:13);
        if (!mesh.visible) continue;
        const phase = time * (.58 - rainy * .19) + i * 1.43;
        const radius = site.id === 'Costao' ? .85 : 1.25 + daylight * .52;
        const x = site.x + Math.cos(phase) * radius;
        const z = site.z + Math.sin(phase) * radius * .83;
        const ocean=this.underwater.ocean;
        const floor=ocean.uniforms.coastFloor?.value?.(x,z)??-Infinity;
        if(floor>ocean.seaLevel-.78){mesh.visible=false;continue;}
        this.probe.set(x, -.65, z);
        const ground = Math.max(floor,this.collision.ground(this.probe, 0, 5) ?? -2.3);
        mesh.position.set(x, Math.min(-.39, ground + .43 + Math.sin(phase * 2) * .12), z);
        mesh.rotation.y = Math.atan2(-Math.sin(phase), Math.cos(phase) * .83);
      }
    }
    if(!underwater)return;
    if (this.reference?.visible && referenceDistance < 8) return referenceReef;
    return this.groups.find(({ site }) => Math.hypot(camera.position.x - site.x, camera.position.z - site.z) < 3.8)?.site;
  }
}
