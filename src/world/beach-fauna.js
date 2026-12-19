import {
  CircleGeometry,Color,CylinderGeometry,DoubleSide,Float32BufferAttribute,Group,InstancedMesh,
  LatheGeometry,Mesh,MeshStandardMaterial,Object3D,PlaneGeometry,SphereGeometry,Vector2
} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {bedHeight,randomAt} from './seabed-field.js';
import {marineGeometry} from './marine-models.js';
import {faunaRadius} from './fauna-registry.js';

const {sin,cos,PI,hypot}=Math;

// Fase 1 do ecossistema do Bonfim: a vida pequena da praia — maria-farinha
// (Ocypode) com toca na areia seca, tatuíra (Emerita) na zona do swash e
// conchas espalhadas na linha da maré. Tudo procedural, nenhum asset novo.
export const beachFaunaConfig={
  crabs:6,
  fleeRange:4,
  wanderRadius:2,
  burrowBand:[.22,1.15],
  swashBand:[.02,.30],
  shellBand:[.04,.55],
  tatuiraMarks:36,
  shells:42,
  emptyShells:5,
  // Dressing orgânico da Fase 4: sargaço, folhas de mangue e flocos
  // de espuma encalhados na areia molhada — esparso e sutil.
  sargassum:9,
  leaves:26,
  foamFlecks:30,
  dressingBand:[.03,.38],
  // A grade costeira modelada da Bonfim (ver beach.js): x -20..20, z -40..32.
  area:{minX:-19,maxX:19,minZ:-39,maxZ:31},
};

// Replica, em JS, a fase do swash que o shader da areia calcula
// (beach-sand.js): a tatuíra lê o MESMO sinal de tempo/mar que move a
// espuma — nenhum segundo sistema de ondas é criado aqui.
export function swashPhaseAt(x,z,time,sea){
  const along=sin(x*.18-z*.14+time*.16)*.58+sin(x*.37+z*.29-time*.09)*.28;
  const phase=time*(.18+.16*sea)+along*.105;
  return phase-Math.floor(phase);
}

// A tatuíra fica enterrada com a onda e mostra as anteninhas na areia
// molhada por 1–2 s logo que a água recua (a fase .32–.90 do shader é a
// retirada do swash). Visibilidade 0..1 a partir da mesma fase.
export function tatuiraVisibility(x,z,time,sea){
  const rate=.18+.16*sea;
  const since=(swashPhaseAt(x,z,time,sea)-.34+1)%1;
  const span=1.6*rate;
  if(since>=span)return 0;
  return sin(PI*since/span);
}

// Escolhe pontos determinísticos numa faixa de altura da praia, com
// declive suave e descida real em direção à água. `heightAt` é injetado
// para o teste conseguir plantar uma praia sintética.
export function chooseShoreSpots(heightAt,{band,count,spacing=3,seed=7331}={}){
  const {area}=beachFaunaConfig,candidates=[];
  for(let gx=area.minX;gx<=area.maxX;gx++)for(let gz=area.minZ;gz<=area.maxZ;gz++){
    const x=gx+(randomAt(gx,gz,seed)-.5)*1.3,z=gz+(randomAt(gx,gz,seed+7)-.5)*1.3;
    const y=heightAt(x,z);
    if(y<band[0]||y>band[1])continue;
    const slope=hypot(heightAt(x+.7,z)-heightAt(x-.7,z),heightAt(x,z+.7)-heightAt(x,z-.7))/1.4;
    if(slope>.5)continue;
    let low=Infinity;
    for(let k=0;k<8;k++){
      const a=k*PI/4;
      low=Math.min(low,heightAt(x+4*sin(a),z+4*cos(a)));
    }
    if(low>y-.07)continue;
    candidates.push({x,z,y,roll:randomAt(gx,gz,seed+13)});
  }
  candidates.sort((a,b)=>a.roll-b.roll);
  const spots=[];
  for(const c of candidates){
    if(spots.length>=count)break;
    if(spots.some(s=>hypot(s.x-c.x,s.z-c.z)<spacing))continue;
    spots.push(c);
  }
  return spots;
}

function tinted(geometry,hex){
  const color=new Color(hex),count=geometry.attributes.position.count;
  const rgb=new Float32Array(count*3);
  for(let i=0;i<count;i++){rgb[i*3]=color.r;rgb[i*3+1]=color.g;rgb[i*3+2]=color.b;}
  geometry.setAttribute('color',new Float32BufferAttribute(rgb,3));
  return geometry;
}
const placer=new Object3D();
function placed(geometry,x,y,z,{rx=0,ry=0,rz=0,sx=1,sy,sz}={}){
  placer.position.set(x,y,z);
  placer.rotation.set(rx,ry,rz);
  placer.scale.set(sx,sy??sx,sz??sx);
  placer.updateMatrix();
  geometry.applyMatrix4(placer.matrix);
  return geometry;
}

