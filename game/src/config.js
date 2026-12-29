// Lantern Vale Curling — shared constants, venues, skips and shot catalogue.
// Everything the other modules need to agree on lives here, so physics,
// rendering and the AI all read the same sheet.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 56,
  right: 1224,
  top: 128,
  bottom: 592,
  hackX: 168,
  hogX: 742,
  teeX: 1032,
  centreY: 360,
  houseRadius: 152,
  ringRadii: [152, 102, 52, 20],
  backX: 1206,
  stoneRadius: 15,
};

export const TEAMS = [
  { id: 0, name: 'Lantern Vale', short: 'VALE', colour: '#ffb02e', dark: '#b96a00', handle: '#ffcf6b' },
  { id: 1, name: 'Emberwick', short: 'EMBER', colour: '#e5484d', dark: '#8f1d22', handle: '#ff9a9e' },
];

// Three rinks. Ice speed scales friction, curl scales how much a turning
// stone bends, and each rink repaints the whole scene.
export const VENUES = [
  {
    id: 'vale',
    name: 'Lantern Vale Night Rink',
    blurb: 'Floodlit village ice under paper lanterns. Honest, medium ice.',
    iceSpeed: 1.0,
    curl: 1.0,
    palette: {
      sky: '#101a33', boards: '#24365e', ice: '#dcecf7', iceEdge: '#b9d2e8',
      line: '#7fa6c9', ringOuter: '#2f6fb4', ringMid: '#f4f8fc', ringInner: '#d64545',
      button: '#f7f9fc', glow: '#ffd27a', crowd: '#1b2a4a',
    },
  },
  {
    id: 'coral',
    name: 'Coral Coast Open-Air Sheet',
    blurb: 'Sea air makes the pebble keen: stones run long and curl late.',
    iceSpeed: 0.88,
    curl: 1.25,
    palette: {
      sky: '#0d2b33', boards: '#175263', ice: '#e6f4f1', iceEdge: '#bfe0da',
      line: '#6fae9f', ringOuter: '#12836f', ringMid: '#f6fbf8', ringInner: '#f0764a',
      button: '#fdfdf8', glow: '#ffe3a3', crowd: '#123c47',
    },
  },
  {
    id: 'frost',
    name: 'Frostpine High-Altitude Ice',
    blurb: 'Thin air, heavy frost. Short, grippy ice that bites early.',
    iceSpeed: 1.14,
    curl: 0.8,
    palette: {
      sky: '#161226', boards: '#33254f', ice: '#e8e6f5', iceEdge: '#c6c0e4',
      line: '#8d84bd', ringOuter: '#5b4fa3', ringMid: '#f7f5fd', ringInner: '#c73e6d',
      button: '#fbf9ff', glow: '#cdbcf5', crowd: '#241a3d',
    },
  },
];

// The championship ladder: five skips of rising nerve and accuracy.
export const SKIPS = [
  { name: 'Mabel Quill', title: 'Village League Skip', skill: 0.42, nerve: 0.35, style: 'draw', quote: 'Tea first, take-outs later, dear.' },
  { name: 'Tomas Rook', title: 'Harbour Club Captain', skill: 0.55, nerve: 0.5, style: 'guard', quote: 'A guard in front is worth two in the house.' },
  { name: 'Priya Nair', title: 'Regional Finalist', skill: 0.66, nerve: 0.62, style: 'freeze', quote: 'I do not chase stones. I join them.' },
  { name: 'Old Fenwick', title: 'Three-Time Vale Champion', skill: 0.78, nerve: 0.8, style: 'takeout', quote: 'Every house I enter, I redecorate.' },
  { name: 'The Ember Skip', title: 'Reigning Ember Sheet Champion', skill: 0.9, nerve: 0.95, style: 'mixed', quote: 'Last stone. My stone. Always.' },
];

export const DIFFICULTIES = [
  { id: 'club', name: 'Club Night', skill: 0.5, nerve: 0.45 },
  { id: 'league', name: 'League', skill: 0.68, nerve: 0.65 },
  { id: 'champion', name: 'Champion', skill: 0.86, nerve: 0.9 },
];

// Shot catalogue: the calls a skip can make, with the weight each one wants.
export const SHOT_CALLS = [
  { id: 'draw', name: 'Draw', weight: 0.42, blurb: 'Slide it into the house and sit down.' },
  { id: 'guard', name: 'Guard', weight: 0.34, blurb: 'Park a sentry in front of the house.' },
  { id: 'freeze', name: 'Freeze', weight: 0.44, blurb: 'Nestle against their shot stone.' },
  { id: 'takeout', name: 'Take-out', weight: 0.72, blurb: 'Remove their stone, stay if you can.' },
  { id: 'peel', name: 'Peel', weight: 0.88, blurb: 'Blast the guard and roll away.' },
  { id: 'raise', name: 'Raise', weight: 0.62, blurb: 'Tap your own guard into the rings.' },
];

export const DRILLS = [
  { id: 'button', name: 'Button Draw', goal: 'Finish inside the 4-foot ring', shots: 10 },
  { id: 'takeout', name: 'Take-out Alley', goal: 'Remove the red stone, keep yours in play', shots: 10 },
  { id: 'guard', name: 'Guard Duty', goal: 'Stop in the guard zone, centre line', shots: 10 },
  { id: 'freeze', name: 'Freeze Frame', goal: 'Come to rest touching the red stone', shots: 10 },
];

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Sheet Won', blurb: 'Win any match' },
  { id: 'blank', name: 'Blankety Blank', blurb: 'Blank an end with the hammer' },
  { id: 'three', name: 'Three on the Board', blurb: 'Score 3 or more in one end' },
  { id: 'steal', name: 'Daylight Steal', blurb: 'Steal an end without the hammer' },
  { id: 'double', name: 'Double Trouble', blurb: 'Remove two stones with one shot' },
  { id: 'champion', name: 'Ember Champion', blurb: 'Beat the final ladder skip' },
  { id: 'drill-star', name: 'Drill Sergeant', blurb: 'Earn 3 stars in any practice drill' },
  { id: 'perfect-end', name: 'Perfect End', blurb: 'Score with all 8 stones counting' },
];

export const STONE_SKINS = [
  { id: 'classic', name: 'Classic Granite', level: 1, speckle: '#8d99a8' },
  { id: 'ember', name: 'Ember Fleck', level: 2, speckle: '#c96a3b' },
  { id: 'glacier', name: 'Glacier Blue', level: 3, speckle: '#5b8fc9' },
  { id: 'midnight', name: 'Midnight', level: 4, speckle: '#3a4152' },
  { id: 'gilded', name: 'Gilded Champion', level: 6, speckle: '#d9a441' },
];

export const COMMENTARY = {
  drawGood: ['That is a peach of a draw!', 'Nestled in like it pays rent there.', 'The skip asked for the button and got it.'],
  takeout: ['Cracked it clean out of the house!', 'Granite on granite — and only one survives.', 'That stone has left the parish.'],
  guard: ['A sentry posted. Try getting past that.', 'Textbook guard, right on the centre line.'],
  steal: ['A steal! The hammer team will feel that one.', 'Points against the hammer — daylight robbery.'],
  blank: ['Blank end. The hammer stays home.', 'Nothing doing — they will take the hammer again.'],
  heavy: ['Too much weight — that one is through the house.', 'Heavy! The sweepers just watch it sail.'],
  light: ['It never had the legs. Hogged.', 'Light, and the guard zone keeps it.'],
  miss: ['Whistled past everything. A fresh sheet, then.', 'No contact at all — the house breathes again.'],
};

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}
