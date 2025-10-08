// walls.js
// Procedural walls that appear each wave — animated fade-in with overlap prevention

export const walls = [];
let wallFadeTimer = 0;
let wallFadeDuration = 1200; // ms fade duration

/**
 * Generate new random walls per wave.
 * Prevents overlaps & keeps area near player clear.
 */
export function generateWalls(w, h, wave, playerX = w / 2, playerY = h / 2) {
  walls.length = 0;
  wallFadeTimer = 0; // reset fade effect

  // 🧱 fixed max of 7 walls
  const wallCount = Math.min(3 + wave, 7);
  const safeRadius = 160; // area around player with no walls
  const minSpacing = 80;  // keep them from overlapping
  const centerBias = 0.25; // 0=random, 1=centered
  const sizeScale = 1.0;   // smaller overall walls

  for (let i = 0; i < wallCount; i++) {
    const wallW = (45 + Math.random() * 55) * sizeScale;
    const wallH = (20 + Math.random() * 40) * sizeScale;

    let x, y, tries = 0, valid = false;

    while (!valid && tries < 300) {
      // bias position toward screen center
      x = w * (0.5 + (Math.random() - 0.5) * (1 - centerBias));
      y = h * (0.5 + (Math.random() - 0.5) * (1 - centerBias));
      const centerX = x + wallW / 2;
      const centerY = y + wallH / 2;

      // keep inside screen bounds
      x = Math.max(40, Math.min(x, w - wallW - 40));
      y = Math.max(40, Math.min(y, h - wallH - 40));

      valid = true;
      if (Math.hypot(playerX - centerX, playerY - centerY) < safeRadius) {
        valid = false;
      } else {
        for (const wall of walls) {
          const wx = wall.x + wall.w / 2;
          const wy = wall.y + wall.h / 2;
          const dist = Math.hypot(centerX - wx, centerY - wy);
          if (dist < (Math.max(wall.w, wall.h) + Math.max(wallW, wallH)) / 2 + minSpacing) {
            valid = false;
            break;
          }
        }
      }
      tries++;
    }

    if (valid) {
      walls.push({ x, y, w: wallW, h: wallH });
    }
  }

  console.log(`[Walls] Wave ${wave}: ${walls.length} smaller non-overlapping walls`);
}

/** Clear walls when a wave ends */
export function clearWalls() {
  walls.length = 0;
}

/** Draw all walls (with fade-in transition) */
export function drawWalls(ctx, dt) {
  if (wallFadeTimer < wallFadeDuration) wallFadeTimer += dt * 1000;
  const alpha = Math.min(1, wallFadeTimer / wallFadeDuration);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#7cb7d9';
  ctx.strokeStyle = '#0a1a24';
  ctx.lineWidth = 2;

  for (const wall of walls) {
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
    ctx.strokeRect(wall.x, wall.y, wall.w, wall.h);
  }

  ctx.restore();
}

/** Check if a circle collides with any wall */
export function collidesWithWall(x, y, r = 0) {
  for (const wall of walls) {
    if (
      x + r > wall.x &&
      x - r < wall.x + wall.w &&
      y + r > wall.y &&
      y - r < wall.y + wall.h
    ) {
      return true;
    }
  }
  return false;
}
