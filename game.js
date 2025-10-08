import { buildGrid, findPath } from "./pathfinding.js";
let gridData = null;

const czAnim = {
  idle: { img: new Image(), fw: 64, fh: 64, frames: 8, ready: false },
  run: { img: new Image(), fw: 64, fh: 64, frames: 4, ready: false },
  attack: { img: new Image(), fw: 64, fh: 64, frames: 8, ready: false },
};

czAnim.idle.img.src = "sprites/combat_idle.png";
czAnim.run.img.src = "sprites/run.png";
czAnim.attack.img.src = "sprites/spellcast.png";

for (const [k, v] of Object.entries(czAnim)) {
  v.img.onload = () => (v.ready = true, console.log(`[DEBUG] ✅ cz ${k} sprite loaded`));
  v.img.onerror = () => console.error(`[DEBUG] ❌ cz ${k} sprite failed to load`);
}

/* ===== PREVENT DRAG/SELECT ===== */
document.addEventListener("contextmenu", e => e.preventDefault());
document.addEventListener("mousedown", e => e.preventDefault());
document.addEventListener("mousemove", e => e.preventDefault());
document.body.style.userSelect = "none";
document.body.style.webkitUserSelect = "none";
document.body.style.msUserSelect = "none";

/* ===== HITMARKER SOUND ===== */
const hitSound = new Audio("audio/hit.mp3");
hitSound.volume = 0.1;
hitSound.preload = "auto";


/* ===== GUNSHOT SOUND ===== */
const gunSound = new Audio("audio/shoot.mp3");
gunSound.volume = 0.3; // adjust to blend with music
gunSound.preload = "auto";


/* ===== SHOOTER ENEMY SPRITE ===== */
const redEnemySprite = new Image();
redEnemySprite.src = "sprites/binance_tank.png?v=" + Date.now();
let redEnemyReady = false;
redEnemySprite.onload = () => redEnemyReady = true;


/* ===== BULLET SPRITE ===== */
const bulletSprite = new Image();
bulletSprite.src = "sprites/bullets.png?v=" + Date.now(); // cache-buster
let bulletReady = false;
bulletSprite.onload = () => {
  bulletReady = true;
  console.log("[DEBUG] ✅ bullets.png loaded");
};
bulletSprite.onerror = (e) => {
  console.error("[DEBUG] ❌ Failed to load bullets.png", e);
};

bulletSprite.onerror = (e) => {
  console.error("[DEBUG] ❌ Failed to load bullets.png", e);
};

/* ===== MUSIC ===== */
const audioEl = document.getElementById("bgmusic");
let audioCtx, source, lowpass;

function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    source = audioCtx.createMediaElementSource(audioEl);
    lowpass = audioCtx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 20000; // clear sound
    source.connect(lowpass).connect(audioCtx.destination);
  }
}

function playMusic() {
  initAudio();
  audioEl.currentTime = 0;
  audioEl.volume = 0.25;
  audioEl.play().catch(() => {});
}

function stopMusic() {
  audioEl.pause();
  audioEl.currentTime = 0;
}

function setMuffle(enabled) {
  if (!lowpass || !audioCtx) return;
  lowpass.frequency.linearRampToValueAtTime(
    enabled ? 600 : 20000, // muffled or clear
    audioCtx.currentTime + 0.4
  );
}





/* ===== MELEE ENEMY SPRITE ===== */
const czMelee = new Image();
czMelee.src = "sprites/cz_melee.png?v=" + Date.now(); // force cache refresh
let czMeleeReady = false;
czMelee.onload = () => {
  czMeleeReady = true;
  console.log("[DEBUG] ✅ cz_melee sprite loaded");
};
czMelee.onerror = (e) => {
  console.error("[DEBUG] ❌ Failed to load cz_melee.png", e);
};

/* ===== BACKGROUND MAP ===== */
const bgImage = new Image();
bgImage.src = "sprites/ice_map.png";
let bgReady = false;
bgImage.onload = () => {
  bgReady = true;
  console.log("[DEBUG] ✅ Ice map loaded");
};
bgImage.onerror = (e) => {
  console.error("[DEBUG] ❌ Failed to load ice_map.png", e);
};

