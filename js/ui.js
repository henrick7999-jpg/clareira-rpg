// HUD (metal escuro + filete dourado) e laço principal
const cv=document.getElementById('game'),ctx=cv.getContext('2d');
const $=id=>document.getElementById(id);
const resize=()=>{const d=Math.min(2,devicePixelRatio||1);G.w=innerWidth;G.h=innerHeight;cv.width=G.w*d;cv.height=G.h*d;cv.style.width=G.w+'px';cv.style.height=G.h+'px';ctx.setTransform(d,0,0,d,0,0);};
addEventListener('resize',resize);resize();Scenery.build();
const hero=new Hero();
Stage.load(1);
Controls.init(cv,hero);
// durante a transição de etapa os comandos são ignorados (fase de captura: chega antes dos outros ouvintes)
for(const ev of ['keydown','pointerdown'])addEventListener(ev,e=>{if(Stage.busy){e.preventDefault();e.stopImmediatePropagation();}},true);
// etapa atual, discreta, logo abaixo do título da missão (aparece mesmo com a missão recolhida)
$('questHead').insertAdjacentHTML('afterend','<div id="stage" style="margin-top:4px;font-size:11px;color:#cfd8e8"></div>');

// ícones desenhados em canvas, sem arquivos externos
const ICONS={
  potion:c=>{poly(c,[[13,4],[19,4],[19,11],[25,19],[23,28],[9,28],[7,19],[13,11]],'#d9e6f2',2);poly(c,[[9,19],[23,19],[22,26],[10,26]],'#e8564a',0);blob(c,16,4,4,2.5,'#a5793f',1.5);},
  scroll:c=>{poly(c,[[8,6],[24,6],[24,26],[8,26]],'#f0dfb4',2);for(const y of [6,26])blob(c,16,y,11,3,'#c9a45c',1.5);poly(c,[[17,9],[12,17],[16,17],[14,24],[21,14],[17,14]],'#d9602f',1);},
  attack:c=>{poly(c,[[24,3],[29,3],[29,8],[13,24],[8,19]],'#e6eefc',2);limb(c,[{x:5,y:18},{x:14,y:27}],2.5,'#d8ad55');limb(c,[{x:9,y:23},{x:4,y:28}],2.5,'#8a6b4a');},
  skill:c=>{c.lineCap='round';for(const [w,col] of [[8,INK],[4,'#9fe4ff']]){c.strokeStyle=col;c.lineWidth=w;c.beginPath();c.arc(16,16,10,.4,5.2);c.stroke();}poly(c,[[21,2],[29,10],[19,11]],'#9fe4ff',1.5);},
  crush:c=>{poly(c,[[13,2],[19,2],[19,16],[24,16],[16,25],[8,16],[13,16]],'#ffd08a',2);limb(c,[{x:3,y:29},{x:11,y:26},{x:16,y:30},{x:21,y:26},{x:29,y:29}],1.6,'#ff8a4a');},
  dash:c=>{for(const x of [3,13])poly(c,[[x,7],[x+7,7],[x+15,16],[x+7,25],[x,25],[x+8,16]],'#cfe0ff',2);}
};
const slotHtml=(id,key,icon,label)=>`<button class="slot" id="${id}" aria-label="${label}" title="${label}">${icon?`<canvas width="32" height="32" data-icon="${icon}"></canvas>`:''}<kbd>${key}</kbd><em></em><span class="nm">${label.split(' ')[0]}</span></button>`;
$('quick').innerHTML=Items.slots.map((s,i)=>slotHtml('item'+i,i+1,s&&s.id,s?s.name:'Vazio')).join('');
$('actions').innerHTML=slotHtml('bNext','Tab','','Próximo alvo')+slotHtml('bSkill','Q','skill','Giro cortante')+slotHtml('bCrush','R','crush','Armor Crush')+slotHtml('bDash','E','dash','Esquiva (Espaço)')+slotHtml('bAtk','F','attack','Atacar');
$('bNext').insertAdjacentHTML('afterbegin','<span>Alvo</span>');$('bNext').querySelector('.nm').remove();$('bCrush').querySelector('.nm').textContent='Crush';
for(const k of document.querySelectorAll('canvas[data-icon]'))ICONS[k.dataset.icon](k.getContext('2d'));
// pointerdown: responde na hora, aceita multitoque e não rouba o foco do teclado
const press=(id,fn)=>$(id).addEventListener('pointerdown',e=>{e.preventDefault();fn();});
press('bAtk',()=>Controls.attack());press('bSkill',()=>hero.skill());press('bCrush',()=>hero.crushStart());press('bDash',()=>hero.dashStart());press('bNext',()=>Controls.nextTarget());
Items.slots.forEach((s,i)=>press('item'+i,()=>Items.use(i,hero)));
press('attrBtn',()=>$('attrs').classList.toggle('open'));
// seleção de personagem (botão ou tecla G): troca na hora, sem reiniciar nada
function toggleGender(){if(!hero.dying)hero.setGender(hero.gender==='f'?'m':'f');}
press('genderBtn',toggleGender);
press('questHead',()=>$('quest').classList.toggle('closed'));
if(innerWidth<700||innerHeight<500)$('quest').classList.add('closed');
$('attrs').addEventListener('pointerdown',e=>{e.preventDefault();if(e.target.dataset.k)hero.spend(e.target.dataset.k);if(e.target.dataset.vis)Vivid.toggle();if(e.target.dataset.hero)Vivid.toggleHero();if(e.target.dataset.scene)Lush.toggle();});
// gesto (B no teclado, toque no retrato no celular) e estilo visual (V): teclas que o jogo não usava
press('vitals',()=>Vivid.emote(hero));
addEventListener('keydown',e=>{if(e.repeat||Stage.busy)return;if(e.code==='KeyB')Vivid.emote(hero);if(e.code==='KeyV')Vivid.toggle();if(e.code==='KeyH')Vivid.toggleHero();});

