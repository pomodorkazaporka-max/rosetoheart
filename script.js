
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const finalMessage = document.getElementById("final-message");

const tg = window.Telegram?.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
  tg.setHeaderColor("#080609");
  tg.setBackgroundColor("#080609");
}

let W, H, cx, cy;
let startTime = performance.now();
let lastTime = startTime;
let particles = [];
let stars = [];
let animationFrame;

const chars = ".*+x#@%&$";
const roseChars = "·:*+x#@";
const pink = ["#ffb4ca", "#ed91ad", "#d86e91", "#ffc9d9"];

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  cx = W / 2;
  cy = H * 0.51;

  canvas.width = W * dpr;
  canvas.height = H * dpr;
  canvas.style.width = W + "px";
  canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  createStars();
}

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function ease(t) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

function createStars() {
  stars = [];
  for (let i = 0; i < 65; i++) {
    stars.push({
      x: rand(0, W),
      y: rand(0, H),
      size: rand(0.5, 1.5),
      phase: rand(0, 6.28)
    });
  }
}

// Формирование лепестков в локальных координатах розы.
function createPetals() {
  particles = [];

  const layers = 5;
  const perLayer = 13;
  const samples = 100;

  for (let layer = 0; layer < layers; layer++) {
    for (let petal = 0; petal < perLayer; petal++) {
      const baseAngle =
        (petal / perLayer) * Math.PI * 2 +
        layer * 0.27;

      for (let j = 0; j < samples; j++) {
        const u = j / samples;
        const a = u * Math.PI * 2;

        const spread = 0.35 + layer * 0.14;
        const radius = 0.12 + layer * 0.105;

        const wave = Math.sin(a * 2) * 0.12;
        const r = radius * (0.72 + 0.28 * Math.cos(a));

        const localX =
          Math.cos(baseAngle) * (r + wave) * 1.6;

        const localZ =
          Math.sin(baseAngle) * (r + wave) * 1.6;

        const localY =
          Math.sin(a) * spread * (0.4 + layer * 0.1);

        particles.push({
          x: localX,
          y: localY,
          z: localZ,
          layer,
          angle: baseAngle,
          char: roseChars[
            Math.floor(Math.random() * roseChars.length)
          ],
          phase: rand(0, 6.28),
          seed: rand(0, 100),
          color: pink[Math.floor(rand(0, pink.length))],
          fall: 0,
          fallen: false
        });
      }
    }
  }
}

function project(x, y, z, yaw, scale) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);

  const rx = x * cos - z * sin;
  const rz = x * sin + z * cos;

  const perspective = 1 / (1 + rz * 0.12);

  return {
    x: cx + rx * scale * perspective,
    y: cy + y * scale * perspective,
    z: rz,
    scale: perspective
  };
}

function drawStars(time) {
  for (const s of stars) {
    const alpha = 0.12 + 0.15 * Math.sin(time * 0.001 + s.phase);
    ctx.fillStyle = `rgba(255,190,210,${alpha})`;
    ctx.fillText(".", s.x, s.y);
  }
}

function drawRose(time, progress, bloom, rotation) {
  const yaw = -1.05 + 0.85 * ease(progress);
  const size = Math.min(W, H) * 0.64;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const sorted = [...particles].sort((a, b) => a.z - b.z);

  for (const p of sorted) {
    const open = bloom * (0.55 + p.layer * 0.12);
    const spin = rotation + p.angle * 0.12;

    const x = p.x * (0.48 + open) * size;
    const z = p.z * (0.48 + open) * size;
    const y = p.y * size;

    const c = Math.cos(spin);
    const s = Math.sin(spin);

    const xx = x * c - z * s;
    const zz = x * s + z * c;

    const float = Math.sin(time * 0.0018 + p.phase) * 2;

    const pos = project(xx, y + float, zz, yaw, 1);

    const depth = Math.max(0.35, pos.scale);
    const alpha = 0.72 + Math.sin(time * 0.002 + p.seed) * 0.22;

    ctx.font = `${Math.max(5, 7.5 * depth)}px monospace`;
    ctx.fillStyle = p.color;
    ctx.globalAlpha = alpha;
    ctx.fillText(p.char, pos.x, pos.y);
  }

  ctx.globalAlpha = 1;

  // Центральная часть цветка.
  for (let i = 0; i < 70; i++) {
    const a = i * 2.399;
    const r = Math.sqrt(i) * 2.1;
    const x = cx + Math.cos(a + rotation) * r;
    const y = cy + Math.sin(a + rotation) * r;

    ctx.fillStyle = i % 2 ? "#ffc2d2" : "#e982a4";
    ctx.font = "8px monospace";
    ctx.fillText(i % 3 ? "*" : "@", x, y);
  }
}

