import { DiveChart } from '../ui/dive-chart.js';
import { Album } from '../ui/album.js';
import { placeThumbnail } from '../ui/place-thumbs.js';
import { Specimen } from '../ui/specimen.js';
import { BackpackGearUI, rarityClass } from '../ui/backpack-ui.js';
import { SkillsUI } from '../ui/skills-ui.js';
import { progress, upgrades, improve, addCatch, sellFish, migrateRecords, computeAttributes } from './progression.js';
const el=id=>document.getElementById(id);
function node(tag,text){
  const n=document.createElement(tag);
  n.textContent=text;
  return n;
}
import { baits,lines,reels,rig } from './tackle.js';
import { species } from './species.js';
import { FAUNA_REGISTRY } from '../world/fauna-registry.js';

const key = 'angra-fishing-journal-v1';
const weight = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const PLACES=[
  {id:'Igrejinha da Bonfim'},
  {id:'Recife de referência'},
  {id:'Estacas do píer'},
  {id:'Banco de areia da Bonfim'},
  {id:'Ilha Velha'},
  {id:'Lago da Mata'},
  {id:'Cachoeira Alta'},
  {id:'Rio da Ilha Velha'}
];

export class FishingJournal {
  constructor(models, getReefMaps) {
    this.records = {};
    try { this.records = JSON.parse(localStorage.getItem(key)) ?? {}; } catch { /* File storage can be disabled. */ }
    migrateRecords(this.records);
    globalThis.window?.addEventListener?.('angra-save-deleted', () => {
      this.records = {};
      migrateRecords(this.records);
      this.album.photos = [];
      this.album.page = 0;
    });
    this.panel = el('fishing-journal');
    this.backpackPanel = el('backpack-modal');
    this.chartPanel = el('chart-modal');
    this.page='species';
    this.bagTab='gear';
    this.viewer=new Specimen(el('model-view'),models,getReefMaps);
    this.gearUi=new BackpackGearUI(this);
    this.skillsUi=new SkillsUI(this);
    this.album=new Album(el('gallery'),message=>{
      const toast=el('photo-note');
      toast.textContent=message;
      toast.hidden=false;
      clearTimeout(this.timer);
      this.timer=setTimeout(()=>toast.hidden=true,2100);
    });
    for(const btn of this.panel.querySelectorAll('[data-page]')){
      btn.onclick=()=>{this.page=btn.dataset.page;this.render();};
    }
    for(const btn of this.backpackPanel.querySelectorAll('[data-page]')){
      btn.onclick=()=>{this.page=btn.dataset.page;this.render();};
    }
    for(const f of species)el('specimen').add(new Option(f.name,f.id));
    el('specimen').onchange=()=>this.specimen();
    for(const btn of this.backpackPanel.querySelectorAll('[data-bag-tab]')){
      btn.onclick=()=>{this.bagTab=btn.dataset.bagTab;this.renderBackpack();};
    }
    // Unified full-screen RPG Hub hosts Enciclopédia & Mapa panes seamlessly!
    const dexHost=el('bag-encyclopedia');
    if(dexHost && this.panel){
      const logNav=el('log-nav');
      if(logNav)dexHost.append(logNav);
      for(const sheet of [...this.panel.querySelectorAll('[data-sheet]')])dexHost.append(sheet);
    }
    const mapHost=el('bag-map');
    if(mapHost && this.chartPanel){
      const tabs=this.chartPanel.querySelector('.chart-tabs');
      const worldMap=el('world-map');
      const localChart=el('chart');
      if(tabs)mapHost.append(tabs);
      if(worldMap)mapHost.append(worldMap);
      if(localChart)mapHost.append(localChart);
    }
    this.status='Progresso local';
    this.close = el('journal-close');
    this.backpackClose = el('backpack-close');
    this.chartClose = el('chart-close');
  }

