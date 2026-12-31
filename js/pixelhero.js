// Arte do herói: gera em código uma folha no mesmo formato de um PNG externo (ver drawSheet em render.js).
// Para usar um PNG seu, coloque o caminho em HERO_SHEET_URL. Layout: 256x576 px, quadros de 64x64,
// pés em (32,58); linhas = parado(2), correndo(4), atacando(3), cada um em frente / lado (direita) / costas.
const HERO_SHEET_URL=null;
const PIX_META={fw:64,fh:64,ax:32,ay:58,scale:2,nameY:92,rows:{idle:0,run:3,attack:6},frames:{idle:2,run:4,attack:3},dirs:{down:0,side:1,up:2}};

// H/h cabelo, S/s pele, E olho, T/t/L túnica (base, sombra, luz), M/m/N ombreira, R/r faixa, G/g ouro, B/b bota, P/p calça, W/w punho
const PIX={H:'#e9e7f4',h:'#9d9abd',S:'#e8b994',s:'#b07a66',E:'#1c1530',T:'#2a2d48',t:'#1a1b30',L:'#424970',
  M:'#6d768f',m:'#444b64',N:'#aab4cc',R:'#c42f3d',r:'#7d1f31',G:'#d9a94f',g:'#8f6a33',B:'#34272f',b:'#1f171f',P:'#33354f',p:'#24253a',W:'#6b4a4c',w:'#4a3238'};
const HEADS={
  down:['....HHH.....','....RRR.....','..HHHHHHHh..','.HHHHHHHHHh.','.HHHHHHHHhh.','.HHSSHHSShh.','.HSSSSSSSsh.','.HSEESSEEsh.','.hSSSSSSSsh.','.h.SSssSs.h.','.h..SSSs..h.','.....ss.....'],
  side:['..HHH.......','...RR.......','..HHHHHHH...','.HHHHHHHHH..','hHHHHHHHHHH.','hHHHHHHHSSH.','hHHHHsSSSSS.','hHHHssSSEES.','hhHHsSSSSSSS','hh.hsSSSSSs.','.h...sSSS...','.....sss....'],
  up:['.....HHH....','.....RRR....','..hHHhhHHh..','.hHHhHHhHhh.','.HHhHHHHhHh.','.HhHHhhHHhh.','.HhHhHHhHhh.','.hHHhHHhHhh.','.hHhHHHhhhh.','..hHhHHhhh..','...hhHhhh...','....hHh.h...','.....h......']};
const TORSOS={
  down:['......GGSSGG......','...NNMLGSSGTMmm...','..NMMMMTGGTMMmmm..','..GGGGLTTGTtgggg..','.....LLTGTTtt.....','.....LLTTGTtt.....','......LTTTGt......','......RRRRRr......','......rRGGrr......','.....LTTRRTtt.....','.....LTTRrTtt.....','....LLTTRrTTtt....','....LTTt.r.TTt....','....GGg..r..ggg...'],
  side:['.......GSSG.......','......NNMMMm......','.....NMMMMMmm.....','.....GGGGGGgg.....','......LTTGTt......','......LTTGTt......','.......LTTt.......','.......RRRr.......','......RrRGr.......','......LTTTtt......','......LTTTtt......','.....LTTTTTtt.....','.....LTTTTTtt.....','.....GGGGGggg.....'],
  up:['......GGGGGG......','...NNMLTTTTTMmm...','..NMMMMTTTTMMmmm..','..GGGGLTGGTtgggg..','.....LLGTTGtt.....','.....LLTGGTtt.....','......LTTTtt......','......RRRRRr......','......rrRRrr......','.....LTTTTTtt.....','.....LTTTtTtt.....','....LLTTTtTTtt....','....LTTTTtTTTt....','....GGGGGggggg....']};