/* ===== HELPERS ===== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => Math.random() * (b - a) + a;


let walls = [], generateWalls, drawWalls, collidesWithWall;
try {
  const wallsModule = await import("./walls.js");
  walls = wallsModule.walls;
  generateWalls = wallsModule.generateWalls;
  drawWalls = wallsModule.drawWalls;
  collidesWithWall = wallsModule.collidesWithWall;
  console.log("[DEBUG] Successfully loaded walls.js module");
} catch (e) {
  console.error("[DEBUG] Failed to load walls.js:", e);
  walls = [];
  generateWalls = () => {};
  drawWalls = () => {};
  collidesWithWall = () => false;
}

const canvas = document.getElementById("game");
const ctx = canvas ? canvas.getContext("2d") : null;
if (!canvas || !ctx) {
  console.error("[DEBUG] Canvas or context missing! Canvas:", !!canvas, "Context:", !!ctx);
} else {
  console.log("[DEBUG] Canvas and context initialized");
}

/* ===== INPUT ===== */
const isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
if (canvas) canvas.style.touchAction = "none";

let w, h;
function resize() {
  w = window.innerWidth;
  h = window.innerHeight;
  if (!canvas) return;

  const dpr = Math.max(1, window.devicePixelRatio || 1);
  canvas.width  = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width  = w + "px";
  canvas.style.height = h + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // keep joystick position on resize (mobile)
  if (window.joy) window.joy.cy = h - 110;

  console.log("[DEBUG] Canvas resized to", w, "x", h, "DPR:", dpr);
}
window.addEventListener("resize", resize);
resize();





function toCanvasXY(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left) * (canvas.width / rect.width),
    y: (clientY - rect.top) * (canvas.height / rect.height)
  };
}

const keys = new Set();
const mouse = { x: w/2, y: h/2, down: false };

window.addEventListener("keydown", e => keys.add(e.key.toLowerCase()));
window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));

