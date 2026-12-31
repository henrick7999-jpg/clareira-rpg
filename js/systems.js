// Consumíveis da barra rápida e missão inicial
const Items={
  slots:[
    {id:'potion',name:'Poção de HP',n:3,cd:0,max:6},
    {id:'scroll',name:'Pergaminho de Boost',n:2,cd:0,max:1},
    null],
  use(i,hero){
    const s=this.slots[i];if(!s||s.cd>0||hero.dying)return false;
    if(s.n<=0){textFx(hero.x,hero.z,'Sem '+s.name,'#cfd8e8',15);return false;}
    if(s.id==='potion'){
      if(hero.hp>=hero.maxHp){textFx(hero.x,hero.z,'Vida cheia','#cfd8e8',15);return false;}
      const n=Math.min(hero.maxHp-hero.hp,Math.round(hero.maxHp*.4));hero.hp+=n;textFx(hero.x,hero.z,'+'+n,'#7ee08a',22);
    }else{hero.boost=30;textFx(hero.x,hero.z,'Boost 30s','#f2c35a',20);}
    s.n--;s.cd=s.max;burstFx(hero.x,hero.z,26,s.id==='potion'?'#7ee08a':'#f2c35a');Quest.onUse(hero);return true;
  },
  add(i,n=1){this.slots[i].n+=n;},
  // também avança o que corre no tempo fora do herói e dos monstros: projéteis e veneno
  update(dt){for(const s of this.slots)if(s)s.cd=Math.max(0,s.cd-dt);Shots.update(dt,hero);Poison.update(dt,hero);}
};
// Veneno: dano aos poucos; novo acerto renova os 5 s e soma até POISON.max acúmulos
const Poison={t:0,next:0,stacks:0,fx:0,
  apply(hero){
    if(!this.stacks)this.next=POISON.tick;
    this.stacks=Math.min(POISON.max,this.stacks+1);this.t=POISON.dur;textFx(hero.x,hero.z,'Envenenado','#8cff5a',15);
  },
  clear(){this.t=this.next=this.stacks=0;},
  update(dt,hero){
    if(!this.stacks||!dt)return;
    this.t-=dt;this.next-=dt;
    if((this.fx-=dt)<=0){this.fx=.09;emit(hero.x+(Math.random()-.5)*24,hero.z+(Math.random()-.5)*14,8+Math.random()*40,0,0,40+Math.random()*30,.5,'#7fe35a',2.6,'spark');}
    if(this.next<=1e-6){
      this.next+=POISON.tick;const n=POISON.dmg*this.stacks;hero.hp-=n;textFx(hero.x,hero.z,'-'+n,'#8cff5a',17);
      if(hero.hp<=0){hero.die();return;} // mesma morte e respawn de sempre
    }
    if(this.t<=1e-6)this.clear();
  },
  // ícone acima do nome: gota, anel com o tempo restante e número de acúmulos
  draw(c){
    if(!this.stacks)return;const o=toScreen(hero.x,hero.z),x=o.x,y=o.y-(hero.sheet.nameY||90)-22;
    c.save();blob(c,x,y,10,10,'rgba(10,30,10,.85)',0);
    c.strokeStyle='#8cff5a';c.lineWidth=2.5;c.beginPath();c.arc(x,y,10,-1.571,-1.571+6.283*this.t/POISON.dur);c.stroke();
    poly(c,[[x,y-7],[x+5,y+1],[x+3,y+5],[x-3,y+5],[x-5,y+1]],'#6fd83c',1.5);
    if(this.stacks>1){c.font='900 11px Trebuchet MS';c.textAlign='left';c.lineWidth=3;c.strokeStyle=INK;c.strokeText('x'+this.stacks,x+10,y+9);c.fillStyle='#d9ffc4';c.fillText('x'+this.stacks,x+10,y+9);}
    c.restore();
  }
};
const Quest={
  goal:3,kills:0,used:false,hasPage:false,page:null,done:false,
  onKill(m,hero){
    this.kills++;
    // a página cai no 2º abate
    if(this.kills>=2&&!this.hasPage&&!this.page){this.page={x:m.x,z:m.z};textFx(m.x,m.z,'Página da Biblioteca!','#e8c46a',17);}
    if(Math.random()<.3){Items.add(0);textFx(hero.x,hero.z,'+1 Poção','#7ee08a',14);}
    if(Math.random()<.12){Items.add(1);textFx(hero.x,hero.z,'+1 Pergaminho','#f2c35a',14);}
    this.check(hero);
  },
  onUse(hero){this.used=true;this.check(hero);},
  check(hero){
    if(this.done||this.kills<this.goal||!this.hasPage||!this.used)return;
    this.done=true;Items.add(0,2);Items.add(1);hero.gainXp(150);textFx(hero.x,hero.z,'Missão concluída!','#e8c46a',24);
  },
  update(hero){
    if(this.page&&dist(hero,this.page)<34){this.page=null;this.hasPage=true;textFx(hero.x,hero.z,'Página coletada','#e8c46a',18);this.check(hero);}
  },
  drawPage(c){
    const p=this.page;if(!p)return;
    const s=toScreen(p.x,p.z,18+Math.sin(G.t*3)*5),g=toScreen(p.x,p.z);
    shadow(c,g.x,g.y,11);c.save();c.shadowColor='#ffd97a';c.shadowBlur=18;
    poly(c,[[s.x-9,s.y-12],[s.x+6,s.y-13],[s.x+10,s.y-8],[s.x+9,s.y+11],[s.x-8,s.y+12]],'#f3e6c4',2);c.restore();
    c.strokeStyle='#7a5c38';c.lineWidth=1.2;for(let y=-6;y<=6;y+=4){c.beginPath();c.moveTo(s.x-5,s.y+y);c.lineTo(s.x+6,s.y+y-1);c.stroke();}
  }
};
