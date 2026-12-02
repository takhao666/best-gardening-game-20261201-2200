// Bloom & Bounty — the garden itself: soil, seeds, weather, snails, bees,
// the market stall and the turning of the seasons. Everything the player can
// do to a bed lives here, and everything the game does on its own (drying
// out, growing, wilting, pests arriving, sprinklers pulsing) advances in
// step(). This module knows nothing about the screen: it only keeps state
// and answers questions about it, and the painter reads that same state to
// draw the garden.

import {
  CROPS, CROP_IDS, DAY_SECONDS, DAYS_PER_SEASON, GARDEN, GROWTH, MOISTURE,
  ORDERS, PEST, SEASONS, SHOP, SPRINKLER, START, WEATHER,
} from './settings.js';

// What step() can report back to the loop: a bitmask, so several things can
// happen on the same tick (a day ends and it starts raining, for example).
export const EVENT_DAY = 1;
export const EVENT_SEASON = 2;
export const EVENT_YEAR = 4;
export const EVENT_PEST = 8;
export const EVENT_PEST_EATS = 16;
export const EVENT_RAIN = 32;
export const EVENT_GOAL = 64;

// Numbers that belong to this module rather than the shared settings file.
const WILT_EACH_SECOND = 0.004; // growth a dry bed loses, per second
const SOAKED_ABOVE = 92; // watering a bed wetter than this is refused
const FRESH_BED_DAMP = 35; // moisture a newly planted bed starts with
const REGROW_FROM = 0.45; // where a picked blueberry bush restarts
const NIBBLE_LOSS = 0.25; // one stage of growth, eaten by a snail
const DAY_FLASH_TIME = 1.2; // seconds the "new day" banner stays up
const SEASON_FLASH_TIME = 1.6; // seconds the "new season" banner stays up
const FLOAT_LIFE = 1.4; // seconds a floating label stays up
const MAX_FLOATS = 24;
const MAX_BITS = 160;
const MAX_TOASTS = 4;
const WELCOME = 'Welcome to Bloom & Bounty! Plant a seed, water it, harvest it.';

/** Where one bed sits on the field, with its centre for art and effects. */
export function plotRect(index) {
  const col = index % GARDEN.cols;
  const row = Math.floor(index / GARDEN.cols);
  const x = GARDEN.x + col * (GARDEN.plotW + GARDEN.gapX);
  const y = GARDEN.y + row * (GARDEN.plotH + GARDEN.gapY);
  return { x, y, w: GARDEN.plotW, h: GARDEN.plotH, cx: x + GARDEN.plotW / 2, cy: y + GARDEN.plotH / 2 };
}

/** Growth stage of a bed: 0 seed, 1 sprout, 2 young, 3 mature, 4 ready. */
export function stageOf(bed) {
  if (bed.progress >= 1) return 4;
  const stage = Math.floor(bed.progress * 4);
  return stage < 0 ? 0 : stage > 3 ? 3 : stage;
}

/** A bed counts as damp — and its crop grows — while moisture is over 20. */
export function isDamp(bed) {
  return bed.moisture > MOISTURE.dampAbove;
}

/** What one crop from this bed sells for (a golden crop pays triple). */
export function plotValue(bed) {
  const base = CROPS[bed.crop].sell;
  return bed.golden ? base * GROWTH.goldenPay : base;
}

/** A fresh, empty bed. Sprinklers and their spray timers live on the bed. */
function freshBed() {
  return {
    crop: null, progress: 0, moisture: 0,
    pest: 0, pestTime: 0, golden: false, pickings: 0,
    sprinkler: false, spray: 0, pulse: 0,
  };
}

/** A basket with nothing in it, one slot per crop. */
function emptySack() {
  const sack = {};
  for (const id of CROP_IDS) sack[id] = 0;
  return sack;
}