if (canvas) {
  canvas.addEventListener("pointermove", e => {
    const p = toCanvasXY(e.clientX, e.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  }, { passive: false });

  canvas.addEventListener("pointerdown", e => {
    const p = toCanvasXY(e.clientX, e.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    if (!isTouch || e.clientX > window.innerWidth * 0.5) mouse.down = true;
  }, { passive: false });

  window.addEventListener("pointerup", () => mouse.down = false, { passive: false });
}

/* ===== MOBILE JOYSTICK ===== */
let joy = { active:false, cx:90, cy:h-110, vx:0, vy:0, r:60 };

function createJoystick() {
  const base = document.createElement("div");
  base.id = "joy";
  base.style = `
    position:fixed; left:16px; bottom:16px;
    width:${joy.r*2}px; height:${joy.r*2}px;
    border-radius:50%; background:rgba(255,255,255,0.06);
    outline:1px solid rgba(255,255,255,0.15);
    z-index:200; touch-action:none;
  `;
  const knob = document.createElement("div");
  knob.id = "joyk";
  knob.style = `
    position:absolute; left:${joy.r-24}px; top:${joy.r-24}px;
    width:48px; height:48px;
    border-radius:50%; background:rgba(0,255,200,0.4);
    outline:1px solid rgba(0,255,200,0.6);
  `;
  base.appendChild(knob);
  document.body.appendChild(base);

  const ptr = {
    start: e => {
      joy.active = true;
      const r = base.getBoundingClientRect();
      joy.cx = r.left + r.width/2;
      joy.cy = r.top + r.height/2;
      ptr.move(e);
    },
    move: e => {
      if (!joy.active) return;
      const x = e.clientX - joy.cx, y = e.clientY - joy.cy;
      const d = Math.hypot(x,y) || 1, m = Math.min(1, d/joy.r);
      joy.vx = (x/d) * m; joy.vy = (y/d) * m;
      knob.style.left = (joy.r - 24 + joy.vx*joy.r) + "px";
      knob.style.top  = (joy.r - 24 + joy.vy*joy.r) + "px";
    },
    end: () => {
      joy.active = false; joy.vx = 0; joy.vy = 0;
      knob.style.left = (joy.r-24)+"px"; knob.style.top=(joy.r-24)+"px";
    }
  };
  base.addEventListener("pointerdown", e => { base.setPointerCapture(e.pointerId); ptr.start(e); });
  base.addEventListener("pointermove", ptr.move);
  base.addEventListener("pointerup", ptr.end);
  base.addEventListener("pointercancel", ptr.end);
}
if (isTouch) createJoystick();


/* ===== PLAYER ===== */
const player = {
  x: w/2,
  y: h/2,
  r: 20,
  speed: 240,
  hp: 100,
  maxHp: 100,
  state: "idle",  // idle, run, attack
  dir: "down",    // up, down, left, right
  animTimer: 0,
  shootTimer: 0,
  attackTimer: 0,
};
console.log("[DEBUG] Player initialized at", player.x, player.y);

player.blend = 0; // used to crossfade running ↔ shooting

/* ===== GAME DATA ===== */
const bullets = [], enemies = [], drops = [], enemyProjectiles = [];
let wave = 1, spawnDelay = 400, lastTime = performance.now();
let waveInProgress = false, enemiesSpawned = 0, enemiesToSpawn = 0;
let gameOver = false, flashAlpha = 0, waveTransitionTimer = 0, showWaveBanner = false;


/* ===== ENEMIES ===== */
function spawnEnemy() {
  console.log(`[DEBUG] Spawning enemy for wave ${wave}`);

  // Only spawn red shooter bears starting at wave 5
  const type =
    wave >= 5 && Math.random() < 0.4 ? "red" : "white";

  let x, y, tries = 0;
  const margin = 40;

  do {
    const side = Math.floor(Math.random() * 4);
    if (side === 0) { x = margin; y = rand(margin, h - margin); }
    else if (side === 1) { x = w - margin; y = rand(margin, h - margin); }
    else if (side === 2) { x = rand(margin, w - margin); y = margin; }
    else { x = rand(margin, w - margin); y = h - margin; }
    tries++;
    if (tries > 50) break;
  } while (collidesWithWall(x, y, 20));

  const isShooter = type === "red";

// --- Adjust enemy size for better bullet collision ---
const meleeScale = 0.15;        // same scale you use when drawing cz_melee
const meleeSize = 500 * meleeScale; // cz sprite is 500x500
const meleeRadius = meleeSize / 2.4; // ~37–40px hit radius

enemies.push({
  x, y,
  r: isShooter ? 18 : meleeRadius,  // 👈 bigger hitbox for cz enemies
  type,
  vx: 0, vy: 0,
  speed: isShooter ? 45 : 90 + wave * 5,
  hp: 45,
  nextShot: isShooter ? performance.now() + 500 + Math.random() * 300 : Infinity,
  shootCooldown: isShooter ? 2000 + Math.random() * 1000 : Infinity
});

  enemiesSpawned++;
  console.log(`[DEBUG] Spawned ${type} bear at (${Math.round(x)}, ${Math.round(y)})`);
}



/* ===== WAVES ===== */
function startWave() {
  console.log(`[DEBUG] Starting wave ${wave}`);
  enemies.length = 0;
  waveInProgress = true;
  enemiesSpawned = 0;

  // 💥 Scale enemy count each wave
  enemiesToSpawn = 10 + wave * 3.5; // starts with 9, grows by +3 each wave

  // ⚡ Scale spawn speed (faster as waves increase)
  spawnDelay = Math.max(800 - wave * 50, 200); // never faster than 200ms

  showWaveBanner = true;
  waveTransitionTimer = 2.5;

  generateWalls(w, h, wave, player.x, player.y);
  gridData = buildGrid(w, h);

  console.log("[DEBUG] Grid built for pathfinding");
  console.log(`[DEBUG] Wave ${wave} initialized, expecting ${enemiesToSpawn} enemies`);
}

/* ===== SHOOTING ===== */
function shoot() {
  const now = performance.now();
  if (now < player.shootTimer) return;
  player.shootTimer = now + 120;

  // 🔫 play gun sound
  if (gunSound.readyState >= 2) {
    const sfx = gunSound.cloneNode(); // allows overlapping shots
    sfx.volume = gunSound.volume;
    sfx.play().catch(() => {});
  }

  // === Auto-aim on mobile ===
  let targetX = mouse.x;
  let targetY = mouse.y;

  if (isTouch && enemies.length > 0) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - player.x, e.y - player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = e;
      }
    }
    if (nearest) {
      targetX = nearest.x;
      targetY = nearest.y;
    }
  }

  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const a = Math.atan2(dy, dx);

  // --- fire main bullet ---
  bullets.push({
    x: player.x,
    y: player.y,
    vx: Math.cos(a) * 800,
    vy: Math.sin(a) * 800,
    life: 0
  });

  // --- power-up mirrored shot ---
  if (player.powerUpTimer && performance.now() < player.powerUpTimer) {
    const mirrorAngle = a + Math.PI;
    bullets.push({
      x: player.x,
      y: player.y,
      vx: Math.cos(mirrorAngle) * 800,
      vy: Math.sin(mirrorAngle) * 800,
      life: 0
    });
  }

  // --- muzzle flash effect ---
  muzzleFlash.visible = true;
  muzzleFlash.x = player.x;
  muzzleFlash.y = player.y;
  muzzleFlash.timer = performance.now() + 60;

  console.log("[DEBUG] Player shot bullet");
}


//==== steer enemies====//

function hasLineOfSight(ex, ey, px, py) {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const x = ex + (px - ex) * (i / steps);
    const y = ey + (py - ey) * (i / steps);
    if (collidesWithWall(x, y, 6)) return false;
  }
  return true;
}

