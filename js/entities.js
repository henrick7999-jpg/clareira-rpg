// Monstros: ocioso -> perseguir -> preparar (telegraph) -> golpear -> recuperar
class Monster{
  constructor(x,z,cfg){Object.assign(this,cfg);this.home={x,z};this.spawn();}
  spawn(){Object.assign(this,this.home,{hp:this.max,alive:true,state:'idle',t:0,hurt:0,face:1,look:1,provoked:false,sq:0,broken:0,kx:0,kz:0,vx:0,vz:0,wx:0,wz:0,mark:null});}
  calm(){if(this.alive){this.provoked=false;this.mark=null;this.set('idle');this.hp=this.max;}}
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
    if(!this.alive){if((this.t-=dt)<=0&&dist(this.home,hero)>120)this.spawn();return;}
    this.t+=dt;this.hurt-=dt;this.broken-=dt;this.sq=damp(this.sq,0,11,dt);
    this.x+=this.kx*dt;this.z+=this.kz*dt;const slow=Math.exp(-11*dt);this.kx*=slow;this.kz*=slow;
    const d=dist(this,hero);this.wx=this.wz=0;
    if(this.state==='idle'){if(d<this.sight||this.provoked)this.set('chase');else this.walk(this.home,50);}
    else if(this.state==='chase'){
      if(d>380){this.provoked=false;this.set('idle');}else if(d<this.range){this.look_(hero);this.set('wind');this.aimAt(hero);}else this.walk(hero,this.pace);
    }else if(this.state==='wind'){if(this.t>=this.windup){this.set('strike');this.sq=.08;this.release(hero);}}
    else if(this.state==='strike'){this.during(dt);if(this.t>.22){this.mark=null;this.set('rest');}}
    else if(this.t>this.recover)this.set('chase');
    // separação antecipada: quem anda abre espaço e cerca o herói em vez de formar um bolo
    if(this.state==='chase'||this.state==='idle')for(const o of G.mobs){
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
    collide(this,this.r);
  }
  during(){}
  // clique/toque na silhueta
  hitTest(sx,sy){const o=toScreen(this.x,this.z);return this.alive&&Math.abs(sx-o.x)<this.r+14&&sy>o.y-this.height&&sy<o.y+18;}
  draw(c){
    if(!this.alive)return;
    const o=toScreen(this.x,this.z);
    // recuo/esticão em torno dos pés e leve inclinação no sentido do movimento
    c.save();c.translate(o.x,o.y);c.rotate(clamp(this.vx/this.pace,-1,1)*.06);c.scale(1-this.sq*.8,1+this.sq);c.translate(-o.x,-o.y);
    if(this.hurt>0){ // silhueta branca: pinta só o que o monstro desenhou
      const k=this.layer||(this.layer=sprite(240,200,()=>{})),g=k.getContext('2d');
      g.clearRect(0,0,240,200);g.save();g.translate(120-o.x,165-o.y);this.body(g);g.restore();
      g.globalCompositeOperation='source-atop';g.fillStyle='rgba(255,255,255,.9)';g.fillRect(0,0,240,200);g.globalCompositeOperation='source-over';
      c.drawImage(k,o.x-120,o.y-165);
    }else this.body(c);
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
// Espreitador: fera baixa e veloz; investida em linha reta (aviso curto)
class Stalker extends Monster{
  constructor(x,z){super(x,z,{name:'Espreitador de Espinhos',lvl:2,max:70,r:20,weight:1,height:66,sight:180,range:105,pace:115,accel:520,windup:.65,recover:.8,xp:40,dmg:9});}
  aimAt(hero){this.mark={x:this.x,z:this.z,a:Math.atan2(hero.z-this.z,hero.x-this.x),len:135,w:26,hit:false};}
  release(){this.vx=this.vz=0;}
  during(dt){
    const m=this.mark;if(!m)return;
    // investida: arranca rápido e desacelera
    const v=1000*Math.max(0,1-this.t/.22);
    this.x+=Math.cos(m.a)*v*dt;this.z+=Math.sin(m.a)*v*dt;
    // acerta só quem está dentro da faixa desenhada, quando a fera passa
    const dx=hero.x-m.x,dz=hero.z-m.z,along=dx*Math.cos(m.a)+dz*Math.sin(m.a),off=Math.abs(dz*Math.cos(m.a)-dx*Math.sin(m.a));
    const here=(this.x-m.x)*Math.cos(m.a)+(this.z-m.z)*Math.sin(m.a);
    if(!m.hit&&off<m.w+hero.r*.4&&along>-hero.r&&Math.abs(along-here)<this.r+hero.r){m.hit=true;hero.takeHit(this.dmg);}
  }
  telegraph(c){
    const m=this.mark;if(m&&this.state==='wind')teleLane(c,m.x,m.z,m.a,m.len,m.w,this.t/this.windup);
  }
  body(c){
    const o=toScreen(this.x,this.z),s=this.state,f=this.side,run=s==='chase'?G.t*14:0;
    const low=s==='wind'?9*ease(Math.min(1,this.t/.3)):0,y=o.y+low*.4,bx=o.x-(s==='wind'?f*7:0),by=y-25+low+Math.sin(G.t*3)*1.2;
    const P=(x,yy)=>[bx+x*f,by+yy];
    shadow(c,o.x,o.y,28);
    for(const [x,ph,col] of [[-17,0,'#2c1830'],[13,2,'#2c1830'],[-11,3.1,'#5a2c50'],[19,5,'#5a2c50']]){
      const sw=run?Math.sin(run+ph)*8:0,lift=run?Math.max(0,Math.cos(run+ph))*6:0;
      limb(c,[{x:bx+x*f,y:by+4},{x:bx+(x-5+sw*.4)*f,y:by+13},{x:bx+(x+sw)*f,y:y-lift}],4,col);}
    limb(c,[{x:bx-22*f,y:by-3},{x:bx-36*f,y:by-12+Math.sin(G.t*6)*3},{x:bx-42*f,y:by-26}],4,'#5a2c50');
    for(const [x,h] of [[-18,13],[-7,19],[5,17],[15,11]]){const up=s==='wind'?1.5:1;poly(c,[P(x-6,-8),P(x-9,-8-h*up),P(x+5,-9)],'#ffc46a',2);}
    poly(c,[P(-26,-2),P(-17,-12),P(8,-15),P(22,-8),P(20,7),P(-6,9),P(-22,7)],'#7a3558');
    poly(c,[P(-20,-7),P(-12,-11),P(8,-13),P(16,-9),P(-2,-5)],'#a85070',0);
    poly(c,[P(16,-11),P(21,-25),P(27,-13),P(42,-4),P(39,3),P(27,6),P(17,2)],'#8a3d5e');
    poly(c,[P(29,3),P(39,2),P(35,s==='idle'?5:10),P(28,7)],'#d9d2bd',1.5);
    const eye=s==='wind'||s==='strike'?'#ff5a3c':'#f2d04e';
    c.save();c.shadowColor=eye;c.shadowBlur=s==='wind'?14:5;blob(c,bx+30*f,by-6,3.2,2.4,eye,1);c.restore();
  }
}
// Colosso: torre de pedra e musgo; esmaga uma área marcada no chão por 1,2s
class Colossus extends Monster{
  constructor(x,z){super(x,z,{name:'Colosso das Ruínas',lvl:4,max:170,r:30,weight:.35,height:104,sight:170,range:130,pace:62,accel:200,windup:1.2,recover:1.3,xp:90,dmg:18,area:82});}
  aimAt(hero){this.mark={x:hero.x,z:hero.z};}
  release(hero){
    const m=this.mark;burstFx(m.x,m.z,this.area,'#8d93a8');tremor(.18);this.vx=this.vz=0;
    if(dist(hero,m)<this.area+hero.r*.4)hero.takeHit(this.dmg);
  }
  telegraph(c){
    const m=this.mark;if(m&&this.state==='wind')teleCircle(c,m.x,m.z,this.area,this.t/this.windup);
  }
  body(c){
    const o=toScreen(this.x,this.z),s=this.state,f=this.side;
    const up=s==='wind'?ease(Math.min(1,this.t/.45)):0,down=s==='strike'?1:0;
    const step=s==='chase'?Math.sin(G.t*6)*4:0,y=o.y+Math.abs(step)*-.5,by=y-down*-7+Math.sin(G.t*2)*1.2-up*5;
    shadow(c,o.x,o.y,40);
    for(const k of [-1,1])poly(c,[[o.x+k*8,by-30],[o.x+k*25,by-28],[o.x+k*27,o.y+(k*step)*.6],[o.x+k*7,o.y+(k*step)*.6]],'#584a70');
    poly(c,[[o.x-22,by-27],[o.x-36,by-66],[o.x-14,by-82],[o.x+16,by-84],[o.x+36,by-64],[o.x+22,by-27]],'#7d6a94');
    poly(c,[[o.x-34,by-65],[o.x-14,by-82],[o.x+16,by-84],[o.x+2,by-66]],'#b09cc6',0);
    poly(c,[[o.x+14,by-32],[o.x+36,by-64],[o.x+22,by-27]],'#584a70',0);
    for(const [x,yy,rx] of [[-24,-72,13],[22,-74,11],[8,-83,9]])blob(c,o.x+x,by+yy,rx,6,'#a040c8',2);
    const core=up?'#ff7a45':'#6fe3c8';c.save();c.shadowColor=core;c.shadowBlur=6+up*18;
    poly(c,[[o.x+f*4,by-60],[o.x+f*4+8,by-50],[o.x+f*4,by-38],[o.x+f*4-8,by-50]],core,2);c.restore();
    poly(c,[[o.x+f*8-12,by-74],[o.x+f*8-8,by-92],[o.x+f*8+10,by-92],[o.x+f*8+13,by-74],[o.x+f*8,by-68]],'#937eaa');
    for(const k of [-1,1])blob(c,o.x+f*11+k*5,by-81,2.4,1.8,core,0);
    // braços: sobem no preparo, batem no chão no golpe
    for(const k of [-1,1]){
      const sh={x:o.x+k*32,y:by-64},hand={x:o.x+k*(44-up*18)+down*f*14,y:by-24-up*82+down*18};
      limb(c,[sh,{x:(sh.x+hand.x)/2+k*9,y:(sh.y+hand.y)/2},hand],11,'#6c5a84');
      blob(c,hand.x,hand.y,14,13,'#937eaa');blob(c,hand.x-4,hand.y-5,6,4,'#d0bce4',0);
      poly(c,[[sh.x-11,sh.y+4],[sh.x-6,sh.y-15],[sh.x+k*9,sh.y-22],[sh.x+11,sh.y-6],[sh.x+8,sh.y+6]],'#937eaa');
    }
  }
}
