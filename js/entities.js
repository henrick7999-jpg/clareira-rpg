// Arte opcional dos monstros: grade de quadros 64x64 com os pés em (32,58), olhando para a direita.
// Linhas: 0 parado, 1 andando, 2 preparando, 3 golpe, 4 recuperando (linha ausente usa a 0). Colunas: quadros da animação.
const MOB_ART={w:64,h:64,ax:32,ay:58,rows:{idle:0,chase:1,return:1,wind:2,strike:3,rest:4},fps:{idle:5,chase:9,return:9,wind:8,strike:14,rest:6}};
for(const key of ['melee','venom','fire'])ASSETS.load('mob_'+key,`assets/mobs/${key}.png`);
// Monstros: ocioso -> perseguir -> preparar (telegraph) -> golpear -> recuperar
class Monster{
  constructor(x,z,cfg){Object.assign(this,cfg);this.home={x,z};this.spawn();}
  spawn(){Object.assign(this,this.home,{hp:this.max,alive:true,state:'idle',t:0,hurt:0,face:1,look:1,provoked:false,sq:0,broken:0,kx:0,kz:0,vx:0,vz:0,wx:0,wz:0,mark:null,phase:0,gaitK:0,lean:0});}
  calm(){Poison.clear();Shots.clear(); // chamado quando o herói morre
    if(this.alive){this.provoked=false;this.mark=null;this.set('idle');this.hp=this.max;}}
  // lado desenhado: o giro passa pelos valores intermediários em vez de espelhar de uma vez
  get side(){return Math.abs(this.look)<.25?(this.look<0?-.25:.25):this.look;}
  set(s){this.state=s;this.t=0;}
  damage(n,hero,crit,push){
    if(!this.alive)return;
    this.hp-=n;this.hurt=.14;this.provoked=true;this.sq=-.08;
    spray(this.x,this.z,this.height*.45,crit?10:5,crit?240:170,crit?'#ffe27a':'#ffffff',2,'spark',200);
    const heavy=push>=300; // finalizador do combo ou giro
    if(crit||heavy){hitStop(crit&&heavy?.065:.045);tremor(crit?.1:.07);}
    if(crit)flashFx(this.x,this.z,this.height*.55,24,'#ffd23f');
    textFx(this.x,this.z,crit?n+'!':''+n,crit?'#ffd23f':'#fff',crit?30:heavy?23:18);
    const d=dist(this,hero)||1,p=push*this.weight;this.kx=(this.x-hero.x)/d*p;this.kz=(this.z-hero.z)/d*p;
    if(this.hp<=0){this.alive=false;this.mark=null;this.t=8;hero.stamina=Math.max(0,hero.stamina-10);hero.gainXp(this.xp);Quest.onKill(this,hero);}
  }
  look_(p){if(Math.abs(p.x-this.x)>8)this.face=p.x<this.x?-1:1;}
  walk(p,v){const l=dist(this,p);if(l>6){this.wx=(p.x-this.x)/l*v;this.wz=(p.z-this.z)/l*v;this.look_(p);}}
  update(dt,hero){
    if(!this.alive){if(!this.noRespawn&&(this.t-=dt)<=0&&dist(this.home,hero)>120)this.spawn();return;}
    if(this.state==='idle'&&!this.provoked&&dist(this,hero)>900)return; // longe de tudo: dorme
    this.t+=dt;this.hurt-=dt;this.broken-=dt;this.sq=damp(this.sq,0,11,dt);
    this.x+=this.kx*dt;this.z+=this.kz*dt;const slow=Math.exp(-11*dt);this.kx*=slow;this.kz*=slow;
    const safe=Zones.safe(hero),d=hero.dying||safe?Infinity:dist(this,hero);this.wx=this.wz=0; // herói caído ou na cidade não é alvo
    if(safe&&(this.state==='chase'||this.state==='wind'||this.state==='strike')){this.mark=null;this.provoked=false;this.set('return');}
    // passou do limite da coleira: desiste e volta para casa
    else if((this.state==='chase'||this.state==='rest')&&dist(this,this.home)>this.leash){this.provoked=false;this.set('return');}
    if(this.state==='return'){
      if(dist(this,this.home)<40||this.t>9){if(this.t>9)Object.assign(this,this.home);this.hp=this.max;this.provoked=false;this.set('idle');}
      else this.walk(this.home,this.pace*1.25);
    }else if(this.state==='idle'){if(!safe&&(d<this.sight||this.provoked))this.set('chase');else this.walk(this.patrol(),38);} // sem alvo: ronda em volta do ponto de origem
    else if(this.state==='chase'){
      if(d>380){this.provoked=false;this.set('idle');}
      else if(this.keep&&d<this.keep){this.walk({x:this.x*2-hero.x,z:this.z*2-hero.z},this.pace*.8);this.look_(hero);} // atirador recua
      else if(d<this.range){this.look_(hero);this.set('wind');this.sq=-.06;this.aimAt(hero);}else this.walk(hero,this.pace);
    }else if(this.state==='wind'){if(this.t>=this.windup){this.set('strike');this.sq=.1;this.release(hero);}}
    else if(this.state==='strike'){this.during(dt);if(this.t>.22){this.mark=null;this.set('rest');}}
    else if(this.t>this.recover)this.set('chase');
    // separação antecipada: quem anda abre espaço e cerca o herói em vez de formar um bolo
    if(this.state==='chase'||this.state==='idle')for(const o of G.mobs){ // quem volta para casa não desvia
      if(o===this||!o.alive)continue;
      const n=dist(this,o),room=this.r+o.r+72;
      if(n<room){const k=(room-n)/room*this.pace*1.8/(n||1);this.wx+=(n?this.x-o.x:1)*k;this.wz+=(this.z-o.z)*k;}
    }
    steer(this,this.wx,this.wz,this.accel,this.accel*1.6,dt);
    this.x+=this.vx*dt;this.z+=this.vz*dt;this.look=approach(this.look,this.face,10*dt);
    // separação suave: não entra no herói nem empilha com outros
    for(const o of [hero,...G.mobs]){if(o===this||(o!==hero&&!o.alive)||(o===hero&&this.state==='strike'))continue;
      // entre monstros há mais folga do que com o herói
      const n=dist(this,o),min=this.r+o.r+(o===hero||this.state==='strike'?6:26);
      if(n>0&&n<min){const k=Math.min(min-n,340*dt)/n;this.x+=(this.x-o.x)*k;this.z+=(this.z-o.z)*k;}}
    // abre passagem: quem está à frente do herói em movimento sai de lado (não vale durante o próprio ataque)
    const hv=Math.hypot(hero.vx,hero.vz);
    if(hv>60&&d<this.r+hero.r+38&&(this.state==='chase'||this.state==='idle'||this.state==='rest')){
      const ux=hero.vx/hv,uz=hero.vz/hv,rx=this.x-hero.x,rz=this.z-hero.z;
      if(rx*ux+rz*uz>0){const side=rz*ux-rx*uz<0?-1:1;this.x-=uz*side*110*dt;this.z+=ux*side*110*dt;}
    }
    Zones.keepOut(this);collide(this,this.r);
    // passada pela distância andada e inclinação que acompanha a velocidade, sem trancos
    const v=Math.hypot(this.vx,this.vz);this.phase+=v*dt*6.283/52;
    this.gaitK=damp(this.gaitK,Math.min(1,v/this.pace),10,dt);this.lean=damp(this.lean,clamp(this.vx/this.pace,-1,1)*.08,8,dt);
  }
  during(){}
  patrol(){const a=G.t*.35+this.home.x*.013+this.home.z*.007;return {x:this.home.x+Math.cos(a)*62,z:this.home.z+Math.sin(a)*44};}
  // PNG quando existir; senão, o desenho por código de cada monstro
  paint(c){
    const img=ASSETS.img['mob_'+this.art],{w,h,ax,ay,rows,fps}=MOB_ART;
    if(!img||img.width<w||img.height<h)return this.body(c);
    let row=rows[this.state]||0;if((row+1)*h>img.height)row=0;
    const n=Math.floor(img.width/w),once=this.state==='wind'||this.state==='strike';
    // preparo e golpe tocam uma vez; andar segue a distância percorrida (sem patinar)
    const i=once?Math.min(n-1,Math.floor(this.t*fps[this.state])):this.state==='chase'||this.state==='return'?Math.floor(this.phase/6.283*n)%n:Math.floor((this.state==='rest'?this.t:G.t)*fps[this.state])%n;
    const o=toScreen(this.x,this.z),k=this.scale;
    c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(o.x),Math.round(o.y));if(this.face<0)c.scale(-1,1);
    c.drawImage(img,i*w,row*h,w,h,-ax*k,-ay*k,w*k,h*k);c.restore();
  }
  // clique/toque na silhueta
  hitTest(sx,sy){const o=toScreen(this.x,this.z);return this.alive&&Math.abs(sx-o.x)<this.r+14&&sy>o.y-this.height&&sy<o.y+18;}
  draw(c){
    if(!this.alive)return;
    const o=toScreen(this.x,this.z);
    shadow(c,o.x,o.y,this.r*1.45,1.22);
    // recuo/esticão em torno dos pés e leve inclinação no sentido do movimento
    c.save();c.translate(o.x,o.y);c.rotate(this.lean);c.scale(1-this.sq*.8,1+this.sq);c.translate(-o.x,-o.y);
    if(this.hurt>0){ // silhueta branca: pinta só o que o monstro desenhou
      const k=this.layer||(this.layer=sprite(240,200,()=>{})),g=k.getContext('2d');
      g.clearRect(0,0,240,200);g.save();g.translate(120-o.x,165-o.y);this.paint(g);g.restore();
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba(255,255,255,.9)';g.fillRect(0,0,240,200);g.globalCompositeOperation='source-over';
      c.drawImage(k,o.x-120,o.y-165);
    }else this.paint(c);
    c.restore();
    if(this.broken>0){ // armadura reduzida: anel tracejado e ícone, piscando no fim
      const a=this.broken<1&&Math.sin(G.t*20)<0?.35:1;
      const pop=1.15+clamp(this.broken-3.7,0,.3)*3; // ícone entra grande e assenta
      c.save();c.globalAlpha=a;ring(c,this.x,this.z,this.r+7,'rgba(30,10,8,.75)',6);c.setLineDash([9,6]);c.lineDashOffset=-G.t*26;ring(c,this.x,this.z,this.r+7,'#ffa040',3.5);c.restore();
      c.save();c.translate(o.x+this.r+12,o.y-this.height*.7);c.scale(pop,pop);blob(c,0,0,11,11,'rgba(30,10,8,.8)',0);brokenShield(c,0,0,a);c.restore();
    }
    const by=o.y-this.height-16;
    // nome vermelho e vida só no alvo ou em quem já apanhou
    if(hero.target===this||this.hp<this.max)nameplate(c,o.x,by,this.name,'#ff8a7a',this.hp,this.max,'#ff4d4d');
    if(this.state==='wind'){c.font='900 22px Trebuchet MS';c.textAlign='center';c.lineWidth=5;c.strokeStyle=INK;c.strokeText('!',o.x,by-16);c.fillStyle='#ffb83d';c.fillText('!',o.x,by-16);}
  }
}
// --- Projéteis (veneno e fogo): lista curta, limpa quando o herói morre ---
const Shots={list:[],
  add(s){if(this.list.length>=12)this.list.shift();this.list.push({...s,d:0,spark:0});},
  clear(){this.list.length=0;},
  update(dt,hero){
    if(Zones.safe(hero))this.clear(); // nada atinge quem está na cidade
    for(const s of [...this.list]){
      if(!this.list.includes(s))continue; // o herói morreu neste quadro e a lista foi limpa
      s.d+=s.speed*dt;const k=Math.min(1,s.d/s.len),x=s.x+Math.cos(s.a)*s.len*k,z=s.z+Math.sin(s.a)*s.len*k;
      s.px=x;s.pz=z;s.h=s.from+(s.to-s.from)*k+Math.sin(k*Math.PI)*s.arc;
      if(dt&&(s.spark-=dt)<=0){s.spark=.03;emit(x,z,s.h,(Math.random()-.5)*40,(Math.random()-.5)*40,20+Math.random()*30,.3,s.kind==='fire'?(Math.random()<.5?'#ffb347':'#ff6a3a'):'#7fe35a',s.kind==='fire'?3:2.5,'spark');}
      const drop=()=>{const i=this.list.indexOf(s);if(i>=0)this.list.splice(i,1);};
      if(s.kind==='venom'){ // acerta no caminho
        if(Math.hypot(hero.x-x,hero.z-z)<hero.r+9){drop();spray(x,z,24,10,140,'#9dff6a',2.5,'spark',200);const dodged=hero.dash>0;hero.takeHit(s.dmg,{x:x-Math.cos(s.a)*30,z:z-Math.sin(s.a)*30});if(!dodged&&!hero.dying)Poison.apply(hero);}
        else if(k>=1){drop();spray(x,z,4,6,70,'#7fe35a',2,'spark',200);}
      }else if(k>=1){ // bola de fogo explode no ponto marcado
        drop();shockFx(x,z,s.area);flashFx(x,z,8,34,'#ffb347');spray(x,z,8,26,230,'#ffb347',3,'spark',260,150);spray(x,z,6,12,150,'#ff5a2a',3.5,'shard',420,190);tremor(.12);
        if(Math.hypot(hero.x-x,hero.z-z)<s.area+hero.r*.4)hero.takeHit(s.dmg,{x:s.x,z:s.z});
      }
    }
  },
  drawGround(c){
    for(const s of this.list){
      if(s.kind==='fire')teleCircle(c,s.x+Math.cos(s.a)*s.len,s.z+Math.sin(s.a)*s.len,s.area,.75+.25*Math.min(1,s.d/s.len));
      if(s.px!==undefined){const o=toScreen(s.px,s.pz);soft(c,o.x,o.y,26,13);}
    }
  },
  draw(c){
    for(const s of this.list){
      if(s.px===undefined)continue;const p=toScreen(s.px,s.pz,s.h),fire=s.kind==='fire',r=fire?9:5.5;
      glow(c,p.x,p.y,fire?34:20,fire?'#ff8a30':'#6fe04a',.9);
      blob(c,p.x,p.y,r,r,fire?'#ff7a2a':'#59c23a',2);blob(c,p.x-r*.25,p.y-r*.3,r*.5,r*.45,fire?'#ffe27a':'#d9ffb0',0);
    }
  }
};
// membros em duas partes, com contorno (usado pelos três monstros)
function bone(c,a,b,d,wide,color){limb(c,[{x:a[0],y:a[1]},{x:b[0],y:b[1]},{x:d[0],y:d[1]}],wide,color);}

