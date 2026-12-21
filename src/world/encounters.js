import {ConeGeometry,DoubleSide,Group,InstancedBufferAttribute,InstancedMesh,Mesh,MeshBasicMaterial,MeshStandardMaterial,Object3D,PlaneGeometry,ShaderMaterial,Sphere} from 'three';
import {bedHeight,chunkSize,oceanHabitat,randomAt} from './seabed-field.js';
import {marineGeometry} from './marine-models.js';
import {faunaRadius} from './fauna-registry.js';
import {DolphinSurface,surfacing} from './dolphin-surface.js';

const {sin,cos,PI,hypot}=Math;
const limits={dolphin:5,shark:2,whaleShark:1,shoal:224,star:16,urchin:20,siri:8,crab:8,goia:8,anemone:15,puffer:6,preguari:12,linguado:8,ermitao:6,papagaio:6};
export const encounterLimits=limits;
// Siri-azul (Callinectes): faixas de distância (m), tempos (s) e a
// profundidade do enterro (fração do tamanho) da exibição de ameaça.
export const siriBehavior={threatRange:1.5,buryRange:.8,threatTime:1.4,buryDepth:.07,buriedMin:4,buriedVar:4};
// Linguado: distância que dispara a fuga (m) e o salto ondulante (m, s).
export const linguadoBehavior={fleeRange:2.5,fleeDistance:3.4,fleeTime:1.6};
// Ermitão: distância que o fecha na concha e a que o deixa sair (m, s).
export const ermitaoBehavior={shutRange:1,recoverRange:1.8,maxShut:6};
// Baiacu: distâncias que disparam a inflação e a murcha (m), tempos
// da inflação/murcha e da calma exigida longe (s) e a escala cheia.
export const pufferBehavior={inflateRange:1.2,deflateRange:2.5,inflateTime:.4,deflateTime:.7,calmTime:2,maxScale:1.8};
// Peixe-papagaio: ciclo da bicada de raspagem (período, duração e
// mergulho do focinho), altura de vigia sobre a rocha e o passeio
// lento entre rochas vizinhas (intervalo, raio e velocidade).
export const papagaioBehavior={peckPeriod:2.6,peckTime:.55,peckDip:.5,hoverHeight:.17,wanderEvery:16,wanderRadius:2.4,wanderSpeed:.3};
// Evento cardume-baita: a primeira formação chega após firstDelay
// (s); as seguintes se espaçam entre minInterval e maxInterval (s) e
// duram duration (s). A bola tem fish peixes (dentro do lote 'shoal'
// já existente), radius (m) e centro a depth (m) sob a superfície,
// com birds gaivotas procedurais circulando e mergulhando.
export const baitBallConfig={firstDelay:150,minInterval:240,maxInterval:420,duration:38,fish:110,radius:1.7,depth:2.3,birds:3};
// Posição do peixe i da bola no instante t: espiral áurea sobre a
// esfera, girando em bloco — função pura para o teste conferir o raio.
export function baitBallOffset(i,time,cfg=baitBallConfig){
  const a=time*.9+i*2.39996;
  const yy=1-2*((i+.5)/cfg.fish);
  const rr=Math.sqrt(Math.max(0,1-yy*yy))*cfg.radius*(.82+.18*sin(time*.7+i));
  return {x:rr*cos(a),y:yy*cfg.radius*.78+.12*sin(time*1.3+i*1.7),z:rr*sin(a),yaw:a+PI/2};
}
const school=Array.from({length:limits.shoal},(_,i)=>{
  const r=2.48*Math.sqrt((i+.5)/limits.shoal);
  return {offset:(randomAt(i,7,111)-.5)*12,size:.23+.18*randomAt(i,7,109),
    side:r*cos(i*2.39996),height:.62*r*sin(i*2.39996)};
});
const roughness={dolphin:.28,shark:.39,whaleShark:.43,anemone:.31,star:.66,urchin:.53,puffer:.34,preguari:.52,linguado:.6,ermitao:.55,papagaio:.5};

// Projected diameter as a fraction of viewport height, with hysteresis.
export function marineLevel(previous,span){
  if(span>(previous===2?.24:.31))return 2;
  return span>(previous===0?.095:.068)?1:0;
}
const routes=[
  ['shoal',1.64,174,5.8],['dolphin',2.34,259,3.4],
  ['shark',1.24,219,8.7],['whaleShark',.94,1250,6.3]
];

