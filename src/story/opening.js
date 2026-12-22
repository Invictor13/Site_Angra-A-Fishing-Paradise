import { Vector3 } from 'three';
import { loadCast } from './cast.js';
import { parcel, reserveRod, storyCanoe, table } from './props.js';

const saveKey='angra.story.v1';
const voices={
 mestre:[114,'sine',.012,.083],zefa:[238,'sine',.053,.105],
 firmino:[158,'triangle',.035,.048],lourdes:[411,'triangle',.026,.064],
 marina:[571,'sine',.027,.078],victor:[206,'sine',.024,.073]
};

export async function opening({scene,boat,collision,chapel,player,markers}){
 const cast=await loadCast();
 const {nomes,objetivos,falas,tarefas}=window.angraRoteiro;
 const ids=Object.keys(tarefas);
 let waiting=false,stage=0, jobs={},tracked,actions,context,village,queue,complete,typing,visible=0,adventure=false;
 try{
  const data=JSON.parse(localStorage.getItem(saveKey));
  if(Number.isInteger(data?.stage)&&data.stage>=0&&data.stage<=8){
   stage=data.stage;jobs=data.jobs??{};tracked=data.tracked;
  }
 }catch{}
 const root=document.createElement('section');
 root.id='conto';root.hidden=true;
 root.innerHTML=`<button id="rumo"></button><span id="alvo" hidden></span>
 <button id="fala" hidden><strong></strong><p></p><small>Avançar　 E / clique　▸</small></button>
 <article id="folhas" hidden aria-label="Jornal de bordo"><h2>Jornal de bordo</h2><ul></ul>
 <button id="continuar">Voltar ao jogo</button><button id="registros">Caderno de pesca</button></article>`;
 document.body.append(root);
 const $=id=>root.querySelector('#'+id);
 const speech=$('fala'),book=$('folhas'),target=$('alvo'),goal=$('rumo');
 const position=new Vector3();
 const shore=new Vector3(8,.4,6);
 shore.y=collision.ground(shore,1,3)??.4;
 const master=cast.mestre.root;
 master.position.set(3.4,1.75,6.6);
 master.position.y=collision.ground(master.position,.35,2)??1.74;
 master.rotation.y=-.63;
 scene.add(master);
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
 function setStage(n){stage=n;save()}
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
   else say(stage===3?falas.mestre.slice(-1):stage===4?falas.dica:falas.viagem);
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
   if(stage===4&&fish.id==='Robalo')say(falas.peixe,()=>{setStage(5);journal()});
  },
  land(){
   if(stage===6){setStage(7);say(falas.chegada)}
  },
  update(dt,active,camera,nextVillage){
   mount(nextVillage);
   if(village)waiting=false;
   root.hidden=!active||!adventure;
   document.body.classList.toggle('sem-itens',active&&stage<4);
   for(const [id,person] of Object.entries(cast)){
    if(id!=='mestre'&&!village)continue;
    const dist=person.root.getWorldPosition(position).distanceTo(camera.position);
    person.root.visible=dist<85;
    if(dist<45)person.mixer.update(dt);
   }
   marker(camera);
  }
 };
}
