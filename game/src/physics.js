// Stone physics: sliding friction, curl from handle rotation, sweeping,
// elastic stone-on-stone collisions and the scoring of a finished end.

import { SHEET, clamp, distance } from './config.js';

export const MAX_SPEED = 760; // pixels per second at full take-out weight
const BASE_FRICTION = 110; // pixels per second squared on neutral ice
const REST_SPEED = 4;

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x, y,
    vx: 0, vy: 0,
    spin: 0, // -1 in-turn, +1 out-turn, magnitude fades as it slides
    angle: 0,
    moving: false,
    removed: false,
    delivered: false,
    trail: [],
  };
}

export function launchStone(stone, angle, power, curlDir) {
  const speed = 200 + power * (MAX_SPEED - 200);
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = curlDir;
  stone.moving = true;
  stone.delivered = true;
  stone.trail = [{ x: stone.x, y: stone.y }];
  return speed;
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyMoving(stones) {
  return stones.some((s) => s.moving && !s.removed);
}

// Advance every stone one fixed step. `sweep` is 0..1 brush effort on the
// delivered stone: it lowers friction and straightens the curl, exactly the
// trade a real sweeping pair makes. Returns collision events for audio.
export function stepStones(stones, dt, venue, sweep, sweptId) {
  const events = [];
  const friction = BASE_FRICTION * venue.iceSpeed;
  for (const stone of stones) {
    if (!stone.moving || stone.removed) continue;
    const speed = stoneSpeed(stone);
    if (speed <= REST_SPEED) {
      stone.vx = 0; stone.vy = 0; stone.moving = false;
      continue;
    }
    const ux = stone.vx / speed;
    const uy = stone.vy / speed;
    const isSwept = stone.id === sweptId;
    const grip = isSwept ? 1 - 0.42 * sweep : 1;
    // Curl: a turning stone bends sideways, harder as it slows down.
    const curlAccel = stone.spin * venue.curl * 16 * (1 - speed / (MAX_SPEED * 1.15)) * (isSwept ? 1 - 0.55 * sweep : 1);
    stone.vx += (-uy * curlAccel - ux * friction * grip) * dt;
    stone.vy += (ux * curlAccel - uy * friction * grip) * dt;
    stone.x += stone.vx * dt;
    stone.y += stone.vy * dt;
    stone.angle += stone.spin * dt * 1.6;
    stone.spin *= Math.pow(0.55, dt);
    if (stone.trail.length === 0 || distance(stone.x, stone.y, stone.trail[stone.trail.length - 1].x, stone.trail[stone.trail.length - 1].y) > 7) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 220) stone.trail.shift();
    }
    if (stone.x > SHEET.backX + 30 || stone.y < SHEET.top - 6 || stone.y > SHEET.bottom + 6 || stone.x < SHEET.left - 30) {
      stone.removed = true;
      stone.moving = false;
      events.push({ type: 'out', stone });
    }
  }
  // Stone-on-stone: equal masses, near-elastic, with a whisper of tangential
  // friction so a thin hit still throws the shooter sideways.
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (a.removed || b.removed) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = SHEET.stoneRadius * 2;
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const closing = rvx * nx + rvy * ny;
      if (closing >= 0) continue;
      const restitution = 0.94;
      const impulse = (-(1 + restitution) * closing) / 2;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      // Tangential rub transfers a little spin to the struck stone.
      const tx = -ny;
      const ty = nx;
      const rub = (rvx * tx + rvy * ty) * 0.06;
      b.spin = clamp(b.spin + rub * 0.02, -1, 1);
      a.moving = stoneSpeed(a) > REST_SPEED;
      b.moving = true;
      events.push({ type: 'hit', a, b, force: Math.abs(closing) });
    }
  }
  return events;
}

// Where a stone sits relative to the house, for scoring and the AI.
export function houseDistance(stone) {
  return distance(stone.x, stone.y, SHEET.teeX, SHEET.centreY);
}

export function inHouse(stone) {
  return !stone.removed && houseDistance(stone) <= SHEET.houseRadius + SHEET.stoneRadius;
}

export function inGuardZone(stone) {
  return !stone.removed && stone.x > SHEET.hogX && stone.x < SHEET.teeX && !inHouse(stone);
}

export function shotStone(stones) {
  let best = null;
  for (const stone of stones) {
    if (!inHouse(stone)) continue;
    if (!best || houseDistance(stone) < houseDistance(best)) best = stone;
  }
  return best;
}

// Score a finished end: only the team holding shot stone counts, one point
// per stone closer than the opponent's best.
export function scoreEnd(stones) {
  const counting = stones.filter(inHouse).sort((a, b) => houseDistance(a) - houseDistance(b));
  if (counting.length === 0) return { team: -1, points: 0, counting: [] };
  const team = counting[0].team;
  let points = 0;
  for (const stone of counting) {
    if (stone.team !== team) break;
    points++;
  }
  return { team, points, counting: counting.slice(0, points) };
}

// Simulate a delivery without touching the live stones, for the aim guide
// and for the AI weighing up its options. Returns the resting stones.
export function simulateShot(stones, team, angle, power, curlDir, venue, sweep = 0) {
  const copies = stones.filter((s) => !s.removed).map((s) => ({ ...s, vx: 0, vy: 0, moving: false, trail: [] }));
  const thrown = makeStone(team, SHEET.hackX, SHEET.centreY);
  launchStone(thrown, angle, power, curlDir);
  copies.push(thrown);
  const path = [{ x: thrown.x, y: thrown.y }];
  let touched = false;
  for (let t = 0; t < 14; t += 1 / 120) {
    const events = stepStones(copies, 1 / 120, venue, sweep, thrown.id);
    if (events.some((e) => e.type === 'hit')) touched = true;
    if (path.length === 0 || distance(thrown.x, thrown.y, path[path.length - 1].x, path[path.length - 1].y) > 16) {
      path.push({ x: thrown.x, y: thrown.y });
    }
    if (!anyMoving(copies)) break;
  }
  return { stones: copies, thrown, path, touched };
}

// The weight (0..1 power) whose resting place is nearest a target x on the
// centre line — the backbone of both the aim guide and the AI's draw weight.
export function powerForDistance(targetX, venue) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    const sim = simulateShot([], 0, 0, mid, 0, venue);
    if (sim.thrown.x < targetX) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
