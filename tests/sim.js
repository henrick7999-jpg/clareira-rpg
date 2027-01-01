// Teste de fumaça sem navegador: node tests/sim.js
// Carrega os scripts na ordem do index.html, com DOM e canvas falsos e sorteio fixo, e roda o jogo quadro a quadro.
const fs=require('fs'),vm=require('vm'),path=require('path'),root=path.join(__dirname,'..');

// objeto que aceita qualquer chamada: serve de canvas, contexto e elemento
const any=()=>{const store={};return new Proxy(function(){},{
  get:(_,k)=>k in store?store[k]:k===Symbol.toPrimitive?()=>0:typeof k==='symbol'||k==='then'?undefined:(store[k]=any()),
  set:(_,k,v)=>(store[k]=v,true),apply:()=>any()});};
const loose=o=>new Proxy(o,{get:(t,k)=>k in t||typeof k==='symbol'?t[k]:(t[k]=any())});
const canvas=()=>{
  const ctx=any();ctx.getTransform=()=>({a:1,b:0,c:0,d:1,e:0,f:0});
  ctx.createImageData=(w,h)=>({width:Math.ceil(w),height:Math.ceil(h),data:new Uint8ClampedArray(Math.ceil(w)*Math.ceil(h)*4)});
  ctx.getImageData=(x,y,w,h)=>ctx.createImageData(w,h);
  const el=loose({width:1,height:1,style:{},dataset:{},children:[],innerHTML:'',getContext:()=>ctx,addEventListener(){},setPointerCapture(){},appendChild(){},
    classList:{add(){},remove(){},toggle(){}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100,bottom:80}),querySelector:()=>canvas()});
  ctx.canvas=el;return el;
};
const els={},byId=id=>els[id]||(els[id]=Object.assign(canvas(),{firstElementChild:canvas()}));
let seed=12345;const math=Object.create(Math);math.random=()=>(seed=seed*16807%2147483647)/2147483647;
const box={console,Math:math,URLSearchParams,setTimeout:()=>0,clearTimeout(){},innerWidth:1280,innerHeight:720,devicePixelRatio:1,
  document:{getElementById:byId,createElement:canvas,body:canvas(),querySelector:()=>canvas(),querySelectorAll:()=>[]},
  localStorage:{getItem:()=>null,setItem(){}},location:{search:''},matchMedia:()=>({matches:false}),addEventListener(){},requestAnimationFrame:()=>0,
  performance:{now:()=>0},HTMLCanvasElement:function(){},
  // imagem falsa com o tamanho real do PNG: assim o teste usa as mesmas folhas do herói que o jogo
  Image:function(){const img={};Object.defineProperty(img,'src',{set(url){
    let head;try{head=fs.readFileSync(path.join(root,url));}catch(e){if(img.onerror)img.onerror();return;}
    [img.width,img.height]=url.endsWith('.webp')?[head.readUIntLE(24,3)+1,head.readUIntLE(27,3)+1]:[head.readUInt32BE(16),head.readUInt32BE(20)];if(img.onload)img.onload();}});return img;}};