// espada por direção: [mãoX,mãoY,direçãoX,direçãoY]; guarda e 3 quadros de ataque
const SWORD={
  down:{guard:[22,43,-.75,.66],attack:[[23,31,-.6,-.8],[28,39,-.15,1],[40,42,.9,.42]]},
  side:{guard:[38,43,.87,.5],attack:[[24,31,-.7,-.7],[38,37,1,0],[38,44,.75,.66]]},
  up:{guard:[42,43,.75,.66],attack:[[41,31,.6,-.8],[34,30,-.1,-1],[23,36,-.95,-.3]]}};

function buildHeroSheet(){
  const {fw,fh}=PIX_META,dirs=['down','side','up'],blade=[];
  const img=sprite(fw*4,fh*9,c=>{
    const px=(x,y,col,w=1,h=1)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),w,h);};
    const grid=(rows,x,y)=>rows.forEach((r,j)=>[...r].forEach((k,i)=>{if(PIX[k])px(x+i,y+j,PIX[k]);}));
    const line=(a,b,col,w)=>{const n=Math.ceil(Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1])))||1;for(let i=0;i<=n;i++)px(a[0]+(b[0]-a[0])*i/n-(w>>1),a[1]+(b[1]-a[1])*i/n-(w>>1),col,w,w);};
    // devolve [meioX,meioY,pontaX,pontaY,mãoX,mãoY] para o brilho e o rastro (camadas à parte)
    const sword=([hx,hy,dx,dy])=>{
      const l=Math.hypot(dx,dy),ux=dx/l,uy=dy/l,at=(u,v=0)=>[hx+ux*u-uy*v,hy+uy*u+ux*v];
      line(at(-5),at(1),PIX.w,2);px(...at(-6),PIX.G,2,2);line(at(2,-3),at(2,3),PIX.G,2);
      line(at(3,1),at(20,1),'#7f8db0',2);line(at(3),at(21),'#cdd9ee',2);line(at(4,-1),at(22,-1),'#f8fcff',1);px(...at(23),'#ffffff');
      return [...at(13),...at(23),hx,hy];
    };
    // perna em dois segmentos: coxa, canela enfaixada e bota
    const leg=(hip,knee,foot,far,toe)=>{
      line(hip,knee,far?PIX.p:PIX.P,4);line(knee,foot,far?PIX.w:PIX.W,3);
      px(foot[0]-2,foot[1]-1,far?PIX.b:PIX.B,4,3);if(toe)px(foot[0]+2,foot[1]+1,far?PIX.b:PIX.B,2,1);px(foot[0]-2,foot[1]-2,PIX.g,4,1);
    };
    const arm=(sh,hand,bend,far)=>{
      const el=[(sh[0]+hand[0])/2+bend,(sh[1]+hand[1])/2+1];
      line(sh,el,far?PIX.t:PIX.T,4);line(el,hand,far?PIX.w:PIX.W,3);px(el[0]-1,el[1]-1,PIX.g,2,2);px(hand[0]-1,hand[1]-1,far?PIX.s:PIX.S,3,3);
    };
    Object.keys(PIX_META.rows).forEach(anim=>dirs.forEach(dir=>{
      const row=PIX_META.rows[anim]+PIX_META.dirs[dir];blade[row]=[];
      for(let f=0;f<PIX_META.frames[anim];f++){
        c.save();c.translate(f*fw,row*fh);c.beginPath();c.rect(0,0,fw,fh);c.clip();
        const run=anim==='run',hit=anim==='attack',side=dir==='side';
        const bob=run?(f%2?-1:0):anim==='idle'?f:f===1?1:0,lean=side?(hit?[-2,3,2][f]:run?2:0):0;
        const pose=hit?SWORD[dir].attack[f]:SWORD[dir].guard;
        const hand=[pose[0]+(run?[1,0,-1,0][f]:0),pose[1]+bob,pose[2],pose[3]];
        const behind=dir==='up'||(hit&&f===0);
        if(behind)blade[row][f]=sword(hand);
        // pernas
        if(side){
          const hip=[32+lean/2,42+bob];
          const step=run?[[7,0],[2,-4],[-7,0],[-2,-1]][f]:hit?[5,0]:[3,0];
          const other=run?[[-7,0],[-2,-1],[7,0],[2,-4]][f]:hit?[-7,0]:[-3,0];
          leg(hip,[hip[0]+other[0]*.4,49+other[1]/2],[hip[0]+other[0],55+other[1]],true,true);
          leg(hip,[hip[0]+step[0]*.6+1,49+step[1]/2],[hip[0]+step[0],56+step[1]],false,true);
        }else [0,1].forEach(i=>{
          const s=i?1:-1,lift=run?((f===1&&i)||(f===3&&!i)?4:0):0,wide=hit?2:0;
          leg([32+s*3,42+bob],[32+s*(4+wide/2),49-lift/2],[32+s*(4+wide),56-lift],dir==='up'&&!!i,false);
        });
        // braços, tronco, cabeça
        const L=[25,32+bob],Rt=[39,32+bob];
        if(!side)arm(dir==='down'?Rt:L,dir==='down'?[42,43+bob+(run?[2,0,-2,0][f]:0)]:[22,43+bob+(run?[-2,0,2,0][f]:0)],dir==='down'?2:-2,true);
        else arm([31+lean,33+bob],[27+lean+(run?[-4,0,5,0][f]:0),43+bob],-2,true);
        grid(TORSOS[dir],23+lean,29+bob);
        grid(HEADS[dir],26+lean+(side&&hit&&f===1?1:0),18+bob);
        if(!behind)blade[row][f]=sword(hand);
        const main=side?[33+lean,33+bob]:dir==='down'?L:Rt;
        arm(main,hand,side?-1:dir==='down'?-2:2,false);
        c.restore();
      }
    }));
    shadePixels(c,fw*4,fh*9);
  });
  return {...PIX_META,img,glow:blade};
}
// Acabamento: luz de recorte fria no alto/esquerda, sombra direcional embaixo/direita
// e contorno tingido pela própria cor vizinha (em vez de um preto uniforme).
function shadePixels(c,w,h){
  const d=c.getImageData(0,0,w,h),a=d.data,src=new Uint8ClampedArray(a),solid=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&src[(y*w+x)*4+3]>0;
  const rim=[180,215,255],near=[[1,0,.5],[0,1,.55],[-1,0,.3],[0,-1,.25]];
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    if(src[i+3]){
      const lit=!solid(x-1,y)||!solid(x,y-1),dark=!solid(x+1,y)||!solid(x,y+1);
      for(let k=0;k<3;k++)a[i+k]=lit?src[i+k]+(rim[k]-src[i+k])*.3:dark?src[i+k]*.66:src[i+k];
    }else{
      const n=near.find(([dx,dy])=>solid(x+dx,y+dy));if(!n)continue;
      const j=((y+n[1])*w+x+n[0])*4;
      a[i]=src[j]*n[2]*.8;a[i+1]=src[j+1]*n[2]*.75;a[i+2]=src[j+2]*n[2]+18;a[i+3]=235;
    }
  }
  c.putImageData(d,0,0);
}
Hero.prototype.sheet=buildHeroSheet();
// Layout do PNG externo. Por padrão é o mesmo da arte gerada. Exemplo com diagonais e mais quadros (1 linha por direção):
// const HERO_SHEET_META={fw:64,fh:64,ax:32,ay:58,scale:2,nameY:92,
//   rows:{idle:0,run:5,attack:10},frames:{idle:4,run:8,attack:6},attackSplit:[2,2,2],fps:{idle:4},
//   dirs:{down:0,downSide:1,side:2,upSide:3,up:4}};   // PNG de 512x960
const HERO_SHEET_META=PIX_META;
if(HERO_SHEET_URL)loadSheet(HERO_SHEET_URL,HERO_SHEET_META,s=>{Hero.prototype.sheet=s;});
