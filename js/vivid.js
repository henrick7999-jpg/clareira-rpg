// Modo visual "vivid": folhas com a espada nas costas / em duas mãos, fitas soltas e gesto.
// O "classic" é o renderizador antigo, sem nenhuma mudança: basta trocar o modo (V ou painel Atributos).
const COMBAT={hold:5,sheathe:.45,draw:.18,emote:1.6};
const VISUAL={mode:(()=>{try{return new URLSearchParams(location.search).get('visual')||localStorage.getItem('visualMode')||'vivid';}catch(e){return 'vivid';}})()==='classic'?'classic':'vivid'};
// herói do modo vivo: 'painted' (padrão) ou '3d' (renderizado de um modelo, ver tools/). H ou painel Atributos; não fica salvo
VISUAL.hero=(()=>{try{return new URLSearchParams(location.search).get('hero');}catch(e){return null;}})()==='3d'?'3d':'painted';
const Vivid={sheets:{m:{},f:{}},sheets3d:{m:{},f:{}},
  get on(){return VISUAL.mode==='vivid';},
  setHero(look){
    VISUAL.hero=look==='3d'?'3d':'painted';
    hero.prev=hero.shown=null;this.tails=null;
  },
  toggleHero(){this.setHero(VISUAL.hero==='3d'?'painted':'3d');},
  // sem as duas folhas da variante, o jogo continua no clássico
  ready(h){const s=this.sheets[h.gender];return this.on&&!!s.combat&&!!s.calm;},
  armed(h){return h.combatT>0||!!h.atk||!!h.crush||h.spin>0;},
  sheet(h){
    if(!this.ready(h))return null;const s=this.sheets[h.gender];
    const d=VISUAL.hero==='3d'?this.look3d(h.gender):s; // enquanto as duas folhas 3D não chegam, fica o pintado
    if(h.dying)return d.combat;
    return this.armed(h)&&!(h.drawT>0&&!h.atk&&!h.crush&&h.spin<=0)?d.combat:d.calm;
  },
  // as folhas 3D são grandes: cada variante só é carregada quando aparece
  look3d(g){const s=this.sheets3d[g];if(!s.asked){s.asked=true;load3d(g);}return s.combat&&s.calm?s:this.sheets[g];},
  // troca o quadro por "guardando", "sacando" ou "gesto" quando for o caso
  pose(h,p){
    const sh=h.sheet;if(!sh.frames.sheathe)return p;
    const at=(anim,k)=>({...p,anim,frame:Math.min(sh.frames[anim]-1,Math.max(0,Math.floor(k*sh.frames[anim])))});
    if(h.drawT>0)return at('sheathe',h.drawT/COMBAT.draw);
    if(h.walking)return p;
    if(h.sheatheT>0)return at('sheathe',1-h.sheatheT/COMBAT.sheathe);
    if(h.emoteT>0)return at('emote',1-h.emoteT/COMBAT.emote);
    return p;
  },
  emote(h){
    if(!this.ready(h)||h.dying||this.armed(h)||h.walking||h.dash>0||h.emoteT>0)return;
    h.emoteT=COMBAT.emote;h.sheatheT=0;h.dest=null;
  },
  setMode(mode){
    VISUAL.mode=mode==='classic'?'classic':'vivid';try{localStorage.setItem('visualMode',VISUAL.mode);}catch(e){}
    hero.prev=hero.shown=null;hero.emoteT=hero.sheatheT=hero.drawT=0;this.tails=null;this.filter();Warm.apply();Lush.apply();
  },
  toggle(){this.setMode(this.on?'classic':'vivid');},
  // realce leve de cor e contraste no canvas (não lava: sobe os dois juntos)
  filter(){const el=document.getElementById('game');if(el)el.style.filter=this.on?'saturate(1.08) contrast(1.05)':'';},
  // --- fitas soltas (faixa e laço do cabelo): correntes com gravidade, em coordenadas de tela presas ao mundo ---
  tails:null,at:0,
  anchor(h,p,o){
    const sh=h.sheet,row=sh.anchors[sh.rows[p.anim]+sh.dirs[p.dir]],a=row&&row[p.frame%sh.frames[p.anim]];if(!a)return null;
    const fx=h.flex(p),pt=(x,y)=>({x:o.x+(x+flexRow(sh,fx,y)-sh.ax)*sh.scale*(p.flip?-1:1),y:o.y+(y-sh.ay)*sh.scale+h.bob});
    return {knot:pt(a[0],a[1]),belt:pt(a[2],a[3])};
  },
  sim(h,p,o){
    if(!h.sheet.anchors)return; // a folha 3D não tem fitas soltas
    const a=this.anchor(h,p,o);if(!a)return;
    const dt=clamp(G.t-this.at,0,.04);this.at=G.t;
    const wx=h.x-o.x,wy=h.z/2-o.y,defs=[['belt',-2,5,4,2.6],['belt',2,4,3.4,2.2]];
    if(h.gender==='m')defs.push(['knot',0,5,3.6,2]);
    if(!this.tails||this.tails.length!==defs.length)this.tails=defs.map(()=>null);
    defs.forEach(([key,off,n,len,width],i)=>{
      const root={x:a[key].x+wx+off,y:a[key].y+wy};
      let t=this.tails[i];
      if(!t||Math.hypot(t.pts[0].x-root.x,t.pts[0].y-root.y)>60)t=this.tails[i]={key,width,pts:Array.from({length:n},(_,k)=>({x:root.x,y:root.y+k*len,px:root.x,py:root.y+k*len}))};
      const from={x:t.pts[0].x,y:t.pts[0].y};
      t.pts[0].x=root.x;t.pts[0].y=root.y;
      if(!dt)return;
      // subpassos de no máximo 1/120 s: o balanço é o mesmo em 30, 60 ou 144 quadros por segundo
      const steps=Math.ceil(dt*120-.01)||1,s=dt/steps,prevS=t.s||s,damping=Math.pow(.9,s*60)*s/prevS;t.s=s;
      for(let j=1;j<=steps;j++){
        t.pts[0].x=lerp(from.x,root.x,j/steps);t.pts[0].y=lerp(from.y,root.y,j/steps);
        const at=G.t-dt+j*s,carry=j===1?damping:Math.pow(.9,s*60);
        for(let k=1;k<n;k++){
          const q=t.pts[k],vx=(q.x-q.px)*carry,vy=(q.y-q.py)*carry;q.px=q.x;q.py=q.y;
          q.x+=vx+Math.sin(at*2.3+k*.9+i*2)*3*s;q.y+=vy+520*s*s;
        }
        for(let pass=0;pass<2;pass++)for(let k=1;k<n;k++){
          const q=t.pts[k],r=t.pts[k-1],dx=q.x-r.x,dy=q.y-r.y,l=Math.hypot(dx,dy)||1;q.x=r.x+dx/l*len;q.y=r.y+dy/l*len;
          q.y=Math.min(q.y,h.z/2-3); // não entra no chão
        }
      }
    });
  },
  ribbons(c,h,p,o,front){
    if(!h.sheet.anchors||!this.tails)return;
    const back=p.dir==='up'||p.dir==='upSide',wx=h.x-o.x,wy=h.z/2-o.y;
    for(const t of this.tails){
      if(!t||front!==(t.key==='belt'?back:back||p.dir==='side'))continue;
      // fita afinando na ponta, com contorno fino (o "limb" do cenário é grosso demais para tecido)
      c.save();c.lineCap=c.lineJoin='round';
      for(const [extra,col] of [[1.6,OUTLINE],[0,'#c03440']])for(let i=1;i<t.pts.length;i++){
        const a=t.pts[i-1],b=t.pts[i];
        c.lineWidth=t.width*(1-.6*(i-1)/(t.pts.length-1))+extra;c.strokeStyle=col;
        c.beginPath();c.moveTo(a.x-wx,a.y-wy);c.lineTo(b.x-wx,b.y-wy);c.stroke();
      }
      c.restore();
    }
  },
  // sombra de contato: núcleo escuro sob as botas, que abre junto com a passada
  contact(c,h,o){
    const rx=11+(h.walking?5*Math.abs(Math.cos(h.phase))*h.walk:0),a=c.globalAlpha;
    c.fillStyle='#1a0c06';c.globalAlpha=a*.34;c.beginPath();c.ellipse(o.x,o.y+1,rx,4.2,0,0,7);c.fill();c.globalAlpha=a;
  },
  // copia o quadro ampliado em passos inteiros e reduz com suavização (sem serrilhado no zoom) e aplica a luz de recorte
  layers:[],
  layer(i,w,h){let k=this.layers[i];if(!k||k.width<w||k.height<h)k=this.layers[i]=sprite(w,h,()=>{});const g=k.getContext('2d');
    g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,k.width,k.height);g.imageSmoothingEnabled=false;return [k,g];},
  blit(c,img,sx,sy,sw,sh,x,y,dx,dy,scale,flip,tint){
    const t=c.getTransform(),S=scale*Math.hypot(t.a,t.b),n=Math.max(1,Math.min(4,Math.ceil(S-.02))),W=sw*n,H=sh*n;
    const [art,g]=this.layer(0,W,H);g.drawImage(img,sx,sy,sw,sh,0,0,W,H);
    if(tint){g.globalCompositeOperation='source-in';g.fillStyle=tint;g.fillRect(0,0,W,H);} // pinta só este quadro: não guarda uma folha inteira por cor
    else{ // luz sempre do alto/esquerda da TELA, também quando o quadro é espelhado
      const [rim,r]=this.layer(1,W,H),side=flip?-n:n,copy=k=>r.drawImage(art,0,0,W,H,side*k,n*k,W,H);
      r.drawImage(art,0,0,W,H,0,0,W,H);r.globalCompositeOperation='destination-out';copy(3);r.globalCompositeOperation='destination-in';copy(1);
      r.globalCompositeOperation='source-in';r.fillStyle='#ffdfae';r.fillRect(0,0,W,H);
      g.globalCompositeOperation='source-atop';g.globalAlpha=.42;g.drawImage(rim,0,0,W,H,0,0,W,H);
    }
    c.save();c.imageSmoothingEnabled=Math.abs(S-n)>.02;c.translate(x,y);if(flip)c.scale(-1,1);
    c.drawImage(art,0,0,W,H,dx,dy,sw*scale,sh*scale);c.restore();
  },
  // indicador discreto do tempo até embainhar, sob a barra de vida
  combatMark(c,h,x,y){
    if(!this.on||!(h.combatT>0))return;
    c.save();c.translate(x,y-12);c.scale(1/CAMERA.zoom,1/CAMERA.zoom); // mesma escala fixa da placa de nome
    c.fillStyle='rgba(12,10,18,.85)';c.fillRect(-22,12,44,4);c.fillStyle='#ffc46b';c.fillRect(-21,13,42*clamp(h.combatT/COMBAT.hold,0,1),2);c.restore();
  }
};
Vivid.filter();
for(const g of ['m','f']){
  const {url,glow:_,...own}=HERO_VARIANTS[g],name=g==='f'?'hero_f':'hero';
  const base={...HERO_SHEET_META,...own,attackSplit:[6,5,5],slash:{...(own.slash||{size:1}),color:'#ffd9a8'},ribbons:true,
    cols:16,stride:1.9,strideX:undefined,strideDir:{side:1,downSide:.87,upSide:.87,down:.75,up:.75}}; // mesma passada longa do herói 3D: metade das passadas na mesma velocidade
  loadSheet(`assets/${name}_vivid.png`,{...base,glow:VIVID_DATA[g].combat.glow,anchors:VIVID_DATA[g].combat.anchors,
    rows:{idle:0,run:5,attack:15,death:20,deathF:25},frames:{idle:16,run:32,attack:16,death:10,deathF:10}},s=>Vivid.sheets[g].combat=s);
  loadSheet(`assets/${name}_vivid_calm.png`,{...base,anchors:VIVID_DATA[g].calm.anchors,
    rows:{idle:0,run:5,sheathe:15,emote:20},frames:{idle:16,run:32,sheathe:8,emote:16}},s=>Vivid.sheets[g].calm=s);
}
// herói 3D: quadros de 208px com os pés em (104,182), gerados por tools/hero3d_anim.py e hero3d_folha.py.
// Calmo: espada nas costas. Combate: guarda com duas mãos e três golpes. "ribbons" liga o desenho suavizado; sem "anchors" não há fitas
function load3d(g){
  const name=g==='f'?'hero_f':'hero',base={cols:16,fw:208,fh:208,ax:104,ay:182,scale:.775,nameY:g==='f'?118:126,noSash:true,bakedBob:true,ribbons:true,dirs:HERO_SHEET_META.dirs,
    attackSplit:[6,5,5],stride:1.9,strideDir:{side:1,downSide:.87,upSide:.87,down:.75,up:.75},sway:{torso:0,drag:0,roll:0,stiff:1},slash:{size:g==='f'?.95:1.05,color:'#ffd9a8'}};
  loadSheet(`assets/${name}_3d_calm.webp`,{...base,fps:{idle:6},rows:{idle:0,run:5,sheathe:15,emote:20},frames:{idle:16,run:32,sheathe:8,emote:16}},s=>Vivid.sheets3d[g].calm=s);
  loadSheet(`assets/${name}_3d_combat.webp`,{...base,fps:{idle:10},rows:{idle:0,run:5,attack:15,attack2:20,attack3:25,death:30},frames:{idle:16,run:32,attack:16,attack2:16,attack3:16,death:12}},s=>Vivid.sheets3d[g].combat=s);
}
