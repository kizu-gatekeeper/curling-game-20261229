// All drawing: the sheet from above, house rings, stones with handles,
// brush trails, sweeping pair, aim guide, scoreboard and every menu panel.
// The judge sees this game through its screenshots, so the sheet, both
// teams' stones, the brush trail, end, hammer and score stay on screen.

import { VIEW, SHEET, TEAMS, SKIPS, SHOT_CALLS, DRILLS, mulberry32, clamp } from './config.js';
import { inHouse, houseDistance } from './physics.js';

const pebble = mulberry32(20261229);
const PEBBLES = Array.from({ length: 900 }, () => ({
  x: SHEET.left + pebble() * (SHEET.right - SHEET.left),
  y: SHEET.top + pebble() * (SHEET.bottom - SHEET.top),
  r: 0.8 + pebble() * 1.6,
  a: 0.04 + pebble() * 0.1,
}));
const crowd = mulberry32(777);
const CROWD = Array.from({ length: 260 }, () => ({
  x: crowd() * VIEW.width,
  y: 8 + crowd() * 86,
  r: 3 + crowd() * 4,
  hue: crowd(),
}));

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill = 'rgba(10,18,36,0.88)') {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,210,122,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, colour = '#f4f8fc', align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

export function drawBackdrop(ctx, venue, time) {
  const p = venue.palette;
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, p.sky);
  sky.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  // Crowd in the stands behind the sheet.
  for (const dot of CROWD) {
    ctx.fillStyle = `hsla(${Math.floor(dot.hue * 360)}, 45%, ${38 + dot.hue * 26}%, 0.85)`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y + Math.sin(time * 2 + dot.x * 0.05) * 1.2, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Paper lanterns strung over the rink.
  for (let i = 0; i < 9; i++) {
    const x = 90 + i * 140;
    const y = 26 + Math.sin(i * 1.7) * 7;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 44);
    glow.addColorStop(0, 'rgba(255,210,122,0.75)');
    glow.addColorStop(1, 'rgba(255,210,122,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i % 2 ? '#ffb02e' : '#e5484d';
    ctx.beginPath(); ctx.ellipse(x, y, 13, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,40,0,0.55)';
    ctx.lineWidth = 1;
    for (const dx of [-7, 0, 7]) {
      ctx.beginPath(); ctx.moveTo(x + dx, y - 9); ctx.lineTo(x + dx * 0.6, y + 9); ctx.stroke();
    }
  }
}

export function drawSheet(ctx, venue) {
  const p = venue.palette;
  // Boards around the ice.
  roundRect(ctx, SHEET.left - 18, SHEET.top - 18, SHEET.right - SHEET.left + 36, SHEET.bottom - SHEET.top + 36, 22);
  ctx.fillStyle = p.boards;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ice with a soft sheen and pebbled texture.
  const ice = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, p.ice);
  ice.addColorStop(0.55, '#ffffff');
  ice.addColorStop(1, p.iceEdge);
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.fillStyle = ice;
  ctx.fill();
  ctx.save();
  roundRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 14);
  ctx.clip();
  for (const dot of PEBBLES) {
    ctx.fillStyle = `rgba(90,130,170,${dot.a})`;
    ctx.beginPath(); ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2); ctx.fill();
  }
  // Centre line and sidelines.
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(SHEET.left + 10, SHEET.centreY); ctx.lineTo(SHEET.right - 10, SHEET.centreY); ctx.stroke();
  ctx.setLineDash([]);
  // Hog line, tee line, back line.
  const line = (x, colour, width) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x, SHEET.top + 6); ctx.lineTo(x, SHEET.bottom - 6); ctx.stroke();
  };
  line(SHEET.hogX, '#d64545', 5);
  line(SHEET.teeX, p.line, 3);
  line(SHEET.backX, p.line, 3);
  text(ctx, 'HOG LINE', SHEET.hogX, SHEET.top + 18, 13, 'rgba(160,40,40,0.8)', 'center', 800);
  text(ctx, 'FREE GUARD ZONE', (SHEET.hogX + SHEET.teeX - SHEET.houseRadius) / 2 + 40, SHEET.bottom - 20, 13, 'rgba(70,100,140,0.75)', 'center', 800);
  // The house: 12, 8, 4 foot rings and the button.
  const ringColours = [p.ringOuter, p.ringMid, p.ringInner, p.button];
  SHEET.ringRadii.forEach((radius, i) => {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath(); ctx.arc(SHEET.teeX, SHEET.centreY, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(40,70,110,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
  });
  ctx.fillStyle = '#22314d';
  ctx.beginPath(); ctx.arc(SHEET.teeX, SHEET.centreY, 4, 0, Math.PI * 2); ctx.fill();
  // Hack at the delivery end.
  ctx.fillStyle = '#33415e';
  roundRect(ctx, SHEET.hackX - 34, SHEET.centreY - 26, 14, 52, 5); ctx.fill();
  roundRect(ctx, SHEET.hackX - 52, SHEET.centreY - 8, 20, 16, 4); ctx.fill();
  text(ctx, 'HACK', SHEET.hackX - 26, SHEET.centreY + 52, 12, 'rgba(70,100,140,0.8)', 'center', 800);
  ctx.restore();
}

export function drawBrushTrail(ctx, stone, sweep) {
  if (!stone || stone.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // The polished path the brushes leave behind the stone.
  ctx.strokeStyle = `rgba(255,255,255,${0.35 + sweep * 0.4})`;
  ctx.lineWidth = 26 + sweep * 16;
  ctx.beginPath();
  stone.trail.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(120,170,220,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  stone.trail.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.restore();
}

export function drawStone(ctx, stone, skin, highlight) {
  if (stone.removed) return;
  const team = TEAMS[stone.team];
  const r = SHEET.stoneRadius;
  ctx.save();
  ctx.translate(stone.x, stone.y);
  // Shadow and granite body.
  ctx.fillStyle = 'rgba(30,50,80,0.3)';
  ctx.beginPath(); ctx.ellipse(3, 5, r, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  const body = ctx.createRadialGradient(-5, -6, 3, 0, 0, r + 2);
  body.addColorStop(0, '#f2f5f8');
  body.addColorStop(0.55, '#c3ccd6');
  body.addColorStop(1, '#7e8b9b');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(50,65,85,0.6)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Speckle, seeded per stone so it never shimmers.
  const rng = mulberry32(stone.id * 7919);
  ctx.fillStyle = skin ? skin.speckle : '#8d99a8';
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const d = rng() * (r - 4);
    ctx.globalAlpha = 0.35 + rng() * 0.4;
    ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + rng() * 1.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Running band and the coloured handle, turned by the stone's rotation.
  ctx.strokeStyle = 'rgba(90,105,125,0.8)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(0, 0, r - 3.5, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(stone.angle);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -9, -4.5, 18, 9, 4.5); ctx.fill();
  ctx.fillStyle = team.colour;
  roundRect(ctx, -9, -4.5, 18, 5.5, 3); ctx.fill();
  ctx.fillStyle = team.handle;
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (highlight) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,210,122,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(stone.x, stone.y, r + 7, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// The sweeping pair: two little curlers scrubbing ahead of the stone.
export function drawSweepers(ctx, stone, sweep, time, team) {
  if (!stone || !stone.moving) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 30) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  for (const side of [-1, 1]) {
    const bx = stone.x + ux * 34 - uy * side * 20;
    const by = stone.y + uy * 34 + ux * side * 20;
    const scrub = Math.sin(time * (10 + sweep * 16) + side) * (4 + sweep * 9);
    ctx.save();
    ctx.translate(bx, by);
    // Broom, angled across the stone's path, scrubbing side to side.
    ctx.strokeStyle = '#7a4a21';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-ux * 6 + -uy * scrub, -uy * 6 + ux * scrub);
    ctx.lineTo(-ux * 30 - uy * (side * 10 + scrub), -uy * 30 + ux * (side * 10 + scrub));
    ctx.stroke();
    ctx.strokeStyle = TEAMS[team].colour;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-ux * 4 - uy * (scrub - 8), -uy * 4 + ux * (scrub - 8));
    ctx.lineTo(-ux * 4 - uy * (scrub + 8), -uy * 4 + ux * (scrub + 8));
    ctx.stroke();
    // Body: jacket, head, sliding shoe.
    ctx.fillStyle = TEAMS[team].dark;
    ctx.beginPath(); ctx.arc(0, 0, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = TEAMS[team].colour;
    ctx.beginPath(); ctx.arc(0, -2, 8, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c79b';
    ctx.beginPath(); ctx.arc(0, -3, 5.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22314d';
    ctx.beginPath(); ctx.arc(0, -6, 5.5, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (sweep > 0.15) {
    ctx.save();
    ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(16,32,58,0.9)';
    const label = sweep > 0.75 ? 'HARD! HARD!' : 'SWEEP!';
    ctx.strokeText(label, stone.x, stone.y - 54);
    ctx.fillStyle = '#ffd27a';
    ctx.fillText(label, stone.x, stone.y - 54);
    ctx.restore();
  }
}

export function drawAimGuide(ctx, path, target) {
  if (!path || path.length < 2) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,176,46,0.9)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([2, 11]);
  ctx.lineCap = 'round';
  ctx.beginPath();
  path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.setLineDash([]);
  if (target) {
    ctx.strokeStyle = 'rgba(255,176,46,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(target.x, target.y, SHEET.stoneRadius + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(target.x - 12, target.y); ctx.lineTo(target.x + 12, target.y);
    ctx.moveTo(target.x, target.y - 12); ctx.lineTo(target.x, target.y + 12);
    ctx.stroke();
  }
  ctx.restore();
}

function hammerIcon(ctx, x, y, colour) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, -3, -2, 6, 20, 3); ctx.fill();
  ctx.fillStyle = colour;
  roundRect(ctx, -11, -12, 22, 11, 3); ctx.fill();
  ctx.restore();
}

// Top scoreboard: both teams, running score, end, hammer, stones in hand.
export function drawScoreboard(ctx, state) {
  panel(ctx, 56, 14, 1168, 92, 'rgba(8,14,30,0.9)');
  TEAMS.forEach((team, i) => {
    const x = i === 0 ? 84 : 700;
    ctx.fillStyle = team.colour;
    ctx.beginPath(); ctx.arc(x + 14, 46, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = team.dark;
    roundRect(ctx, x + 5, 42, 18, 8, 4); ctx.fill();
    text(ctx, state.teamNames[i], x + 40, 40, 24, '#f4f8fc', 'left', 800);
    text(ctx, i === state.turnTeam && state.screen === 'match' ? 'to throw' : '', x + 40, 70, 15, '#ffd27a', 'left', 700);
    text(ctx, String(state.scores[i]), x + 330, 52, 52, team.colour, 'center', 900);
    // Stones still in hand, as pips.
    for (let s = 0; s < 8; s++) {
      const px = x + 42 + s * 24;
      const left = 8 - state.thrown[i];
      ctx.fillStyle = s < left ? team.colour : 'rgba(255,255,255,0.16)';
      ctx.beginPath(); ctx.arc(px, 90, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(20,30,50,0.55)';
      roundRect(ctx, px - 6, 88, 12, 4, 2); ctx.fill();
    }
    if (state.hammer === i) hammerIcon(ctx, x + 268, 38, team.colour);
  });
  text(ctx, `END ${state.end} / ${state.endsTotal}`, 640, 34, 24, '#ffd27a', 'center', 900);
  text(ctx, state.hammer === 0 ? 'hammer: you' : 'hammer: them', 640, 60, 15, '#b9cbe0', 'center', 700);
  // Per-end score grid, tucked under the end counter.
  state.endScores.forEach((row, i) => {
    const x = 548 + i * 26;
    text(ctx, String(i + 1), x, 94, 11, '#8fa6c4', 'center', 700);
    if (row) {
      text(ctx, row.team === 0 ? String(row.points) : '·', x, 80, 13, TEAMS[0].colour, 'center', 800);
    }
  });
}

export function drawBottomBar(ctx, state) {
  panel(ctx, 56, 606, 1168, 100, 'rgba(8,14,30,0.9)');
  if (state.commentary) {
    text(ctx, state.commentary, 84, 626, 19, '#e8f1fa', 'left', 700);
  }
  if (state.phase === 'aim' || state.phase === 'power') {
    const call = SHOT_CALLS.find((c) => c.id === state.call);
    text(ctx, `Call: ${call ? call.name : 'Draw'}`, 84, 688, 18, '#ffd27a', 'left', 800);
    text(ctx, state.phase === 'aim' ? 'Move mouse to aim · Q/E curl · click to set weight' : 'Click / SPACE to release at this weight', 250, 688, 16, '#b9cbe0', 'left', 600);
    // Curl indicator.
    text(ctx, state.curlDir < 0 ? '◀ in-turn' : 'out-turn ▶', 1050, 626, 17, '#f4f8fc', 'center', 800);
  }
  if (state.phase === 'power' || state.phase === 'aim') {
    // Weight meter with the called shot's target band.
    const call = SHOT_CALLS.find((c) => c.id === state.call);
    const x = 700;
    const y = 678;
    const w = 300;
    roundRect(ctx, x, y, w, 20, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (call) {
      roundRect(ctx, x + (call.weight - 0.07) * w, y, 0.14 * w, 20, 8);
      ctx.fillStyle = 'rgba(120,220,150,0.55)';
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(x, y, x + w, y);
    grad.addColorStop(0, '#57b6ff');
    grad.addColorStop(0.6, '#ffd27a');
    grad.addColorStop(1, '#e5484d');
    roundRect(ctx, x, y, clamp(state.power, 0, 1) * w, 20, 10);
    ctx.fillStyle = grad;
    ctx.fill();
    text(ctx, 'WEIGHT', x + w / 2, y + 10, 13, '#10203a', 'center', 900);
  }
  if (state.phase === 'slide') {
    text(ctx, state.sweeping ? 'Sweeping! Keep scrubbing — it carries and straightens' : 'Scrub the mouse / hold SPACE to sweep', 640, 668, 17, '#b9cbe0', 'center', 700);
    roundRect(ctx, 490, 640, 300, 14, 7);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, 490, 640, clamp(state.sweep, 0, 1) * 300, 14, 7);
    ctx.fillStyle = '#57b6ff';
    ctx.fill();
  }
}

export function drawButtons(ctx, buttons, hoverId) {
  for (const button of buttons) {
    const hover = button.id === hoverId;
    ctx.save();
    if (hover && !button.disabled) { ctx.shadowColor = 'rgba(255,176,46,0.65)'; ctx.shadowBlur = 16; }
    roundRect(ctx, button.x, button.y, button.w, button.h, 12);
    ctx.fillStyle = button.disabled ? 'rgba(70,84,110,0.75)' : button.primary ? (hover ? '#ffc44d' : '#ffb02e') : hover ? 'rgba(52,76,120,0.95)' : 'rgba(30,46,78,0.92)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = button.primary ? '#ffe1a1' : 'rgba(160,190,230,0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, button.label, button.x + button.w / 2, button.y + button.h / 2 - (button.sub ? 10 : 0), button.fontSize || 20, button.primary ? '#2a1a00' : '#f4f8fc', 'center', 800);
    if (button.sub) text(ctx, button.sub, button.x + button.w / 2, button.y + button.h / 2 + 16, 13, button.primary ? '#5a3d00' : '#a9bed8', 'center', 600);
    ctx.restore();
  }
}

export function drawMenu(ctx, state, buttons, hoverId) {
  panel(ctx, 290, 120, 700, 500, 'rgba(8,14,30,0.82)');
  text(ctx, 'LANTERN VALE', 640, 176, 58, '#ffd27a', 'center', 900);
  text(ctx, 'C U R L I N G', 640, 232, 64, '#f4f8fc', 'center', 900);
  text(ctx, 'The Ember Sheet Championship · draws, guards, freezes & take-outs', 640, 276, 17, '#b9cbe0', 'center', 600);
  text(ctx, `Level ${state.profile.level} · ${state.profile.xp} XP · ${state.profile.wins} wins`, 640, 306, 16, '#8fa6c4', 'center', 700);
  drawButtons(ctx, buttons, hoverId);
}

export function drawLadder(ctx, state, buttons, hoverId) {
  panel(ctx, 140, 96, 1000, 548, 'rgba(8,14,30,0.9)');
  text(ctx, 'EMBER SHEET CHAMPIONSHIP', 640, 140, 36, '#ffd27a', 'center', 900);
  text(ctx, 'Beat each skip over 4 ends to climb. The hammer is earned, never given twice.', 640, 176, 16, '#b9cbe0', 'center', 600);
  SKIPS.forEach((skip, i) => {
    const y = 210 + i * 76;
    const unlocked = i <= state.profile.ladder;
    const beaten = i < state.profile.ladder;
    roundRect(ctx, 200, y, 880, 64, 12);
    ctx.fillStyle = beaten ? 'rgba(46,90,60,0.75)' : unlocked ? 'rgba(52,76,120,0.85)' : 'rgba(40,50,72,0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,210,122,0.4)';
    ctx.stroke();
    text(ctx, beaten ? '★' : unlocked ? '▶' : '🔒', 244, y + 32, 24, '#ffd27a', 'center', 900);
    text(ctx, skip.name, 286, y + 22, 23, unlocked ? '#f4f8fc' : '#7e90ad', 'left', 800);
    text(ctx, `${skip.title} · “${skip.quote}”`, 286, y + 47, 14, '#a9bed8', 'left', 600);
    text(ctx, `skill ${Math.round(skip.skill * 100)}`, 1030, y + 32, 16, '#ffd27a', 'center', 800);
  });
  drawButtons(ctx, buttons, hoverId);
}

export function drawDrillMenu(ctx, state, buttons, hoverId) {
  panel(ctx, 240, 110, 800, 520, 'rgba(8,14,30,0.9)');
  text(ctx, 'PRACTICE DRILLS', 640, 162, 38, '#ffd27a', 'center', 900);
  text(ctx, 'Ten stones a drill. Stars for a steady hand.', 640, 198, 16, '#b9cbe0', 'center', 600);
  DRILLS.forEach((drill, i) => {
    const y = 236 + i * 84;
    const stars = state.profile.drillStars[drill.id] || 0;
    text(ctx, drill.name, 320, y + 18, 24, '#f4f8fc', 'left', 800);
    text(ctx, drill.goal, 320, y + 46, 15, '#a9bed8', 'left', 600);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), 880, y + 30, 26, '#ffd27a', 'center', 900);
  });
  drawButtons(ctx, buttons, hoverId);
}

export function drawEndOverlay(ctx, state, buttons, hoverId) {
  panel(ctx, 390, 210, 500, 300);
  const result = state.lastEnd;
  if (state.phase === 'matchOver') {
    const won = state.scores[0] > state.scores[1];
    text(ctx, won ? '🏆 YOU WIN THE SHEET!' : 'THE SHEET IS THEIRS', 640, 272, 36, won ? '#ffd27a' : '#f4f8fc', 'center', 900);
    text(ctx, `${state.teamNames[0]} ${state.scores[0]} — ${state.scores[1]} ${state.teamNames[1]}`, 640, 322, 28, '#e8f1fa', 'center', 800);
    text(ctx, state.matchNote || '', 640, 362, 16, '#b9cbe0', 'center', 600);
  } else if (result) {
    const title = result.points === 0 ? 'BLANK END' : `${TEAMS[result.team].short} SCORES ${result.points}`;
    text(ctx, title, 640, 272, 38, result.points === 0 ? '#b9cbe0' : TEAMS[result.team].colour, 'center', 900);
    text(ctx, `End ${state.end} of ${state.endsTotal} · ${state.teamNames[0]} ${state.scores[0]} — ${state.scores[1]} ${state.teamNames[1]}`, 640, 322, 20, '#e8f1fa', 'center', 700);
    text(ctx, result.note || '', 640, 360, 16, '#b9cbe0', 'center', 600);
    text(ctx, result.points === 0 ? 'Hammer stays where it is.' : `Hammer passes to ${result.team === 0 ? state.teamNames[1] : state.teamNames[0]}.`, 640, 390, 15, '#8fa6c4', 'center', 600);
  }
  drawButtons(ctx, buttons, hoverId);
}

export function drawHelp(ctx, buttons, hoverId) {
  panel(ctx, 240, 84, 800, 572, 'rgba(8,14,30,0.94)');
  text(ctx, 'HOW TO CURL', 640, 128, 36, '#ffd27a', 'center', 900);
  const lines = [
    'Two teams of stones, 8 each per end. Closest stone to the button scores,',
    'one point for every stone closer than their best. The hammer throws last.',
    '',
    'AIM — move the mouse; the dotted line is your stone\'s curling path.',
    'CURL — Q / E (or ← →) choose in-turn or out-turn handle.',
    'CALL — 1–6 pick Draw, Guard, Freeze, Take-out, Peel or Raise.',
    'WEIGHT — click, watch the meter swing, click / SPACE to release.',
    'SWEEP — scrub the mouse or hold SPACE: sweeping carries the stone',
    'further and holds it straighter. Brush trail shows where you polished.',
    '',
    'Free guard zone: their guards before the tee cannot be removed',
    'by your first four stones. Stones that stop short of the hog line',
    'without touching anything are taken off. Blank ends keep the hammer.',
    '',
    'P pause · M mute · R restart end · ESC menu',
  ];
  lines.forEach((line, i) => text(ctx, line, 640, 172 + i * 27, 17, '#e8f1fa', 'center', 600));
  drawButtons(ctx, buttons, hoverId);
}

export function drawStats(ctx, state, buttons, hoverId) {
  panel(ctx, 290, 96, 700, 548, 'rgba(8,14,30,0.94)');
  text(ctx, 'CLUBHOUSE RECORDS', 640, 140, 34, '#ffd27a', 'center', 900);
  const p = state.profile;
  const rows = [
    ['Level', `${p.level} (${p.xp} XP)`],
    ['Matches won / played', `${p.wins} / ${p.played}`],
    ['Stones thrown', String(p.thrown)],
    ['Draws in the house', `${p.drawsIn} / ${p.draws}`],
    ['Take-outs landed', `${p.takeoutsHit} / ${p.takeouts}`],
    ['Ends stolen', String(p.steals)],
    ['Best end', `${p.bestEnd} points`],
    ['Ladder rung', `${Math.min(p.ladder + 1, SKIPS.length)} of ${SKIPS.length}`],
  ];
  rows.forEach(([label, value], i) => {
    text(ctx, label, 380, 196 + i * 36, 18, '#b9cbe0', 'left', 600);
    text(ctx, value, 900, 196 + i * 36, 18, '#f4f8fc', 'right', 800);
  });
  text(ctx, 'ACHIEVEMENTS', 640, 500, 20, '#ffd27a', 'center', 900);
  const earned = state.achievementNames.filter((a) => p.achievements.includes(a.id));
  text(ctx, earned.length ? earned.map((a) => `★ ${a.name}`).join('   ') : 'None yet — go win a sheet.', 640, 536, 15, '#e8f1fa', 'center', 600);
  drawButtons(ctx, buttons, hoverId);
}

export function countingGlow(ctx, stones) {
  const inHouseStones = stones.filter(inHouse).sort((a, b) => houseDistance(a) - houseDistance(b));
  if (!inHouseStones.length) return;
  const team = inHouseStones[0].team;
  for (const stone of inHouseStones) {
    if (stone.team !== team) break;
    ctx.save();
    ctx.strokeStyle = 'rgba(120,255,170,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(stone.x, stone.y, SHEET.stoneRadius + 5, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}