  equip(session,dive,player,boat=null){
    this.dive=dive;
    this.player=player;
    this.boat=boat;
    this.session=session;
    this.applyMods();
    this.controls=document.getElementById('tackle');
    this.hint=document.getElementById('tackle-hint');
    const setup=this.records.setup??{};
    const refresh=()=>{
      session.rig=rig(setup);
      this.applyMods();
      const names=session.rig.bait.fav.map(id=>species.find(f=>f.id===id).name);
      const reach=computeAttributes(this.records).reach;
      if(this.hint)this.hint.textContent='Atrai '+names.join(' e ')+' · '+reach.toLocaleString('pt-BR')+' m';
    };
    for(const [id,choices] of Object.entries({bait:baits,line:lines,reel:reels})){
      const select=document.getElementById(id);
      if(!select)continue;
      choices.forEach((choice,i)=>select.add(new Option(choice.name,i)));
      select.selectedIndex=choices[setup[id]]?Number(setup[id]):0;
      select.onchange=()=>{
        if(session.controlsRod)return;
        setup[id]=select.selectedIndex;
        this.records.setup=setup;
        refresh();
        this.gearUi?.renderAttrsOnly?.();
        this.save();
      };
    }
    this.syncTackleSelects=()=>{
      const cur=this.records.setup??{};
      for(const [id,choices] of Object.entries({bait:baits,line:lines,reel:reels})){
        const select=document.getElementById(id);
        if(select && 'selectedIndex' in select)select.selectedIndex=choices[cur[id]]?Number(cur[id]):0;
      }
      refresh();
    };
    refresh();
  }

  record(fish, location) {
    addCatch(this.records,fish,location);
    el('specimen').value=fish.id;
    this.save();
  }

  photograph(canvas,depth,place){
    this.album.capture(canvas,depth,place,()=>{
      this.records.photos=(this.records.photos??0)+1;
      this.save();
      if(this.panel.open)this.render();
    });
  }

  applyMods(){
    const attrs=computeAttributes(this.records);
    if(this.dive){
      this.dive.capacity=attrs.airCapacity;
      this.dive.strength=attrs.lightStrength;
      this.dive.efficiency=attrs.airEfficiency;
      this.dive.snorkelTier=attrs.snorkelTier??0;
      this.dive.maskClarity=attrs.maskClarity??0;
    }
    if(this.gearVisuals)this.gearVisuals.apply(this.records.equipment);
    if(this.player)this.player.finSpeed=attrs.finSpeed;
    if(this.boat){
      this.boat.mods={
        speedScale:attrs.boatSpeedScale,
        stability:attrs.boatStability,
        turnScale:attrs.boatTurnScale,
      };
    }
    if(this.session){
      const baseRig=this.session.rig??rig(this.records.setup??{});
      this.session.bonuses={
        reachBonus:Number((attrs.reach-baseRig.reel.reach).toFixed(2)),
        loadFactor:Number((attrs.lineLoad/baseRig.line.load).toFixed(3)),
        reserveBonus:Number((attrs.lineReserve-baseRig.line.reserve).toFixed(2)),
        attractionBonus:Number((attrs.lureAttraction-baseRig.line.attraction).toFixed(3)),
        windowBonus:attrs.biteWindowBonus,
        biteSpeedFactor:attrs.biteSpeedFactor,
        nightBonus:attrs.nightBonus,
        climateAffinity:attrs.climateAffinity,
      };
    }
  }

  unlockQuest(id){
    this.records.quests??={};
    if(this.records.quests[id])return false;
    this.records.quests[id]=true;
    this.save();
    return true;
  }

  discover(site) {
    const discoveries = this.records.discoveries ??= [];
    if (discoveries.includes(site.name)) return false;
    discoveries.push(site.name);
    this.save();
    return true;
  }