// só toca no DOM quando o valor muda
const cache={};
const set=(id,key,fn)=>{if(cache[id]!==key){cache[id]=key;fn($(id));}};
const bar=(cls,v,m,label)=>`<div class="bar ${cls}"><i style="width:${clamp(100*v/m,0,100)}%"></i><b>${label}</b></div>`;
const cool=(id,v,max,extra='')=>{const p=Math.round(100*v/max);set(id,p+'|'+extra,el=>{el.style.setProperty('--cd',p+'%');el.querySelector('em').textContent=extra;});};
function ui(){
  const hp=Math.max(0,Math.ceil(hero.hp)),boost=Math.ceil(hero.boost);
  set('vitals',[hp,hero.maxHp,hero.xp,hero.level,hero.stamina,boost].join(),el=>{
    // nível no medalhão, com o anel mostrando a experiência
    el.innerHTML=`<div class="lvl" style="--xp:${Math.round(100*hero.xp/hero.nextXp)}%" title="XP ${hero.xp}/${hero.nextXp}"><b>${hero.level}</b></div><div class="info">`+
      `<header><strong>Vigia</strong>${boost?`<span class="buff">Boost ${boost}s</span>`:`<small>XP ${hero.xp}/${hero.nextXp}</small>`}</header>`+
      bar('hp',hp,hero.maxHp,`${hp}/${hero.maxHp}`)+`<div class="bar st" title="Stamina ${hero.stamina}/100"><i style="width:${hero.stamina}%"></i></div></div>`;});
  set('attrBtn',hero.points,el=>{el.textContent=hero.points?`Atributos +${hero.points}`:'Atributos';el.classList.toggle('hot',!!hero.points);});
  set('attrs',JSON.stringify([hero.attr,hero.points,VISUAL.mode,VISUAL.hero,VISUAL.scene]),el=>{
    el.innerHTML=`<small>Pontos: ${hero.points}</small>`+Object.entries(hero.attr).map(([k,v])=>`<div><span>${k} ${v}</span><button data-k="${k}" ${hero.points?'':'disabled'}>+</button></div>`).join('')+
      `<button data-vis="1" style="width:100%;margin-top:7px" title="Trocar estilo visual (V)">Visual: ${Vivid.on?'Vivo':'Clássico'}</button>`+
      (Vivid.on?`<button data-hero="1" style="width:100%;margin-top:7px" title="Trocar o herói (H)">Herói: ${VISUAL.hero==='3d'?'3D':'Pintado'}</button><button data-scene="1" style="width:100%;margin-top:7px" title="Trocar o cenário">Cenário: ${VISUAL.scene==='lush'?'Bosque':'Quente'}</button>`:'');});
  set('genderBtn',hero.gender,el=>{el.textContent=hero.gender==='f'?'♀ Feminino':'♂ Masculino';});
  const left=Stage.mobs.filter(m=>m.alive).length,done=Stage.state==='done';
  set('stage',[Stage.n,Stage.state,left].join(),el=>{
    el.textContent=done?`${Stage.name} · concluída`:Stage.state==='open'?`Etapa ${Stage.n}/${Stage.total} · passagem aberta ▲`:`${Stage.name} · ${Stage.n}/${Stage.total} · restam ${left}`;
    el.style.color=done?'#ffe08a':Stage.state==='open'?'#9dffc4':'#cfd8e8';});
  const t=hero.target;
  set('target',t?[t.name,t.hp].join():'',el=>{
    el.hidden=!t;if(t)el.innerHTML=`<header><small>Nv ${t.lvl}</small><strong>${t.name}</strong></header>`+bar('hp',t.hp,t.max,`${Math.max(0,t.hp)}/${t.max}`);});
  set('questBody',[Math.min(Quest.kills,Quest.goal),Quest.hasPage,!!Quest.page,Quest.used,Quest.done].join(),el=>{
    const li=(ok,txt)=>`<li class="${ok?'ok':''}">${txt}</li>`;
    if(Quest.done)$('quest').classList.add('closed');
    el.innerHTML=Quest.done?'<li class="ok">Concluída! Recompensa recebida.</li>':
      li(Quest.kills>=Quest.goal,`Derrote monstros ${Math.min(Quest.kills,Quest.goal)}/${Quest.goal}`)+
      li(Quest.hasPage,Quest.page?'Pegue a página no chão':'Colete a página da Biblioteca')+
      li(Quest.used,'Use um consumível (1 ou 2)');});
  Items.slots.forEach((s,i)=>cool('item'+i,s?s.cd:0,s?s.max:1,s?'×'+s.n:''));
  cool('bSkill',hero.cd,hero.cooldown,hero.cd>0?hero.cd.toFixed(1):'');
  cool('bCrush',hero.crushCd,PHYS.crushCd,hero.crushCd>0?hero.crushCd.toFixed(1):'');
  cool('bDash',hero.dashCd,2.2,hero.dashCd>0?hero.dashCd.toFixed(1):'');
}