// Sentinela Corrompida: carapaça de obsidiana, chifres e cutelo; investe e corta
class Sentinel extends Monster{
  constructor(x,z){super(x,z,{art:'melee',scale:1.75,name:'Sentinela Corrompida',lvl:2,max:70,r:20,weight:1,height:86,sight:180,range:105,pace:110,accel:520,windup:.55,recover:.8,xp:40,dmg:9});}
  aimAt(hero){this.mark={x:this.x,z:this.z,a:Math.atan2(hero.z-this.z,hero.x-this.x),len:130,w:26,hit:false};}
  release(){this.vx=this.vz=0;const m=this.mark;slashFx(m.x+Math.cos(m.a)*55,m.z+Math.sin(m.a)*55,m.a,58,false,'#ff9a3c');}
  during(dt){
    const m=this.mark;if(!m)return;
    // investida curta: arranca rápido e desacelera
    const v=940*Math.max(0,1-this.t/.22);this.x+=Math.cos(m.a)*v*dt;this.z+=Math.sin(m.a)*v*dt;
    const dx=hero.x-m.x,dz=hero.z-m.z,along=dx*Math.cos(m.a)+dz*Math.sin(m.a),off=Math.abs(dz*Math.cos(m.a)-dx*Math.sin(m.a));
    const here=(this.x-m.x)*Math.cos(m.a)+(this.z-m.z)*Math.sin(m.a);
    if(!m.hit&&off<m.w+hero.r*.4&&along>-hero.r&&Math.abs(along-here)<this.r+hero.r+8){m.hit=true;hero.takeHit(this.dmg,this);}
  }
  telegraph(c){const m=this.mark;if(m&&this.state==='wind')teleLane(c,m.x,m.z,m.a,m.len,m.w,this.t/this.windup);}
  body(c){
    const o=toScreen(this.x,this.z),s=this.state,f=this.side,m=this.gaitK,w=Math.sin(this.phase);
    const up=s==='wind'?ease(Math.min(1,this.t/.3)):0,cut=s==='strike'?Math.min(1,this.t/.1):0,rest=s==='rest'?1-Math.min(1,this.t/.5):0;
    const bob=-Math.abs(Math.cos(this.phase))*3*m+Math.sin(G.t*2.4)*.8;
    const P=(x,y)=>[o.x+x*f,o.y+y],T=(x,y)=>P(x+cut*8-up*4,y+bob+cut*4);
    for(const [dir,col] of [[-1,'#2a2835'],[1,'#3c3a4a']]){ // pernas
      const step=w*dir*11*m,lift=Math.max(0,Math.cos(this.phase)*dir)*7*m,foot=P(dir*8+step,-3-lift);
      bone(c,P(dir*5,-30+bob),P(dir*13+step*.5,-18-lift*.6),foot,7,col);
      poly(c,[[foot[0]-5*f,foot[1]+3],[foot[0]+2*f,foot[1]-4],[foot[0]+10*f,foot[1]+3]],'#15141d',2);}
    bone(c,T(-14,-52),T(-24,-38),T(-18,-24-w*4*m),7,'#2a2835'); // braço de trás
    poly(c,[T(-13,-28),T(-21,-52),T(-8,-64),T(12,-62),T(19,-48),T(10,-28)],'#454354');
    poly(c,[T(-17,-52),T(-8,-64),T(12,-62),T(4,-51)],'#6c6a80',0);
    poly(c,[T(-8,-28),T(0,-42),T(9,-28),T(1,-20)],'#2a2835',2);
    for(const [x0,y0,x1,y1] of [[-9,-50,-2,-40],[-2,-40,-7,-33],[7,-55,11,-44]])stroke(c,'#ffb13a',1.6,T(x0,y0),...T((x0+x1)/2+2,(y0+y1)/2),...T(x1,y1));
    for(const x of [-15,14])poly(c,[T(x-9,-52),T(x-6,-64),T(x+1,-70),T(x+8,-62),T(x+9,-51)],'#5a586c');
    // elmo com chifres curvos
    poly(c,[T(-2,-62),T(-1,-75),T(8,-80),T(17,-73),T(15,-62),T(7,-58)],'#56546a');
    for(const [x,k] of [[1,-1],[13,1]])poly(c,[T(x,-75),T(x+k*9,-82),T(x+k*7,-94),T(x+k*4,-83),T(x-k*2,-78)],'#d8ccb0',2);
    const eye=s==='wind'||s==='strike'?'#ff4a32':'#ffb13a';
    for(const x of [7,13])blob(c,...T(x,-69),2,1.6,eye,0);
    // cutelo: sobe no preparo e desce no corte
    const ang=cut?-1.5+2.4*cut:rest?.9:.55-up*2.2,hand=T(20+cut*4-up*12,-36-up*24+cut*12+rest*8);
    bone(c,T(13,-52),T(22-up*6,-42-up*14),hand,8,'#4b495c');
    const dx=Math.cos(ang),dy=Math.sin(ang),B=(u,v)=>[hand[0]+(dx*u-dy*v)*f,hand[1]+dy*u+dx*v];
    poly(c,[B(-9,0),B(2,0)],'#6a3c28',4);
    poly(c,[B(2,-4),B(12,-4),B(16,-8),B(36,-6),B(42,2),B(30,5),B(3,4)],'#9aa0b4',2);
    stroke(c,'#e8ecf8',2,B(6,2),...B(22,3),...B(36,1));
    blob(c,...hand,4.5,4.5,'#2a2835',2);
  }
}

