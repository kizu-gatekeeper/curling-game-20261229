// The opposing skip: reads the house, picks a call (draw, guard, freeze,
// take-out, peel, raise), then delivers it with human error scaled by skill.
// Every candidate is judged by actually simulating it on the ice.

import { SHEET, clamp, distance } from './config.js';
import { simulateShot, scoreEnd, shotStone, inHouse, inGuardZone, houseDistance, powerForDistance } from './physics.js';

function aimAngle(targetX, targetY, curlDir, venue) {
  // Stones curl toward the handle side, so aim off-line to compensate.
  const base = Math.atan2(targetY - SHEET.centreY, targetX - SHEET.hackX);
  const compensation = curlDir * 0.015 * venue.curl;
  return base - compensation;
}

// How good is this resting position for `team`? Points are king, shot stone
// next, guards and buried stones add a little, exposure subtracts a little.
export function evaluatePosition(stones, team, stonesLeftMine, stonesLeftTheirs) {
  const result = scoreEnd(stones);
  let value = 0;
  if (result.team === team) value += result.points * 10;
  else if (result.team !== -1) value -= result.points * 10;
  const shot = shotStone(stones);
  if (shot) value += shot.team === team ? 3.5 : -3.5;
  for (const stone of stones) {
    if (stone.removed) continue;
    const mine = stone.team === team;
    const sign = mine ? 1 : -1;
    if (inHouse(stone)) value += sign * (2.2 - houseDistance(stone) / SHEET.houseRadius);
    if (inGuardZone(stone)) {
      const centreBonus = 1 - Math.abs(stone.y - SHEET.centreY) / 180;
      value += sign * (0.7 + centreBonus * 0.8);
    }
  }
  // Last-stone advantage is worth protecting late in the end.
  if (stonesLeftMine > stonesLeftTheirs) value += 0.8;
  return value;
}

function candidateShots(stones, team, venue, style) {
  const theirs = stones.filter((s) => !s.removed && s.team !== team);
  const mine = stones.filter((s) => !s.removed && s.team === team);
  const shot = shotStone(stones);
  const list = [];
  const drawPower = powerForDistance(SHEET.teeX, venue);
  const guardPower = powerForDistance(SHEET.hogX + 130, venue);
  const push = (call, targetX, targetY, power, curlDir) => {
    list.push({ call, angle: aimAngle(targetX, targetY, curlDir, venue), power, curlDir });
  };
  // Draws to the button and to either side of it.
  push('draw', SHEET.teeX, SHEET.centreY, drawPower, 1);
  push('draw', SHEET.teeX, SHEET.centreY, drawPower, -1);
  push('draw', SHEET.teeX - 40, SHEET.centreY - 55, drawPower * 0.97, 1);
  push('draw', SHEET.teeX - 40, SHEET.centreY + 55, drawPower * 0.97, -1);
  push('draw', SHEET.teeX + 45, SHEET.centreY, drawPower * 1.04, 1);
  // Guards: centre and corner.
  push('guard', SHEET.hogX + 130, SHEET.centreY, guardPower, 1);
  push('guard', SHEET.hogX + 170, SHEET.centreY - 95, guardPower * 1.03, -1);
  push('guard', SHEET.hogX + 170, SHEET.centreY + 95, guardPower * 1.03, 1);
  // Take-outs and freezes on every opposing stone that matters.
  for (const target of theirs) {
    if (!inHouse(target) && !inGuardZone(target)) continue;
    const isShot = shot && target.id === shot.id;
    const weight = isShot ? 0.74 : 0.68;
    push('takeout', target.x, target.y, weight, target.y >= SHEET.centreY ? -1 : 1);
    push('takeout', target.x, target.y, 0.62, target.y >= SHEET.centreY ? 1 : -1);
    if (inHouse(target)) {
      push('freeze', target.x - SHEET.stoneRadius * 2 - 2, target.y, drawPower * 1.01, target.y >= SHEET.centreY ? -1 : 1);
    }
    if (inGuardZone(target)) {
      push('peel', target.x, target.y, 0.9, 1);
    }
  }
  // Raises on my own guards.
  for (const guard of mine.filter(inGuardZone)) {
    push('raise', guard.x, guard.y, 0.6, guard.y >= SHEET.centreY ? -1 : 1);
  }
  // Style bias: a draw skip leans to draws, a hitter to take-outs.
  const bias = { draw: 'draw', guard: 'guard', freeze: 'freeze', takeout: 'takeout', mixed: null }[style];
  for (const candidate of list) candidate.bias = bias && candidate.call === bias ? 0.9 : 0;
  return list;
}

// Choose and throw: simulate every candidate, keep the best few, then let
// nerve decide between the safe call and the hero call. Execution error is
// added after the choice, so a weak skip picks well and throws poorly.
export function planAiShot(stones, team, venue, skip, rng, stonesLeftMine, stonesLeftTheirs, hammerTeam) {
  const candidates = candidateShots(stones, team, venue, skip.style);
  const scored = candidates.map((candidate) => {
    const sim = simulateShot(stones, team, candidate.angle, candidate.power, candidate.curlDir, venue);
    let value = evaluatePosition(sim.stones, team, stonesLeftMine - 1, stonesLeftTheirs) + candidate.bias;
    // With the hammer and nothing counting, blanking keeps last stone: the
    // good skips know it, the keen ones chase anyway.
    const before = scoreEnd(stones);
    const after = scoreEnd(sim.stones);
    if (hammerTeam === team && stonesLeftMine === 1 && after.team === -1 && before.team === -1) {
      value += skip.nerve * 4;
    }
    if (hammerTeam !== team && after.team === team) value += 2; // a steal brewing
    return { ...candidate, value, restX: sim.thrown.x, restY: sim.thrown.y };
  });
  scored.sort((a, b) => b.value - a.value);
  const spread = Math.max(1, Math.round((1 - skip.nerve) * 6));
  const pick = scored[Math.min(scored.length - 1, Math.floor(rng() * spread))];
  const errorScale = (1 - skip.skill) * 0.05 + 0.004;
  const angleError = (rng() * 2 - 1) * errorScale;
  const powerError = (rng() * 2 - 1) * errorScale * 1.5;
  return {
    call: pick.call,
    angle: pick.angle + angleError,
    power: clamp(pick.power + powerError, 0.05, 1),
    curlDir: pick.curlDir,
    plannedValue: pick.value,
  };
}

export function describeCall(call, teamName) {
  const lines = {
    draw: `${teamName} calls the draw to the button.`,
    guard: `${teamName} posts a guard.`,
    freeze: `${teamName} tries the freeze.`,
    takeout: `${teamName} calls the take-out!`,
    peel: `${teamName} peels the guard away.`,
    raise: `${teamName} raises their own guard in.`,
  };
  return lines[call] || `${teamName} delivers.`;
}

export function nearestStone(stones, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const stone of stones) {
    if (stone.removed) continue;
    const d = distance(x, y, stone.x, stone.y);
    if (d < bestDist) { bestDist = d; best = stone; }
  }
  return best;
}