let prev=performance.now();
function step(dt){
  if(G.stop>0){G.stop-=dt;dt=0;} // hit-stop
  G.t+=dt;
  if(Stage.busy){Stage.update(dt,hero);return dt;} // mundo parado: nada de dano, recarga ou veneno no meio da troca
  Controls.update(dt);hero.update(dt);Items.update(dt);
  for(const m of G.mobs)m.update(dt,hero);
  Quest.update(hero);Stage.update(dt,hero);Zones.update(dt,hero);
  G.cam.x=damp(G.cam.x,hero.x,6,dt);G.cam.z=damp(G.cam.z,hero.z,6,dt);
  // perto do alvo a câmera assenta de vez, sem ficar rastejando em fração de pixel
  if(Math.abs(G.cam.x-hero.x)<.3)G.cam.x=hero.x;if(Math.abs(G.cam.z-hero.z)<.3)G.cam.z=hero.z;clampCam();
  G.shake=Math.max(0,(G.shake||0)-dt);
  return dt;
}
// só desenha monstros perto da tela (os projéteis e áreas de golpe vão junto)
function onScreen(m){const s=toScreen(m.x,m.z),v=CAMERA.view();return s.x>v.l-280&&s.x<v.r+280&&s.y>v.t-200&&s.y<v.b+280;}
// minimapa no próprio canvas, logo abaixo da missão (não mexe no layout da HUD)
const Minimap={base:null,y:0,at:0,
  size(){return G.w<700||G.h<500?84:150;},
  draw(c){
    const w=this.size(),h=w/2,k=w/2/G.R;
    if(!this.base||this.base.width!==w*2){ // fundo fixo: terreno, lagos e zonas
      this.base=sprite(w*2,h*2,g=>{g.scale(2,2);g.translate(w/2,h/2);g.scale(k,k/2);
        g.beginPath();g.moveTo(-G.R,0);g.lineTo(0,-G.R);g.lineTo(G.R,0);g.lineTo(0,G.R);g.closePath();g.fillStyle='rgba(14,22,34,.82)';g.fill();g.lineWidth=1.5/k;g.strokeStyle='#c29a5a';g.stroke();g.clip();
        g.fillStyle='#2f6d86';for(const [x,z,r] of MAP.lakes){g.beginPath();g.arc(x,z,r,0,7);g.fill();}
        for(const z of WORLD.zones){g.beginPath();g.arc(z.x,z.z,z.r,0,7);g.globalAlpha=.3;g.fillStyle=z.color;g.fill();g.globalAlpha=1;g.strokeStyle=z.color;g.lineWidth=1/k;g.stroke();}
        g.strokeStyle='#8a93a6';g.lineWidth=2/k;for(const [x0,x1,z] of WORLD.roads){g.beginPath();g.moveTo(x0,z);g.lineTo(x1,z);g.stroke();}});
    }
    if(G.t>=this.at){this.at=G.t+.4;this.y=$('quest').getBoundingClientRect().bottom+8;}
    const x=G.w-w-10,y=this.y,dot=(p,r,color)=>{c.beginPath();c.arc(x+w/2+p.x*k,y+h/2+p.z*k/2,r,0,7);c.fillStyle=color;c.fill();};
    c.drawImage(this.base,x,y,w,h);
    for(const m of G.mobs)if(m.alive&&dist(m,hero)<760)dot(m,m===hero.target?2.8:1.8,m===hero.target?'#ffd23f':'#ff5a5a');
    if(Stage.state==='open')dot(STAGE.gate,3,'#9dffc4');
    if(Quest.page)dot(Quest.page,2.6,'#ffd766');
    dot(hero,3.4,'#0b0f1a');dot(hero,2.3,'#ffffff');
  }
};
cv.addEventListener('wheel',e=>{e.preventDefault();CAMERA.set(CAMERA.zoom*(e.deltaY>0?.92:1.087));},{passive:false});
function draw(dt){
  ctx.fillStyle='#39486a';ctx.fillRect(0,0,G.w,G.h);
  ctx.save();if(G.shake>0)ctx.translate(Math.round((Math.random()-.5)*G.shake*24),Math.round((Math.random()-.5)*G.shake*18));
  Scenery.drawGround(ctx);
  const near=G.mobs.filter(onScreen);
  for(const m of near)if(m.alive)m.telegraph(ctx);
  Controls.drawMarkers(ctx);
  const list=Scenery.props.map(p=>({z:p.z,f:()=>Scenery.drawProp(ctx,p,hero)}));
  list.push({z:hero.z,f:()=>hero.draw(ctx)});
  list.push({z:STAGE.gate.z,f:()=>Scenery.drawGate(ctx)});
  for(const m of near)list.push({z:m.z,f:()=>m.draw(ctx)});
  for(const e of Zones.exits())list.push({z:e.z,f:()=>Zones.drawExit(ctx,e)});
  if(Quest.page)list.push({z:Quest.page.z,f:()=>Quest.drawPage(ctx)});
  list.sort((a,b)=>a.z-b.z).forEach(o=>o.f());
  drawFx(ctx,dt);Scenery.drawMotes(ctx);ctx.restore();
  Zones.drawBanner(ctx);Minimap.draw(ctx);
  if(Stage.busy){ // escurece, troca de etapa no escuro e volta
    const k=clamp(Stage.t/STAGE.fade,0,1),a=Stage.state==='leaving'?k:1-k;
    ctx.save();ctx.globalAlpha=a;ctx.fillStyle='#0b0f1a';ctx.fillRect(0,0,G.w,G.h);
    ctx.fillStyle='#ffe9a8';ctx.textAlign='center';ctx.font='900 26px Trebuchet MS';
    ctx.fillText('Etapa '+(Stage.state==='leaving'?Stage.n+1:Stage.n),G.w/2,G.h/2);ctx.restore();
  }
}
function frame(now){
  const dt=step(clamp((now-prev)/1000,0,.05));prev=now;
  draw(dt);ui();requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
