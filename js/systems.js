// Consumíveis da barra rápida e missão inicial
const Items={
  slots:[
    {id:'potion',name:'Poção de HP',n:3,cd:0,max:6},
    {id:'scroll',name:'Pergaminho de Boost',n:2,cd:0,max:1},
    null],
  use(i,hero){
    const s=this.slots[i];if(!s||s.cd>0)return false;
    if(s.n<=0){textFx(hero.x,hero.z,'Sem '+s.name,'#cfd8e8',15);return false;}
    if(s.id==='potion'){
      if(hero.hp>=hero.maxHp){textFx(hero.x,hero.z,'Vida cheia','#cfd8e8',15);return false;}
      const n=Math.min(hero.maxHp-hero.hp,Math.round(hero.maxHp*.4));hero.hp+=n;textFx(hero.x,hero.z,'+'+n,'#7ee08a',22);
    }else{hero.boost=30;textFx(hero.x,hero.z,'Boost 30s','#f2c35a',20);}
    s.n--;s.cd=s.max;burstFx(hero.x,hero.z,26,s.id==='potion'?'#7ee08a':'#f2c35a');Quest.onUse(hero);return true;
  },
  add(i,n=1){this.slots[i].n+=n;},
  update(dt){for(const s of this.slots)if(s)s.cd=Math.max(0,s.cd-dt);}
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