// Oráculo Víbora: manto fechado, serpentes e cajado; cospe veneno à distância
class Oracle extends Monster{
  constructor(x,z){super(x,z,{art:'venom',scale:1.75,name:'Oráculo Víbora',lvl:3,max:90,r:18,weight:.9,height:92,sight:200,range:185,keep:95,pace:84,accel:360,windup:.75,recover:1.5,xp:55,dmg:4});}
  aimAt(hero){const a=Math.atan2(hero.z-this.z,hero.x-this.x);this.mark={x:this.x,z:this.z,a,len:240,w:11};}
  release(hero){const m=this.mark;this.vx=this.vz=0;Shots.add({kind:'venom',x:m.x+Math.cos(m.a)*18,z:m.z+Math.sin(m.a)*18,a:m.a,len:m.len,speed:390,from:44,to:24,arc:0,dmg:this.dmg});}
  telegraph(c){const m=this.mark;if(m&&this.state==='wind')teleLane(c,m.x,m.z,m.a,m.len,m.w,this.t/this.windup);}
  body(c){
    const o=toScreen(this.x,this.z),s=this.state,f=this.side,m=this.gaitK;
    const up=s==='wind'?ease(Math.min(1,this.t/.5)):0,spit=s==='strike'?1:0;
    const bob=Math.sin(G.t*2.2)*1.5-Math.abs(Math.sin(this.phase))*2*m,sway=Math.sin(this.phase)*4*m+Math.sin(G.t*1.6)*1.5;
    const P=(x,y)=>[o.x+x*f,o.y+y],T=(x,y)=>P(x+spit*5,y+bob);
    poly(c,[T(-9,-52),P(-19-sway,-1),P(-8,1),P(0,-4),P(9,1),P(18-sway*.5,-1),T(10,-52)],'#1f5c5a'); // manto até o chão
    poly(c,[T(-2,-50),T(5,-50),P(9-sway*.5,-3),P(1,-6),P(-5-sway*.5,-3)],'#17403f',1.5);
    stroke(c,'#d9a84a',2.2,P(-17-sway,-3),...P(0,-8),...P(16-sway*.5,-3));
    poly(c,[T(-11,-52),T(-7,-66),T(8,-66),T(12,-52),T(0,-44)],'#2a7a70');
    stroke(c,'#d9a84a',2,T(-8,-63),...T(1,-50),...T(9,-63));
    // serpentes saindo das costas e do capuz
    for(const [bx,by,tx,ty,ph] of [[-7,-64,-27,-78,0],[-3,-72,-15,-96,2],[8,-70,22,-92,4]]){
      const hiss=up*6,wx=Math.sin(G.t*3+ph)*4,wy=Math.cos(G.t*2.6+ph)*3,head=T(tx+wx+(tx>0?hiss:-hiss)*.5,ty+wy-hiss);
      stroke(c,INK,8,T(bx,by),...T(bx+(tx-bx)*.9,by-6+wy),...head);stroke(c,'#63a34a',5,T(bx,by),...T(bx+(tx-bx)*.9,by-6+wy),...head);
      blob(c,...head,5,4,'#7cc058',2);blob(c,head[0]+2*f,head[1]-1,1.4,1.4,'#ffe05a',0);
      if(up>.3)stroke(c,'#e0405a',1.4,[head[0]+4*f,head[1]+1],head[0]+8*f,head[1]+2,head[0]+10*f,head[1]-1);}
    // capuz e máscara
    poly(c,[T(-10,-64),T(-9,-78),T(0,-86),T(10,-78),T(11,-64),T(0,-60)],'#17403f');
    poly(c,[T(-1,-76),T(8,-75),T(7,-66),T(3,-62),T(-1,-66)],'#e8ddc4',2);
    for(const x of [2,6])blob(c,...T(x,-71),1.3,1.8,up||spit?'#8cff4a':'#2a5a2a',0);
    // braço e cajado com orbe
    const hand=T(16+up*2,-40-up*14),top=T(20+up*3,-70-up*18+spit*8);
    bone(c,T(7,-58),T(15,-48-up*6),hand,6,'#2a7a70');
    stroke(c,INK,6,P(19,-2),...hand,...top);stroke(c,'#7a5236',3.5,P(19,-2),...hand,...top);
    blob(c,...hand,3.5,3.5,'#e8ddc4',1.5);
    glow(c,...top,14+up*20,'#6fe04a',.55+up*.45);blob(c,...top,5.5+up*2,5.5+up*2,'#63c43c',2);blob(c,top[0]-1.5,top[1]-2,2,2,'#e4ffc4',0);
  }
}