function steerEnemy(e, dt) {
  if (!gridData) return;
  const now = performance.now();

  // === shooters: hold if LOS ===
  if (e.type === "red" && hasLineOfSight(e.x, e.y, player.x, player.y)) {
    e.vx *= 0.9;
    e.vy *= 0.9;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    return;
  }

  // === direct magnetic pursuit ===
  const dx = player.x - e.x;
  const dy = player.y - e.y;
  const dist = Math.hypot(dx, dy) || 1;
  let dirX = dx / dist;
  let dirY = dy / dist;

  // === wall avoidance (simple raycast feelers) ===
  const feelers = 3;
  let avoidX = 0, avoidY = 0;
  for (let i = 0; i < feelers; i++) {
    const angle = (i - 1) * 0.35; // left, center, right rays
    const fx = e.x + Math.cos(Math.atan2(dirY, dirX) + angle) * 40;
    const fy = e.y + Math.sin(Math.atan2(dirY, dirX) + angle) * 40;
    if (collidesWithWall(fx, fy, e.r)) {
      avoidX -= Math.cos(Math.atan2(dirY, dirX) + angle);
      avoidY -= Math.sin(Math.atan2(dirY, dirX) + angle);
    }
  }

  // === enemy avoidance (repulsion) ===
  for (const other of enemies) {
    if (other === e) continue;
    const ax = e.x - other.x, ay = e.y - other.y;
    const d = Math.hypot(ax, ay);
    if (d > 0 && d < e.r * 4) {
      const push = (1 - d / (e.r * 4)) * 0.9;
      avoidX += (ax / d) * push;
      avoidY += (ay / d) * push;
    }
  }

  // === blend pursuit + avoidance ===
  const steerX = dirX * 1.4 + avoidX * 1.2;
  const steerY = dirY * 1.4 + avoidY * 1.2;

  // === normalize and apply speed ===
  const len = Math.hypot(steerX, steerY) || 1;
  const desiredVX = (steerX / len) * e.speed * 2.0; // 🔥 faster pursuit
  const desiredVY = (steerY / len) * e.speed * 2.0;

  // === instant but still smooth interpolation ===
  const turnRate = e.type === "red" ? 10 : 22;
  e.vx += (desiredVX - e.vx) * turnRate * dt;
  e.vy += (desiredVY - e.vy) * turnRate * dt;

  // === movement with collision ===
  const nextX = e.x + e.vx * dt;
  const nextY = e.y + e.vy * dt;
  if (!collidesWithWall(nextX, e.y, e.r)) e.x = nextX;
  if (!collidesWithWall(e.x, nextY, e.r)) e.y = nextY;

  e.x = clamp(e.x, e.r, w - e.r);
  e.y = clamp(e.y, e.r, h - e.r);
}