// Maria-farinha low-poly montada de primitivas: corpo achatado cor de
// areia, olhos em hastes, uma garra maior que a outra e pernas finas.
// Sem textura nem modelo externo; poucas centenas de triângulos.
export function ghostCrabGeometry(){
  const sand=0xdcc79c,pale=0xead9b0,dark=0x201d16;
  const parts=[
    placed(tinted(new SphereGeometry(1,8,6),sand),0,.030,0,{sx:.056,sy:.026,sz:.043}),
  ];
  for(const s of [-1,1]){
    parts.push(placed(tinted(new CylinderGeometry(.0035,.0048,.030,4),sand),s*.019,.052,.026,{rx:.5}));
    parts.push(placed(tinted(new SphereGeometry(.0085,6,5),dark),s*.019,.068,.033));
    const claw=s<0?1.55:1;
    parts.push(placed(tinted(new SphereGeometry(1,7,5),pale),s*.043,.020,.040,
      {sx:.0145*claw,sy:.011*claw,sz:.020*claw}));
    for(let i=0;i<4;i++){
      parts.push(placed(tinted(new CylinderGeometry(.0024,.0011,.088,4),sand),
        s*.062,.018,.020-i*.015,{rz:s*1.02,rx:(i-1.5)*.20}));
    }
  }
  const geometry=mergeGeometries(parts);
  for(const p of parts)p.dispose();
  return geometry;
}

