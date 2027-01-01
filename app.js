(() => {
  "use strict";
  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const replay = document.getElementById("replay");
  const hint = document.getElementById("hint");
  const tg = window.Telegram?.WebApp;
  if (tg) { tg.ready(); tg.expand(); }

  let W = 0, H = 0, DPR = 1, start = performance.now(), last = start;
  let particles = [], textBursts = [], stars = [];
  const TAU = Math.PI * 2;
  const rand = (a,b) => a + Math.random() * (b-a);
  const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
  const smooth = t => { t=clamp(t); return t*t*(3-2*t); };
  const easeOut = t => 1-Math.pow(1-clamp(t),3);

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.round(W*DPR); canvas.height = Math.round(H*DPR);
    ctx.setTransform(DPR,0,0,DPR,0,0);
    stars = Array.from({length: Math.floor(W*H/8500)}, () => ({
      x:rand(0,W), y:rand(0,H), r:rand(.4,1.3), phase:rand(0,TAU)
    }));
  }
  window.addEventListener("resize", resize); resize();

  // A petal is a small cloud of character points on a curved 3-D surface.
  function makeRosePoints() {
    const pts = [];
    const petals = 8;
    for (let layer=0; layer<3; layer++) {
      const count = [7,10,13][layer];
      for (let p=0; p<count; p++) {
        const angle = TAU*p/count + layer*.34;
        const radius = [19,39,58][layer];
        const length = [31,43,50][layer];
        const width = [19,24,28][layer];
        for (let j=0; j<38; j++) {
          const u = rand(-1,1), v = rand(0,1);
          // Curved petal coordinates: narrow base, broad outer edge.
          const localX = u * width * Math.sin(v*Math.PI*.82) * (.55+.45*v);
          const localY = v * length;
          const ca=Math.cos(angle), sa=Math.sin(angle);
          pts.push({
            x: Math.cos(angle)*radius + localX*ca - localY*sa,
            y: Math.sin(angle)*radius + localX*sa + localY*ca,
            z: Math.sin(v*Math.PI)*rand(4,18) + layer*5,
            a: angle, layer, seed:rand(0,TAU),
            char: ["@", "%", "*", "+", "·", "o", "✦"][Math.floor(rand(0,7))]
          });
        }
      }
    }
    // Inner curled core
    for(let i=0;i<190;i++){
      const a=i*.31, r=2+i*.075;
      pts.push({x:Math.cos(a)*r,y:Math.sin(a)*r,z:rand(0,9),a,layer:3,seed:rand(0,TAU),char:["@","%","&","*"][i%4]});
    }
    return pts;
  }
  const rosePoints = makeRosePoints();

  function heartPoints() {
    const arr=[];
    // Filled heart, sampled in a soft cloud so it reads as a solid ASCII shape.
    for(let i=0;i<900;i++){
      const t=rand(0,TAU), s=Math.sqrt(Math.random());
      const x=16*Math.pow(Math.sin(t),3)*s;
      const y=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))*s;
      arr.push({x:x*3.1,y:-y*3.1,z:rand(-12,12),seed:rand(0,TAU),char:["♥","*","+","·","o","♡","%"][Math.floor(rand(0,7))]});
    }
    return arr;
  }
  const heart = heartPoints();

  function project(x,y,z,angle,tilt,scale,cx,cy) {
    const rx=x*Math.cos(angle)-y*Math.sin(angle);
    const ry=x*Math.sin(angle)+y*Math.cos(angle);
    const yy=ry*Math.cos(tilt)-z*Math.sin(tilt);
    const zz=ry*Math.sin(tilt)+z*Math.cos(tilt);
    const perspective=1 + zz*.0014;
    return {x:cx+rx*scale*perspective, y:cy+yy*scale*perspective, depth:zz};
  }

  function drawBackground(time) {
    ctx.fillStyle="#09060d"; ctx.fillRect(0,0,W,H);
    const glow=ctx.createRadialGradient(W*.5,H*.47,5,W*.5,H*.47,Math.min(W,H)*.65);
    glow.addColorStop(0,"rgba(94,24,62,.24)"); glow.addColorStop(.55,"rgba(42,13,38,.13)"); glow.addColorStop(1,"rgba(9,6,13,0)");
    ctx.fillStyle=glow;ctx.fillRect(0,0,W,H);
    for(const s of stars){
      const alpha=.15+.22*(.5+.5*Math.sin(time*.0008+s.phase));
      ctx.fillStyle=`rgba(255,215,231,${alpha})`;ctx.fillRect(s.x,s.y,s.r,s.r);
    }
  }

  function addFallingPetals(cx,cy,scale,time) {
    if(particles.length>500) return;
    for(let i=0;i<3;i++){
      const a=rand(0,TAU), r=rand(35,90);
      particles.push({x:cx+Math.cos(a)*r*scale,y:cy+Math.sin(a)*r*scale,
        vx:rand(-35,35),vy:rand(18,65),life:rand(2.2,4.2),age:0,
        char:["*","%","@","✦","·","+"][Math.floor(rand(0,6))],size:rand(9,15),rot:rand(-2,2)});
    }
  }

  const mainLines = [
    {text:"Софья, я тебя люблю", lang:"РУССКИЙ"},
    {text:"Sophia, I love you", lang:"ENGLISH"},
    {text:"Sophia, ich liebe dich", lang:"DEUTSCH"}
  ];
  const farLines = ["Te amo, Sofía","Je t’aime, Sophia","Ti amo, Sophia","Eu te amo, Sophia","愛してる、ソフィア","사랑해, 소피아"];

  function launchWords(cx,cy) {
    textBursts = [];
    mainLines.forEach((line,i)=>textBursts.push({
      text:line.text, lang:line.lang, x:cx, y:cy+90+i*34, targetY:cy+90+i*34,
      age:0, delay:i*.42, main:true, alpha:0
    }));
    farLines.forEach((line,i)=>textBursts.push({
      text:line, x:rand(W*.14,W*.86), y:H+rand(20,120), targetY:rand(H*.12,H*.84),
      age:0, delay:1.0+i*.26, main:false, alpha:0, drift:rand(-15,15)
    }));
  }

  function drawText(time,dt,heartCenter) {
    for(const item of textBursts){
      item.age += dt;
      const t=clamp((item.age-item.delay)/1.8);
      item.alpha=smooth(t);
      if(item.main){
        const y=item.y+(item.targetY-item.y)*easeOut(t);
        const fontSize=Math.max(15,Math.min(24,W*.052));
        ctx.textAlign="center";
        ctx.font=`${item.lang==="РУССКИЙ"?"600 ":""}${fontSize}px Georgia,serif`;
        ctx.shadowColor="rgba(255,115,170,.55)";ctx.shadowBlur=14;
        ctx.fillStyle=`rgba(255,225,237,${item.alpha})`;
        ctx.fillText(item.text,heartCenter.x,y);
        ctx.shadowBlur=0;
        ctx.font="9px system-ui,sans-serif";
        ctx.fillStyle=`rgba(232,166,194,${item.alpha*.58})`;
        ctx.fillText(item.lang,heartCenter.x,y+15);
      } else {
        const y=item.y+(item.targetY-item.y)*easeOut(t);
        ctx.textAlign="center";ctx.font=`${Math.max(10,Math.min(14,W*.027))}px Georgia,serif`;
        ctx.fillStyle=`rgba(218,160,190,${item.alpha*.24})`;
        ctx.fillText(item.text,item.x+Math.sin(time*.0005+item.delay)*item.drift,y);
      }
    }
  }

  function frame(now) {
    const elapsed=(now-start)/1000, dt=Math.min(.04,(now-last)/1000); last=now;
    drawBackground(now);
    const cx=W*.5, cy=H*.40, scale=Math.min(W/430,H/700)*1.12;
    const turn=smooth(elapsed/5.6);
    const tilt=1.05-(.43*turn); // side-on to more open/isometric
    const bloom=easeOut((elapsed-.65)/4.95);
    const spin=elapsed>5.6 ? (elapsed-5.6)*.95 : elapsed*.32;
    const fullyBloomedAt=5.6;
    const fallStart=fullyBloomedAt+4;
    const heartProgress=smooth((elapsed-fallStart)/3.2);
    const roseAlpha=1-heartProgress;

    // Rose stem and leaves, composed of moving character marks.
    if(elapsed<fallStart+1.2){
      ctx.textAlign="center";ctx.font=`${Math.max(10,13*scale)}px monospace`;
      for(let i=0;i<32;i++){
        const yy=i*4.8*scale, sway=Math.sin(now*.0008+i*.12)*3*scale;
        const x=cx+sway+Math.sin(i*.22)*4*scale;
        ctx.fillStyle=`rgba(117,190,130,${.72*roseAlpha})`;
        ctx.fillText(i%3===0?"╱":i%3===1?"│":"╲",x,cy+55*scale+yy);
      }
      for(let side of [-1,1]){
        for(let i=0;i<24;i++){
          const t=i/24, x=cx+side*(18+t*48)*scale, y=cy+145*scale+t*25*scale+Math.sin(now*.001+i)*2;
          ctx.fillStyle=`rgba(93,169,112,${roseAlpha*.75})`;
          ctx.fillText(["·","/","~","*"][i%4],x,y);
        }
      }
    }

    // Main rose: continuous rotation and gradual perspective change.
    const sorted=rosePoints.slice().sort((a,b)=>a.z-b.z);
    ctx.textAlign="center";ctx.textBaseline="middle";
    for(const p of sorted){
      const opening=12+40*bloom;
      const px=p.x*(.45+.55*bloom), py=p.y*(.42+.58*bloom);
      const q=project(px,py,p.z,spin,tilt,scale,cx,cy);
      const wave=Math.sin(now*.0018+p.seed)*1.7;
      const alpha=(.62+.3*(.5+.5*Math.sin(now*.001+p.seed)))*roseAlpha;
      const size=(8+p.layer*1.1)*scale;
      ctx.font=`${Math.max(6,size)}px monospace`;
      const colors=["#e85b91","#ff8eb2","#c83e79","#ffb5c9"];
      ctx.fillStyle=colors[p.layer%4];
      ctx.globalAlpha=alpha;
      ctx.fillText(p.char,q.x+wave,q.y);
    }
    ctx.globalAlpha=1;

    // Falling petal particles begin after four full seconds of bloom.
    if(elapsed>fallStart && elapsed<fallStart+3.4 && Math.random()<.85) addFallingPetals(cx,cy,scale,now);
    particles=particles.filter(p=>p.age<p.life);
    for(const p of particles){
      p.age+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;
      p.vx+=Math.sin(now*.001+p.rot)*5*dt;
      ctx.globalAlpha=(1-p.age/p.life)*.8;
      ctx.fillStyle="#f58bad";ctx.font=`${p.size*scale}px monospace`;
      ctx.fillText(p.char,p.x,p.y);
    }
    ctx.globalAlpha=1;

    // Heart assembles from the fallen petal characters.
    if(heartProgress>0){
      const heartScale=scale*(.78+.12*heartProgress);
      for(let i=0;i<heart.length;i++){
        const p=heart[i];
        const q=project(p.x,p.y,p.z,Math.sin(now*.00022)*.07,.08,heartScale*heartProgress,cx,cy+12*scale);
        const fade=clamp((heartProgress-.08)*2.5);
        ctx.globalAlpha=fade*(.62+.35*(.5+.5*Math.sin(now*.002+p.seed)));
        ctx.fillStyle=i%5===0?"#ffb4ca":i%3===0?"#e95b91":"#ff82aa";
        ctx.font=`${Math.max(7,10*scale)}px monospace`;
        ctx.fillText(p.char,q.x,q.y);
      }
      ctx.globalAlpha=1;
      if(elapsed>fallStart+1.3) {
        if(textBursts.length===0) launchWords(cx,cy+heartScale*5);
        drawText(now,dt,{x:cx,y:cy});
      }
    }
    if(elapsed<fallStart) {
      hint.style.opacity=String(.65*(1-smooth((elapsed-4.8)/1.2)));
      hint.textContent=elapsed<2.8?"каждый символ — о тебе":"и пусть этот миг длится вечно";
    } else { hint.style.opacity="0"; }
    requestAnimationFrame(frame);
  }

  function restart(){ start=performance.now();last=start;particles=[];textBursts=[];hint.style.opacity="1"; }
  replay.addEventListener("click",restart);
  requestAnimationFrame(frame);
})();