/* ===== UPDATE ===== */
function update(dt) {
  if (gameOver) return;
  console.log(`[DEBUG] Update tick, waveInProgress: ${waveInProgress}, spawnDelay: ${spawnDelay}, enemies: ${enemies.length}`);

// --- player movement ---
let ax = 0, ay = 0;
if (isTouch) {
  ax = joy.vx;
  ay = joy.vy;
} else {
  if (keys.has("w") || keys.has("arrowup")) ay--;
  if (keys.has("s") || keys.has("arrowdown")) ay++;
  if (keys.has("a") || keys.has("arrowleft")) ax--;
  if (keys.has("d") || keys.has("arrowright")) ax++;
}

const len = Math.hypot(ax, ay) || 1;
const nx = player.x + (ax / len) * player.speed * dt;
const ny = player.y + (ay / len) * player.speed * dt;

if (!collidesWithWall(nx, player.y, player.r)) player.x = nx;
if (!collidesWithWall(player.x, ny, player.r)) player.y = ny;

player.x = clamp(player.x, player.r, w - player.r);
player.y = clamp(player.y, player.r, h - player.r);

if (ax < 0) player.facing = "left";
else if (ax > 0) player.facing = "right";

player.state = (ax || ay) ? "walk" : "idle";

const firing = isTouch ? true : mouse.down; // mobile always auto-fire
if (firing) shoot();

if (isTouch) {
  const moving = Math.abs(joy.vx) > 0.05 || Math.abs(joy.vy) > 0.05;
  mouse.down = moving; // shooting while moving
  if (moving) {
    player.state = "run"; // keep run anim
    player.isShooting = false; // stop attack blend
    player.blend = 0; // reset blend to pure run
  }
}

// --- determine facing direction ---
if (Math.abs(ax) > Math.abs(ay)) player.dir = ax > 0 ? "right" : "left";
else if (ay !== 0) player.dir = ay > 0 ? "down" : "up";


// --- attack / run blending logic ---
if (!isTouch && mouse.down) {
  player.isShooting = true;
  player.state = (ax || ay) ? "runAttack" : "attack";
  player.blend = Math.min(1, player.blend + dt * 8);
} else {
  player.isShooting = false;
  player.state = (ax || ay) ? "run" : "idle";
  player.blend = Math.max(0, player.blend - dt * 8);
}




// --- attack animation duration ---
if (player.state === "attack") {
  if (!player.attackTimer) player.attackTimer = performance.now();
  else if (performance.now() - player.attackTimer > 350)
    player.state = (ax || ay) ? "run" : "idle";
} else player.attackTimer = 0;


  // --- spawn enemies ---
if (waveInProgress) {
  spawnDelay -= dt * 1000;

  // Spawn small batches for more intensity
  const batchSize = Math.min(2 + Math.floor(wave / 2), 5); // up to 5 at once
  while (spawnDelay <= 0 && enemiesSpawned < enemiesToSpawn) {
    for (let i = 0; i < batchSize && enemiesSpawned < enemiesToSpawn; i++) {
      spawnEnemy();
    }
    spawnDelay += 1200 - wave * 35; // slightly faster spawns as waves progress
  }

    if (enemiesSpawned >= enemiesToSpawn && enemies.length === 0) {
      console.log(`[DEBUG] Ending wave ${wave}`);
      waveInProgress = false;
      showWaveBanner = true;
      waveTransitionTimer = 2.5;
      wave++;
      setTimeout(() => startWave(), 2500);
    }
  }

  // --- enemies ---
  for (const e of enemies) {
    const dx = player.x - e.x;
    const dy = player.y - e.y;
    const dist = Math.hypot(dx, dy);
    const now = performance.now();

    // movement
    steerEnemy(e, dt);

// --- shooter behavior ---
if (e.type === "red" && now > e.nextShot) {
  const a = Math.atan2(dy, dx);
  enemyProjectiles.push({
    x: e.x,
    y: e.y,
    vx: Math.cos(a) * 300,
    vy: Math.sin(a) * 300,
    life: 0
  });

  // Use the dshootCooldown set in spawnEnemy()
  e.nextShot = now + (e.shootCooldown || 2000 + Math.random() * 1000);

  console.log("[DEBUG] Shooter fired projectile");
}


    // melee attackers
// --- melee attackers (white or light-red only) ---
if (e.type !== "red" && dist < e.r + player.r + 5) {
  if (!e.nextAttack || now > e.nextAttack) {
    e.nextAttack = now + 1000;
    player.hp -= 10;
    flashAlpha = 0.6;
    console.log(`[DEBUG] Player hit by ${e.type} melee, HP: ${player.hp}`);
  }
}
}


// --- bullets vs enemies ---
for (let i = enemies.length - 1; i >= 0; i--) {
  const e = enemies[i];
  for (let j = bullets.length - 1; j >= 0; j--) {
    const b = bullets[j];
    if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + 3) {
      bullets.splice(j, 1);
      e.hp = (e.hp ?? 30) - 20;

      // 🔔 play hitmarker sound
      if (hitSound.readyState >= 2) {
        const sfx = hitSound.cloneNode();
        sfx.volume = hitSound.volume;
        sfx.play().catch(() => {});
      }

      if (e.hp <= 0) {
        enemies.splice(i, 1);

        // HP drop (40%)
        if (Math.random() < 0.4) {
          drops.push({ x: e.x, y: e.y, r: 10, type: "hp", life: 10000 });
          console.log("[DEBUG] Enemy dropped HP");
        }

        // Power-up drop (20% chance after wave 5)
        if (wave >= 5 && Math.random() < 0.2) {
          drops.push({ x: e.x, y: e.y, r: 12, type: "power", life: 12000 });
          console.log("[DEBUG] Enemy dropped POWER-UP");
        }
      }

      // ✅ keep this inside the inner for-loop, not after it
      break;
    }
  }
}



  // --- bullet movement ---
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life += dt * 1000;
    if (b.life > 800 || collidesWithWall(b.x, b.y, 3)) bullets.splice(i, 1);
  }

  // --- enemy projectiles ---
  for (let i = enemyProjectiles.length - 1; i >= 0; i--) {
    const p = enemyProjectiles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life += dt * 1000;

    if (p.life > 2000 || collidesWithWall(p.x, p.y, 3)) {
      enemyProjectiles.splice(i, 1);
      continue;
    }

    if (Math.hypot(p.x - player.x, p.y - player.y) < player.r + 5) {
      player.hp -= 5;
      flashAlpha = 0.5;
      enemyProjectiles.splice(i, 1);
      console.log("[DEBUG] Player hit by projectile");
    }
  }

