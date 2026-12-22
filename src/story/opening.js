import { Vector3 } from 'three';
import { loadCast } from './cast.js';
import { parcel, reserveRod, storyCanoe, table } from './props.js';
import { Idle_Talking_Loop } from '../player/quaternius-motion.js';

// Rotinas curtas ao redor do ponto de cada morador (u,v locais da vila).
const routes={
 zefa:{speed:.62,pause:9,points:[[435,135.15],[433.4,133.4],[436.6,132.9]]},
 firmino:{speed:.8,pause:7,points:[[438.68,117],[440.6,119.2],[436.9,120.1]]},
 lourdes:{speed:.78,pause:8,points:[[446,135],[444,132.4],[447.6,131.9]]},
 marina:{speed:1.18,pause:4,points:[[437.45,87.6],[439.6,90.1],[435.4,90.6]]}
};
const dampAngle=(a,b,k,dt)=>{
 let d=(b-a)%(Math.PI*2);
 if(d>Math.PI)d-=Math.PI*2; if(d<-Math.PI)d+=Math.PI*2;
 return a+d*(1-Math.exp(-k*dt));
};
function talkGesture(person,time,weight){
 if(weight<.001||!person.bones.spine_03)return;
 const track=Idle_Talking_Loop,frame=time*30%(track.length/6);
 const a=Math.floor(frame)*6,b=(a+6)%track.length;
 const sample=i=>weight*1.25*(track[a+i]+(track[b+i]-track[a+i])*(frame%1));
 person.bones.spine_03.rotateX(sample(0));
 person.bones.spine_03.rotateY(sample(1));
 person.bones.spine_03.rotateZ(sample(2));
 person.bones.Head.rotateX(sample(3));
 person.bones.Head.rotateY(sample(4));
 person.bones.Head.rotateZ(sample(5));
}

const saveKey='angra.story.v1';
const voices={
 mestre:[114,'sine',.012,.083],zefa:[238,'sine',.053,.105],
 firmino:[158,'triangle',.035,.048],lourdes:[411,'triangle',.026,.064],
 marina:[571,'sine',.027,.078],victor:[206,'sine',.024,.073]
};

