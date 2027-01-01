// Regiões do mundo: só dados e regras de área. Coordenadas do mundo (x,z), nunca de tela.
// Para criar uma cidade ou região nova, acrescente um item aqui (kind: 'safe' | 'farm' | 'party').
const WORLD={
  R:1650, // meio-diagonal do losango
  // cada lago é a união de círculos [x, z, raio]
  lakes:[[-900,600,130],[-780,690,90],[820,-560,140],[940,-620,90],[250,610,130],[-320,590,110],[1000,540,110]],
  roads:[[-700,-190,40],[190,700,40]], // [x inicial, x final, z]
  zones:[
    {id:'city',kind:'safe',name:'Refúgio da Clareira',note:'Zona segura',color:'#8fd6ff',x:0,z:-30,r:480,
      shrine:{x:0,z:40,r:80,heal:.15}, // cura por segundo, em fração da vida máxima
      exits:[{x:-470,z:40,to:'farm'},{x:470,z:40,to:'party'}]},
    {id:'farm',kind:'farm',name:'Campos de Caça',note:'Farm',color:'#9dffc4',x:-1020,z:60,r:430,leash:340,
      start:{x:-640,z:60},gate:{x:-1020,z:-330},
      // etapas: [tipo, x, z]
      waves:[
        [['sentinel',-960,-150],['sentinel',-980,290],['oracle',-1240,60],['oracle',-1220,-180],['cinder',-1280,310]],
        [['sentinel',-930,60],['sentinel',-1050,-140],['sentinel',-1010,330],['oracle',-1250,150],['oracle',-1200,-210],['cinder',-1330,-40]],
        [['sentinel',-920,-120],['sentinel',-940,250],['sentinel',-1110,90],['oracle',-1300,200],['oracle',-1180,-200],['cinder',-1340,-60],['cinder',-1120,360]]
      ]},
    {id:'party',kind:'party',name:'Ruína do Conclave',note:'Zona de Party · risco alto',color:'#ff9a6a',x:1020,z:0,r:430,leash:420,aggro:240,
      spawns:[['sentinel',850,-130],['sentinel',850,140],['sentinel',1050,0],['sentinel',1230,-170],['oracle',1080,-250],
        ['oracle',1100,240],['oracle',1310,0],['cinder',1010,140],['cinder',1260,180],['sentinel',960,-280]]}
  ]
};
const Zones={
  margin:130, // monstros não chegam perto da borda segura (fica além do alcance do herói)
  byId:id=>WORLD.zones.find(z=>z.id===id),
  at(p){return WORLD.zones.find(z=>Math.hypot(p.x-z.x,p.z-z.z)<z.r)||null;},
  safe(p){return this.at(p)?.kind==='safe';},
  keepOut(m){
    for(const z of WORLD.zones){if(z.kind!=='safe')continue;
      const dx=m.x-z.x,dz=m.z-z.z,d=Math.hypot(dx,dz)||1,min=z.r+this.margin;if(d<min){m.x=z.x+dx/d*min;m.z=z.z+dz/d*min;}}
  },
  current:undefined,banner:null,healing:0,
  update(dt,hero){
    const z=this.at(hero);
    if(z!==this.current){this.current=z;if(z)this.banner={zone:z,t:0};}
    if(this.banner&&(this.banner.t+=dt)>3)this.banner=null;
    // santuário de retorno: cura aos poucos e tira o veneno
    const s=z&&z.shrine;
    if(!s||hero.dying||dist(hero,s)>s.r){this.healing=0;return;}
    if(Poison.stacks)Poison.clear();
    if(hero.hp>=hero.maxHp){this.healing=0;return;}
    this.healing+=hero.maxHp*s.heal*dt;const n=Math.floor(this.healing);
    if(n){this.healing-=n;hero.hp=Math.min(hero.maxHp,hero.hp+n);}
  },
  // limites das zonas e santuário, desenhados no chão
  drawGround(c){
    const view=CAMERA.view();
    for(const z of WORLD.zones){
      const s=toScreen(z.x,z.z);
      if(s.x+z.r<view.l||s.x-z.r>view.r||s.y+z.r/2<view.t||s.y-z.r/2>view.b)continue;
      c.save();c.beginPath();c.ellipse(s.x,s.y,z.r,z.r/2,0,0,7);c.setLineDash([16,14]);
      c.globalAlpha=.55;c.lineWidth=6;c.strokeStyle='rgba(8,10,20,.8)';c.stroke();c.lineWidth=2.5;c.strokeStyle=z.color;c.stroke();c.restore();
      const h=z.shrine;
      if(h){const o=toScreen(h.x,h.z);c.save();c.translate(o.x,o.y);c.scale(1,.5);glow(c,0,0,h.r*1.2,'#7dffd0',.24+.07*Math.sin(G.t*2.4));
        c.beginPath();c.arc(0,0,h.r,0,7);c.lineWidth=2.5;c.strokeStyle='rgba(157,255,214,.55)';c.stroke();c.restore();}
    }
  },
  // marcos das saídas da cidade, ordenados em profundidade junto com o resto
  exits(){return WORLD.zones.flatMap(z=>(z.exits||[]).map(e=>({...e,dest:this.byId(e.to)})));},
  drawExit(c,e){
    const s=toScreen(e.x,e.z),view=CAMERA.view();if(s.x<view.l-160||s.x>view.r+160||s.y<view.t-40||s.y>view.b+140)return;
    for(const k of [-1,1]){const p=toScreen(e.x,e.z+k*74);
      shadow(c,p.x,p.y,11);poly(c,[[p.x-7,p.y],[p.x-5,p.y-50],[p.x,p.y-59],[p.x+5,p.y-50],[p.x+7,p.y]],'#6b7188',2);glow(c,p.x,p.y-44,20,e.dest.color,.8);blob(c,p.x,p.y-44,3.5,5,e.dest.color,1);}
    const west=e.dest.x<e.x,text=(west?'◀ ':'')+e.dest.name+(west?'':' ▶');
    c.save();c.font='900 13px Trebuchet MS';c.textAlign='center';c.lineJoin='round';c.lineWidth=4;c.strokeStyle=INK;
    c.translate(s.x,toScreen(e.x,e.z-74).y-72);c.scale(1/CAMERA.zoom,1/CAMERA.zoom); // rótulo com o mesmo tamanho na tela
    c.strokeText(text,0,0);c.fillStyle=e.dest.color;c.fillText(text,0,0);c.restore();
  },
  // aviso de entrada de zona
  drawBanner(c){
    const b=this.banner;if(!b)return;const z=b.zone,y=G.h*.27;
    c.save();c.globalAlpha=clamp(Math.min(b.t*4,(3-b.t)*1.6),0,1);c.textAlign='center';c.lineJoin='round';c.strokeStyle=INK;
    c.font=`900 ${G.w<500?20:26}px Trebuchet MS`;c.lineWidth=5;c.strokeText(z.name,G.w/2,y);c.fillStyle=z.color;c.fillText(z.name,G.w/2,y);
    c.font='900 13px Trebuchet MS';c.lineWidth=4;c.strokeText(z.note,G.w/2,y+21);c.fillStyle='#f7f1e6';c.fillText(z.note,G.w/2,y+21);c.restore();
  }
};