export class BeachFauna{
  constructor(scene,ocean){
    // Registro de observação da Enciclopédia: o main liga onObserve
    // ao diário; a checagem roda em pulsos de ~0,5 s (obsDue).
    this.onObserve=null;
    this.obsLast=-1;
    this.obsDue=false;
    this.ocean=ocean;
    this.group=new Group();
    this.group.name='PraiaViva';
    scene.add(this.group);
    this.group.position.y=ocean.seaLevel;
    this.pose=new Object3D();
    const heightAt=(x,z)=>bedHeight(x,z);
    const sand=new MeshStandardMaterial({vertexColors:true,roughness:.95});

    // Maria-farinha: toca (anel escuro + montinho de areia) e o caranguejo.
    this.burrows=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.burrowBand,count:beachFaunaConfig.crabs,spacing:3.4,seed:7331});
    this.crabs=[];
    if(this.burrows.length){
      const discs=[],mounds=[];
      for(const b of this.burrows){
        const disc=new CircleGeometry(.088,12);
        disc.rotateX(-PI/2);
        discs.push(placed(tinted(disc,0x7d6242),b.x,b.y+.006,b.z));
        mounds.push(placed(tinted(new SphereGeometry(.075,8,5),0xd8c096),b.x+.14,b.y,b.z+.05,{sy:.42}));
      }
      const discMesh=new Mesh(mergeGeometries(discs),
        new MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1}));
      discMesh.name='Tocas_MariaFarinha';
      const moundMesh=new Mesh(mergeGeometries(mounds),sand);
      moundMesh.name='Montinhos_MariaFarinha';
      this.group.add(discMesh,moundMesh);
      const crabGeometry=ghostCrabGeometry();
      this.crabs=this.burrows.map((b,i)=>{
        const mesh=new Mesh(crabGeometry,sand);
        mesh.visible=false;
        mesh.name='MariaFarinha';
        this.group.add(mesh);
        return {burrow:b,mesh,state:'hidden',timer:3+i*4.3,seed:randomAt(i,9,733),
          x:b.x,z:b.z,yaw:randomAt(i,3,734)*PI*2,tx:b.x,tz:b.z,pause:0};
      });
    }

    // Tatuíra: marquinhas escuras na areia molhada, instanciadas.
    this.swashSpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.swashBand,count:beachFaunaConfig.tatuiraMarks,spacing:1.05,seed:7332});
    const markGeometry=new CircleGeometry(.030,8);
    markGeometry.rotateX(-PI/2);
    this.marks=new InstancedMesh(tinted(markGeometry,0x6d5638),
      new MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-2}),
      beachFaunaConfig.tatuiraMarks);
    this.marks.name='Tatuiras';
    this.marks.count=this.swashSpots.length;
    this.marks.frustumCulled=false;
    this.group.add(this.marks);

    // Conchinhas genéricas espalhadas na linha da maré (instanciadas).
    const shellSpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.shellBand,count:beachFaunaConfig.shells,spacing:1.3,seed:7333});
    const profile=[[.0005,0],[.011,.001],[.019,.008],[.020,.016],[.013,.024],[.005,.030],[.0005,.033]]
      .map(([x,y])=>new Vector2(x,y));
    this.shells=new InstancedMesh(new LatheGeometry(profile,9),
      new MeshStandardMaterial({roughness:.8}),beachFaunaConfig.shells);
    this.shells.name='Conchinhas';
    this.shells.count=shellSpots.length;
    const palette=[0xf3e3c2,0xd9a066,0xb98a5e,0xe8c8b0,0x9c6b4f].map(h=>new Color(h));
    shellSpots.forEach((s,i)=>{
      this.pose.position.set(s.x,s.y+.003,s.z);
      this.pose.rotation.set((randomAt(i,1,737)-.5)*.9,randomAt(i,2,737)*PI*2,(randomAt(i,3,737)-.5)*.9);
      this.pose.scale.setScalar(.7+randomAt(i,4,737)*.9);
      this.pose.updateMatrix();
      this.shells.setMatrixAt(i,this.pose.matrix);
      this.shells.setColorAt(i,palette[i%palette.length]);
    });
    this.group.add(this.shells);

    // Conchas vazias de preguari encalhadas: o mesmo modelo do encontro
    // submarino (marine-models), sem o animal.
    const shellGeometry=marineGeometry('preguari',1);
    const shellMaterial=new MeshStandardMaterial({vertexColors:true,roughness:.55});
    const emptySpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.shellBand,count:beachFaunaConfig.emptyShells,spacing:4,seed:7334});
    this.emptyShells=emptySpots.map(s=>{
      const mesh=new Mesh(shellGeometry,shellMaterial);
      mesh.name='PreguiariVazio';
      mesh.position.set(s.x,s.y+.014,s.z);
      mesh.rotation.set(-.35,randomAt(s.x,s.z,735)*PI*2,.9);
      mesh.scale.setScalar(.9);
      this.group.add(mesh);
      return mesh;
    });

    // Dressing orgânico (Fase 4): tufos de sargaço — três planos
    // cruzados e amarrotados em tons de marrom —, folhas de mangue
    // verde-escuras e flocos de espuma, tudo instanciado e plantado
    // pela mesma grade costeira das conchas, com sementes fixas.
    const tangle=[];
    for(let k=0;k<3;k++){
      const plane=new PlaneGeometry(.30,.17);
      plane.rotateX(-PI/2+(k-1)*.5);
      plane.rotateY(k*1.05);
      tangle.push(tinted(plane,k%2?0x77572a:0x8f6d33));
    }
    const sargassumSpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.dressingBand,count:beachFaunaConfig.sargassum,spacing:2.6,seed:7335});
    this.sargassum=new InstancedMesh(mergeGeometries(tangle),
      new MeshStandardMaterial({vertexColors:true,roughness:1,side:DoubleSide}),
      beachFaunaConfig.sargassum);
    for(const p of tangle)p.dispose();
    this.sargassum.name='Sargaco';
    this.sargassum.count=sargassumSpots.length;
    sargassumSpots.forEach((s,i)=>{
      this.pose.position.set(s.x,s.y+.012,s.z);
      this.pose.rotation.set(0,randomAt(i,1,741)*PI*2,0);
      this.pose.scale.setScalar(.8+randomAt(i,2,741)*.7);
      this.pose.updateMatrix();
      this.sargassum.setMatrixAt(i,this.pose.matrix);
    });
    this.group.add(this.sargassum);

    const leafGeometry=new PlaneGeometry(.10,.055);
    leafGeometry.rotateX(-PI/2);
    const leafSpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.dressingBand,count:beachFaunaConfig.leaves,spacing:.8,seed:7336});
    this.leaves=new InstancedMesh(leafGeometry,
      new MeshStandardMaterial({roughness:.9,side:DoubleSide}),beachFaunaConfig.leaves);
    this.leaves.name='FolhasMangue';
    this.leaves.count=leafSpots.length;
    const greens=[0x2e4d26,0x3c6130,0x243d1f,0x54682c].map(h=>new Color(h));
    leafSpots.forEach((s,i)=>{
      this.pose.position.set(s.x,s.y+.006,s.z);
      this.pose.rotation.set((randomAt(i,1,742)-.5)*.35,randomAt(i,2,742)*PI*2,(randomAt(i,3,742)-.5)*.35);
      this.pose.scale.setScalar(.8+randomAt(i,4,742)*.6);
      this.pose.updateMatrix();
      this.leaves.setMatrixAt(i,this.pose.matrix);
      this.leaves.setColorAt(i,greens[i%greens.length]);
    });
    this.group.add(this.leaves);

    const fleckGeometry=new CircleGeometry(.032,7);
    fleckGeometry.rotateX(-PI/2);
    const fleckSpots=chooseShoreSpots(heightAt,
      {band:beachFaunaConfig.swashBand,count:beachFaunaConfig.foamFlecks,spacing:.7,seed:7337});
    this.flecks=new InstancedMesh(tinted(fleckGeometry,0xf6f1e2),
      new MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-1}),
      beachFaunaConfig.foamFlecks);
    this.flecks.name='FlocosEspuma';
    this.flecks.count=fleckSpots.length;
    fleckSpots.forEach((s,i)=>{
      this.pose.position.set(s.x,s.y+.005,s.z);
      this.pose.rotation.set(0,randomAt(i,1,743)*PI,0);
      this.pose.scale.set(.6+randomAt(i,2,743)*1.3,1,.5+randomAt(i,3,743)*.9);
      this.pose.updateMatrix();
      this.flecks.setMatrixAt(i,this.pose.matrix);
    });
    this.group.add(this.flecks);
  }
  pickTarget(crab){
    const b=crab.burrow;
    const a=randomAt(crab.x*10,crab.z*10,734)*PI*2;
    const r=randomAt(crab.z*10,crab.x*10,735)*beachFaunaConfig.wanderRadius;
    crab.tx=b.x+sin(a)*r;
    crab.tz=b.z+cos(a)*r;
    crab.pause=1+randomAt(crab.tx,crab.tz,736)*2.5;
  }
  updateCrab(crab,eye,dt,time){
    const b=crab.burrow,cfg=beachFaunaConfig;
    const dPlayer=hypot(eye.x-crab.x,eye.z-crab.z);
    if(crab.state!=='hidden'&&this.obsDue&&dPlayer<=faunaRadius('maria-farinha'))
      this.onObserve?.('maria-farinha');
    if(crab.state==='hidden'){
      crab.mesh.visible=false;
      crab.timer-=dt;
      if(crab.timer<=0&&dPlayer>cfg.fleeRange+1.5){
        crab.state='out';
        crab.x=b.x; crab.z=b.z; crab.pause=0;
        this.pickTarget(crab);
      }
      return;
    }
    if(crab.state==='out'&&dPlayer<cfg.fleeRange)crab.state='flee';
    let tx=crab.tx,tz=crab.tz,speed=.13;
    if(crab.state==='flee'){tx=b.x; tz=b.z; speed=1.7;}
    const dx=tx-crab.x,dz=tz-crab.z,dist=hypot(dx,dz);
    if(dist<.03){
      if(crab.state==='flee'){
        crab.state='hidden';
        crab.seed=randomAt(crab.seed*91+1,Math.floor(time),733);
        crab.timer=5+crab.seed*9;
        crab.mesh.visible=false;
        return;
      }
      crab.pause-=dt;
      if(crab.pause<=0)this.pickTarget(crab);
    }else{
      const step=Math.min(dist,speed*dt);
      crab.x+=dx/dist*step;
      crab.z+=dz/dist*step;
      const moveYaw=Math.atan2(dx,dz);
      // A maria-farinha corre DE LADO: na fuga o corpo vai perpendicular
      // à direção do deslocamento, como o animal de verdade.
      crab.yaw=crab.state==='flee'?moveYaw+PI/2:moveYaw;
    }
    const lift=crab.state==='flee'?Math.abs(sin(time*26+crab.seed*9))*.010:0;
    crab.mesh.visible=true;
    crab.mesh.position.set(crab.x,bedHeight(crab.x,crab.z)+lift,crab.z);
    crab.mesh.rotation.y=crab.yaw;
  }
  update(camera,time){
    const ocean=this.ocean;
    this.group.position.y=ocean.seaLevel;
    const eye=camera.position;
    // Culling grosseiro: nada desta fauna existe longe da praia da Bonfim.
    const far=hypot(eye.x,eye.z)>80||Math.abs(eye.y-ocean.seaLevel)>45;
    this.group.visible=!far;
    if(far)return;
    const dt=Math.min(.06,Math.max(0,time-(this.prevTime??time)));
    this.prevTime=time;
    this.obsDue=time-this.obsLast>=.5;
    if(this.obsDue)this.obsLast=time;
    const sea=ocean.uniforms.seaState?.value??.4;
    for(let i=0;i<this.swashSpots.length;i++){
      const s=this.swashSpots[i];
      const vis=tatuiraVisibility(s.x,s.z,time,sea);
      this.pose.position.set(s.x,s.y+.008,s.z);
      this.pose.rotation.set(0,0,0);
      this.pose.scale.setScalar(Math.max(.001,vis));
      this.pose.updateMatrix();
      this.marks.setMatrixAt(i,this.pose.matrix);
      // Tatuíra só conta como observada com as anteninhas de fora
      // e o jogador perto da marquinha dela.
      if(this.obsDue&&vis>.5&&hypot(eye.x-s.x,eye.z-s.z)<=faunaRadius('tatuira'))
        this.onObserve?.('tatuira');
    }
    if(this.marks.count)this.marks.instanceMatrix.needsUpdate=true;
    for(const crab of this.crabs)this.updateCrab(crab,eye,dt,time);
  }
}
