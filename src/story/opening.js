import { Vector3 } from 'three';
import { loadCast } from './cast.js';
import { parcel, reserveRod, storyCanoe, table } from './props.js';
import { Idle_Talking_Loop } from '../player/quaternius-motion.js';

// Rotinas completas ligando cada morador à própria casa, ao trabalho e ao luau na praia (u,v locais da vila).
const routes={
 // Dona Zefa — Casa Creme & Azul [432,144] -> rua -> caminho da praia -> Luau na praia [458.5,111.8]
 zefa:{speed:.68,pause:6.5,points:[[456.4,111.6],[445.2,123.5],[434.5,134.8],[432.0,138.8],[434.5,134.8]]},
 // Seu Firmino — Casa Verde-Água / Estaleiro [418,135] -> rua central -> entrada do cais
 firmino:{speed:.84,pause:5.5,points:[[418.0,129.6],[420.2,124.2],[431.2,132.5],[438.2,117.2],[426.5,128.0]]},
 // Dona Lourdes — Casa Ocre / Escolinha [465,145] -> rua da igreja -> adro -> ponto do giz
 lourdes:{speed:.76,pause:6.2,points:[[465.0,139.2],[454.5,136.0],[449.0,141.4],[446.0,135.2],[455.5,137.5]]},
 // Marina — Palafita da Praia [445,109] -> beira d'água -> luau -> trapiche central
 marina:{speed:1.22,pause:3.6,points:[[443.5,104.5],[453.0,107.2],[460.2,112.8],[448.5,106.0],[437.5,88.2]]}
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
// Expressive Banjo-Kazooie / Zelda Ocarina of Time & Majora's Mask syllable voice synth profiles:
// [baseHz, primaryWave, overtoneWave, formantHz, volume, duration, pitchSpread, cadenceMs, glideStyle]
const voices={
 mestre:[112,'sawtooth','triangle',520,.022,.092,.14,42,-0.16],
 zefa:[248,'triangle','sine',980,.042,.095,.18,34,0.08],
 firmino:[146,'sawtooth','square',640,.026,.078,.16,38,-0.12],
 lourdes:[392,'sine','triangle',1480,.032,.072,.14,32,0.05],
 marina:[548,'triangle','sine',1920,.030,.068,.24,26,0.22],
 victor:[208,'triangle','sine',1080,.030,.074,.16,30,0.04]
};

export async function opening({scene,boat,collision,chapel,player,markers}){
 const cast=await loadCast();
 const {nomes,objetivos,falas,tarefas,dicas=[]}=window.angraRoteiro;
 const ids=Object.keys(tarefas);
 let waiting=false,stage=0, jobs={},tracked,actions,context,village,queue,complete,typing,visible=0,adventure=false;
 let clock=0,fishWait=0,hintLevel=0,hintUntil=0,muted=false,finaleDone=false,talkCooldownUntil=0;
 const tmpLocal=new Vector3();
 window.addEventListener('keydown',e=>{
  if(e.code==='KeyO'&&!e.repeat)muted=!muted;
 });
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
 <article id="folhas" hidden aria-label="Jornal de bordo">
  <header class="rpg-journal-head">
   <div><small>Diário de Bordo · Angra dos Reis</small><h2>Jornal de Missões</h2></div>
   <div class="rpg-j-progress"><span id="j-prog-label">0 / 12</span><div class="rpg-j-bar"><i id="j-prog-fill" style="width:0%"></i></div></div>
  </header>
  <div class="rpg-journal-spread">
   <section class="rpg-page-left">
    <p class="rpg-q-section-label">História Principal</p>
    <div class="rpg-hero-quest">
     <span class="rpg-hero-quest-kicker" id="j-stage-badge">Capítulo 1</span>
     <p id="j-hero-obj"></p>
    </div>
    <ul class="rpg-q-main-list"></ul>
   </section>
   <section class="rpg-page-right" id="j-villagers">
    <p class="rpg-q-section-label">Moradores de Vila Velha</p>
    <div class="rpg-q-grid"></div>
    <p class="rpg-q-locked-note" id="j-locked-note" hidden>Faça a travessia até a Ilha Velha para conhecer os moradores e desbloquear roupas caiçaras exclusivas.</p>
   </section>
  </div>
  <footer class="rpg-journal-foot">
   <div class="rpg-journal-foot-actions">
    <button id="continuar">Voltar ao jogo</button>
    <button id="registros">Enciclopédia</button>
    <button id="abrir-mochila">Mochila &amp; Roupas</button>
   </div>
   <small>J · Fechar</small>
  </footer>
 </article>`;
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
  // Posiciona cada morador na sua própria casa / área e a mesa de Dona Zefa no LUAU DA PRAIA ao lado da fogueira [462,112]!
  put(food,458.5,111.8,.22);
  food.position.y-=0.05; // Seat reed mat cleanly into gently sloped beach sand
  put(cast.zefa.root,456.4,111.6,1.42);
  cast.zefa.root.position.y+=0.10; // Prevent dress/feet clipping into sloped beach sand
  put(cast.firmino.root,418.0,129.6,.42);
  put(cast.lourdes.root,465.0,139.2,-1.15);
  put(cast.marina.root,460.2,112.8,-1.85);
  cast.marina.root.position.y+=0.08;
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
  clearTimeout(typing);queue=null;
  talkCooldownUntil=clock+2.4;
  root.classList.remove('ocupado','despertar');speech.hidden=book.hidden=true;goal.hidden=false;
  actions.active(true);
 }
 function chime(freq=660){
  if(muted||!context||context.state!=='running')return;
  const t=context.currentTime;
  const g=context.createGain();
  g.gain.setValueAtTime(.0001,t);
  g.gain.linearRampToValueAtTime(.055,t+.012);
  g.gain.exponentialRampToValueAtTime(.0001,t+.38);
  const o=context.createOscillator();
  o.type='triangle';
  o.frequency.setValueAtTime(freq,t);
  o.frequency.exponentialRampToValueAtTime(freq*1.32,t+.16);
  o.connect(g).connect(context.destination);
  o.start(t);o.stop(t+.40);
 }
 function toast(msg,secs=3.2){
  hint.textContent=msg;hint.hidden=false;hintUntil=clock+secs;
 }
 function sound(who,ch,text,idx){
  if(muted||!context||context.state!=='running')return;
  const prof=voices[who]??voices.victor;
  const [baseHz,waveA,waveB,formantHz,vol,duration,spread,,glideStyle]=prof;
  const t=context.currentTime;
  // Seed syllable pitch contour from character code so every word sounds like spoken gibberish!
  const code=(ch?.charCodeAt?.(0)??65);
  const hash=Math.sin(code*12.9898+idx*7.13)*43758.5453;
  const r=(hash-Math.floor(hash))*2-1;
  // Punctuation prosody: upward Zelda/Banjo lift on '?', energetic chirp on '!'
  const nearQ=text.slice(idx,idx+12).includes('?');
  const nearE=text.slice(idx,idx+8).includes('!');
  const isQuestion=ch==='?'||nearQ;
  const isExclaim=ch==='!'||nearE;
  const pitch=baseHz*(1+r*spread+(isExclaim?0.10:0)+(isQuestion?0.06:0));
  const endPitch=pitch*(isQuestion?1.26:isExclaim?1.12:(1+glideStyle+r*0.08));
  const dur=duration*(isExclaim?1.12:1+r*0.18);
  const filt=context.createBiquadFilter();
  filt.type='lowpass';
  filt.frequency.setValueAtTime(formantHz*(isExclaim?1.28:1),t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(260,formantHz*(isQuestion?1.35:0.78)),t+dur);
  filt.Q.value=who==='marina'||who==='lourdes'?3.2:2.1;
  const gain=context.createGain();
  const peak=vol*(isExclaim?1.25:1);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.linearRampToValueAtTime(peak,t+.009);
  gain.gain.exponentialRampToValueAtTime(peak*0.55,t+dur*0.48);
  gain.gain.exponentialRampToValueAtTime(.0001,t+dur);
  const o1=context.createOscillator(),o2=context.createOscillator();
  const mix2=context.createGain();mix2.gain.value=who==='firmino'||who==='mestre'?0.32:0.22;
  o1.type=waveA;o2.type=waveB;
  o1.frequency.setValueAtTime(pitch,t);
  o1.frequency.exponentialRampToValueAtTime(Math.max(60,endPitch),t+dur);
  const mult=who==='lourdes'?2.0:who==='marina'?1.5:0.5;
  o2.frequency.setValueAtTime(pitch*mult,t);
  o2.frequency.exponentialRampToValueAtTime(Math.max(60,endPitch*mult),t+dur);
  o1.connect(filt);o2.connect(mix2).connect(filt);
  filt.connect(gain).connect(context.destination);
  o1.start(t);o2.start(t);
  o1.stop(t+dur+.015);o2.stop(t+dur+.015);
 }
 function line(){
  const [who,text]=queue[0];
  speech.querySelector('strong').textContent=nomes[who];visible=0;
  const p=speech.querySelector('p');p.textContent='';
  const cadence=voices[who]?.[7]??32;
  clearTimeout(typing);
  let lastBeep=0;
  const step=()=>{
   if(!queue||visible>=text.length)return;
   const ch=text[visible];
   p.textContent=text.slice(0,++visible);
   const isVowel=/[aeiouáéíóúâêôãõAEIOU]/.test(ch);
   const isPunc=/[.!?,;:—…]/.test(ch);
   const prevSpace=visible===1||text[visible-2]===' ';
   if((prevSpace&&/[a-zA-ZÀ-ÿ]/.test(ch))||(isVowel&&visible-lastBeep>=2)||ch==='?'||ch==='!'){
    sound(who,ch,text,visible-1);
    lastBeep=visible;
   }
   let delay=cadence;
   if(ch==='.'||ch==='!'||ch==='?'||ch==='…')delay=cadence*5.8;
   else if(ch===','||ch===';'||ch===':'||ch==='—')delay=cadence*3.4;
   else if(isPunc)delay=cadence*2.4;
   if(visible<text.length)typing=setTimeout(step,delay);
  };
  step();
 }
 function say(lines,done){
  lock();queue=lines.slice();complete=done;speech.hidden=false;line();
 }
 function advance(){
  if(!queue)return;
  clearTimeout(typing);
  if(visible<queue[0][1].length){
   speech.querySelector('p').textContent=queue[0][1];visible=queue[0][1].length;return;
  }
  queue.shift();
  if(queue.length)return line();
  const done=complete;release();done?.();
 }
 speech.onclick=advance;
 const QUEST_META={
  zefa:{color:'#c8643c',reward:'Camisa de Linho'},
  firmino:{color:'#3f7d6e',reward:'Cinto & Cesto'},
  lourdes:{color:'#a87d2e',reward:'Bandana Caiçara'},
  marina:{color:'#3b7ca5',reward:'Amuleto de Concha'}
 };
 const SHORT_STEPS=['Acordar','Fechadura','Pescador','Vara','Pescar','Jornal','Travessia','Luau','Vila Velha'];
 function journal(){
  if(queue||!adventure)return;
  if(stage>=6&&actions.openQuestsHub){actions.openQuestsHub();return;}
  if(!book.hidden)return release();
  if(stage===5)setStage(6);
  lock();book.hidden=false;
  const doneCount=Math.min(stage,8)+ids.filter(k=>jobs[k]===3).length;
  const totalCount=8+ids.length;
  const lbl=$('j-prog-label'),fill=$('j-prog-fill');
  if(lbl)lbl.textContent=`${doneCount} / ${totalCount} concluídas`;
  if(fill)fill.style.width=`${Math.round(doneCount/totalCount*100)}%`;

  const badge=$('j-stage-badge'),hero=$('j-hero-obj');
  if(badge)badge.textContent=stage>=8?'Vila Velha':`Etapa ${stage+1} de 8`;
  if(hero)hero.textContent=objective();

  const ul=book.querySelector('ul');ul.replaceChildren();
  objetivos.slice(0,8).forEach((t,i)=>{
   const li=document.createElement('li');
   const isDone=i<stage;
   li.className='rpg-q-step'+(isDone?' is-done':'')+(i===stage?' agora':'');
   li.title=t;
   li.textContent=(isDone?'✓ ':'◆ ')+SHORT_STEPS[i];
   ul.append(li);
  });

  const vGrid=book.querySelector('.rpg-q-grid'),lockedNote=$('j-locked-note');
  if(vGrid){
   if(lockedNote)lockedNote.hidden=stage>=7;
   vGrid.hidden=stage<7;
   vGrid.replaceChildren();
   if(stage>=7)for(const id of ids){
    const status=jobs[id]??0;
    const task=tarefas[id];
    const meta=QUEST_META[id]??{color:'#3a6b73',reward:'Roupa caiçara'};
    const card=document.createElement('article');
    card.className='rpg-q-card'+(tracked===id?' is-tracked':'')+(status===3?' is-done':'');
    const pillText=['Nova','Ativa','Entregar','Feita'][status];
    const pillCls=status===3?' is-done':status===2?' is-ready':'';
    const descText=status===0?'Converse na vila para começar.':status===1?task[1]:status===2?`Entregue ${task[4]}!`:'História concluída!';
    card.innerHTML=`
     <div class="rpg-q-card-head">
      <div class="rpg-q-avatar" style="background:${meta.color}">${nomes[id].split(' ').pop()[0]}</div>
      <div class="rpg-q-title-wrap"><strong>${nomes[id]}</strong><span class="rpg-q-title">${task[0]}</span></div>
      <span class="rpg-q-pill${pillCls}">${pillText}</span>
     </div>
     <span class="rpg-q-desc">${descText}</span>
     <div class="rpg-q-foot-row"><span class="rpg-q-reward">★ ${meta.reward}</span></div>`;
    if(status<3){
     const btn=document.createElement('button');
     btn.type='button';
     btn.textContent=tracked===id?'✓ Ativa':'Rastrear';
     btn.onclick=()=>{tracked=id;save();release()};
     card.querySelector('.rpg-q-foot-row').append(btn);
    }
    vGrid.append(card);
   }
  }
  $('registros').hidden=stage<4;
  const bagBtn=$('abrir-mochila');
  if(bagBtn)bagBtn.hidden=stage<4;
 }
 goal.onclick=journal;$('continuar').onclick=release;
 $('registros').onclick=()=>{release();actions.records()};
 $('abrir-mochila').onclick=()=>{release();actions.backpack?.()};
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
   actions.questDone?.(id);
   const rw=QUEST_META[id]?.reward;
   chime(740);
   if(rw)toast(`★ Desbloqueado na Mochila (B): ${rw}!`,4.2);
   if(!tracked&&!finaleDone&&falas.final){
    finaleDone=true;
    setTimeout(()=>say(falas.final,()=>toast('★ Histórias de Vila Velha concluídas!')),450);
   }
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
     return offer('pegar '+tarefas[id][4],()=>{jobs[id]=2;tracked=id;save();chime(587);toast('✓ Coletado: '+tarefas[id][4]+' — leve até '+nomes[id]);});
    if(near(cast[id].root.getWorldPosition(position),id==='zefa'?3:2.35)){
     if(stage===7&&id==='zefa')return offer('partilhar a refeição',()=>{
      actions.meal(food,cast.zefa.root);
      say(falas.mesa,()=>{tracked='zefa';setStage(8)});
     });
     if(clock>=talkCooldownUntil)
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
  if(stage>=8)for(const id of ids)if(jobs[id]===3)actions.questDone?.(id);
  adventure=true;save();
  if(stage===0){
   // Face the sandy beach, stone stairs & Bonfim chapel nicely instead of straight into boulders!
   player.place(shore,0.42);
   root.classList.add('despertar');say(falas.despertar,()=>setStage(1));
  }else if(stage===5)journal();
 }
 return {
  connect(callbacks){actions=callbacks;save()},
  get stage(){return stage},
  get waiting(){return waiting},
  get busy(){return !!queue||!book.hidden},
  questSnapshot(){
   return {
    stage,
    objective:objective(),
    shortSteps:SHORT_STEPS,
    allSteps:objetivos.slice(0,8),
    doneCount:Math.min(stage,8)+ids.filter(k=>jobs[k]===3).length,
    totalCount:8+ids.length,
    tracked,
    villagers:ids.map(id=>{
     const status=jobs[id]??0;
     const task=tarefas[id];
     const meta=QUEST_META[id]??{color:'#3a6b73',reward:'Roupa caiçara'};
     return {
      id,name:nomes[id],title:task[0],status,
      desc:status===0?'Converse na vila para começar.':status===1?task[1]:status===2?`Entregue ${task[4]}!`:'História concluída!',
      color:meta.color,reward:meta.reward,
     };
    }),
   };
  },
  trackQuest(id){tracked=id;save();},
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
  update(dt,active,camera,nextVillage,daylight=1){
   mount(nextVillage);
   if(village)waiting=false;
   root.hidden=!active||!adventure;
   document.body.classList.toggle('sem-itens',active&&stage<4);
   clock+=dt;
   if(village&&food.userData.tick)food.userData.tick(clock,daylight);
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
   if(clock>hintUntil)hint.hidden=true;
   const localPlayer=village?village.root.worldToLocal(tmpLocal.copy(player.feet)):null;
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
       // Gently look around while resting at home/dock/luau instead of standing frozen!
       const glance=state.homeYaw+Math.sin(clock*0.42+state.phase)*0.32;
       rootNode.rotation.y=dampAngle(rootNode.rotation.y,glance,2.1,dt);
      }else if(remaining<.22){
       state.idx=(state.idx+1)%route.points.length;
       state.wait=route.pause*(.65+Math.random()*.7);
      }else{
       walking=true;
       rootNode.rotation.y=dampAngle(rootNode.rotation.y,Math.atan2(dx,dz),4.8,dt);
       const step=Math.min(remaining,route.speed*dt);
       rootNode.position.x+=dx/remaining*step;
       rootNode.position.z+=dz/remaining*step;
       const su=rootNode.position.x,sv=-rootNode.position.z;
       // Keep feet safely above water level on the wooden pier (v < 105)
       const gy=village.storyHeight(su,sv)+.065;
       rootNode.position.y=sv<95&&Math.abs(su-438)<2.8?Math.max(1.02,gy):gy;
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
     // On Quaternius rig, rotateX(-) tucks arms DOWN alongside torso; rotateZ swings them forward/back!
     const tuck=-0.34*state.walk;
     person.bones.upperarm_l.rotateX(tuck);
     person.bones.upperarm_r.rotateX(tuck);
     person.bones.upperarm_l.rotateZ(swing*.58);
     person.bones.upperarm_r.rotateZ(-swing*.58);
     rootNode.position.y+=Math.abs(Math.cos(state.phase))*.03*state.walk;
    }else if(id!=='mestre'&&person.bones.upperarm_l&&person.bones.upperarm_r){
     // Keep idle villagers' arms naturally relaxed close to their sides instead of splayed outward
     person.bones.upperarm_l.rotateX(-0.22);
     person.bones.upperarm_r.rotateX(-0.22);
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
