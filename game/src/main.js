// Lantern Vale Curling — game flow: menus, championship ladder, quick
// matches, hot-seat, practice drills, shot aiming, sweeping, end scoring,
// hammer rotation, profile progression and screenshot poses.

import {
  VIEW, SHEET, TEAMS, VENUES, SKIPS, DIFFICULTIES, SHOT_CALLS, DRILLS,
  ACHIEVEMENTS, STONE_SKINS, COMMENTARY, mulberry32, clamp,
} from './config.js';
import {
  makeStone, launchStone, stepStones, anyMoving, simulateShot, scoreEnd,
  shotStone, inHouse, inGuardZone, houseDistance, stoneSpeed,
} from './physics.js';
import { planAiShot, describeCall } from './ai.js';
import {
  initAudio, setMuted, isMuted, updateSlideAudio, playClack, playRelease,
  playScore, playBlank, playFanfare, playClick, playWhistle,
} from './audio.js';
import {
  drawBackdrop, drawSheet, drawBrushTrail, drawStone, drawSweepers,
  drawAimGuide, drawScoreboard, drawBottomBar, drawMenu, drawLadder,
  drawDrillMenu, drawEndOverlay, drawHelp, drawStats, countingGlow,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const rng = mulberry32(Number(params.get('seed')) || (Date.now() % 2147483647));

const defaultProfile = () => ({
  level: 1, xp: 0, wins: 0, played: 0, ladder: 0, thrown: 0,
  draws: 0, drawsIn: 0, takeouts: 0, takeoutsHit: 0, steals: 0,
  bestEnd: 0, drillStars: {}, achievements: [], venue: 0, skin: 'classic',
});

function loadProfile() {
  try {
    return { ...defaultProfile(), ...JSON.parse(localStorage.getItem('lantern-vale-curling') || '{}') };
  } catch {
    return defaultProfile();
  }
}

const state = {
  screen: 'menu',
  profile: loadProfile(),
  venue: VENUES[0],
  stones: [],
  scores: [0, 0],
  endScores: [],
  end: 1,
  endsTotal: 4,
  hammer: 0,
  turnTeam: 1,
  thrown: [0, 0],
  phase: 'menu',
  aimAngle: 0,
  power: 0.52,
  powerDir: 1,
  curlDir: 1,
  call: 'draw',
  sweep: 0,
  sweeping: false,
  deliveredId: null,
  commentary: 'Welcome to the Ember Sheet. Pick a match, broom at the ready.',
  teamNames: [TEAMS[0].name, TEAMS[1].name],
  mode: 'quick',
  skip: SKIPS[0],
  difficulty: DIFFICULTIES[1],
  lastEnd: null,
  matchNote: '',
  aiTimer: 0,
  aiPlan: null,
  snapshot: null,
  touchedThisShot: false,
  removedThisShot: 0,
  paused: false,
  time: 0,
  mouse: { x: SHEET.teeX, y: SHEET.centreY, down: false, lastX: 0, lastY: 0, speed: 0 },
  keys: {},
  drill: null,
  drillShot: 0,
  drillScore: 0,
  drillNote: '',
  achievementNames: ACHIEVEMENTS,
  shotFreeze: false,
  guidePath: null,
  guideTarget: null,
};

function saveProfile() {
  try { localStorage.setItem('lantern-vale-curling', JSON.stringify(state.profile)); } catch { /* private mode */ }
}

function award(id) {
  if (!state.profile.achievements.includes(id)) {
    state.profile.achievements.push(id);
    const found = ACHIEVEMENTS.find((a) => a.id === id);
    if (found) state.commentary = `★ Achievement: ${found.name} — ${found.blurb}`;
    saveProfile();
  }
}

function addXp(amount) {
  state.profile.xp += amount;
  const level = 1 + Math.floor(Math.sqrt(state.profile.xp / 120));
  if (level > state.profile.level) {
    state.profile.level = level;
    state.commentary = `Level ${level}! New stone skins may be unlocked in the clubhouse.`;
  }
  saveProfile();
}

function pick(list) {
  return list[Math.floor(rng() * list.length)];
}

function isHumanTurn() {
  return state.mode === 'hotseat' || state.turnTeam === 0;
}

function currentSkin() {
  return STONE_SKINS.find((s) => s.id === state.profile.skin) || STONE_SKINS[0];
}

// ---- match setup -------------------------------------------------------

function startMatch(options) {
  state.mode = options.mode;
  state.skip = options.skip || SKIPS[0];
  state.difficulty = options.difficulty || DIFFICULTIES[1];
  state.endsTotal = options.ends || 4;
  state.venue = VENUES[state.profile.venue % VENUES.length];
  state.teamNames = options.mode === 'hotseat'
    ? ['Lantern Vale', 'Emberwick']
    : ['Lantern Vale', options.mode === 'ladder' ? state.skip.name : 'Emberwick'];
  state.scores = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = rng() < 0.5 ? 0 : 1;
  state.screen = 'match';
  state.matchNote = '';
  beginEnd();
  state.commentary = `${state.venue.name}. ${state.hammer === 0 ? 'You hold' : `${state.teamNames[1]} holds`} the hammer in end 1.`;
  playWhistle();
}

function beginEnd() {
  state.stones = [];
  state.thrown = [0, 0];
  state.turnTeam = 1 - state.hammer;
  state.lastEnd = null;
  startTurn();
}

function startTurn() {
  state.deliveredId = null;
  state.sweep = 0;
  state.touchedThisShot = false;
  state.removedThisShot = 0;
  state.call = suggestCall();
  const call = SHOT_CALLS.find((c) => c.id === state.call);
  state.power = call ? call.weight : 0.52;
  state.curlDir = rng() < 0.5 ? 1 : -1;
  state.aimAngle = 0;
  if (isHumanTurn()) {
    state.phase = 'aim';
  } else {
    state.phase = 'aiThink';
    state.aiTimer = 0.9 + rng() * 0.7;
    state.aiPlan = null;
  }
}

function suggestCall() {
  const shot = shotStone(state.stones);
  if (shot && shot.team !== state.turnTeam) return 'takeout';
  if (state.thrown[state.turnTeam] < 2 && !state.stones.some((s) => !s.removed && inGuardZone(s))) return 'guard';
  return 'draw';
}

function deliver(angle, power, curlDir, call) {
  state.snapshot = state.stones.map((s) => ({ ...s, trail: [...s.trail] }));
  state.thrownBeforeShot = state.thrown[0] + state.thrown[1];
  const stone = makeStone(state.turnTeam, SHEET.hackX, SHEET.centreY);
  launchStone(stone, angle, power, curlDir);
  state.stones.push(stone);
  state.deliveredId = stone.id;
  state.thrown[state.turnTeam]++;
  state.phase = 'slide';
  state.sweep = 0;
  state.currentCall = call;
  playRelease();
  if (state.turnTeam === 0 && state.mode !== 'hotseat') {
    state.profile.thrown++;
    if (call === 'draw' || call === 'freeze') state.profile.draws++;
    if (call === 'takeout' || call === 'peel') state.profile.takeouts++;
    saveProfile();
  }
}

function resolveShot() {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  // Hog-line rule: short of the hog without touching anything comes off.
  if (delivered && !delivered.removed && delivered.x < SHEET.hogX && !state.touchedThisShot) {
    delivered.removed = true;
    state.commentary = pick(COMMENTARY.light);
  }
  // Free guard zone: early stones may not remove opposing guards.
  if (state.thrownBeforeShot < 4 && state.snapshot) {
    const restored = [];
    for (const before of state.snapshot) {
      if (before.team === state.turnTeam || !inGuardZone(before)) continue;
      const now = state.stones.find((s) => s.id === before.id);
      if (now && (now.removed || !inGuardZone(now))) restored.push(before);
    }
    if (restored.length) {
      state.stones = state.snapshot.map((s) => ({ ...s, vx: 0, vy: 0, moving: false }));
      state.commentary = 'Free guard zone! That guard goes back, and the thrown stone comes off.';
      playWhistle();
      return nextTurn();
    }
  }
  // Commentary and personal stats.
  const mine = state.turnTeam === 0 && state.mode !== 'hotseat';
  if (state.removedThisShot >= 2 && mine) award('double');
  if (state.currentCall === 'takeout' || state.currentCall === 'peel') {
    if (state.removedThisShot > 0) {
      state.commentary = pick(COMMENTARY.takeout);
      if (mine) { state.profile.takeoutsHit++; addXp(6); }
    } else if (!state.touchedThisShot) state.commentary = pick(COMMENTARY.miss);
  } else if (delivered && inHouse(delivered)) {
    state.commentary = houseDistance(delivered) < 52 ? pick(COMMENTARY.drawGood) : 'In the rings. Counting, for now.';
    if (mine && (state.currentCall === 'draw' || state.currentCall === 'freeze')) { state.profile.drawsIn++; addXp(5); }
  } else if (delivered && inGuardZone(delivered)) {
    state.commentary = pick(COMMENTARY.guard);
    if (mine) addXp(3);
  } else if (delivered && delivered.x > SHEET.teeX + SHEET.houseRadius && !state.touchedThisShot) {
    state.commentary = pick(COMMENTARY.heavy);
  }
  saveProfile();
  nextTurn();
}

function nextTurn() {
  if (state.thrown[0] >= 8 && state.thrown[1] >= 8) return finishEnd();
  state.turnTeam = 1 - state.turnTeam;
  startTurn();
}

function finishEnd() {
  const result = scoreEnd(state.stones);
  const wasHammer = state.hammer;
  let note = '';
  if (result.points === 0) {
    note = pick(COMMENTARY.blank);
    if (wasHammer === 0) award('blank');
    playBlank();
  } else {
    state.scores[result.team] += result.points;
    if (result.team !== wasHammer) {
      note = pick(COMMENTARY.steal);
      if (result.team === 0) { state.profile.steals++; award('steal'); }
    } else if (result.points >= 3) {
      note = `${result.points} on the board — the hammer did its work.`;
      if (result.team === 0) award('three');
    } else {
      note = result.team === 0 ? 'Points for Lantern Vale.' : `Points for ${state.teamNames[1]}.`;
    }
    if (result.team === 0) {
      state.profile.bestEnd = Math.max(state.profile.bestEnd, result.points);
      if (result.points === 8) award('perfect-end');
      addXp(result.points * 8);
    }
    state.hammer = 1 - result.team;
    playScore(result.points);
  }
  state.endScores[state.end - 1] = { team: result.team, points: result.points };
  state.lastEnd = { ...result, note };
  state.commentary = note;
  saveProfile();
  if (state.end >= state.endsTotal) {
    if (state.scores[0] === state.scores[1]) {
      state.endsTotal++;
      state.matchNote = 'Tied! An extra end decides the sheet.';
      state.phase = 'endScore';
    } else {
      finishMatch();
    }
  } else {
    state.phase = 'endScore';
  }
}

function finishMatch() {
  state.phase = 'matchOver';
  const won = state.scores[0] > state.scores[1];
  if (state.mode !== 'hotseat') {
    state.profile.played++;
    if (won) {
      state.profile.wins++;
      award('first-win');
      addXp(60);
      if (state.mode === 'ladder') {
        const rung = SKIPS.indexOf(state.skip);
        if (rung >= state.profile.ladder) state.profile.ladder = Math.min(SKIPS.length, rung + 1);
        if (rung === SKIPS.length - 1) award('champion');
        state.matchNote = rung === SKIPS.length - 1
          ? 'The Ember Skip bows. The Ember Sheet is yours!'
          : `You climb past ${state.skip.name}. Next skip awaits.`;
      } else {
        state.matchNote = 'A fine sheet of curling. The lanterns approve.';
      }
      playFanfare();
    } else {
      addXp(20);
      state.matchNote = 'Beaten, but the ice remembers every stone. Run it back.';
    }
    saveProfile();
  } else {
    state.matchNote = 'Hot-seat honours settled. Loser sweeps the sheet.';
    if (won) playFanfare();
  }
}

// ---- drills ------------------------------------------------------------

function setupDrillStones(drill) {
  state.stones = [];
  if (drill.id === 'takeout') {
    const target = makeStone(1, SHEET.teeX - 10, SHEET.centreY + 6);
    target.delivered = true;
    state.stones.push(target);
  }
  if (drill.id === 'freeze') {
    const target = makeStone(1, SHEET.teeX + 34, SHEET.centreY - 18);
    target.delivered = true;
    state.stones.push(target);
  }
}

function startDrill(drill) {
  state.drill = drill;
  state.drillShot = 0;
  state.drillScore = 0;
  state.screen = 'drill';
  state.venue = VENUES[state.profile.venue % VENUES.length];
  state.teamNames = ['Lantern Vale', 'Drill Target'];
  state.scores = [0, 0];
  state.end = 1;
  state.endsTotal = drill.shots;
  state.hammer = 0;
  state.thrown = [0, 0];
  state.turnTeam = 0;
  setupDrillStones(drill);
  state.phase = 'aim';
  state.call = drill.id === 'takeout' ? 'takeout' : drill.id === 'guard' ? 'guard' : 'draw';
  state.commentary = `${drill.name}: ${drill.goal}. Stone 1 of ${drill.shots}.`;
}

function scoreDrillShot() {
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  const drill = state.drill;
  let points = 0;
  let note = '';
  if (drill.id === 'button') {
    const d = delivered && !delivered.removed ? houseDistance(delivered) : 999;
    points = d <= 20 ? 10 : d <= 52 ? 7 : d <= 102 ? 4 : d <= 152 ? 2 : 0;
    note = points >= 7 ? 'Right on the button!' : points > 0 ? 'In the house, some points.' : 'Outside the rings.';
  } else if (drill.id === 'takeout') {
    const targetGone = state.stones.every((s) => s.team !== 1 || s.removed || !inHouse(s));
    const mineIn = delivered && inHouse(delivered);
    points = targetGone && mineIn ? 10 : targetGone ? 6 : state.touchedThisShot ? 2 : 0;
    note = points === 10 ? 'Hit and stay — perfect!' : targetGone ? 'Removed, but yours rolled out.' : 'The red stone survives.';
  } else if (drill.id === 'guard') {
    const ok = delivered && inGuardZone(delivered);
    const centre = delivered ? Math.abs(delivered.y - SHEET.centreY) : 999;
    points = ok && centre < 26 ? 10 : ok && centre < 70 ? 6 : ok ? 3 : 0;
    note = points >= 6 ? 'A proper centre guard.' : ok ? 'Guarding, but wide.' : 'Not in the guard zone.';
  } else if (drill.id === 'freeze') {
    const target = state.stones.find((s) => s.team === 1 && !s.removed);
    const gap = delivered && target ? Math.hypot(delivered.x - target.x, delivered.y - target.y) - SHEET.stoneRadius * 2 : 999;
    points = gap <= 4 && inHouse(delivered) ? 10 : gap <= 22 ? 6 : inHouse(delivered) ? 3 : 0;
    note = points === 10 ? 'Frozen solid against it!' : points > 0 ? 'Close, not quite frozen.' : 'No freeze there.';
  }
  state.drillScore += points;
  state.drillShot++;
  state.commentary = `${note} +${points} (total ${state.drillScore}).`;
  if (points >= 7) playScore(3);
  if (state.drillShot >= drill.shots) {
    const stars = state.drillScore >= 70 ? 3 : state.drillScore >= 45 ? 2 : state.drillScore >= 25 ? 1 : 0;
    state.profile.drillStars[drill.id] = Math.max(state.profile.drillStars[drill.id] || 0, stars);
    if (stars === 3) award('drill-star');
    addXp(stars * 15 + 5);
    state.drillNote = `${drill.name} complete: ${state.drillScore} points, ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
    state.phase = 'drillOver';
    saveProfile();
    if (stars >= 2) playFanfare();
  } else {
    setupDrillStones(drill);
    state.phase = 'aim';
    state.commentary += ` Stone ${state.drillShot + 1} of ${drill.shots}.`;
  }
}

// ---- buttons -----------------------------------------------------------

function button(id, label, x, y, w, h, extra = {}) {
  return { id, label, x, y, w, h, ...extra };
}

function getButtons() {
  const list = [];
  if (state.screen === 'menu') {
    list.push(button('ladder', '🏆 Championship Ladder', 440, 330, 400, 54, { primary: true, sub: `next: ${SKIPS[Math.min(state.profile.ladder, SKIPS.length - 1)].name}` }));
    list.push(button('quick', 'Quick Match vs Emberwick', 440, 398, 400, 50));
    list.push(button('hotseat', 'Two Players (hot-seat)', 440, 458, 400, 50));
    list.push(button('drills', 'Practice Drills', 440, 518, 195, 46));
    list.push(button('venue', `Rink: ${VENUES[state.profile.venue % VENUES.length].name.split(' ')[0]}`, 645, 518, 195, 46));
    list.push(button('help', 'How to Curl', 440, 572, 195, 42));
    list.push(button('stats', 'Clubhouse Records', 645, 572, 195, 42));
  } else if (state.screen === 'ladder') {
    SKIPS.forEach((skip, i) => {
      list.push(button(`skip-${i}`, i < state.profile.ladder ? 'Rematch' : 'Play', 900, 218 + i * 76, 120, 48, {
        disabled: i > state.profile.ladder,
        primary: i === state.profile.ladder,
      }));
    });
    list.push(button('back', '← Menu', 200, 596, 160, 44));
  } else if (state.screen === 'drills') {
    DRILLS.forEach((drill, i) => {
      list.push(button(`drill-${drill.id}`, 'Start', 900, 240 + i * 84, 110, 48, { primary: i === 0 }));
    });
    list.push(button('back', '← Menu', 320, 584, 160, 44));
  } else if (state.screen === 'help' || state.screen === 'stats') {
    list.push(button('back', '← Menu', 560, 596, 160, 44, { primary: true }));
  } else if (state.screen === 'match' && state.phase === 'endScore') {
    list.push(button('next-end', state.matchNote.startsWith('Tied') ? 'Play the Extra End' : `Start End ${state.end + 1}`, 490, 420, 300, 52, { primary: true }));
  } else if (state.screen === 'match' && state.phase === 'matchOver') {
    list.push(button('rematch', 'Rematch', 440, 420, 180, 52, { primary: true }));
    list.push(button('back', 'Menu', 640, 420, 180, 52));
  } else if (state.screen === 'drill' && state.phase === 'drillOver') {
    list.push(button('drill-retry', 'Retry Drill', 440, 420, 180, 52, { primary: true }));
    list.push(button('back', 'Menu', 640, 420, 180, 52));
  } else if (state.screen === 'match' || state.screen === 'drill') {
    // Shot-call chips along the bottom bar while aiming.
    if (state.phase === 'aim' && isHumanTurn()) {
      SHOT_CALLS.forEach((call, i) => {
        list.push(button(`call-${call.id}`, call.name, 84 + i * 118, 642, 110, 28, {
          primary: state.call === call.id, fontSize: 15,
        }));
      });
    }
    list.push(button('menu-small', '☰', 1180, 614, 44, 36, { fontSize: 18 }));
    list.push(button('mute', isMuted() ? '🔇' : '🔊', 1128, 614, 44, 36, { fontSize: 16 }));
  }
  return list;
}

function hoverButton() {
  const found = getButtons().find((b) => !b.disabled &&
    state.mouse.x >= b.x && state.mouse.x <= b.x + b.w &&
    state.mouse.y >= b.y && state.mouse.y <= b.y + b.h);
  return found ? found.id : null;
}

function pressButton(id) {
  playClick();
  if (id === 'back' || id === 'menu-small') { state.screen = 'menu'; state.phase = 'menu'; setupMenuStones(); }
  else if (id === 'ladder') state.screen = 'ladder';
  else if (id === 'drills') state.screen = 'drills';
  else if (id === 'help') state.screen = 'help';
  else if (id === 'stats') state.screen = 'stats';
  else if (id === 'venue') {
    state.profile.venue = (state.profile.venue + 1) % VENUES.length;
    state.venue = VENUES[state.profile.venue];
    state.commentary = state.venue.blurb;
    saveProfile();
  } else if (id === 'quick') startMatch({ mode: 'quick', ends: 6, difficulty: DIFFICULTIES[1] });
  else if (id === 'hotseat') startMatch({ mode: 'hotseat', ends: 6 });
  else if (id.startsWith('skip-')) {
    const skip = SKIPS[Number(id.slice(5))];
    startMatch({ mode: 'ladder', skip, ends: 4, difficulty: { skill: skip.skill, nerve: skip.nerve } });
  } else if (id.startsWith('drill-') && id !== 'drill-retry') {
    startDrill(DRILLS.find((d) => d.id === id.slice(6)));
  } else if (id === 'drill-retry') startDrill(state.drill);
  else if (id === 'next-end') { state.end++; state.matchNote = ''; beginEnd(); }
  else if (id === 'rematch') {
    startMatch({ mode: state.mode, skip: state.skip, ends: state.mode === 'ladder' ? 4 : 6, difficulty: state.difficulty });
  } else if (id.startsWith('call-')) {
    state.call = id.slice(5);
    const call = SHOT_CALLS.find((c) => c.id === state.call);
    if (call) { state.power = call.weight; state.commentary = `${call.name}: ${call.blurb}`; }
  } else if (id === 'mute') setMuted(!isMuted());
}

// ---- input -------------------------------------------------------------

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.width / rect.width),
    y: (event.clientY - rect.top) * (VIEW.height / rect.height),
  };
}

canvas.addEventListener('mousemove', (event) => {
  const pos = canvasPos(event);
  const dx = pos.x - state.mouse.lastX;
  const dy = pos.y - state.mouse.lastY;
  state.mouse.speed = Math.hypot(dx, dy);
  state.mouse.lastX = pos.x;
  state.mouse.lastY = pos.y;
  state.mouse.x = pos.x;
  state.mouse.y = pos.y;
  if (state.phase === 'aim' && isHumanTurn()) {
    state.aimAngle = clamp(Math.atan2(pos.y - SHEET.centreY, Math.max(60, pos.x - SHEET.hackX)), -0.24, 0.24);
  }
});

canvas.addEventListener('mousedown', (event) => {
  initAudio();
  const pos = canvasPos(event);
  state.mouse.x = pos.x;
  state.mouse.y = pos.y;
  state.mouse.down = true;
  const hit = getButtons().find((b) => !b.disabled &&
    pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) return pressButton(hit.id);
  if ((state.screen === 'match' || state.screen === 'drill') && isHumanTurn()) {
    if (state.phase === 'aim') {
      state.phase = 'power';
      state.powerDir = state.power > 0.85 ? -1 : 1;
    } else if (state.phase === 'power') {
      deliver(state.aimAngle, state.power, state.curlDir, state.call);
    }
  }
});

window.addEventListener('mouseup', () => { state.mouse.down = false; });

window.addEventListener('keydown', (event) => {
  initAudio();
  const key = event.key.toLowerCase();
  state.keys[key] = true;
  if (key === 'q' || key === 'arrowleft') state.curlDir = -1;
  if (key === 'e' || key === 'arrowright') state.curlDir = 1;
  if (key === 'm') setMuted(!isMuted());
  if (key === 'p' && (state.screen === 'match' || state.screen === 'drill')) state.paused = !state.paused;
  if (key === 'escape') { state.screen = 'menu'; state.phase = 'menu'; setupMenuStones(); }
  const callIndex = ['1', '2', '3', '4', '5', '6'].indexOf(key);
  if (callIndex >= 0 && state.phase === 'aim') pressButton(`call-${SHOT_CALLS[callIndex].id}`);
  if (key === ' ' && isHumanTurn() && (state.screen === 'match' || state.screen === 'drill')) {
    event.preventDefault();
    if (state.phase === 'aim') state.phase = 'power';
    else if (state.phase === 'power') deliver(state.aimAngle, state.power, state.curlDir, state.call);
  }
  if (key === 'enter' && state.phase === 'endScore') pressButton('next-end');
});

window.addEventListener('keyup', (event) => {
  state.keys[event.key.toLowerCase()] = false;
});

// ---- update ------------------------------------------------------------

function update(dt) {
  state.time += dt;
  if (state.paused || state.shotFreeze) return;
  if (state.phase === 'power') {
    state.power += state.powerDir * dt * 0.85;
    if (state.power >= 1) { state.power = 1; state.powerDir = -1; }
    if (state.power <= 0.05) { state.power = 0.05; state.powerDir = 1; }
  }
  if (state.phase === 'aiThink') {
    state.aiTimer -= dt;
    if (!state.aiPlan) {
      const skip = state.mode === 'ladder'
        ? state.skip
        : { skill: state.difficulty.skill, nerve: state.difficulty.nerve, style: 'mixed' };
      state.aiPlan = planAiShot(
        state.stones, state.turnTeam, state.venue, skip, rng,
        8 - state.thrown[state.turnTeam], 8 - state.thrown[1 - state.turnTeam], state.hammer,
      );
      state.commentary = describeCall(state.aiPlan.call, state.teamNames[1]);
    }
    if (state.aiTimer <= 0 && state.aiPlan) {
      const plan = state.aiPlan;
      state.aiPlan = null;
      state.aiSweep = 0.35 + rng() * 0.4;
      deliver(plan.angle, plan.power, plan.curlDir, plan.call);
    }
  }
  if (state.phase === 'slide') {
    const delivered = state.stones.find((s) => s.id === state.deliveredId);
    if (isHumanTurn()) {
      const scrub = clamp(state.mouse.speed / 46, 0, 1);
      const held = state.keys[' '] ? 0.85 : 0;
      state.sweep = clamp(Math.max(scrub, held, state.sweep - dt * 1.6), 0, 1);
    } else {
      state.sweep = delivered && delivered.x > SHEET.hogX - 160 ? (state.aiSweep || 0.45) : 0.1;
    }
    state.sweeping = state.sweep > 0.18;
    state.mouse.speed *= Math.pow(0.02, dt);
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, 1 / 240);
      const events = stepStones(state.stones, step, state.venue, state.sweep, state.deliveredId);
      for (const event of events) {
        if (event.type === 'hit') {
          state.touchedThisShot = true;
          playClack(event.force);
        }
        if (event.type === 'out' && event.stone.id !== state.deliveredId && event.stone.team !== state.turnTeam) {
          state.removedThisShot++;
        }
      }
      remaining -= step;
      if (!anyMoving(state.stones)) break;
    }
    const fastest = Math.max(0, ...state.stones.filter((s) => !s.removed).map(stoneSpeed));
    updateSlideAudio(fastest, state.sweep);
    if (!anyMoving(state.stones)) {
      updateSlideAudio(0, 0);
      if (state.screen === 'drill') scoreDrillShot();
      else resolveShot();
    }
  } else {
    updateSlideAudio(0, 0);
  }
  // Aim guide preview.
  if ((state.phase === 'aim' || state.phase === 'power') && isHumanTurn() &&
      (state.screen === 'match' || state.screen === 'drill')) {
    const sim = simulateShot(state.stones, state.turnTeam, state.aimAngle, state.power, state.curlDir, state.venue);
    state.guidePath = sim.path;
    state.guideTarget = { x: sim.thrown.x, y: sim.thrown.y };
  } else {
    state.guidePath = null;
    state.guideTarget = null;
  }
}

// ---- draw --------------------------------------------------------------

function draw() {
  drawBackdrop(ctx, state.venue, state.time);
  drawSheet(ctx, state.venue);
  const delivered = state.stones.find((s) => s.id === state.deliveredId);
  if (delivered && (state.phase === 'slide' || state.shotFreeze)) {
    drawBrushTrail(ctx, delivered, state.sweep);
  }
  if (state.guidePath) drawAimGuide(ctx, state.guidePath, state.guideTarget);
  const sorted = [...state.stones].sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    const isShot = shotStone(state.stones);
    drawStone(ctx, stone, currentSkin(), isShot && stone.id === isShot.id && state.phase !== 'slide');
  }
  if (state.phase === 'slide' || state.shotFreeze) {
    drawSweepers(ctx, delivered, state.sweep, state.time, state.turnTeam);
  }
  if (state.phase === 'endScore' || state.phase === 'matchOver') countingGlow(ctx, state.stones);
  const buttons = getButtons();
  const hover = hoverButton();
  if (state.screen === 'match' || state.screen === 'drill') {
    drawScoreboard(ctx, state);
    drawBottomBar(ctx, state);
    drawButtonsSafe(buttons, hover);
    if (state.phase === 'endScore' || state.phase === 'matchOver') drawEndOverlay(ctx, state, buttons, hover);
    if (state.phase === 'drillOver') drawDrillOver(buttons, hover);
    if (state.paused) drawPaused();
  } else if (state.screen === 'menu') {
    drawMenu(ctx, state, buttons, hover);
  } else if (state.screen === 'ladder') {
    drawLadder(ctx, state, buttons, hover);
  } else if (state.screen === 'drills') {
    drawDrillMenu(ctx, state, buttons, hover);
  } else if (state.screen === 'help') {
    drawHelp(ctx, buttons, hover);
  } else if (state.screen === 'stats') {
    drawStats(ctx, state, buttons, hover);
  }
}

function drawButtonsSafe(buttons, hover) {
  // Bottom-bar buttons only; overlay buttons are drawn by their overlay.
  const bar = buttons.filter((b) => b.y >= 600);
  if (bar.length) drawBarButtons(bar, hover);
}

function drawBarButtons(buttons, hover) {
  for (const b of buttons) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = b.primary ? '#ffb02e' : b.id === hover ? 'rgba(52,76,120,0.95)' : 'rgba(30,46,78,0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,190,230,0.55)';
    ctx.stroke();
    ctx.font = `800 ${b.fontSize || 15}px "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = b.primary ? '#2a1a00' : '#f4f8fc';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2);
    ctx.restore();
  }
}

function drawDrillOver(buttons, hover) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(390, 210, 500, 300, 16);
  ctx.fillStyle = 'rgba(10,18,36,0.9)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,210,122,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd27a';
  ctx.font = '900 34px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DRILL COMPLETE', 640, 280);
  ctx.fillStyle = '#e8f1fa';
  ctx.font = '700 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(state.drillNote, 640, 340);
  ctx.restore();
  drawBarButtons(buttons.filter((b) => b.y < 600), hover);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(5,10,22,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#f4f8fc';
  ctx.font = '900 44px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PAUSED — press P to resume', 640, 360);
}