// --- pickups ---
for (let i = drops.length - 1; i >= 0; i--) {
  const d = drops[i];
  if (Math.hypot(player.x - d.x, player.y - d.y) < player.r + d.r) {
    if (d.type === "hp") player.hp = Math.min(player.maxHp, player.hp + 20);
    else if (d.type === "power") {
      player.powerUpTimer = performance.now() + 10000; // 10s
      console.log("[DEBUG] Power-up collected! Extra shot active.");
    }
    drops.splice(i, 1);
  }
}

  // --- HP clamp + game over ---
  player.hp = clamp(player.hp, 0, player.maxHp);
  if (player.hp <= 0 && !gameOver) {
    triggerGameOver();
  }

  // --- visuals + effects ---
  flashAlpha = Math.max(0, flashAlpha - dt * 2);
  if (showWaveBanner) {
    waveTransitionTimer -= dt;
    if (waveTransitionTimer <= 0) showWaveBanner = false;
  }

  // --- update HP bar ---
  const hpFill = document.getElementById("hpfill");
  const hpText = document.getElementById("hptext");
  const hpValue = document.getElementById("hp");
  const waveText = document.getElementById("wave");
  if (hpFill) hpFill.style.width = (player.hp / player.maxHp * 100) + "%";
  if (hpText) hpText.textContent = `${Math.floor(player.hp)} / ${player.maxHp}`;
  if (hpValue) hpValue.textContent = Math.floor(player.hp);
  if (waveText) waveText.textContent = `Wave ${wave}`;
}


/* ===== MUZZLE FLASH EFFECT ===== */
const muzzleFlash = { visible: false, x: 0, y: 0, timer: 0 };

/* ===== DRAW ===== */
function draw(dt) {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);

  // --- background (preserve aspect ratio) ---
  if (bgReady) {
    const imgRatio = bgImage.width / bgImage.height;
    const screenRatio = w / h;
    let drawW, drawH;
    if (imgRatio > screenRatio) {
      drawH = h;
      drawW = h * imgRatio;
    } else {
      drawW = w;
      drawH = w / imgRatio;
    }
    const offsetX = (w - drawW) / 2;
    const offsetY = (h - drawH) / 2;
    ctx.drawImage(bgImage, offsetX, offsetY, drawW, drawH);
  } else {
    ctx.fillStyle = "#a8dcff";
    ctx.fillRect(0, 0, w, h);
  }


  // --- draw walls with fade-in ---
  try { drawWalls(ctx, dt); } catch (e) {}