box.window=box;vm.createContext(box);
for(const [,src] of fs.readFileSync(path.join(root,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g))
  vm.runInContext(fs.readFileSync(path.join(root,src),'utf8'),box,{filename:src});

vm.runInContext(`(()=>{
const fails=[],check=(ok,name,info='')=>{console.log((ok?'ok    ':'FALHA ')+name+(info?'  '+info:''));if(!ok)fails.push(name);};
const frame=(dt=1/60)=>step(dt),run=n=>{for(let i=0;i<n;i++)frame();};
const inside=e=>Math.abs(e.x)+Math.abs(e.z)<=G.R;
const reset=(x,z)=>Object.assign(hero,{x,z,vx:0,vz:0,dest:null,target:null,engage:false,atk:null,crush:null,crushPose:0,spin:0,dash:0,combatT:0,walking:false,gait:0,lunge:null,stuck:0});
run(300);
check(Vivid.ready(hero)&&!!hero.sheet.ribbons,'folhas do herói carregadas (modo vivid)');
check(VISUAL.hero==='painted'&&hero.sheet===Vivid.sheets[hero.gender].calm,'herói pintado é o padrão');
Vivid.setHero('3d');
for(const g of ['f','m']){hero.setGender(g);frame();const s=Vivid.sheets3d[g];
  check(!!s.calm&&!!s.combat&&hero.sheet===s.calm,'folhas 3D carregadas e em uso ('+g+')');
  hero.attack();frame();check(hero.sheet===s.combat,'atacar saca a espada ('+g+')');
  const seen=new Set();for(let i=0;i<90;i++){if(i%8===0)hero.attack();frame();seen.add(hero.pose().anim);}
  check(['attack','attack2','attack3'].every(k=>seen.has(k)),'sequência usa três golpes diferentes ('+g+')',[...seen].join(' '));
  hero.atk=null;hero.queued=false;run(60*6);check(hero.sheet===s.calm,'volta ao modo fora de combate ('+g+')');}
const model=hero.sheet;Vivid.toggleHero();
check(!!hero.sheet.anchors&&!model.anchors,'troca entre herói 3D e pintado');
check(['stride','strideDir'].every(k=>JSON.stringify(hero.sheet[k])===JSON.stringify(model[k])),'pintado no mesmo ritmo de passada do 3D');
for(const s of [Vivid.sheets.m.calm,Vivid.sheets.m.combat,Vivid.sheets.f.calm,Vivid.sheets.f.combat])for(const a in s.frames)for(const d in s.dirs)
  if(s.anchors[s.rows[a]+s.dirs[d]]?.length!==s.frames[a])check(false,'âncoras das fitas',a+' '+d);
const solids=G.solids.length,things=Scenery.props.length,old=VISUAL.scene;Lush.toggle();const warmSolids=G.solids.length,extra=Scenery.props.filter(p=>p.reed).length;Lush.toggle();
check(old==='lush'&&!extra&&warmSolids===solids-9&&G.solids.length===solids&&Scenery.props.length===things,'troca de cenário devolve os mesmos itens e obstáculos',solids+' obstáculos');
const cityCentre={x:0,z:40};collide(cityCentre,hero.r);check(Math.hypot(cityCentre.x,cityCentre.z-40)<1,'ponto de retorno livre de obstáculos');
const everyone=G.mobs.slice();

// 1. rotas por clique, sem monstros (e sem troca de etapa: sem eles a passagem abre e teleporta o herói)
const stageUpdate=Stage.update;Stage.update=()=>{};
G.mobs.length=0;
let n=0,arrived=0,hung=0,bad=0,blocked=0,slide=0,slideMax=0;
while(n<300){
  const p={x:(Math.random()*2-1)*G.R,z:(Math.random()*2-1)*G.R};
  if(Math.abs(p.x)+Math.abs(p.z)>G.R-100||MAP.sdf(p.x,p.z)<40)continue;
  collide(p,hero.r);reset(p.x,p.z);
  const q={x:p.x+(Math.random()-.5)*700,z:p.z+(Math.random()-.5)*700};collide(q,hero.r);hero.dest=q;n++;
  let t=0;
  while(hero.dest&&t++<900){
    const bx=hero.x,bz=hero.z;frame();
    if(!Number.isFinite(hero.x+hero.z)||!inside(hero))bad++;
    if(MAP.sdf(hero.x,hero.z)<0)blocked++;
    const moved=Math.hypot(hero.x-bx,(hero.z-bz)/1.4);
    if(!hero.walking&&moved>.5){slide++;slideMax=Math.max(slideMax,moved);}
  }
  if(t>900)hung++;else if(Math.hypot(hero.x-q.x,(hero.z-q.z)/1.4)<3)arrived++;
}
check(!hung,'rotas sem travar por mais de 15 s',hung+' travadas');
check(!bad,'posição sempre válida e dentro do mapa',bad+' quadros ruins');
check(!blocked,'herói nunca entra nos lagos',blocked+' quadros');
check(arrived>=n*.95,'pelo menos 95% das rotas chegam ao destino',arrived+'/'+n);
// até 2px num quadro é o primeiro ou o último passo, invisível
check(slideMax<2,'sem deslizar sem passada',slide+' quadros, maior '+slideMax.toFixed(2)+'px');

Stage.update=stageUpdate;

// 2. monstros: atacam, desistem na coleira e voltam para casa (sem laço)
const hit=hero.takeHit;hero.takeHit=()=>{};
let noAttack=0,noReturn=0,warped=0;
for(const m of everyone){
  G.mobs.length=0;G.mobs.push(m);m.spawn();reset(m.home.x+90,m.home.z);
  let t=0;while(m.state!=='wind'&&t++<360)frame();
  if(m.state!=='wind')noAttack++;
  m.spawn();reset(0,40); // herói na cidade: não é alvo
  m.x=m.home.x+m.leash+30;m.set('chase');
  t=0;let saw=false,last=0;
  while(t++<660&&!(saw&&m.state==='idle')){frame();if(m.state==='return'){saw=true;last=m.t;}}
  if(!saw||m.state!=='idle')noReturn++;else if(last>9)warped++;
}
check(!noAttack,'monstro perto do herói chega a atacar',noAttack+' não atacaram');
check(!noReturn,'monstro além da coleira volta e descansa',noReturn+' presos');
check(!warped,'volta andando, sem precisar ser teleportado',warped+' teleportados');
G.mobs.length=0;G.mobs.push(...everyone);everyone.forEach(m=>m.spawn());
const h=everyone[0].home;reset(h.x+60,h.z);run(60*60);
check(G.mobs.every(m=>Number.isFinite(m.x+m.z)&&inside(m)),'um minuto cercado: monstros em posição válida');
hero.takeHit=hit;

// 3. estado de combate
G.mobs.length=0;reset(0,40);run(30);
hero.attack();frame();const a=hero.combatT;run(240);const b=hero.combatT;hero.attack();frame();const c=hero.combatT;run(60*7);
check(a>4.9&&b>0&&b<2&&c>4.9&&hero.combatT===0,'combate entra, renova e sai sozinho',[a,b,c,hero.combatT].map(v=>v.toFixed(2)).join(' '));
hero.hp=1;hero.takeHit(99);check(!!hero.dying,'dano letal inicia a morte');run(200);
check(!hero.dying&&hero.hp===hero.maxHp&&hero.combatT===0,'renasce com vida cheia e fora de combate');

// 4. ordem de desenho: tudo do fundo para a frente
G.mobs.push(everyone[0]);everyone[0].spawn();reset(60,-380);Object.assign(everyone[0],{x:100,z:-330});G.cam.x=0;G.cam.z=-380;
const order=[],spy=(o,k,z)=>{const f=o[k];o[k]=function(...args){order.push(z(...args));return f.apply(this,args);};return ()=>{o[k]=f;};};
const undo=[spy(Scenery,'drawProp',(c,p)=>({k:'prop',z:p.z})),spy(hero,'draw',()=>({k:'heroi',z:hero.z})),spy(everyone[0],'draw',()=>({k:'inimigo',z:everyone[0].z}))];
draw(0);undo.forEach(u=>u());
check(order.every((o,i)=>!i||order[i-1].z<=o.z)&&['prop','heroi','inimigo'].every(k=>order.some(o=>o.k===k))&&order.some(o=>o.z===-455),
  'Y-sorting de herói, árvores, templo e inimigo',order.length+' itens');

// 5. zoom travado nos limites
const hi=CAMERA.set(9),lo=CAMERA.set(.01);CAMERA.set(1);
check(hi<=CAMERA.max&&lo>=CAMERA.min,'zoom dentro dos limites',lo+' a '+hi);

// 6. fitas: mesma inércia em 30 e em 120 quadros por segundo
const ribbon=fps=>{
  const sheet={rows:{idle:0},dirs:{side:0},frames:{idle:1},anchors:[[[64,30,64,70]]],scale:1,ax:64,ay:116,fh:128,fw:128};
  const fake={gender:'m',x:0,z:0,bob:0,sheet,flex:()=>({torso:0,drag:0,legs:1})},pose={anim:'idle',dir:'side',frame:0,flip:false};
  Vivid.tails=null;G.t=100;Vivid.at=100;Vivid.sim(fake,pose,{x:0,y:0});
  const out=[];
  for(let i=1;i<=fps*2;i++){ // anda 1 s e para
    G.t=100+i/fps;fake.x=Math.min(1,i/fps)*170;Vivid.sim(fake,pose,{x:fake.x,y:0});
    if(i%(fps/10)===0){const t=Vivid.tails[0].pts;out.push(t[t.length-1].x-fake.x);}
  }
  return out;
};
const slow=ribbon(30),fast=ribbon(120),gap=Math.max(...slow.map((v,i)=>Math.abs(v-fast[i])));
check(gap<3,'fitas independentes do FPS','maior diferença '+gap.toFixed(1)+'px');

console.log(fails.length?'\\n'+fails.length+' falha(s)':'\\ntudo certo');
this.failed=fails.length;
}).call(this);`,box);
process.exit(box.failed?1:0);