// ---- menu stones and screenshot poses ----------------------------------

function placeStone(team, x, y, angle = 0.4) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.angle = angle;
  state.stones.push(stone);
  return stone;
}

function setupMenuStones() {
  state.stones = [];
  placeStone(0, SHEET.teeX - 18, SHEET.centreY + 24, 0.5);
  placeStone(1, SHEET.teeX + 44, SHEET.centreY - 38, -0.7);
  placeStone(0, SHEET.teeX - 88, SHEET.centreY - 64, 1.1);
  placeStone(1, SHEET.hogX + 150, SHEET.centreY + 8, 0.2);
  placeStone(0, SHEET.hogX + 196, SHEET.centreY - 96, -0.3);
}

function setupShotPose(kind) {
  state.venue = VENUES[0];
  state.teamNames = ['Lantern Vale', 'The Ember Skip'];
  state.scores = [4, 3];
  state.endScores = [{ team: 0, points: 2 }, { team: 1, points: 1 }, { team: 0, points: 1 }, { team: 1, points: 2 }, { team: 0, points: 1 }];
  state.end = 6;
  state.endsTotal = 8;
  state.hammer = 0;
  state.turnTeam = 0;
  state.thrown = [5, 6];
  state.stones = [];
  placeStone(1, SHEET.teeX + 30, SHEET.centreY - 30, -0.6);
  placeStone(0, SHEET.teeX - 42, SHEET.centreY + 38, 0.8);
  placeStone(0, 920, SHEET.centreY + 95, 1.4);
  placeStone(1, SHEET.teeX + 84, SHEET.centreY + 66, 0.1);
  placeStone(1, 860, SHEET.centreY + 110, -0.2);
  placeStone(0, 800, SHEET.centreY - 105, 0.9);
  if (kind === 'menu') {
    state.screen = 'menu';
    state.phase = 'menu';
  } else if (kind === 'ladder') {
    state.screen = 'ladder';
    state.phase = 'menu';
    state.profile.ladder = 2;
  } else if (kind === 'play') {
    state.screen = 'match';
    state.phase = 'aim';
    state.call = 'takeout';
    state.power = 0.74;
    state.curlDir = -1;
    state.aimAngle = -0.025;
    state.commentary = 'End 6, hammer in hand: the take-out is on. Q/E curl, click for weight.';
    const sim = simulateShot(state.stones, 0, state.aimAngle, state.power, state.curlDir, state.venue);
    state.guidePath = sim.path;
    state.guideTarget = { x: sim.thrown.x, y: sim.thrown.y };
  } else if (kind === 'sweep' || kind === 'cover') {
    state.screen = 'match';
    state.phase = 'slide';
    state.shotFreeze = true;
    state.sweep = 0.92;
    state.sweeping = true;
    const stone = placeStone(0, 820, SHEET.centreY + 26, 0.7);
    stone.vx = 300;
    stone.vy = -26;
    stone.moving = true;
    stone.trail = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      stone.trail.push({ x: SHEET.hackX + (820 - SHEET.hackX) * t, y: SHEET.centreY + Math.sin(t * 2.4) * 34 * t + 26 * t });
    }
    state.deliveredId = stone.id;
    state.commentary = 'HARD! HARD! Sweeping carries it past the guard and holds the line.';
  } else if (kind === 'score') {
    state.screen = 'match';
    state.phase = 'endScore';
    state.scores = [6, 3];
    state.endScores[5] = { team: 0, points: 2 };
    state.lastEnd = { team: 0, points: 2, note: 'Two on the board — the hammer did its work.' };
    state.commentary = 'Lantern Vale counts two. Hammer passes to The Ember Skip.';
  }
}

const shotKind = params.get('shot');
if (shotKind) setupShotPose(shotKind);
else setupMenuStones();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