export async function opening({scene,boat,collision,chapel,player,markers}){
 const cast=await loadCast();
 const {nomes,objetivos,falas,tarefas,dicas=[]}=window.angraRoteiro;
 const ids=Object.keys(tarefas);
 let waiting=false,stage=0, jobs={},tracked,actions,context,village,queue,complete,typing,visible=0,adventure=false;
 let clock=0,fishWait=0,hintLevel=0,hintUntil=0;
 try{
  const data=JSON.parse(localStorage.getItem(saveKey));
  if(Number.isInteger(data?.stage)&&data.stage>=0&&data.stage<=8){
   stage=data.stage;jobs=data.jobs??{};tracked=data.tracked;
  }
 }catch{}
 const root=document.createElement('section');
 root.id='conto';root.hidden=true;
 root.innerHTML=`<button id="rumo"></button><span id="alvo" hidden></span><span id="dica" hidden></span>
 <button id="fala" hidden><strong></strong><p></p><small>Avançar　 E / clique　▸</small></button>
 <article id="folhas" hidden aria-label="Jornal de bordo"><h2>Jornal de bordo</h2><ul></ul>
 <button id="continuar">Voltar ao jogo</button><button id="registros">Caderno de pesca</button></article>`;
 document.body.append(root);
 const $=id=>root.querySelector('#'+id);
 const speech=$('fala'),book=$('folhas'),target=$('alvo'),goal=$('rumo'),hint=$('dica');
 const position=new Vector3();
 const shore=new Vector3(8,.4,6);
 shore.y=collision.ground(shore,1,3)??.4;
 const master=cast.mestre.root;
 master.position.set(3.4,1.75,6.6);
 master.position.y=collision.ground(master.position,.35,2)??1.74;
 master.rotation.y=-.63;
 scene.add(master);
 const masterRod=reserveRod();
 masterRod.rotation.set(-.92,0,.12);masterRod.position.set(0,.03,.04);
 cast.mestre.bones.hand_r?.add(masterRod);
 const life={};
 for(const [id,person] of Object.entries(cast))
  life[id]={phase:Math.random()*6,talk:0,walk:0,idx:0,wait:2+Math.random()*4,homeYaw:person.root.rotation.y};
 const pier=markers.fishing.clone(),rod=reserveRod();
 rod.position.copy(pier);rod.position.x-=1.9;rod.position.z+=.58;
 scene.add(rod);
 const door=chapel.main.hinge.clone();
 const canoe=storyCanoe(boat);
 const food=table(),items=Object.fromEntries(ids.map(id=>[id,parcel(id)]));
 function mount(next){
  if(next===village)return;
  village=next;
  if(!next)return;
  const put=(node,u,v,yaw=0)=>{
   node.position.set(u,next.storyHeight(u,v)+.065,-v);
   node.rotation.y=yaw;next.root.add(node);
  };
  put(cast.zefa.root,435,135.15,.16);
  put(food,435,134.15);
  put(cast.firmino.root,438.68,117,-.65);
  cast.firmino.root.position.y=1.02;
  put(cast.lourdes.root,446,135,-.39);
  put(cast.marina.root,437.45,87.6,1.24);
  cast.marina.root.position.y=1.02;
  for(const id of ids){
   const [,,,,,u,v]=tarefas[id];
   put(items[id],u,v);
   if(v<95)items[id].position.y=1.025;
  }
  for(const id of ids)life[id].homeYaw=cast[id].root.rotation.y;
  next.root.updateMatrixWorld(true);
 }
 function save(){
  try{localStorage.setItem(saveKey,JSON.stringify({stage,jobs,tracked}))}catch{}
  rod.visible=stage===3;
  canoe(stage<=6);
  for(const id of ids)items[id].visible=stage===8&&jobs[id]===1;
  document.body.classList.toggle('sem-itens',stage<4&&adventure);
  goal.textContent=objective()+'　·　J';
 }
 function objective(){
  if(stage!==8)return objetivos[stage];
  if(!tracked)return 'Ilha Velha · Histórias concluídas';
  return jobs[tracked]===2?'Entregue a '+nomes[tracked]:jobs[tracked]?tarefas[tracked][1]:'Converse com '+nomes[tracked];
 }
 function setStage(n){stage=n;if(n===4){fishWait=0;hintLevel=0}save()}
 function lock(){
  actions.active(false);root.classList.add('ocupado');target.hidden=goal.hidden=true;
 }
 function release(){
  clearInterval(typing);queue=null;
  root.classList.remove('ocupado','despertar');speech.hidden=book.hidden=true;goal.hidden=false;
  actions.active(true);
 }
 function sound(who,i){
  if(!context||context.state!=='running')return;
  const [hz,type,vol,duration]=voices[who];
  const o=context.createOscillator(),gain=context.createGain(),t=context.currentTime;
  o.type=type;o.frequency.setValueAtTime(hz*(1+(i%5)*.027),t);
  o.frequency.exponentialRampToValueAtTime(hz*.88,t+duration);
  gain.gain.setValueAtTime(.0001,t);gain.gain.linearRampToValueAtTime(vol,t+.007);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  o.connect(gain).connect(context.destination);o.start(t);o.stop(t+duration+.01);
 }
 function line(){
  const [who,text]=queue[0];
  speech.querySelector('strong').textContent=nomes[who];visible=0;
  const p=speech.querySelector('p');p.textContent='';
  typing=setInterval(()=>{
   p.textContent=text.slice(0,++visible);
   if(visible%3===1&&text[visible-1]?.trim())sound(who,visible);
   if(visible>=text.length)clearInterval(typing);
  },31);
 }
 function say(lines,done){
  lock();queue=lines.slice();complete=done;speech.hidden=false;line();
 }
 function advance(){
  if(!queue)return;
  clearInterval(typing);
  if(visible<queue[0][1].length){
   speech.querySelector('p').textContent=queue[0][1];visible=queue[0][1].length;return;
  }
  queue.shift();
  if(queue.length)return line();
  const done=complete;release();done?.();
 }
 speech.onclick=advance;
 function journal(){
  if(queue||!adventure)return;
  if(!book.hidden)return release();
  if(stage===5)setStage(6);
  lock();book.hidden=false;
  const ul=book.querySelector('ul');ul.replaceChildren();
  function row(title,active){
   const li=document.createElement('li');li.textContent=title;
   if(active)li.className='agora';ul.append(li);return li;
  }
  objetivos.slice(0,Math.min(stage+1,8)).forEach((t,i)=>row((i<stage?'✓　':'◆　')+t,i===stage));
  if(stage===8)for(const id of ids){
   const status=jobs[id]??0;
   const li=row((status===3?'✓ ':tracked===id?'◆ ':'○ ')+nomes[id]+' · '+tarefas[id][0],tracked===id);
   if(status<3){
    const button=document.createElement('button');
    button.textContent=['Conversar',tarefas[id][1],'Entregar'][status];
    button.onclick=()=>{tracked=id;save();release()};li.append(' ',button);
   }
  }
  $('registros').hidden=stage<4;
 }
 goal.onclick=journal;$('continuar').onclick=release;
 $('registros').onclick=()=>{release();actions.records()};
 window.addEventListener('keydown',e=>{
  if(!adventure||(!queue&&book.hidden))return;
  e.preventDefault();e.stopImmediatePropagation();
  if(e.repeat)return;
  if(queue&&['Space','Enter','KeyE'].includes(e.code))advance();
  else if(!book.hidden&&['Escape','KeyJ','Enter'].includes(e.code))release();
 },true);
 function job(id){
  const task=tarefas[id];
  if(jobs[id]===3)return say([[id,task[3]]]);
  if(jobs[id]===2)return say([[id,task[3]]],()=>{
   jobs[id]=3;tracked=ids.find(k=>jobs[k]!==3);save();
  });
  say([[id,task[2]]],()=>{tracked=id;jobs[id]=1;save()});
 }
 function near(point,d=2.55){
  return Math.hypot(player.feet.x-point.x,player.feet.z-point.z)<d&&Math.abs(player.feet.y-point.y)<2;
 }
 function interaction(previous){
  if(root.hidden||queue||!book.hidden)return null;
  const offer=(label,act)=>({label:'para '+label,act});
  if(near(door,2.25)||previous?.door===chapel.main){
   if(stage===1)return offer('examinar a fechadura',()=>say(falas.porta,()=>setStage(2)));
   if(stage<7)return offer('examinar a porta',()=>say(falas.fechada));
  }
  if(near(master.position)&&stage>=2)return offer('falar com o Mestre',()=>{
   if(stage===2)say(falas.mestre,()=>setStage(3));
   else say(stage===3?falas.mestre.slice(-1):stage===4?[['mestre',dicas[Math.min(hintLevel,dicas.length-1)]?.replace(/^Mestre: “|”$/g,'')??falas.dica[0][1]]]:falas.viagem);
  });
  if(stage===3&&near(rod.position,1.95))return offer('pegar a vara',()=>say(falas.vara,()=>{
   setStage(4);actions.equip();
  }));
  if(stage===6&&near(pier))return offer('atravessar de canoa',actions.travel);
  if(village&&stage>=7){
   for(const id of ids){
    if(jobs[id]===1&&near(items[id].getWorldPosition(position),1.8))
     return offer('pegar '+tarefas[id][4],()=>{jobs[id]=2;tracked=id;save()});
    if(near(cast[id].root.getWorldPosition(position),id==='zefa'?3:2.35)){
     if(stage===7&&id==='zefa')return offer('partilhar a refeição',()=>{
      actions.meal(food,cast.zefa.root);
      say(falas.mesa,()=>{tracked='zefa';setStage(8)});
     });
     return offer('conversar com '+nomes[id],()=>stage===7?say([[id,falas.espera[0][1]]]):job(id));
    }
   }
  }
  if(stage<8&&previous?.port)return null;
  return previous;
 }
 function marker(camera){
  target.hidden=true;
  if(root.hidden||queue||!book.hidden||!stage)return;
  let dest=[null,door,master.position,rod.position,pier,null,pier][stage];
  if(stage>=7&&village){
   const id=stage===7?'zefa':tracked;
   if(id)dest=(jobs[id]===1?items[id]:cast[id].root).getWorldPosition(position);
  }
  if(!dest)return;
  const distance=Math.round(camera.position.distanceTo(dest));
  if(distance<5)return;
  position.copy(dest);position.y+=(stage===4||stage===6) ? .4 : 2;
  position.applyMatrix4(camera.matrixWorldInverse);
  const behind=position.z>0;
  position.applyMatrix4(camera.projectionMatrix);
  const x=behind?(position.x>0?-1:1):position.x;
  target.style.left=Math.max(9,Math.min(91,50+x*50))+'%';
  target.style.top=behind?'46%':Math.max(19,Math.min(77,50-position.y*50))+'%';
  target.textContent=(x<-.89?'◀ ':x>.89?'▶ ':'◆ ')+distance+' m';
  target.hidden=false;
 }
 window.addEventListener('angra-save-deleted',()=>{
  stage=0;jobs={};tracked=null;waiting=false;adventure=false;
  rod.visible=false;canoe(true);
  for(const item of Object.values(items))item.visible=false;
  actions.reset();
 });
 function resume(){
  root.hidden=false;
  if(window.AudioContext){context??=new AudioContext();context.resume().catch(()=>{})}
  if(stage===4&&!adventure)actions.equip();
  adventure=true;save();
  if(stage===0){
   player.place(shore,1.04);
   root.classList.add('despertar');say(falas.despertar,()=>setStage(1));
  }else if(stage===5)journal();
 }
 return {
  connect(callbacks){actions=callbacks;save()},
  get stage(){return stage},
  get waiting(){return waiting},
  get busy(){return !!queue||!book.hidden},
  resume,journal,interaction,
  recover(){
   if(stage>=7){boat.moor(boat.ports[1]);player.place(boat.ports[1].landing,-Math.PI/2);waiting=true}
   else if(stage<=1)player.place(shore,1.04);
  },
  catchFish(fish){
   if(stage===4&&fish)say(falas.peixe,()=>{setStage(5);journal()});
  },
  land(){
   if(stage===6){setStage(7);say(falas.chegada)}
  },
  update(dt,active,camera,nextVillage){
   mount(nextVillage);
   if(village)waiting=false;
   root.hidden=!active||!adventure;
   document.body.classList.toggle('sem-itens',active&&stage<4);
   clock+=dt;
   const speaker=queue?.[0]?.[0];
   // Dicas progressivas do Mestre durante a primeira pescaria.
   if(active&&adventure&&stage===4&&!queue){
    fishWait+=dt;
    const limits=[45,100,170];
    if(hintLevel<dicas.length&&fishWait>limits[Math.min(hintLevel,2)]){
     hint.textContent=dicas[hintLevel];hint.hidden=false;
     hintUntil=clock+8;hintLevel++;
    }
   }
   if(clock>hintUntil||stage!==4)hint.hidden=true;
   const localPlayer=village?village.root.worldToLocal(new Vector3(player.feet.x,player.feet.y,player.feet.z)):null;
   for(const [id,person] of Object.entries(cast)){
    if(id!=='mestre'&&!village)continue;
    const state=life[id],rootNode=person.root;
    const dist=rootNode.getWorldPosition(position).distanceTo(camera.position);
    rootNode.visible=dist<85;
    if(dist>=45)continue;
    const playerDist=Math.hypot(player.feet.x-position.x,player.feet.z-position.z);
    const talking=speaker===id,engaged=talking||playerDist<4.5;
    let walking=false;
    if(id==='mestre'){
     // Pesca olhando pra água; só encara o jogador em conversa.
     const targetYaw=talking||(queue&&playerDist<4)
      ?Math.atan2(player.feet.x-rootNode.position.x,player.feet.z-rootNode.position.z)
      :-.63;
     rootNode.rotation.y=dampAngle(rootNode.rotation.y,targetYaw,3.2,dt);
    }else{
     const route=routes[id];
     if(stage>=8&&route&&!engaged){
      const [u,v]=route.points[state.idx];
      const dx=u-rootNode.position.x,dz=-v-rootNode.position.z;
      const remaining=Math.hypot(dx,dz);
      if(state.wait>0){
       state.wait-=dt;
       rootNode.rotation.y=dampAngle(rootNode.rotation.y,state.homeYaw,2.4,dt);
      }else if(remaining<.18){
       state.idx=(state.idx+1)%route.points.length;
       state.wait=route.pause*(.7+Math.random()*.6);
      }else{
       walking=true;
       rootNode.rotation.y=dampAngle(rootNode.rotation.y,Math.atan2(dx,dz),4.5,dt);
       const step=Math.min(remaining,route.speed*dt);
       rootNode.position.x+=dx/remaining*step;
       rootNode.position.z+=dz/remaining*step;
       rootNode.position.y=village.storyHeight(rootNode.position.x,-rootNode.position.z)+.065;
      }
     }else if(engaged&&localPlayer){
      const yaw=Math.atan2(localPlayer.x-rootNode.position.x,localPlayer.z-rootNode.position.z);
      rootNode.rotation.y=dampAngle(rootNode.rotation.y,yaw,4.2,dt);
     }else if(stage<8){
      rootNode.rotation.y=dampAngle(rootNode.rotation.y,state.homeYaw,2.4,dt);
     }
    }
    state.walk+=( (walking?1:0)-state.walk)*(1-Math.exp(-6*dt));
    if(person.idle)person.idle.setEffectiveWeight(1-state.walk*.65);
    person.mixer.update(dt);
    // Gestos aditivos sobre o idle (o mixer reescreve os ossos a cada frame).
    state.talk+=((talking?1:0)-state.talk)*(1-Math.exp(-7*dt));
    talkGesture(person,clock+state.phase,state.talk);
    if(state.walk>.01&&person.bones.thigh_l){
     state.phase+=dt*(id==='marina'?6.4:5.2);
     const swing=Math.sin(state.phase)*.52*state.walk;
     person.bones.thigh_l.rotateX(swing);
     person.bones.thigh_r.rotateX(-swing);
     person.bones.calf_l.rotateX(Math.max(0,-Math.sin(state.phase))*.65*state.walk);
     person.bones.calf_r.rotateX(Math.max(0,Math.sin(state.phase))*.65*state.walk);
     person.bones.upperarm_l.rotateX(-swing*.72);
     person.bones.upperarm_r.rotateX(swing*.72);
     rootNode.position.y+=Math.abs(Math.cos(state.phase))*.03*state.walk;
    }
    if(id==='mestre'&&person.bones.spine_02){
     // Balanço calmo da pesca e um arremesso ocasional; o olhar nunca vai pro peixe.
     person.bones.spine_02.rotateZ(Math.sin(clock*.55)*.022);
     person.bones.upperarm_r.rotateX(Math.sin(clock*.8)*.05);
     const castCycle=clock%17;
     if(castCycle<1.5&&!talking){
      const swing=Math.sin(castCycle/1.5*Math.PI);
      person.bones.upperarm_r.rotateX(-swing*.75);
      person.bones.spine_03.rotateX(swing*.13);
     }
    }
   }
   marker(camera);
  }
 };
}