// Each migration lane continues across the streaming grid. Wrap outside view.
export function passage(name,x,z,time){
  const [,speed,spacing,depth]=routes.find(r=>r[0]===name);
  const lane=Math.round((z-272)/64);
  const heading=randomAt(lane,7,671)>.5?1:-1;
  const travel=heading*time*speed+spacing*randomAt(lane,11,672);
  const u=travel+Math.round((x-travel)/spacing)*spacing;
  return {x:u,z:272+lane*64+9*sin(u*.036+lane),depth,heading};
}

export const encounterViews=[
  ['dolphin','Golfinhos e migração',3.4,5.3],
  ['shark','Tubarões em mar aberto',8.7,5.8],
  ['whaleShark','Tubarão-baleia',6.3,8.2]
].map(([name,title,depth,range])=>({
  id:'visit-'+name,name:'Mergulho · '+title,kind:'Bioma',hour:11.4,climate:'Brisa',sea:-1,water:.76,ms:24000,
  pose(cam,t,level){
    const a=t*.26,angle=(t-6)*(name==='dolphin'?2.04:1.22)/22;
    const x=22*sin(angle),z=274+22*(cos(angle)-1);
    cam.userData.encounter={name,x,z,angle,t};
    const along=range*.68*sin(a*.73),side=range+.8*cos(a);
    cam.position.set(x+along*cos(angle)+side*sin(angle),level-depth-.56+.54*sin(a),
      z+side*cos(angle)-along*sin(angle));
    cam.lookAt(x,level-depth+.08,z);
  }
}));

export const surfaceViews=[false,true].map(dive=>({
  id:dive?'salto-submerso':'salto-superficie',kind:'Bioma',
  name:dive?'Mergulho · Saltos por baixo':'Superfície · Golfinhos a bordo',
  hour:10.8,climate:'Brisa',sea:-1,water:.76,ms:24000,
  pose(cam,t,level){
    const x=2.34*(t-12),z=272;
    cam.userData.encounter={name:'dolphin',x,z,angle:0,t};
    cam.position.set(x-2,level+(dive?-2.1:1.85)+.075*sin(t*2),z+6.8);
    cam.lookAt(x-1.6,level-.12,z);
  }
}));

// The camera follows existing wild residents, without spawning a second set.
export const tidePoolView={
  id:'vida-fundo',name:'Mergulho · Pequenos habitantes do fundo',kind:'Bioma',
  hour:10.7,climate:'Brisa',sea:-1,water:.8,ms:26000,
  pose(cam,t,level){
    const u=.5-.5*cos(t*PI/13);
    const x=-268.29+4.25*u,z=76.82-.36*u;
    const y=bedHeight(x,z)+level;
    cam.position.set(x+.12*sin(t*.42),y+.76+.78*sin(t*PI/13)**2,z-.49);
    cam.lookAt(x,y+.08,z);
  }
};

