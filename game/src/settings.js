// Bloom & Bounty — every tuning number, colour and layout constant in one place.
// The playfield is a fixed 1280x720 logical area; the painter scales it to fit the
// window, so no rule below ever depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** One in-game day lasts this many real seconds; the player can also end the day early. */
export const DAY_SECONDS = 50;
/** Days in each season; a year runs through all four seasons. */
export const DAYS_PER_SEASON = 8;

export const SEASONS = [
  { name: 'Spring', icon: '🌱', sky: ['#a8e6ff', '#e2f7e0'], goal: 50 },
  { name: 'Summer', icon: '☀️', sky: ['#8fd4ff', '#fff2bd'], goal: 100 },
  { name: 'Autumn', icon: '🍂', sky: ['#ffc384', '#ffe8bd'], goal: 160 },
  { name: 'Winter', icon: '❄️', sky: ['#c9e0ff', '#eef3ff'], goal: 220 },
];

export const WEATHER = {
  sunny: { icon: '☀️', label: 'Sunny', chance: 0.65 },
  rainy: { icon: '🌧️', label: 'Rainy', chance: 0.2 },
  cloudy: { icon: '⛅', label: 'Cloudy', chance: 0.15 },
};

/**
 * Crops. growSeconds is how long a crop takes to ripen while its soil stays damp;
 * sell is what one harvested crop fetches at the market stall. Blueberry is a
 * perennial bush: after each harvest it grows back, up to three pickings.
 */
export const CROPS = {
  carrot: { name: 'Carrot', icon: '🥕', seedCost: 2, sell: 5, growSeconds: 15, color: '#ff8c42', leaf: '#4caf50', perennial: 0 },
  tomato: { name: 'Tomato', icon: '🍅', seedCost: 4, sell: 11, growSeconds: 26, color: '#e53935', leaf: '#43a047', perennial: 0 },
  sunflower: { name: 'Sunflower', icon: '🌻', seedCost: 5, sell: 13, growSeconds: 22, color: '#fdd835', leaf: '#558b2f', perennial: 0 },
  strawberry: { name: 'Strawberry', icon: '🍓', seedCost: 6, sell: 16, growSeconds: 32, color: '#e91e63', leaf: '#66bb6a', perennial: 0 },
  blueberry: { name: 'Blueberry', icon: '🫐', seedCost: 7, sell: 9, growSeconds: 30, color: '#5e35b1', leaf: '#2e7d32', perennial: 3 },
  pumpkin: { name: 'Pumpkin', icon: '🎃', seedCost: 8, sell: 28, growSeconds: 48, color: '#fb8c00', leaf: '#2e7d32', perennial: 0 },
};
export const CROP_IDS = ['carrot', 'tomato', 'sunflower', 'strawberry', 'blueberry', 'pumpkin'];

/** Growth stages: 0 seed, 1 sprout, 2 young, 3 mature, 4 ready to pick. */
export const STAGES = 5;

/** Soil dampness: watering fills it to 100, sunshine drains it away. */
export const MOISTURE = { max: 100, drainPerSecond: 1.7, dampAbove: 20 };
/** A crop only grows while its soil is damp. */
export const GROWTH = { beeBoost: 1.35, goldenChance: 0.08, goldenPay: 3 };

/** Snails: how often one wanders in, and how long it gets to nibble before it eats a stage. */
export const PEST = { firstAfter: 14, intervalMin: 16, intervalMax: 30, nibbleSeconds: 14 };

/** The market board: how many orders stand at once, and the bonus over plain selling. */
export const ORDERS = { slots: 3, bonus: 1.5, qtyMin: 3, qtyMax: 6 };

/** The garden shop: compost hurries one crop along, a scarecrow keeps snails away, a sprinkler waters its neighbours. */
export const SHOP = {
  compost: { name: 'Compost', icon: '🌱', cost: 6, boost: 0.45, key: 'C' },
  scarecrow: { name: 'Scarecrow', icon: '🎃', cost: 45, pestSlow: 2.2, key: 'V' },
  sprinkler: { name: 'Sprinkler', icon: '💦', cost: 25, key: 'B' },
};

/** Sprinklers: how often one waters, how much it gives, and how far it reaches. */
export const SPRINKLER = { pulseSeconds: 2.5, water: 30, range: 1 };

/** Tools the player can hold. */
export const TOOLS = {
  water: { name: 'Watering can', icon: '🚿', key: 'Q' },
  harvest: { name: 'Harvest basket', icon: '🧺', key: 'E' },
  shovel: { name: 'Shovel', icon: '🪓', key: 'X' },
};

export const START = { coins: 30, seeds: { carrot: 3, tomato: 1, sunflower: 0, strawberry: 0, blueberry: 0, pumpkin: 0 } };

/** Garden geometry: 6 columns x 4 rows of beds. */
export const GARDEN = { x: 222, y: 92, cols: 6, rows: 4, plotW: 132, plotH: 112, gapX: 10, gapY: 10 };
export const SIDEBAR = { x: 10, y: 78, w: 200 };
export const ORDERS_PANEL = { x: 1068, y: 92, w: 202 };
export const SHOP_PANEL = { x: 1068, y: 414, w: 202 };
export const BOTTOM_BAR = { y: 622, h: 98 };
/** Panel internals, shared by the painter and the click handling so they never drift. */
export const LAYOUT = {
  seedsPanelH: 318, seedsRowH: 44, seedsListY: 46,
  toolsPanelY: 408, toolsPanelH: 178, toolsRowH: 44, toolsListY: 46,
  ordersPanelH: 310, orderRowH: 88, ordersListY: 46,
  shopPanelH: 204, shopRowH: 46, shopListY: 46,
  sellBtn: { x: 400, y: 640, w: 150, h: 44 },
  endDayBtn: { x: 570, y: 640, w: 130, h: 44 },
  muteZone: { x: 1120, y: 0, w: 160, h: 64 },
};

export const PALETTE = {
  backdrop: '#79c94f',
  grass: '#8bd35e',
  grassDark: '#74bd4a',
  soilDry: '#b08a55',
  soilDamp: '#6b4525',
  soilEdge: '#8a6a3b',
  bedWood: '#a9713f',
  panel: '#fff8e7',
  panelEdge: '#d9c08a',
  ink: '#3d2b1f',
  muted: '#7a6a55',
  gold: '#f2b705',
  water: '#29b6f6',
  danger: '#e53935',
  white: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'bloom-and-bounty.best';