export function createGarden(random) {
  const state = {
    season: 0, day: 1, dayTime: 0, weather: 'sunny',
    coins: START.coins, coinsThisSeason: 0, totalEarned: 0,
    goalMet: false, goalBonusPaid: false,
    seeds: { ...START.seeds },
    basket: emptySack(), basketGolden: emptySack(),
    orders: [], selected: { kind: 'seed', crop: 'carrot' },
    hoverPlot: -1, mouse: { x: 0, y: 0, inside: false },
    scarecrow: false,
    stats: {
      planted: 0, watered: 0, harvested: 0, pestsShooed: 0,
      sold: 0, golden: 0, composted: 0, sprinklers: 0,
    },
    plots: [], bees: [], floats: [], particles: [], toasts: [],
    pestTimer: PEST.firstAfter, dayFlash: 0, seasonFlash: 0,
    lastSeason: null,
  };
  // Which sunflower beds have bees, as a string: the bees are rebuilt only
  // when that set changes, so their fluttering phases stay smooth.
  let beeKey = '';

  function pickWeather() {
    const roll = random();
    if (roll < WEATHER.sunny.chance) return 'sunny';
    if (roll < WEATHER.sunny.chance + WEATHER.rainy.chance) return 'rainy';
    return 'cloudy';
  }

  function dealOrder() {
    const crop = CROP_IDS[Math.floor(random() * CROP_IDS.length)];
    const qty = ORDERS.qtyMin + Math.floor(random() * (ORDERS.qtyMax - ORDERS.qtyMin + 1));
    return { crop, qty, reward: Math.round(qty * CROPS[crop].sell * ORDERS.bonus) };
  }

  function noteToast(text) {
    state.toasts.unshift(text);
    if (state.toasts.length > MAX_TOASTS) state.toasts.pop();
  }

  function addFloat(x, y, text, color) {
    if (state.floats.length >= MAX_FLOATS) state.floats.shift();
    state.floats.push({ x, y, text, color: color || '#ffffff', life: FLOAT_LIFE, maxLife: FLOAT_LIFE });
  }

  function puff(x, y, color, count, kind) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= MAX_BITS) return;
      state.particles.push({
        x, y,
        vx: (random() - 0.5) * 130,
        vy: -30 - random() * 90,
        life: 0.5 + random() * 0.6, maxLife: 1.1,
        color, size: 2 + random() * 3.5, kind: kind || 'dot',
      });
    }
  }

  function seasonGoal() {
    return SEASONS[state.season].goal;
  }

  /** Take coins for a sale or a delivery; true when the season goal is crossed. */
  function bank(amount) {
    state.coins += amount;
    state.coinsThisSeason += amount;
    state.totalEarned += amount;
    if (!state.goalMet && state.coinsThisSeason >= seasonGoal()) {
      state.goalMet = true;
      return true;
    }
    return false;
  }

  function bedAt(index) {
    if (index < 0 || index >= state.plots.length) return null;
    return state.plots[index];
  }

  function refreshBees() {
    const sunny = [];
    for (let i = 0; i < state.plots.length; i += 1) {
      const bed = state.plots[i];
      if (bed.crop === 'sunflower' && stageOf(bed) >= 3) sunny.push(i);
    }
    const key = sunny.join(',');
    if (key === beeKey) return;
    beeKey = key;
    state.bees = sunny.map((i) => {
      const rect = plotRect(i);
      return { x: rect.cx, y: rect.cy - 46, plot: i, phase: random() };
    });
  }

  function beeNearby(index) {
    const col = index % GARDEN.cols;
    const row = Math.floor(index / GARDEN.cols);
    for (const bee of state.bees) {
      const bcol = bee.plot % GARDEN.cols;
      const brow = Math.floor(bee.plot / GARDEN.cols);
      if (bee.plot !== index && Math.abs(bcol - col) <= 1 && Math.abs(brow - row) <= 1) return true;
    }
    return false;
  }

  function pestGap() {
    const span = PEST.intervalMin + random() * (PEST.intervalMax - PEST.intervalMin);
    return state.scarecrow ? span * SHOP.scarecrow.pestSlow : span;
  }

  function reset() {
    state.season = 0;
    state.day = 1;
    state.dayTime = 0;
    state.weather = pickWeather();
    state.coins = START.coins;
    state.coinsThisSeason = 0;
    state.totalEarned = 0;
    state.goalMet = false;
    state.goalBonusPaid = false;
    state.seeds = { ...START.seeds };
    state.basket = emptySack();
    state.basketGolden = emptySack();
    state.orders = [dealOrder(), dealOrder(), dealOrder()];
    state.selected = { kind: 'seed', crop: 'carrot' };
    state.hoverPlot = -1;
    state.mouse = { x: 0, y: 0, inside: false };
    state.scarecrow = false;
    state.stats = {
      planted: 0, watered: 0, harvested: 0, pestsShooed: 0,
      sold: 0, golden: 0, composted: 0, sprinklers: 0,
    };
    state.plots = [];
    for (let i = 0; i < GARDEN.cols * GARDEN.rows; i += 1) state.plots.push(freshBed());
    state.bees = [];
    beeKey = '';
    state.floats = [];
    state.particles = [];
    state.toasts = [];
    state.pestTimer = PEST.firstAfter;
    state.dayFlash = 0;
    state.seasonFlash = 0;
    state.lastSeason = null;
    noteToast(WELCOME);
  }

  // --- What the player does to a bed ---------------------------------------

  /** Plant the seed the player is holding. The bed keeps any snail on it. */
  function plantAt(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    const held = state.selected;
    if (held.kind !== 'seed') return 'pick a seed first';
    const crop = held.crop;
    if ((state.seeds[crop] || 0) <= 0) return `no ${CROPS[crop].name} seeds — buy some`;
    if (bed.crop) return 'already planted';
    state.seeds[crop] -= 1;
    bed.crop = crop;
    bed.progress = 0;
    bed.moisture = FRESH_BED_DAMP;
    bed.golden = random() < GROWTH.goldenChance;
    bed.pickings = 0;
    state.stats.planted += 1;
    const rect = plotRect(index);
    puff(rect.cx, rect.cy, '#8bc34a', 8, 'leaf');
    if (bed.golden) {
      state.stats.golden += 1;
      puff(rect.cx, rect.cy - 10, '#ffd54f', 10, 'spark');
      addFloat(rect.cx, rect.cy - 30, '✨ Golden sprout! Worth 3×', '#ffd54f');
    } else {
      addFloat(rect.cx, rect.cy - 30, `${CROPS[crop].icon} planted`, '#e8f5e9');
    }
    return 'ok';
  }

  /** Soak a bed. Empty beds can be watered too, ready for planting. */
  function waterAt(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    if (bed.moisture > SOAKED_ABOVE) return 'already soaked';
    bed.moisture = MOISTURE.max;
    state.stats.watered += 1;
    const rect = plotRect(index);
    puff(rect.cx, rect.cy, '#4fc3f7', 8, 'drop');
    return 'ok';
  }

  /** Hurry one growing crop along, for the price of a compost. */
  function compostAt(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    if (!bed.crop) return 'compost needs a growing crop';
    if (bed.progress >= 1) return 'already ripe — harvest it instead';
    if (state.coins < SHOP.compost.cost) return 'not enough coins for compost';
    state.coins -= SHOP.compost.cost;
    bed.progress = Math.min(1, bed.progress + SHOP.compost.boost);
    state.stats.composted += 1;
    const rect = plotRect(index);
    puff(rect.cx, rect.cy, '#a1887f', 10, 'leaf');
    addFloat(rect.cx, rect.cy - 30, 'Compost! +45% growth', '#d7ccc8');
    return 'ok';
  }

  /** Pick a ripe crop. Blueberry bushes grow back, up to three pickings. */
  function harvestAt(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    if (!bed.crop) return 'nothing to harvest';
    if (bed.progress < 1) return 'not ripe yet — wait for it to sparkle';
    const crop = bed.crop;
    const rect = plotRect(index);
    const wasGolden = bed.golden;
    if (wasGolden) {
      state.basketGolden[crop] += 1;
      addFloat(rect.cx, rect.cy - 34, `+1 golden ${CROPS[crop].icon} (3×)`, '#ffd54f');
    } else {
      state.basket[crop] += 1;
      addFloat(rect.cx, rect.cy - 34, `+1 ${CROPS[crop].icon}`, '#fff59d');
    }
    state.stats.harvested += 1;
    puff(rect.cx, rect.cy - 10, wasGolden ? '#ffd54f' : CROPS[crop].color, 12, 'spark');
    const perennial = CROPS[crop].perennial || 0;
    if (perennial > 0) {
      bed.pickings += 1;
      bed.golden = false;
      if (bed.pickings >= perennial) {
        bed.crop = null;
        bed.progress = 0;
        bed.pickings = 0;
      } else {
        bed.progress = REGROW_FROM;
      }
    } else {
      bed.crop = null;
      bed.progress = 0;
      bed.golden = false;
      bed.pickings = 0;
    }
    return 'ok';
  }

  /**
   * The shovel: shoo a snail first, then clear a crop, then lift a
   * sprinkler. A snail is always dealt with before the plant under it.
   */
  function clearAt(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    const rect = plotRect(index);
    if (bed.pest) {
      bed.pest = 0;
      bed.pestTime = 0;
      state.stats.pestsShooed += 1;
      puff(rect.cx, rect.cy, '#b0bec5', 8, 'leaf');
      addFloat(rect.cx, rect.cy - 30, 'Snail shooed!', '#eceff1');
      return 'ok';
    }
    if (bed.crop) {
      bed.crop = null;
      bed.progress = 0;
      bed.golden = false;
      bed.pickings = 0;
      puff(rect.cx, rect.cy, '#b0bec5', 8, 'leaf');
      return 'ok';
    }
    if (bed.sprinkler) {
      bed.sprinkler = false;
      bed.spray = 0;
      bed.pulse = 0;
      addFloat(rect.cx, rect.cy - 30, 'Sprinkler removed', '#bbdefb');
      return 'ok';
    }
    return 'nothing here';
  }

  /** Fit a sprinkler to a bed; it waters its neighbours on its own. */
  function installSprinkler(index) {
    const bed = bedAt(index);
    if (!bed) return 'no plot there';
    if (bed.sprinkler) return 'sprinkler already here';
    if (state.coins < SHOP.sprinkler.cost) return 'not enough coins for a sprinkler';
    state.coins -= SHOP.sprinkler.cost;
    bed.sprinkler = true;
    bed.pulse = random() * SPRINKLER.pulseSeconds;
    bed.spray = 0;
    state.stats.sprinklers = (state.stats.sprinklers || 0) + 1;
    const rect = plotRect(index);
    puff(rect.cx, rect.cy, '#4fc3f7', 10, 'drop');
    addFloat(rect.cx, rect.cy - 30, 'Sprinkler installed! 💦', '#bbdefb');
    return 'ok';
  }

  /** Use whatever the player is holding on one bed. */
  function useTool(index) {
    if (!bedAt(index)) return 'no plot there';
    const held = state.selected.kind;
    if (held === 'seed') return plantAt(index);
    if (held === 'water') return waterAt(index);
    if (held === 'harvest') return harvestAt(index);
    if (held === 'compost') return compostAt(index);
    if (held === 'shovel') return clearAt(index);
    if (held === 'sprinkler') return installSprinkler(index);
    return clearAt(index);
  }

  // --- The shop and the market ---------------------------------------------

  function buySeed(crop) {
    if (state.coins < CROPS[crop].seedCost) return 'not enough coins';
    state.coins -= CROPS[crop].seedCost;
    state.seeds[crop] = (state.seeds[crop] || 0) + 1;
    return 'ok';
  }

  function buyScarecrow() {
    if (state.scarecrow) return 'scarecrow already standing';
    if (state.coins < SHOP.scarecrow.cost) return 'not enough coins for a scarecrow';
    state.coins -= SHOP.scarecrow.cost;
    state.scarecrow = true;
    noteToast('Scarecrow up! Snails visit far less often.');
    return 'ok';
  }

  function basketCount() {
    let total = 0;
    for (const id of CROP_IDS) total += (state.basket[id] || 0) + (state.basketGolden[id] || 0);
    return total;
  }

  function basketValue() {
    let total = 0;
    for (const id of CROP_IDS) {
      total += plotValue({ crop: id, golden: false }) * (state.basket[id] || 0);
      total += plotValue({ crop: id, golden: true }) * (state.basketGolden[id] || 0);
    }
    return total;
  }

  function sellAll() {
    const count = basketCount();
    if (count === 0) return 'basket is empty';
    const value = basketValue();
    const crossed = bank(value);
    state.stats.sold += count;
    state.basket = emptySack();
    state.basketGolden = emptySack();
    return crossed ? 'ok-goal' : 'ok';
  }

  function deliverOrder(row) {
    if (row < 0 || row >= state.orders.length) return 'no order there';
    const order = state.orders[row];
    const have = (state.basket[order.crop] || 0) + (state.basketGolden[order.crop] || 0);
    if (have < order.qty) return `need ${order.qty} ${CROPS[order.crop].name} in your basket`;
    let left = order.qty;
    const fromPlain = Math.min(left, state.basket[order.crop] || 0);
    state.basket[order.crop] -= fromPlain;
    left -= fromPlain;
    if (left > 0) state.basketGolden[order.crop] -= left;
    const crossed = bank(order.reward);
    state.orders[row] = dealOrder();
    return crossed ? 'ok-goal' : 'ok';
  }

  // --- Days, seasons, and the year ------------------------------------------

  /**
   * End the day early, or because the clock ran out. A rainy morning soaks
   * every bed; the last day of a season rolls the year on and pays the
   * goal bonus; the last day of Winter ends the year.
   */
  function endDay() {
    let events = EVENT_DAY;
    state.dayTime = 0;
    const lastOfYear = state.season === SEASONS.length - 1 && state.day >= DAYS_PER_SEASON;
    if (lastOfYear) {
      state.lastSeason = { season: state.season, coins: state.coinsThisSeason, goalMet: state.goalMet };
      return events | EVENT_YEAR;
    }
    if (state.day >= DAYS_PER_SEASON) {
      state.lastSeason = { season: state.season, coins: state.coinsThisSeason, goalMet: state.goalMet };
      if (state.goalMet) state.coins += 30;
      state.season += 1;
      state.day = 1;
      state.coinsThisSeason = 0;
      state.goalMet = false;
      state.goalBonusPaid = false;
      state.seasonFlash = SEASON_FLASH_TIME;
      events |= EVENT_SEASON;
    } else {
      state.day += 1;
    }
    state.dayFlash = DAY_FLASH_TIME;
    state.weather = pickWeather();
    if (state.weather === 'rainy') {
      for (const bed of state.plots) bed.moisture = MOISTURE.max;
      events |= EVENT_RAIN;
    }
    return events;
  }

  // --- The simulation tick ---------------------------------------------------

  function step(dt) {
    let events = 0;
    state.dayTime += dt;
    if (state.dayTime >= DAY_SECONDS) events |= endDay();

    // Sprinklers water their neighbourhood first, so the damp soil can
    // grow on this very tick.
    for (let i = 0; i < state.plots.length; i += 1) {
      const bed = state.plots[i];
      if (!bed.sprinkler) continue;
      bed.pulse -= dt;
      if (bed.pulse > 0) continue;
      bed.pulse = SPRINKLER.pulseSeconds;
      bed.spray = 0.6;
      const col = i % GARDEN.cols;
      const row = Math.floor(i / GARDEN.cols);
      for (let dc = -SPRINKLER.range; dc <= SPRINKLER.range; dc += 1) {
        for (let dr = -SPRINKLER.range; dr <= SPRINKLER.range; dr += 1) {
          const nc = col + dc;
          const nr = row + dr;
          if (nc < 0 || nc >= GARDEN.cols || nr < 0 || nr >= GARDEN.rows) continue;
          const near = state.plots[nr * GARDEN.cols + nc];
          near.moisture = Math.min(MOISTURE.max, near.moisture + SPRINKLER.water);
        }
      }
      const rect = plotRect(i);
      puff(rect.cx, rect.cy - 12, '#4fc3f7', 6, 'drop');
    }

    // Every bed dries a little, then its crop grows on damp soil or wilts.
    for (const bed of state.plots) {
      bed.moisture = Math.max(0, bed.moisture - MOISTURE.drainPerSecond * dt);
    }
    for (let i = 0; i < state.plots.length; i += 1) {
      const bed = state.plots[i];
      if (!bed.crop) continue;
      if (isDamp(bed)) {
        const rate = (beeNearby(i) ? GROWTH.beeBoost : 1) / CROPS[bed.crop].growSeconds;
        bed.progress = Math.min(1, bed.progress + rate * dt);
      } else {
        bed.progress = Math.max(0, bed.progress - WILT_EACH_SECOND * dt);
      }
    }
    refreshBees();

    // A snail wanders in when the timer runs out, if a damp bed has a crop.
    state.pestTimer -= dt;
    if (state.pestTimer <= 0) {
      const damp = [];
      for (let i = 0; i < state.plots.length; i += 1) {
        const bed = state.plots[i];
        if (bed.crop && isDamp(bed) && !bed.pest) damp.push(i);
      }
      if (damp.length > 0) {
        const pick = damp[Math.floor(random() * damp.length)];
        const bed = state.plots[pick];
        bed.pest = 1;
        bed.pestTime = 0;
        events |= EVENT_PEST;
        noteToast(`A snail is nibbling a ${bed.crop} — click it to shoo it away!`);
      }
      state.pestTimer = pestGap();
    }
    // Nibbling snails eat a stage, then leave.
    for (const bed of state.plots) {
      if (!bed.pest) continue;
      bed.pestTime += dt;
      if (bed.pestTime < PEST.nibbleSeconds) continue;
      bed.progress = Math.max(0, bed.progress - NIBBLE_LOSS);
      bed.pest = 0;
      bed.pestTime = 0;
      events |= EVENT_PEST_EATS;
      noteToast('A snail nibbled a crop back a stage!');
    }

    // Floating labels drift up and fade; bits fall and fade.
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      const label = state.floats[i];
      label.life -= dt;
      label.y -= 26 * dt;
      if (label.life <= 0) state.floats.splice(i, 1);
    }
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const bit = state.particles[i];
      bit.life -= dt;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.vy += 150 * dt;
      if (bit.life <= 0) state.particles.splice(i, 1);
    }
    for (const bed of state.plots) {
      if (bed.spray > 0) bed.spray = Math.max(0, bed.spray - dt);
    }
    state.dayFlash = Math.max(0, state.dayFlash - dt);
    state.seasonFlash = Math.max(0, state.seasonFlash - dt);
    return events;
  }

  function toast(text) {
    noteToast(text);
  }

  function floatText(x, y, text, color) {
    addFloat(x, y, text, color);
  }

  function burst(x, y, color, count, kind) {
    puff(x, y, color, count, kind);
  }

  reset();
  return {
    state, reset, step, plantAt, waterAt, compostAt, harvestAt, clearAt, useTool,
    installSprinkler, buySeed, buyScarecrow, sellAll, deliverOrder, endDay, seasonGoal,
    basketCount, basketValue, toast, floatText, burst,
  };
}