export class Encounters{
  constructor(group,underwater,relief,surfaceGroup=group){
    // Registro de observação da Enciclopédia: o main liga onObserve
    // ao diário; a checagem roda em pulsos de ~0,5 s (obsDue) e só
    // para destravar o verbete de quem o jogador viu de perto.
    this.onObserve=null;
    this.obsLast=-1;
    this.obsDue=false;
    this.surface=new DolphinSurface(surfaceGroup,underwater.ocean);
    this.relief=relief;
    this.pose=new Object3D();
    const shade=new ShaderMaterial({
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
      vertexShader:`varying vec2 delta;
        void main(){
          delta=position.xz*2.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 delta;
        void main(){
          gl_FragColor=vec4(.008,.018,.023,.56*(1.-smoothstep(.0,.94,dot(delta,delta))));
        }`
    });
    this.shadows=new InstancedMesh(new PlaneGeometry(1,1).rotateX(-PI/2),shade,80);
    this.shadows.frustumCulled=false;
    group.add(this.shadows);
    // Sand puffs for the preguari's hop: a tiny pool of fading discs.
    this.puffs=[];
    const puffGeometry=new PlaneGeometry(1,1).rotateX(-PI/2);
    for(let i=0;i<6;i++){
      const mesh=new Mesh(puffGeometry,new MeshBasicMaterial({
        color:0xd9c69c,transparent:true,opacity:0,depthWrite:false}));
      mesh.visible=false;
      mesh.renderOrder=3;
      group.add(mesh);
      this.puffs.push({mesh,t:1});
    }
    this.batches={};
    for(const [name,n] of Object.entries(limits)){
      const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:roughness[name]??.46});
      material.name='Marine_'+name;
      material.userData.marine=name;
      underwater.shade(material);
      const levels=(name==='shoal'?[0,1]:[0,1,2]).map(level=>{
        const geometry=marineGeometry(name,level);
        geometry.setAttribute('marinePhase',new InstancedBufferAttribute(new Float32Array(n),1));
        const mesh=new InstancedMesh(geometry,material,n);
        mesh.name=name;
        mesh.count=0;
        mesh.boundingSphere=new Sphere();
        (name==='dolphin'?surfaceGroup:group).add(mesh);
        return mesh;
      });
      const radius=Math.max(...levels.map(({geometry:g})=>g.boundingSphere.radius+g.boundingSphere.center.length()));
      this.batches[name]={name,levels,radius,count:0,previous:new Uint8Array(n).fill(1)};
    }
    this.species=Object.values(this.batches);
    this.meshes=this.species.flatMap(b=>b.levels);
    // Cardume-baita: o jogo não tem modelo de ave — as gaivotas do
    // evento são procedurais simples (corpo cônico + duas asas que
    // batem em volta do pivô), escondidas fora do evento.
    this.bait={next:null,active:false,until:0,x:0,z:0};
    this.birds=[];
    const birdMaterial=new MeshBasicMaterial({color:0xf2f4f0,side:DoubleSide});
    for(let k=0;k<baitBallConfig.birds;k++){
      const bird=new Group();
      const body=new Mesh(new ConeGeometry(.06,.52,6).rotateX(PI/2),birdMaterial);
      bird.add(body);
      const wings={};
      for(const s of [-1,1]){
        const wingGeometry=new PlaneGeometry(.62,.16);
        wingGeometry.translate(s*.31,0,0);
        wingGeometry.rotateX(-PI/2);
        const wing=new Mesh(wingGeometry,birdMaterial);
        bird.add(wing);
        wings[s<0?'L':'R']=wing;
      }
      bird.visible=false;
      surfaceGroup.add(bird);
      this.birds.push({group:bird,wingL:wings.L,wingR:wings.R,phase:k*2.1});
    }
  }
  put(name,x,y,z,size,yaw,pitch=0,roll=0,identity=null){
    const batch=this.batches[name];
    if(batch.count>=limits[name]||size<=0)return;
    const p=this.pose;
    p.position.set(x,y+this.level,z);
    const span=size*batch.radius*this.focal/Math.max(.01,p.position.distanceTo(this.eye));
    const site=typeof identity==='object' && identity;
    const index=site||identity===null?batch.count:identity;
    const previous=site?site.detail??1:batch.previous[index];
    const level=Math.min(batch.levels.length-1,marineLevel(previous,span));
    if(site)site.detail=level;
    else batch.previous[index]=level;
    const mesh=batch.levels[level];
    batch.count++;
    mesh.geometry.attributes.marinePhase.setX(mesh.count,site?site.phase:index*2.4);
    p.scale.setScalar(size);
    p.rotation.set(pitch,yaw,roll,'YXZ');
    p.updateMatrix();
    mesh.setMatrixAt(mesh.count++,p.matrix);
    // Include tail deformation and the full limb span in the batch bounds.
    mesh.boundingSphere.expandByPoint(p.position);
    const data=mesh.userData;
    data.margin=Math.max(data.margin,size*(batch.radius+.15));
  }
  spawnPuff(x,y,z){
    const puff=this.puffs.find(p=>p.t>=1);
    if(!puff)return;
    puff.t=0;
    puff.mesh.position.set(x,y+this.level+.02,z);
    puff.mesh.visible=true;
  }
  swim(name,route,time,eye){
    const {x,z,depth,heading,angle=0}=route;
    if(hypot(x-eye.x,z-eye.z,depth+eye.y-this.level)>36)return;
    const small=name==='shoal',dolphin=name==='dolphin',rare=name==='whaleShark';
    const ca=cos(angle),sa=sin(angle);
    for(let i=0;i<limits[name];i++){
      const seed=i*2.39996,a=time*.73+seed;
      const offset=small?school[i].offset:dolphin?-Math.ceil(i/2)*2.74:-i*4.6;
      const along=heading*(offset+.43*sin(a));
      const side=small?school[i].side+.55*sin(offset*.56+time*.62):
        (i%2?1:-1)*Math.ceil(i/2)*1.54+.66*cos(a*.48);
      let u=x+along*ca+side*sa;
      let v=z+side*ca-along*sa;
      let y=-depth+(small?school[i].height+.29*cos(a):dolphin?.96*sin(a)+i*.16:.5*sin(a*.51));
      const pose=dolphin?surfacing(time,i,y,0):null;
      let water=this.level;
      if(pose){
        const boost=pose.jump?1.36*pose.t*pose.blend:0;
        u+=heading*boost*ca;
        v-=heading*boost*sa;
        water=this.surface.ocean.surface?.(u,v)??this.level;
        y=pose.y+(water-this.level)*pose.blend;
      }
      const distance=hypot(u-eye.x,v-eye.z,y+this.level-eye.y);
      if(distance>27)continue;
      if(this.obsDue&&distance<=faunaRadius(name))this.onObserve?.(name);
      const size=small?school[i].size:rare?6.2:dolphin?2.37-.14*i:2.8-.39*i;
      const safe=small?2.65:rare?4:2.4;
      const evade=Math.max(0,1-distance/safe);
      v+=(v>=eye.z?1:-1)*safe*evade*evade;
      y-=evade*.38;
      const bottom=this.relief.groundAt(u,v);
      if(y-bottom<1+size*.22)continue;
      const fade=Math.min(1,(27-distance)/6,(y-bottom-1-size*.22)/2);
      let pitch=small?.085*sin(a):dolphin?-.29*cos(a):-(rare?.19:.15)*cos(a*.51);
      if(pose){
        pitch+=(pose.pitch-pitch)*pose.blend;
        if(fade>.25)this.surface.trace(i,u,y+this.level,v,water,heading*ca,-heading*sa,pose);
      }
      const turn=.14*sin(a*.48)+evade*.45;
      this.put(name,u,y,v,size*fade,heading*PI/2+angle+turn,pitch,small?.08*sin(a):-.55*turn+.035*sin(a),i);
    }
  }
  // Seed once per loaded tile. Use the collision silhouettes to leave crevices open.
  residents(group){
    let placedSiri=false;
    const sites=[],rocks=group.userData.rocks??[];
    const ground=(x,z)=>this.relief.groundAt(x,z);
    const {x,z}=group.position;
    for(let i=0;i<72;i++){
      const r=k=>randomAt(x,z,6780+i*7+k);
      let u=x+1+30*r(0),v=z+1+30*r(1);
      const rock=rocks.length && i%2===0?rocks[Math.floor(r(2)*rocks.length)]:null;
      if(rock){
        const a=2*PI*r(3);
        u=rock.x+(rock.reach+.19)*sin(a);
        v=rock.z+(rock.reach+.19)*cos(a);
      }
      if(u<x||u>=x+chunkSize||v<z||v>=z+chunkSize)continue;
      const y=ground(u,v);
      if(y>-.92||y< -29)continue;
      const dx=(ground(u+.16,v)-ground(u-.16,v))/.32;
      const dz=(ground(u,v+.16)-ground(u,v-.16))/.32;
      const slope=hypot(dx,dz);
      if(slope>.69)continue;
      const eco=rock?null:oceanHabitat(u,v,-y,slope);
      const hard=rock || (eco && eco.weights.granite+eco.weights.reef>r(4));
      const soft=['star','siri','star','puffer'];
      // Preguiari (Strombus pugilis) pasta em areia entre 1 e 6,5 m.
      if(y<=-1&&y>=-6.5)soft.push('preguari','preguari','star');
      // Linguado descansa camuflado no fundo mole, de 1 a 8 m.
      if(y<=-1&&y>=-8)soft.push('linguado','linguado');
      // Ermitão ocupa conchas vazias no fundo mole raso, perto do preguiari.
      if(y<=-1.2&&y>=-6)soft.push('ermitao');
      // Peixe-papagaio raspa alga de rocha e coral: entra nas opções duras.
      const options=hard?['urchin','goia','anemone','crab','urchin','puffer','anemone','papagaio','papagaio']:soft;
      let name=rock && i%6===0?'goia':options[Math.floor(r(5)*options.length)];
      if(!hard && r(6)>.5)continue;
      if(rocks.some(o=>hypot(o.x-u,o.z-v)<o.reach+.08))continue;
      if(sites.some(s=>hypot(s.x-u,s.z-v)<.54))continue;
      // Reserve suitable sand for the blue crab even when new species
      // dilute its odds in the shared soft-bottom list.
      if(!placedSiri && !rock && y>=-8 && !hard)name='siri';
      placedSiri ||= name==='siri';
      sites.push({name,x:u,y,z:v,dx,dz,phase:r(1)*6.28,size:.73+.57*r(4)});
    }
    return sites;
  }
  update(camera,time,level,immersed=true){
    this.level=level;
    const dt=Math.min(.06,Math.max(0,time-(this.prevTime??time)));
    this.prevTime=time;
    this.obsDue=time-this.obsLast>=.5;
    if(this.obsDue)this.obsLast=time;
    const eye=camera.position,preview=camera.userData?.encounter;
    this.surface.begin(preview?.t??time,immersed,preview?.name);
    this.eye=eye;
    this.focal=camera.projectionMatrix?.elements[5]??1;
    this.shadows.count=0;
    for(const species of this.species)species.count=0;
    for(const batch of this.meshes){
      batch.count=0;
      batch.boundingSphere.makeEmpty();
      batch.userData.margin=0;
    }
    if(preview){
      const {name,x,z,angle,t}=preview;
      for(const [kind,,,depth] of routes)if(kind===name || (immersed&&kind==='shoal')){
        const offset=kind==='shoal'?4:0;
        this.swim(kind,{x:x-offset*sin(angle),z:z-offset*cos(angle),depth,angle,heading:1},t,eye);
      }
    }else if(hypot(eye.x,eye.z)>135 && eye.y-level> -34 && this.relief.groundAt(eye.x,eye.z)< -14){
      for(const [name] of routes)if(immersed||name==='dolphin')this.swim(name,passage(name,eye.x,eye.z,time),time,eye);
    }
    if(immersed && !preview && eye.y-level> -34)for(const group of this.relief.chunks.values()){
      const dx=eye.x-group.position.x,dz=eye.z-group.position.z;
      if(dx< -10||dz< -10||dx>chunkSize+10||dz>chunkSize+10)continue;
      const sites=group.userData.residents??=this.residents(group);
      for(const s of sites){
        const puffer=s.name==='puffer',range=puffer?10:7;
        const d2=(s.x-eye.x)**2+(s.y+level-eye.y)**2+(s.z-eye.z)**2;
        if(d2>=range*range)continue;
        const d=Math.sqrt(d2);
        if(this.obsDue&&d<=faunaRadius(s.name))this.onObserve?.(s.name);
        const a=s.phase+time*.65;
        const mobile=puffer||s.name==='goia'||s.name==='crab'||s.name==='siri';
        const step=mobile?(puffer?.64:.13)*sin(a)*Math.min(1,d/1.4):0;
        const u=s.x+step*cos(s.phase),v=s.z-step*sin(s.phase);
        const y=mobile?this.relief.groundAt(u,v):s.y;
        const size=s.size*Math.min(1,(range-d)/2);
        let px=u,pz=v,py=y,sink=.004,yaw=s.phase,tilt=0,sway=0;
        if(s.name==='siri'){
          // Siri-azul: o passo genérico vira nado lateral em arranques.
          // Perto do jogador ele para, encara e ergue as garras em
          // exibição de ameaça; se insistirem, cava e se enterra
          // deixando só olhos e garras de fora, até a barra limpar.
          const cfg=siriBehavior;
          const st=s.siri??={mode:'roam',t:0,calm:0,rest:6};
          s.siri=st; st.t+=dt;
          const burst=.35+.65*Math.pow(.5+.5*sin(time*.45+s.phase*2),2);
          const off=.16*sin(a)*burst;
          px=s.x+off*cos(s.phase); pz=s.z-off*sin(s.phase);
          py=this.relief.groundAt(px,pz);
          if(st.mode==='roam'){
            if(d<cfg.threatRange&&time>st.calm){st.mode='threat'; st.t=0;}
          }else if(st.mode==='threat'){
            px=s.x; pz=s.z; py=s.y+.015;
            yaw=Math.atan2(eye.x-px,eye.z-pz);
            tilt=-.48*Math.min(1,st.t*3);
            if(d<cfg.buryRange||st.t>cfg.threatTime){
              st.mode='bury'; st.t=0; this.spawnPuff(s.x,s.y,s.z);
            }else if(d>cfg.threatRange+.7){st.mode='roam'; st.calm=time+1;}
          }else if(st.mode==='bury'||st.mode==='buried'){
            px=s.x; pz=s.z; py=s.y;
            const p=st.mode==='bury'?Math.min(1,st.t/.9):1;
            sink=.004+p*cfg.buryDepth*size;
            if(st.mode==='bury'&&p>=1){
              st.mode='buried'; st.t=0;
              st.rest=cfg.buriedMin+(s.phase*13)%cfg.buriedVar;
            }
            if(st.mode==='buried'&&st.t>=st.rest){st.mode='emerge'; st.t=0;}
          }else{
            px=s.x; pz=s.z; py=s.y;
            sink=.004+(1-Math.min(1,st.t/.8))*cfg.buryDepth*size;
            if(st.t>=.8){st.mode='roam'; st.calm=time+2.5;}
          }
        }
        if(s.name==='ermitao'){
          // Ermitão: passeia devagar com a concha emprestada e se
          // fecha dentro dela quando o jogador encosta; reabre com
          // a barra limpa (ou por teimosia, no teto de tempo).
          const cfg=ermitaoBehavior;
          const st=s.hermit??={mode:'wander',t:0};
          s.hermit=st; st.t+=dt;
          if(st.mode==='wander'){
            const off=.11*sin(s.phase+time*.3);
            px=s.x+off*cos(s.phase); pz=s.z-off*sin(s.phase);
            py=this.relief.groundAt(px,pz);
            if(d<cfg.shutRange){st.mode='shut'; st.t=0;}
          }else{
            px=s.x; pz=s.z; py=s.y;
            sink=.004+Math.min(1,st.t/.3)*.02*size;
            if((st.t>3&&d>cfg.recoverRange)||st.t>cfg.maxShut){st.mode='wander'; st.t=0;}
          }
        }
        if(s.name==='linguado'){
          // Linguado: some na areia até o jogador quase pisar nele;
          // aí foge ondulando alguns metros e volta a se assentar.
          const cfg=linguadoBehavior;
          const st=s.flat??={mode:'rest',t:0,calm:0,fx:1,fz:0};
          s.flat=st; st.t+=dt;
          sink=.012;
          if(st.mode==='rest'){
            px=s.x; pz=s.z; py=s.y;
            if(d<cfg.fleeRange&&time>st.calm){
              const m=hypot(s.x-eye.x,s.z-eye.z)||1;
              st.fx=(s.x-eye.x)/m; st.fz=(s.z-eye.z)/m;
              st.mode='flee'; st.t=0; this.spawnPuff(s.x,s.y,s.z);
            }
          }else if(st.mode==='flee'){
            const p=Math.min(1,st.t/cfg.fleeTime),e=1-(1-p)*(1-p);
            const wig=sin(p*PI*5)*.14*(1-p);
            px=s.x+st.fx*cfg.fleeDistance*e-st.fz*wig;
            pz=s.z+st.fz*cfg.fleeDistance*e+st.fx*wig;
            py=this.relief.groundAt(px,pz)+sin(p*PI)*.16+sin(p*PI*6)*.03;
            yaw=Math.atan2(st.fx,st.fz);
            sway=sin(p*PI*6)*.3;
            sink=.002;
            if(p>=1){
              s.x=px; s.z=pz; s.y=this.relief.groundAt(px,pz);
              st.mode='settle'; st.t=0; this.spawnPuff(px,s.y,pz);
            }
          }else{
            px=s.x; pz=s.z; py=s.y;
            sink=.002+Math.min(1,st.t/.8)*.01;
            if(st.t>=.8){st.mode='rest'; st.calm=time+3;}
          }
        }
        if(s.name==='papagaio'){
          // Peixe-papagaio: paira junto à rocha e "raspa" — bicadas
          // curtas com o focinho na superfície, com pausas, para
          // comer a alga; de tempos em tempos desliza devagar até
          // uma rocha vizinha e recomeça.
          const cfg=papagaioBehavior;
          const st=s.parrot??={mode:'hover',t:0,next:time+6+s.phase*3,hx:s.x,hz:s.z,tx:s.x,tz:s.z};
          s.parrot=st; st.t+=dt;
          if(st.mode==='hover'){
            px=s.x; pz=s.z; py=this.relief.groundAt(px,pz)+cfg.hoverHeight;
            yaw=s.phase;
            const cyc=(time+s.phase*1.7)%cfg.peckPeriod;
            if(cyc<cfg.peckTime){
              const p=sin(PI*cyc/cfg.peckTime);
              tilt=p*cfg.peckDip; py-=p*.05;
            }
            if(time>=st.next){
              const a=s.phase+time*.37;
              st.tx=st.hx+cos(a)*cfg.wanderRadius*(.5+.5*sin(s.phase*7));
              st.tz=st.hz+sin(a)*cfg.wanderRadius*(.5+.5*cos(s.phase*5));
              st.mode='wander'; st.t=0;
            }
          }else{
            const dx=st.tx-s.x,dz=st.tz-s.z,dist=hypot(dx,dz);
            if(dist<.05){
              s.x=st.tx; s.z=st.tz;
              st.mode='hover'; st.t=0;
              st.next=time+cfg.wanderEvery*(.7+.6*sin(s.phase*3));
            }else{
              const step=Math.min(dist,cfg.wanderSpeed*dt);
              s.x+=dx/dist*step; s.z+=dz/dist*step;
              yaw=Math.atan2(dx,dz);
            }
            px=s.x; pz=s.z;
            py=this.relief.groundAt(px,pz)+cfg.hoverHeight+.02*sin(time*2.1+s.phase);
          }
        }
        if(s.name==='preguari'){
          // Quase sempre parado, meio enterrado. De tempos em tempos anda
          // AOS PULOS (o opérculo em foice empurra a concha), com poeira de
          // areia na saída e na chegada; jogador colado = pulo de fuga.
          sink=.014;
          const hop=s.hop??={t:-1,next:time+3+s.phase*2.7,dx:1,dz:0,dist:.07};
          s.hop=hop;
          if(hop.t<0&&(d<1.1||time>=hop.next)){
            let dx=cos(s.phase),dz=-sin(s.phase);
            hop.dist=.07;
            if(d<1.1){
              const m=hypot(s.x-eye.x,s.z-eye.z)||1;
              dx=(s.x-eye.x)/m; dz=(s.z-eye.z)/m; hop.dist=.17;
            }
            hop.dx=dx; hop.dz=dz; hop.t=0;
            this.spawnPuff(s.x,s.y,s.z);
          }
          if(hop.t>=0){
            hop.t+=dt/.42;
            const p=Math.min(1,hop.t);
            px=s.x+hop.dx*hop.dist*p;
            pz=s.z+hop.dz*hop.dist*p;
            py=this.relief.groundAt(px,pz)+sin(p*PI)*.045;
            if(p>=1){
              s.x=px; s.z=pz; s.y=this.relief.groundAt(px,pz);
              hop.t=-1; hop.next=time+9+(s.phase*7)%11;
              this.spawnPuff(px,s.y,pz);
            }
          }else{px=s.x; pz=s.z; py=s.y;}
        }
        if(puffer){
          // Baiacu: jogador colado e ele infla — cresce com um
          // solavanco elástico em ~0,4 s (easeOutBack), segura
          // inflado enquanto o jogador fica por perto e só murcha
          // depois de a barra ficar limpa por alguns segundos.
          // Os espinhos são sugestão da textura/geometria, sem
          // modelar um por um.
          const cfg=pufferBehavior;
          const st=s.puffer??={mode:'calm',t:0,away:0,scale:1};
          s.puffer=st; st.t+=dt;
          if(st.mode==='calm'){
            st.scale=1;
            if(d<cfg.inflateRange){st.mode='inflating'; st.t=0;}
          }else if(st.mode==='inflating'){
            const p=Math.min(1,st.t/cfg.inflateTime);
            const ease=1+2.70158*(p-1)**3+1.70158*(p-1)**2;
            st.scale=1+(cfg.maxScale-1)*ease;
            if(p>=1){st.mode='inflated'; st.t=0; st.away=0;}
          }else if(st.mode==='inflated'){
            st.scale=cfg.maxScale+.03*sin(time*2.4+s.phase);
            if(d>cfg.deflateRange){
              st.away+=dt;
              if(st.away>cfg.calmTime){st.mode='deflating'; st.t=0;}
            }else st.away=0;
          }else{
            const p=Math.min(1,st.t/cfg.deflateTime);
            st.scale=cfg.maxScale-(cfg.maxScale-1)*p;
            if(p>=1){st.mode='calm'; st.scale=1;}
          }
          this.put(s.name,u,y+.62+.12*cos(a),v,size*st.scale,s.phase+PI/2+.4*sin(a),0,0,s);
        }else{
          const pitch=-Math.atan(s.dx*sin(s.phase)+s.dz*cos(s.phase))+tilt;
          const roll=Math.atan((s.dx*cos(s.phase)-s.dz*sin(s.phase))*cos(pitch))+sway;
          this.put(s.name,px,py-sink,pz,size,yaw,pitch,roll,s);
          if(d<6){
            this.pose.position.y+=.012;
            this.pose.scale.setScalar(size*(s.name==='urchin'?.29:.39)*Math.min(1,6-d));
            this.pose.updateMatrix();
            this.shadows.setMatrixAt(this.shadows.count++,this.pose.matrix);
          }
        }
      }
    }
    // Evento cardume-baita: raro e autolimitado. A bola se ancora em
    // água aberta a ~30 m do jogador (mar adentro, com fundo fundo o
    // bastante), gira por duration segundos usando o lote 'shoal' já
    // existente e some; as gaivotas circulam e mergulham na bola.
    // Nada aparece na UI — é um evento de mundo para descobrir.
    {
      const bb=this.bait,cfg=baitBallConfig;
      if(bb.next===null)bb.next=time+cfg.firstDelay;
      if(!bb.active&&time>=bb.next){
        const m=hypot(eye.x,eye.z)||1;
        let bx=eye.x+eye.x/m*30,bz=eye.z+eye.z/m*30;
        if(this.relief.groundAt(bx,bz)>-6){bx=eye.x-eye.x/m*30; bz=eye.z-eye.z/m*30;}
        if(this.relief.groundAt(bx,bz)<=-6){
          bb.active=true; bb.x=bx; bb.z=bz; bb.until=time+cfg.duration;
          console.info('Um cardume-baita se formou em água aberta.');
        }
        bb.next=time+cfg.minInterval+randomAt(Math.floor(time),3,7339)*(cfg.maxInterval-cfg.minInterval);
      }
      if(bb.active&&time>=bb.until)bb.active=false;
      for(const b of this.birds)b.group.visible=bb.active;
      if(bb.active){
        if(this.obsDue&&hypot(eye.x-bb.x,eye.z-bb.z)<=faunaRadius('shoal')+cfg.radius)this.onObserve?.('shoal');
        if(hypot(eye.x-bb.x,eye.z-bb.z)<60)for(let i=0;i<cfg.fish;i++){
          const o=baitBallOffset(i,time,cfg);
          this.put('shoal',bb.x+o.x,-cfg.depth+o.y,bb.z+o.z,.3,o.yaw,.06*sin(time*1.3+i),0,i);
        }
        for(const b of this.birds){
          const a=time*.45+b.phase;
          const cyc=(time+b.phase*3.7)%11,dive=cyc<2.4?sin(cyc/2.4*PI):0;
          const r=7-3*dive;
          b.group.position.set(bb.x+r*cos(a),level+6-5.6*dive+.6*sin(time*.8+b.phase),bb.z+r*sin(a));
          b.group.rotation.set(.45*dive*(cyc<1.2?1:-1),-a,0);
          const flap=dive>.25?.12:sin(time*9+b.phase)*.55;
          b.wingR.rotation.z=flap;
          b.wingL.rotation.z=-flap;
        }
      }
    }
    for(const puff of this.puffs){
      if(puff.t>=1){puff.mesh.visible=false; continue;}
      puff.t+=dt/.8;
      const t=Math.min(1,puff.t);
      puff.mesh.scale.setScalar(.09+.3*t);
      puff.mesh.material.opacity=.32*(1-t);
      puff.mesh.visible=t<1;
    }
    this.shadows.visible=this.shadows.count>0;
    if(this.shadows.visible)this.shadows.instanceMatrix.needsUpdate=true;
    for(const mesh of this.meshes){
      mesh.visible=mesh.count>0;
      if(mesh.visible){
        mesh.geometry.attributes.marinePhase.needsUpdate=true;
        mesh.boundingSphere.radius+=mesh.userData.margin;
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
}