// --- enemies ---
for (const e of enemies) {
  ctx.save();
  ctx.translate(e.x, e.y);

  // --- MELEE ENEMIES (non-red) ---
  if (e.type !== "red") {
    // --- MELEE ENEMY (uses cz_melee sprite) ---
    if (czMeleeReady) {
      const scale = 0.15;
      const size = 500 * scale;
      ctx.drawImage(czMelee, -size / 2, -size * 0.6, size, size);
    } else {
      ctx.fillStyle = "#d0d0d0";
      ctx.beginPath();
      ctx.arc(0, 0, e.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // flash ring when attacking
    if (e.nextAttack && performance.now() - e.nextAttack < 150) {
      ctx.strokeStyle = "rgba(255, 0, 0, 0.4)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, e.r + 5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }


// --- SHOOTER ENEMIES ---
else if (e.type === "red") {
  if (redEnemyReady) {
    const scale = 0.18;
    const size = 512 * scale; // assuming your tank image is 512px base
    ctx.drawImage(redEnemySprite, -size / 2, -size / 2, size, size);
  } else {
    ctx.fillStyle = "#e33";
    ctx.beginPath();
    ctx.arc(0, 0, e.r, 0, Math.PI * 2);
    ctx.fill();
  }
}


  // --- tiny HP bar above enemies ---
  if (e.hp !== undefined) {
    const barWidth = 30;
    const barHeight = 4;
    const hpRatio = Math.max(0, e.hp / 45); // or e.hp / e.maxHp
    const barX = -barWidth / 2;
    const barY = -e.r - 10;

    // background
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(barX, barY, barWidth, barHeight);

    // gradient fill (green → red)
    const grad = ctx.createLinearGradient(barX, barY, barX + barWidth, barY);
    grad.addColorStop(0, "#00ff00");
    grad.addColorStop(1, "#ff0000");
    ctx.fillStyle = grad;
    ctx.fillRect(barX, barY, barWidth * hpRatio, barHeight);

    // outline
    ctx.strokeStyle = "rgba(255,255,255,0.3)";
    ctx.lineWidth = 0.7;
    ctx.strokeRect(barX, barY, barWidth, barHeight);
  }

  ctx.restore();
}


// --- bullets ---
for (const b of bullets) {
  ctx.save();
  ctx.translate(b.x, b.y);

  const angle = Math.atan2(b.vy, b.vx);
  ctx.rotate(angle);

  // === TRAIL EFFECT ===
  const trailLength = 20;
  const trailAlpha = 0.4;
  const grad = ctx.createLinearGradient(-trailLength, 0, 0, 0);
  grad.addColorStop(0, `rgba(255,255,255,0)`);
  grad.addColorStop(1, `rgba(180,255,200,${trailAlpha})`);
  ctx.fillStyle = grad;
  ctx.fillRect(-trailLength, -1, trailLength, 2);

  // === GLOW EFFECT ===
  ctx.shadowColor = "rgba(150,255,150,0.6)";
  ctx.shadowBlur = 6;

  // === BULLET SPRITE (aspect fixed) ===
  if (bulletReady) {
    const spriteW = 500; // original width of your capsule image
    const spriteH = 250; // original height (adjust if different)
    const scale = 0.1;   // smaller = thinner bullet
    const drawW = spriteW * scale;
    const drawH = spriteH * scale;
    ctx.drawImage(bulletSprite, -drawW / 2, -drawH / 2, drawW, drawH);
  } else {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}



  // --- enemy projectiles ---
  ctx.fillStyle = "rgba(255, 80, 80, 0.9)";
  for (const p of enemyProjectiles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- muzzle flash ---
  if (muzzleFlash.visible && performance.now() < muzzleFlash.timer) {
    const flicker = 0.5 + Math.random() * 0.5;
    ctx.save();
    ctx.fillStyle = `rgba(255, 220, 120, ${0.7 * flicker})`;
    ctx.beginPath();
    ctx.arc(muzzleFlash.x, muzzleFlash.y, 12 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    muzzleFlash.visible = false;
  }

  // --- drops (HP pickups) ---
  for (const d of drops) {
    ctx.save();
    ctx.translate(d.x, d.y);
    if (d.type === "hp") {
      ctx.fillStyle = "green";
      ctx.beginPath();
      ctx.arc(0, 0, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 0);
      ctx.lineTo(4, 0);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4);
      ctx.stroke();
    }
    else if (d.type === "power") {
  ctx.fillStyle = "gold";
  ctx.beginPath();
  ctx.arc(0, 0, d.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "orange";
  ctx.lineWidth = 2;
  ctx.stroke();
}
    ctx.restore();
  }

// --- player ---
ctx.save();
ctx.translate(player.x, player.y);
ctx.globalCompositeOperation = "source-over";

// === animation selection ===
const idleAnim = czAnim.idle.ready ? czAnim.idle : czAnim.run;
const runAnim  = czAnim.run.ready  ? czAnim.run  : idleAnim;
const atkAnim = czAnim.attack.ready ? czAnim.attack : runAnim;
let anim;
const moving = (isTouch && (Math.abs(joy.vx) > 0.05 || Math.abs(joy.vy) > 0.05)) ||
               (!isTouch && (keys.has("w") || keys.has("a") || keys.has("s") || keys.has("d")));
anim = moving ? runAnim : idleAnim;


// === animation speed ===
const speed = anim === runAnim ? 10 : 6;
player.animTimer += dt * speed;


// === smooth loop + flicker guard ===
if (anim === atkAnim) {
  const frameCount = anim.frames;
  const frameIndex = Math.floor(player.animTimer);

  if (mouse.down) {
    // when looping, hold the last frame slightly before wrapping
    if (frameIndex >= frameCount - 1) {
      player.animTimer -= frameCount - 1; // wrap but keep fractional offset
    }
  } else {
    // on release, finish the animation cleanly once
    if (frameIndex >= frameCount - 1) {
      player.animTimer = 0;
    }
  }
} else if (anim === idleAnim) {
  player.animTimer = 0;
}

// === compute frame ===
const frame = Math.floor(player.animTimer) % anim.frames;
const sx = frame * anim.fw;
const sy = ({ up: 0, left: 1, down: 2, right: 3 }[player.dir] ?? 0) * anim.fh;
const scale = 1.8;
const drawW = anim.fw * scale;
const drawH = anim.fh * scale;
const offsetY = -drawH / 1.5;




// === draw sprite ===
ctx.drawImage(
  anim.img,
  sx + 1, sy + 1,                 // trim 1px from top/left
  anim.fw - 2, anim.fh - 2,       // trim 1px from right/bottom
  -drawW / 2, offsetY,
  drawW, drawH
);

ctx.restore();

  // --- red damage flash overlay ---
  if (flashAlpha > 0) {
    ctx.fillStyle = `rgba(255, 0, 0, ${flashAlpha})`;
    ctx.fillRect(0, 0, w, h);
  }

  // --- wave text ---
  if (showWaveBanner) {
    ctx.save();
    ctx.font = "bold 48px Poppins";
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.textAlign = "center";
    ctx.fillText(`WAVE ${wave}`, w / 2, h / 2);
    ctx.restore();
  }
}

  // --- power-up timer HUD ---
// --- power-up timer HUD ---
if (player.powerUpTimer && performance.now() < player.powerUpTimer) {
  const remaining = ((player.powerUpTimer - performance.now()) / 1000).toFixed(1);
  ctx.save();
  ctx.font = "bold 22px Poppins";
  const grad = ctx.createLinearGradient(w / 2 - 60, 0, w / 2 + 60, 0);
  grad.addColorStop(0, "#00d9ff");
  grad.addColorStop(1, "#00ffa3");
  ctx.fillStyle = grad;
  ctx.shadowColor = "rgba(0,255,255,0.6)";
  ctx.shadowBlur = 12;
  ctx.textAlign = "center";
  ctx.fillText(`⚡ Power-Up: ${remaining}s ⚡`, w / 2, 50);
  ctx.restore();
}



/* ===== PAUSE SYSTEM ===== */
let paused = false;
window.addEventListener("keydown", e => {
  if (e.key.toLowerCase() === "escape" && !gameOver) togglePause();
});

function togglePause() {
  paused = !paused;
  const existing = document.getElementById("pauseMenu");
  const baseVolume = 0.25; // your preferred normal volume

  if (paused) {
    // 🔇 Apply muffle effect (lower freq + volume)
    if (typeof setMuffle === "function") setMuffle(true);
    if (audioEl) audioEl.volume = baseVolume * 0.4; // softer but relative to base

    const overlay = document.createElement("div");
    overlay.id = "pauseMenu";
    overlay.style = `
      position:fixed;inset:0;background:rgba(0,0,0,0.6);
      display:flex;align-items:center;justify-content:center;
      flex-direction:column;z-index:999;
      font-family:Poppins,sans-serif;color:white;
      animation:fadeIn 0.3s ease;
    `;
    overlay.innerHTML = `
      <h2 style="font-size:40px;margin-bottom:20px;">Paused</h2>
      <button id="resumeBtn" style="
        background:linear-gradient(90deg,#00ccff,#00ffa8);
        border:none;padding:10px 26px;border-radius:8px;
        font-size:18px;color:white;cursor:pointer;
      ">Resume</button>`;
    document.body.appendChild(overlay);
    document.getElementById("resumeBtn").onclick = togglePause;

  } else {
    // 🔊 Remove muffle effect
    if (typeof setMuffle === "function") setMuffle(false);
    if (audioEl) audioEl.volume = baseVolume; // restore your base volume
    if (existing) existing.remove();
  }
}


/* ===== MAIN LOOP ===== */
function startGameLoop() {
  function loop(now) {
    const dt = Math.min(0.033, (now - lastTime) / 1000);
    lastTime = now;
    if (!paused && !gameOver) update(dt);
    draw(dt);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

/* ===== GAME OVER ===== */
function triggerGameOver() {
  gameOver = true;
  const overlay = document.createElement("div");
  overlay.id = "gameOverMenu";
  overlay.style = `
    position:fixed;inset:0;background:rgba(0,0,0,0.8);
    display:flex;align-items:center;justify-content:center;
    flex-direction:column;z-index:999;color:white;
    font-family:Poppins,sans-serif;animation:fadeIn 0.5s ease;
  `;
  overlay.innerHTML = `
    <h2 style="font-size:40px;margin-bottom:15px;">💀 Game Over</h2>
    <p style="margin-bottom:25px;font-size:18px;">Wave ${wave}</p>
    <button id="restartBtn" style="
      background:linear-gradient(90deg,#00ccff,#00ffa8);
      border:none;padding:10px 26px;border-radius:8px;
      font-size:18px;color:white;cursor:pointer;
    ">Restart</button>`;
  document.body.appendChild(overlay);
  document.getElementById("restartBtn").onclick = () => {
    overlay.remove();
    resetGame();
  };
}

function resetGame() {
  player.hp = player.maxHp;
  enemies.length = 0;
  bullets.length = 0;
  drops.length = 0;
  wave = 1;
  gameOver = false;
  paused = false;
  startWave();
}

/* ===== INITIALIZATION ===== */
const menu = document.getElementById("menuOverlay");
const startBtn = document.getElementById("startBtn");
if (menu && startBtn) {
  startBtn.onclick = () => {
    menu.style.opacity = "0";
    menu.style.pointerEvents = "none";
    menu.style.zIndex = "-1";
    setTimeout(() => menu.remove(), 600);
    playMusic(); // 🔥 start background music
    startWave();
  };
} else startWave();
startGameLoop();
