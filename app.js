(() => {
  "use strict";
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const replay = document.getElementById("replay");
  const hint = document.getElementById("hint");
  const tg = window.Telegram?.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  let W=0,H=0,DPR=1,start=performance.now(),last=start;
  let particles=[],textBursts=[],stars=[];
  const TAU=Math.PI*2;
  const rand=(a,b)=>a+Math.random()*(b-a);
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
  const easeOut=t=>1-Math.pow(1-clamp(t),3);

  function resize(){
    DPR=Math.min(window.devicePixelRatio||1,2);
    W=window.innerWidth;H=window.innerHeight;
    canvas.width=Math.round(W*DPR);canvas.height=Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    stars=Array.from({length:Math.floor(W*H/5200)},()=>({x:rand(0,W),y:rand(0,H),r:rand(.4,1.3),p:rand(0,TAU)}));
  }
  window.addEventListener("resize",resize);resize();

  // Every petal owns its own curved surface and opens from its own hinge.
  // Points are generated in petal-local coordinates, then transformed in 3-D each frame.
  function createPetals(){
    const petals=[];
    const layers=[
      {count:9,length:78,width:34,base:7,fold:1.28,delay:0.00,color:0},
      {count:11,length:62,width:29,base:4,fold:1.12,delay:.13,color:1},
      {count:13,length:45,width:23,base:2,fold:.94,delay:.27,color:2}
    ];
    layers.forEach((cfg,layer)=>{
      for(let n=0;n<cfg.count;n++){
        const angle=TAU*n/cfg.count+layer*.23+(layer===0?.12:0);
        const points=[];
        const samples=88;
        for(let i=0;i<samples;i++){
          const v=Math.sqrt((i+.5)/samples);
          const u=rand(-1,1);
          const widthShape=Math.pow(Math.sin(Math.PI*v),.72);
          points.push({
            v,u,
            jitter:rand(-1.5,1.5),
            seed:rand(0,TAU),
            char:["@", "%", "&", "*", "+", "·", "o", "✦"][Math.floor(rand(0,8))]
          });
        }
        petals.push({...cfg,angle,layer,points,phase:rand(0,TAU)});
      }
    });
    return petals;
  }
  const petals=createPetals();

  // Tight spiral at the heart of the flower.
  const core=Array.from({length:260},(_,i)=>{
    const a=i*.245,r=1.5+i*.105;
    return {x:Math.cos(a)*r,y:Math.sin(a)*r,z:rand(-2,8),char:["@","%","&","*"][i%4],p:rand(0,TAU)};
  });

  function createHeart(){
    const arr=[];
    for(let i=0;i<1050;i++){
      const t=rand(0,TAU),s=Math.sqrt(Math.random());
      const x=16*Math.pow(Math.sin(t),3)*s;
      const y=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))*s;
      arr.push({x:x*2.85,y:-y*2.85,z:rand(-7,7),p:rand(0,TAU),char:["♥","*","+","·","o","♡","%"][Math.floor(rand(0,7))]});
    }
    return arr;
  }
  const heart=createHeart();

  // Camera elevation gradually changes from a side profile to an isometric view.
  function cameraPoint(x,y,z,spin,elevation,cx,cy,scale){
    const cs=Math.cos(spin),ss=Math.sin(spin);
    const wx=x*cs-y*ss, wy=x*ss+y*cs;
    const screenX=wx;
    const screenY=wy*Math.sin(elevation)-z*Math.cos(elevation);
    const depth=wy*Math.cos(elevation)+z*Math.sin(elevation);
    const perspective=900/(900+depth);
    return {x:cx+screenX*scale*perspective,y:cy+screenY*scale*perspective,depth};
  }

  function drawBackground(now){
    ctx.fillStyle="#09060d";ctx.fillRect(0,0,W,H);
    const glow=ctx.createRadialGradient(W*.5,H*.40,5,W*.5,H*.40,Math.min(W,H)*.68);
    glow.addColorStop(0,"rgba(104,25,65,.27)");
    glow.addColorStop(.55,"rgba(42,13,38,.14)");
    glow.addColorStop(1,"rgba(9,6,13,0)");
    ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
    for(const s of stars){
      const a=.12+.2*(.5+.5*Math.sin(now*.0008+s.p));
      ctx.fillStyle=`rgba(255,218,233,${a})`;ctx.fillRect(s.x,s.y,s.r,s.r);
    }
  }

  function drawRose(cx,cy,scale,now,elapsed,roseAlpha){
    const opening=easeOut((elapsed-.65)/5.35);
    const elevation=.14+.62*smooth((elapsed-.25)/5.8);
    const spin=elapsed*.24+Math.max(0,elapsed-6)*.78;
    const render=[];
    for(const petal of petals){
      const localOpen=smooth((elapsed-.65-petal.delay*2.2)/5.35);
      const fold=petal.fold*(1-localOpen)+.10*localOpen;
      const length=petal.length*(.54+.46*localOpen);
      const base=petal.base*(1-localOpen)+petal.base*.55*localOpen;
      const petalAngle=petal.angle+Math.sin(now*.00045+petal.phase)*.025;
      const ca=Math.cos(petalAngle),sa=Math.sin(petalAngle);
      for(const point of petal.points){
        const v=point.v,u=point.u;
        const radial=base+v*length*Math.cos(fold);
        const z=13+v*length*Math.sin(fold)+Math.sin(v*Math.PI)*u*u*7+point.jitter;
        const width=petal.width*Math.pow(Math.sin(Math.PI*v),.72)*(.25+.75*localOpen);
        const tangential=u*width;
        const x=radial*ca-tangential*sa;
        const y=radial*sa+tangential*ca;
        const q=cameraPoint(x,y,z,spin,elevation,cx,cy,scale);
        render.push({q,point,petal,localOpen,v});
      }
    }
    // Back petals first, front petals last: this creates real overlapping layers.
    render.sort((a,b)=>a.q.depth-b.q.depth);
    ctx.textAlign="center";ctx.textBaseline="middle";
    const palette=[
      ["#a92859","#d94378","#f16a98","#ff9cba"],
      ["#b83266","#e95487","#ff8eb0","#ffc0d2"],
      ["#c43e72","#f06b9a","#ffabc4","#ffe0e9"]
    ];
    for(const item of render){
      const {q,point,petal,v,localOpen}=item;
      const shimmer=.84+.16*Math.sin(now*.002+point.seed);
      const edge=(Math.abs(point.u)>.78||v>.88);
      const colorSet=palette[petal.color];
      ctx.globalAlpha=roseAlpha*(.78+.18*shimmer);
      ctx.fillStyle=colorSet[edge?3:(v>.62?2:(v>.28?1:0))];
      const size=Math.max(6,(8.4+(edge?1:0))*scale);
      ctx.font=`${size}px monospace`;
      // Petal tips breathe subtly as if moving in a light breeze.
      const flutter=Math.sin(now*.0015+point.seed+petal.phase)*.8*localOpen;
      ctx.fillText(point.char,q.x+flutter,q.y);
    }
    for(const p of core){
      const q=cameraPoint(p.x,p.y,p.z,spin,elevation,cx,cy,scale);
      ctx.globalAlpha=roseAlpha*(.8+.2*Math.sin(now*.002+p.p));
      ctx.fillStyle=["#ffb4ca","#f77da5","#d83f79"][Math.floor((p.p/TAU)*3)%3];
      ctx.font=`${Math.max(7,10*scale)}px monospace`;
      ctx.fillText(p.char,q.x,q.y);
    }
    ctx.globalAlpha=1;
    return {opening,elevation,spin};
  }

  // Each falling unit is a complete curved petal made of many rose-glyphs.
  // The petals stay intact while falling; only later do their glyphs stream into the words.
  function addFallingPetals(cx,cy,scale){
    if(particles.length>220)return;
    for(let i=0;i<2;i++){
      const a=rand(0,TAU),r=rand(30,78)*scale;
      const glyphs=Array.from({length:27},(_,k)=>({
        u:rand(-1,1),v:rand(0,1),
        char:["@","%","&","*","+","✦","·"][Math.floor(rand(0,7))]
      }));
      particles.push({x:cx+Math.cos(a)*r,y:cy+Math.sin(a)*r,
        vx:Math.cos(a)*rand(12,48),vy:rand(22,62),life:rand(3.2,4.7),age:0,
        rot:rand(-1.5,1.5),spin:rand(-1.8,1.8),scale:scale*rand(.72,1.02),glyphs});
    }
  }

  const mainLines=[
    {text:"Софья, я тебя люблю",lang:"РУССКИЙ"},
    {text:"Sophia, I love you",lang:"ENGLISH"},
    {text:"Sophia, ich liebe dich",lang:"DEUTSCH"}
  ];
  const farLines=["Te amo, Sofía","Je t’aime, Sophia","Ti amo, Sophia","Eu te amo, Sophia","愛してる、ソフィア","사랑해, 소피아","Я люблю тебя, Софья","Ich hab dich lieb","I adore you","Mon amour, Sophia","Sempre con te","Miłość do ciebie","我爱你，索菲娅","사랑은 너야","You are my rose","Du bist mein Herz"];
  function launchWords(cx,cy){
    textBursts=[];
    mainLines.forEach((line,i)=>{
      const chars=[...line.text];
      const size=Math.max(15,Math.min(24,W*.052));
      const width=chars.length*size*.59;
      chars.forEach((ch,j)=>textBursts.push({ch,lang:line.lang,x:cx+rand(-W*.42,W*.42),y:H+rand(20,H*.35),
        tx:cx-width/2+j*size*.59,ty:cy+90+i*36,age:0,delay:rand(0,.65)+j*.018,main:true,size}));
    });
    farLines.forEach((line,i)=>textBursts.push({text:line,x:rand(W*.08,W*.92),y:H+rand(20,120),targetY:rand(H*.08,H*.9),age:0,delay:1+i*.16,main:false,drift:rand(-20,20)}));
  }
  function drawText(now,dt,cx){
    for(const item of textBursts){
      item.age+=dt;
      const t=clamp((item.age-item.delay)/1.9),alpha=smooth(t);
      if(item.main){
        const x=item.x+(item.tx-item.x)*easeOut(t),y=item.y+(item.ty-item.y)*easeOut(t);
        ctx.textAlign="center";ctx.textBaseline="middle";
        ctx.font=`${item.size}px monospace`;
        ctx.shadowColor="rgba(255,115,170,.62)";ctx.shadowBlur=12;
        ctx.fillStyle=`rgba(255,220,235,${alpha})`;
        ctx.fillText(item.ch,x,y);
        ctx.shadowBlur=0;
        if(item.ch.trim() && Math.random()<.018){ctx.fillStyle=`rgba(255,145,185,${alpha*.5})`;ctx.fillText("✦",x+rand(-3,3),y+rand(-3,3));}
      }else{
        const y=item.y+(item.targetY-item.y)*easeOut(t);
        ctx.textAlign="center";ctx.font=`${Math.max(10,Math.min(14,W*.027))}px Georgia,serif`;
        ctx.fillStyle=`rgba(218,160,190,${alpha*.25})`;
        ctx.fillText(item.text,item.x+Math.sin(now*.0005+item.delay)*item.drift,y);
      }
    }
  }

  function frame(now){
    const elapsed=(now-start)/1000,dt=Math.min(.04,(now-last)/1000);last=now;
    drawBackground(now);
    const scale=Math.min(W/430,H/700)*1.06;
    const cx=W*.5,cy=H*.355;
    const fullyBloomedAt=6.0;
    const fallStart=fullyBloomedAt+4.0;
    const heartProgress=smooth((elapsed-fallStart)/3.3);
    const roseAlpha=1-heartProgress;
    drawRose(cx,cy,scale,now,elapsed,roseAlpha);

    if(elapsed>fallStart&&elapsed<fallStart+3.5&&Math.random()<.9)addFallingPetals(cx,cy,scale);
    particles=particles.filter(p=>p.age<p.life);
    for(const p of particles){
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx+=Math.sin(now*.001+p.rot)*5*dt;
      p.rot+=p.spin*dt;
      const fade=(1-p.age/p.life)*.9;
      // A complete petal silhouette: tapered, curved rows of glyphs rotate together.
      for(const g of p.glyphs){
        const v=g.v,halfWidth=Math.sin(Math.PI*v)*12*p.scale;
        const lx=(g.u*halfWidth),ly=(v-.5)*43*p.scale;
        const rx=lx*Math.cos(p.rot)-ly*Math.sin(p.rot),ry=lx*Math.sin(p.rot)+ly*Math.cos(p.rot);
        ctx.globalAlpha=fade;ctx.fillStyle=v>.78?"#ffc0d4":"#f477a0";
        ctx.font=`${Math.max(5,7*p.scale)}px monospace`;ctx.textAlign="center";
        ctx.fillText(g.char,p.x+rx,p.y+ry);
      }
    }
    ctx.globalAlpha=1;

    if(heartProgress>0){
      const hs=scale*(.78+.12*heartProgress);
      for(let i=0;i<heart.length;i++){
        const p=heart[i];
        const q=cameraPoint(p.x,p.y,p.z,Math.sin(now*.00022)*.07,.08,cx,cy+12*scale,hs*heartProgress);
        ctx.globalAlpha=clamp((heartProgress-.08)*2.5)*(.62+.35*(.5+.5*Math.sin(now*.002+p.p)));
        ctx.fillStyle=i%5===0?"#ffb4ca":i%3===0?"#e95b91":"#ff82aa";
        ctx.font=`${Math.max(7,10*scale)}px monospace`;ctx.fillText(p.char,q.x,q.y);
      }
      ctx.globalAlpha=1;
      if(elapsed>fallStart+1.3){
        if(textBursts.length===0)launchWords(cx,cy+hs*5);
        drawText(now,dt,cx);
      }
    }
    if(elapsed<fallStart){
      hint.style.opacity=String(.65*(1-smooth((elapsed-5.2)/1.1)));
      hint.textContent=elapsed<3?"каждый символ — о тебе":"роза раскрывается для тебя";
    }else hint.style.opacity="0";
    requestAnimationFrame(frame);
  }

  function restart(){start=performance.now();last=start;particles=[];textBursts=[];hint.style.opacity="1";}
  replay.addEventListener("click",restart);
  requestAnimationFrame(frame);
})();