// Форма сердца в координатах от -1 до 1.
function heartPoint(t) {
  const x = 16 * Math.pow(Math.sin(t), 3);
  const y =
    13 * Math.cos(t) -
    5 * Math.cos(2 * t) -
    2 * Math.cos(3 * t) -
    Math.cos(4 * t);

  return { x: x / 17, y: -y / 17 };
}

let fallingParticles = [];

function createFallingParticles() {
  fallingParticles = [];

  for (let i = 0; i < 800; i++) {
    const p = particles[Math.floor(rand(0, particles.length))];

    fallingParticles.push({
      x: cx + p.x * 65,
      y: cy + p.y * 65,
      vx: rand(-1.5, 1.5),
      vy: rand(-2.2, 0.4),
      target: heartPoint(rand(0, Math.PI * 2)),
      char: p.char,
      color: p.color,
      delay: rand(0, 2.2),
      phase: rand(0, 6.28),
      size: rand(6, 9)
    });
  }
}

function drawHeart(time, phase) {
  const size = Math.min(W, H) * 0.20;
  const centerY = H * 0.51;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (const p of fallingParticles) {
    const localTime = Math.max(0, phase - p.delay);
    const progress = ease(localTime / 2.5);

    const tx = cx + p.target.x * size;
    const ty = centerY + p.target.y * size;

    const startX = p.x + Math.sin(time * 0.001 + p.phase) * 15;
    const startY = p.y - localTime * 18;

    const x = startX + (tx - startX) * progress;
    const y = startY + (ty - startY) * progress;

    ctx.fillStyle = p.color;
    ctx.globalAlpha = 0.45 + progress * 0.55;
    ctx.font = `${p.size}px monospace`;
    ctx.fillText(p.char, x, y);
  }

  ctx.globalAlpha = 1;
}

const languages = [
  { text: "Te amo, Sophia", x: 0.16, y: 0.33 },
  { text: "Je t'aime, Sophia", x: 0.82, y: 0.40 },
  { text: "Ti amo, Sophia", x: 0.17, y: 0.70 },
  { text: "Ik hou van je", x: 0.82, y: 0.76 },
  { text: "愛してる", x: 0.50, y: 0.84 }
];

function drawBackgroundWords(time, alpha) {
  ctx.textAlign = "center";
  ctx.font = "10px monospace";

  languages.forEach((item, index) => {
    const drift = Math.sin(time * 0.0004 + index) * 7;

    ctx.fillStyle = `rgba(220,145,175,${alpha * 0.32})`;
    ctx.fillText(
      item.text,
      W * item.x + drift,
      H * item.y
    );
  });
}

function draw(time) {
  const elapsed = (time - startTime) / 1000;

  ctx.clearRect(0, 0, W, H);

  drawStars(time);

  // 0–3 секунды: поворот к зрителю.
  const turn = ease(elapsed / 3);

  // 0–3 секунды: постепенное раскрытие.
  const bloom = ease(elapsed / 3);

  // Вращение продолжается до седьмой секунды.
  const rotation = elapsed * 1.15;

  if (elapsed < 7) {
    drawRose(time, turn, bloom, rotation);
  }

  // На седьмой секунде лепестки начинают отделяться.
  if (elapsed >= 7 && elapsed < 9.5) {
    drawRose(time, 1, 1, rotation);
    drawHeart(time, elapsed - 7);
  }

  // После отделения лепестков остаётся сердце.
  if (elapsed >= 9.5) {
    drawHeart(time, elapsed - 7);
  }

  // Фоновые фразы появляются постепенно.
  const bgAlpha = ease((elapsed - 8) / 3);
  if (bgAlpha > 0) {
    drawBackgroundWords(time, bgAlpha);
  }

  // Основные надписи собираются после сердца.
  if (elapsed > 10) {
    finalMessage.classList.add("visible");
  }

  // Перезапуск композиции после завершения.
  if (elapsed > 22) {
    startTime = time;
    finalMessage.classList.remove("visible");
    createFallingParticles();
  }

  animationFrame = requestAnimationFrame(draw);
}

function start() {
  cancelAnimationFrame(animationFrame);
  startTime = performance.now();
  finalMessage.classList.remove("visible");
  createPetals();
  createFallingParticles();
  draw(startTime);
}

document.getElementById("restart").addEventListener("click", start);

window.addEventListener("resize", resize);

resize();
start();