  // Observação da fauna de cenário: chamado pelos sistemas de
  // encontros e da praia quando o jogador chega perto de um animal
  // ainda não registrado. Destrava uma única vez e persiste no save.
  observe(id) {
    const entry = FAUNA_REGISTRY.find(f => f.id === id);
    if (!entry) return false;
    const observed = this.records.observed ??= {};
    if (observed[id]) return false;
    observed[id] = true;
    this.save();
    const toast = el('photo-note');
    if (toast) {
      toast.textContent = 'Novo registro · ' + entry.name + ' observado';
      toast.hidden = false;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => toast.hidden = true, 2400);
    }
    if (this.panel.open && this.page === 'fauna') this.render();
    return true;
  }

  save() {
    try {
      localStorage.setItem(key, JSON.stringify(this.records));
      this.status='Salvo neste navegador';
    } catch { this.status='Sem espaço ou acesso · Progresso só nesta sessão'; }
    el('save-state').textContent=this.status;
    el('backpack-save').textContent=this.status;
  }

  keptCount() {
    return species.reduce((sum, f) => sum + (this.records[f.id]?.kept ?? 0), 0);
  }

  specimen(){
    const f=species.find(f=>f.id===el('specimen').value);
    const record=this.records[f.id];
    const box=el('specimen-info');
    const bait=baits.find(b=>b.fav.includes(f.id));
    const tip=f.id==='Fantasma'?'Noite e crepúsculo chuvoso':f.id==='DouradoMar'?'Cardumes em dias claros':'';
    box.replaceChildren(node('h3',[f.rarity??'Comum',bait?.name,tip].filter(Boolean).join(' · ')));
    if(record){
      box.append(node('p',record.count+' capturas · Primeira em '+record.first),
        node('p','Maior peso · '+weight.format(record.best)+' kg · '+record.recordAt),
        node('p',record.longest?'Maior comprimento · '+record.longest+' cm · '+record.longestAt:'Comprimento disponível na próxima captura'));
    }else box.append(node('p','Ainda sem captura'));
    const dex=el('species-dex');
    if(dex){
      dex.replaceChildren();
      for(const item of species){
        const known=Boolean(this.records[item.id]);
        const card=document.createElement('button');
        card.type='button';
        card.className='dex-card'+(item.id===f.id?' is-active':'')+(known?'':' is-unknown');
        const thumb=this.viewer.thumbnail(item.id);
        if(thumb){
          const img=new Image();
          img.src=thumb;
          img.alt=known?item.name:'Espécie desconhecida';
          card.append(img);
        }
        const name=node('span',known?item.name:'???');
        name.className='dex-name';
        card.append(name);
        card.onclick=()=>{el('specimen').value=item.id;this.specimen();};
        dex.append(card);
      }
    }
    try{this.viewer.show(f.id);}
    catch{box.append(node('small','Visualização 3D indisponível neste navegador.'));}
  }

  render(){
    const stats=progress(this.records);
    el('rank').textContent='Nível '+stats.level;
    el('log-progress').value=stats.xp%30;
    el('xp').textContent=stats.xp+' XP · '+(30-stats.xp%30)+' para subir';
    el('save-state').textContent=this.status;
    for(const btn of this.panel.querySelectorAll('[data-page]'))btn.setAttribute('aria-pressed',String(btn.dataset.page===this.page));
    for(const sheet of this.backpackPanel.querySelectorAll('[data-sheet]'))sheet.hidden=sheet.id!==this.page;
    for(const btn of this.backpackPanel.querySelectorAll('[data-page]'))btn.setAttribute('aria-pressed',String(btn.dataset.page===this.page));
    for(const sheet of this.panel.querySelectorAll('[data-sheet]'))sheet.hidden=sheet.id!==this.page;
    if(this.page==='species'){
      el('catalog').textContent=stats.known+' / '+species.length+' capturadas';
      this.specimen();
    }else if(this.page==='fauna'){
      const observed=this.records.observed??{};
      const seen=FAUNA_REGISTRY.filter(f=>observed[f.id]).length;
      const countEl=el('fauna-count');
      if(countEl)countEl.textContent=seen+' / '+FAUNA_REGISTRY.length+' observados';
      const grid=el('fauna-dex');
      grid.replaceChildren(...FAUNA_REGISTRY.map(f=>{
        const known=Boolean(observed[f.id]);
        const card=document.createElement('article');
        card.className='dex-card fauna-card'+(known?'':' is-unknown');
        const name=node('span',known?f.name:'???');
        name.className='dex-name';
        const note=node('small',known?f.note:'Ainda não observado por aqui…');
        note.className='fauna-note';
        card.append(name,note);
        return card;
      }));
    }else if(this.page==='album')this.album.show();
    else{
      const discovered=new Set(this.records.discoveries??[]);
      const foundCount=PLACES.filter(p=>discovered.has(p.id)).length;
      const countEl=el('places-count');
      if(countEl)countEl.textContent=foundCount+' / '+PLACES.length+' descobertos';
      const habitats=el('journal-habitats');
      habitats.replaceChildren(...PLACES.map(p=>{
        const known=discovered.has(p.id);
        const card=document.createElement('article');
        card.className='place-card'+(known?'':' is-unknown');
        const img=new Image();
        img.src=placeThumbnail(p.id);
        img.alt=p.id;
        img.className='place-thumb';
        const title=node('strong',p.id);
        card.append(img,title);
        return card;
      }));
    }
  }

  renderBackpack(){
    const stats=progress(this.records);
    if(this.controls)this.controls.disabled=Boolean(this.session?.controlsRod);
    el('backpack-save').textContent=this.status;
    for(const btn of this.backpackPanel.querySelectorAll('[data-bag-tab]')){
      btn.setAttribute('aria-pressed',String(btn.dataset.bagTab===this.bagTab));
    }
    const invPane=el('bag-inventory');
    const gearPane=el('bag-gear');
    const skillsPane=el('bag-skills');
    const dexPane=el('bag-encyclopedia');
    const mapPane=el('bag-map');
    const qPane=el('bag-quests');
    if(invPane)invPane.hidden=this.bagTab!=='inventory';
    if(gearPane)gearPane.hidden=this.bagTab!=='gear';
    if(skillsPane)skillsPane.hidden=this.bagTab!=='skills';
    if(dexPane)dexPane.hidden=this.bagTab!=='encyclopedia';
    if(mapPane)mapPane.hidden=this.bagTab!=='map';
    if(qPane)qPane.hidden=this.bagTab!=='quests';
    const lvlEl=el('rpg-hub-lvl');
    const xpFill=el('rpg-hub-xp-fill');
    const xpText=el('rpg-hub-xp-text');
    if(lvlEl)lvlEl.textContent=String(stats.level);
    if(xpFill)xpFill.style.width=`${Math.round((stats.xp%30)/30*100)}%`;
    if(xpText)xpText.textContent=`XP: ${stats.xp%30} / 30`;
    const kept=this.keptCount();
    el('stock-title').textContent='Viveiro · '+kept+(kept===1?' peixe guardado':' peixes guardados');
    el('stock-hint').textContent=stats.catches+' capturas no total · Soltar preserva recordes e XP';
    el('backpack-title').textContent=this.trading?'Venda do Pescador':'Mochila';
    const subTag=this.backpackPanel.querySelector('header small.sr-only');
    if(subTag)subTag.textContent=this.trading?'ANGRA · ILHA VELHA':'ANGRA';
    if(this.trading)el('stock-hint').textContent=stats.canSell
      ?'5 peixes por 1 ponto de habilidade · '+stats.sold%5+'/5 · '+stats.available+' pontos disponíveis na mochila (B)'
      :'Todos os pontos de habilidade já foram alcançados.';
    const stock=el('stock');
    stock.replaceChildren();
    for(const f of species){
      const r=this.records[f.id];
      if(!r?.kept)continue;
      const rarityLabel=f.rarity??'Comum';
      const card=document.createElement('article');
      card.className='rpg-slot '+rarityClass(rarityLabel);
      const count=node('span','×'+r.kept);
      count.className='slot-badge';
      card.append(count);
      const thumb=this.viewer.thumbnail(f.id);
      if(thumb){
        const img=new Image();
        img.src=thumb;
        img.alt=f.name;
        img.className='slot-thumb';
        card.append(img);
      }
      const title=node('strong',f.name);
      const meta=node('small',rarityLabel);
      const rec=node('small',r.best?'Recorde · '+weight.format(r.best)+' kg':'Sem peso registrado');
      rec.className='slot-record';
      const release=node('button','Soltar um');
      release.onclick=()=>{r.kept--;this.save();this.renderBackpack();};
      card.append(title,meta,rec,release);
      if(this.trading){
        release.textContent='Vender um';
        release.disabled=!stats.canSell;
        release.onclick=()=>{
          if(sellFish(this.records,f.id)){this.save();this.renderBackpack();}
        };
      }
      stock.append(card);
    }
    if(!stock.children.length){
      const empty=node('p','Viveiro vazio · Os peixes que você pescar aparecerão aqui.');
      empty.className='stock-empty';
      stock.append(empty);
    }
    if(this.bagTab==='gear')this.gearUi?.render();
    if(this.bagTab==='skills')this.skillsUi?.render();
    if(this.bagTab==='encyclopedia')this.render();
    if(this.bagTab==='map'){
      this.chart??=new DiveChart();
      this.chart.travel=this.travel;
      this.chart.river=this.river;
      this.chart.open(this.camera,this.records);
    }
    if(this.bagTab==='quests')this.renderQuestsHub();
  }

  renderQuestsHub(){
    const host=el('bag-quests');
    if(!host)return;
    const snap=this.questProvider?.();
    if(!snap){
      host.innerHTML='<div class="rpg-qhub-empty"><h3>Diário de Missões</h3><p>Inicie o modo história para acompanhar suas missões e moradores de Vila Velha.</p></div>';
      return;
    }
    const pct=Math.round((snap.doneCount/Math.max(1,snap.totalCount))*100);
    const stepsHtml=snap.allSteps.map((txt,i)=>{
      const done=i<snap.stage,cur=i===snap.stage;
      return `<li class="qhub-step${done?' is-done':cur?' is-cur':''}" title="${txt}">${done?'✓':'◆'} ${snap.shortSteps[i]}</li>`;
    }).join('');
    const cardsHtml=snap.stage>=7
      ? snap.villagers.map(v=>{
        const pill=['Nova','Ativa','Entregar','Feita'][v.status]??'Nova';
        const pillCls=v.status===3?' is-done':v.status===2?' is-ready':'';
        return `<article class="qhub-card${snap.tracked===v.id?' is-tracked':''}${v.status===3?' is-done':''}">
          <div class="qhub-card-head">
            <span class="qhub-avatar" style="background:${v.color}">${v.name.split(' ').pop()[0]}</span>
            <div><strong>${v.name}</strong><small>${v.title}</small></div>
            <span class="qhub-pill${pillCls}">${pill}</span>
          </div>
          <p>${v.desc}</p>
          <div class="qhub-card-foot">
            <span class="qhub-reward">★ ${v.reward}</span>
            ${v.status<3?`<button type="button" data-track="${v.id}">${snap.tracked===v.id?'✓ Ativa':'Rastrear'}</button>`:''}
          </div>
        </article>`;
      }).join('')
      : '<p class="qhub-locked">Chegue à Ilha Velha para conhecer Dona Zefa, Seu Firmino, Dona Lourdes e Marina.</p>';
    host.innerHTML=`
      <div class="qhub-grid">
        <div class="qhub-col">
          <div class="qhub-section-head"><span>HISTÓRIA PRINCIPAL</span><strong>${snap.doneCount} / ${snap.totalCount} concluídas</strong></div>
          <div class="qhub-prog"><i style="width:${pct}%"></i></div>
          <div class="qhub-hero-card">
            <small>${snap.stage>=8?'VILA VELHA':'ETAPA '+(snap.stage+1)+' DE 8'}</small>
            <h3>${snap.objective}</h3>
          </div>
          <ul class="qhub-steps">${stepsHtml}</ul>
        </div>
        <div class="qhub-col">
          <div class="qhub-section-head"><span>SOCIAL · MORADORES DE VILA VELHA</span><small>4 habitantes</small></div>
          <div class="qhub-villagers">${cardsHtml}</div>
        </div>
      </div>`;
    for(const btn of host.querySelectorAll('[data-track]')){
      btn.onclick=()=>{this.onTrackQuest?.(btn.dataset.track);this.renderQuestsHub();};
    }
  }

  show(camera){
    this.camera=camera;
    this.bagTab='encyclopedia';
    if(!this.backpackPanel.open)this.backpackPanel.showModal();
    this.renderBackpack();
    this.backpackClose?.focus();
  }

  showQuests(camera){
    this.camera=camera;
    this.bagTab='quests';
    if(!this.backpackPanel.open)this.backpackPanel.showModal();
    this.renderBackpack();
    this.backpackClose?.focus();
  }

  showBackpack(camera,trading=false){
    this.trading=trading;
    this.camera=camera;
    if(!this.backpackPanel.open)this.backpackPanel.showModal();
    this.renderBackpack();
    this.backpackClose?.focus();
  }

  showChart(camera){
    this.camera=camera;
    this.bagTab='map';
    if(!this.backpackPanel.open)this.backpackPanel.showModal();
    this.renderBackpack();
    this.backpackClose?.focus();
  }
}