// Bruto de Cinzas: corcunda de braços longos; conjura uma bola de fogo na área marcada
class Cinder extends Monster{
  constructor(x,z){super(x,z,{art:'fire',scale:2,name:'Bruto de Cinzas',lvl:4,max:170,r:30,weight:.35,height:100,sight:220,range:230,keep:90,pace:58,accel:200,windup:1.1,recover:1.6,xp:90,dmg:18,area:58});}
  draw(c){
    if(this.alive){const o=toScreen(this.x,this.z);c.save();c.translate(o.x,o.y);c.scale(1,.5);glow(c,0,0,64,'#ff6a1a',.34+.08*Math.sin(G.t*6)+(this.state==='wind'?.25:0));c.restore();}
    super.draw(c);
  }
  aimAt(hero){this.mark={x:hero.x,z:hero.z};}
  release(){
    const m=this.mark,x=this.x+this.face*14,z=this.z,len=Math.hypot(m.x-x,m.z-z)||1;this.vx=this.vz=0;
    Shots.add({kind:'fire',x,z,a:Math.atan2(m.z-z,m.x-x),len,speed:Math.max(260,len/.6),from:96,to:4,arc:40,area:this.area,dmg:this.dmg});
  }
  telegraph(c){const m=this.mark;if(m&&this.state==='wind')teleCircle(c,m.x,m.z,this.area,this.t/this.windup*.75);}
  body(c){
    const o=toScreen(this.x,this.z),s=this.state,f=this.side,m=this.gaitK,w=Math.sin(this.phase);
    const up=s==='wind'?ease(Math.min(1,this.t/.6)):0,cast=s==='strike'?1:0;
    const bob=-Math.abs(Math.cos(this.phase))*3*m+Math.sin(G.t*1.8)*1.4;
    const P=(x,y)=>[o.x+x*f,o.y+y],T=(x,y)=>P(x+cast*7-up*3,y+bob+cast*4-up*4);
    const heat=.55+.45*Math.sin(G.t*4);
    for(const [dir,col] of [[-1,'#2b2226'],[1,'#3d3034']]){ // pernas curtas
      const step=w*dir*8*m,lift=Math.max(0,Math.cos(this.phase)*dir)*5*m,foot=P(dir*13+step,-3-lift);
      bone(c,P(dir*9,-30+bob),P(dir*17+step*.4,-17-lift*.5),foot,10,col);
      blob(c,foot[0]+3*f,foot[1],9,5,'#241c20',2);}
    // braço de trás, comprido até o chão
    bone(c,T(-20,-60),T(-34+w*5*m,-34-up*30),T(-30+w*11*m+up*26,-8-up*74),11,'#2b2226');
    // corcunda com chamas
    for(const [x,y,h,ph] of [[-20,-68,17,0],[-8,-78,22,2],[6,-76,15,4]]){const t=Math.sin(G.t*9+ph)*3;
      poly(c,[T(x-7,y+4),T(x-3+t,y-h),T(x+2,y-h*.4),T(x+6+t*.5,y-h*.8),T(x+8,y+5)],'#ff6a2a',1.5);
      poly(c,[T(x-3,y+2),T(x+t*.5,y-h*.55),T(x+4,y+3)],'#ffd15a',0);}
    poly(c,[T(-16,-28),T(-30,-50),T(-24,-72),T(-6,-82),T(18,-72),T(27,-52),T(16,-30),T(2,-24)],'#4a3a3e');
    poly(c,[T(-26,-66),T(-8,-80),T(16,-71),T(-2,-64)],'#6d565a',0);
    const lava=`rgba(255,${120+Math.round(80*heat)},50,1)`;
    for(const [a,b,d] of [[[-19,-60],[-10,-50],[-14,-38]],[[-10,-50],[3,-55],[10,-46]],[[3,-55],[0,-68],[8,-72]],[[10,-46],[8,-36],[14,-32]]])stroke(c,lava,2.6,T(...a),...T(...b),...T(...d));
    // cabeça baixa e à frente
    poly(c,[T(10,-66),T(16,-76),T(28,-74),T(34,-64),T(30,-55),T(17,-55)],'#5a464a');
    poly(c,[T(20,-61),T(33,-61),T(29,-55),T(21,-55)],'#2b2226',1.5);
    for(const x of [22,29])blob(c,...T(x,-67),2.2,1.6,'#ffd15a',0);
    // braço da frente: ergue a bola de fogo
    const hand=T(32+w*-10*m-up*14+cast*14,-9-up*82+cast*30);
    bone(c,T(20,-58),T(40-w*5*m,-34-up*30),hand,12,'#4a3a3e');
    blob(c,...hand,10,9,'#5a464a');
    for(const k of [-5,1,7])stroke(c,'#e8d8c0',2,[hand[0]+k*f,hand[1]+6],hand[0]+(k+2)*f,hand[1]+10,hand[0]+(k+5)*f,hand[1]+11);
    if(up>.05){const x=hand[0],y=hand[1]-10-up*4,r=3+up*9+Math.sin(G.t*30);
      glow(c,x,y,20+up*34,'#ff8a30',.9);blob(c,x,y,r,r,'#ff7a2a',2);blob(c,x-r*.2,y-r*.25,r*.5,r*.5,'#ffe27a',0);}
  }
}
