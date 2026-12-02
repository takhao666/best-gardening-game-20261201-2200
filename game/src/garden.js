// The game's rules and state, with no drawing and no browser in it: the garden beds,
// crops and their growth, water and pests, the seasons and their goals, the market
// orders, coins, seeds and the harvest basket. step() advances one fixed step and
// returns what happened as bit flags, so the caller can react without the garden
// knowing about screens or sound. Nothing here allocates after createGarden returns
// except the short particle and floating-text lists, which are capped.

import {
  CROPS, CROP_IDS, DAYS_PER_SEASON, DAY_SECONDS, GARDEN, GROWTH, MOISTURE,
  ORDERS, PEST, SEASONS, SHOP, START, STAGES, WEATHER,
} from './settings.js';

export const EVENT_DAY = 1;
export const EVENT_SEASON = 2;
export const EVENT_YEAR = 4;
export const EVENT_PEST = 8;
export const EVENT_PEST_EATS = 16;
export const EVENT_RAIN = 32;
export const EVENT_GOAL = 64;

export function plotRect(index) {
  const col = index % GARDEN.cols;
  const row = Math.floor(index / GARDEN.cols);
  const x = GARDEN.x + col * (GARDEN.plotW + GARDEN.gapX);
  const y = GARDEN.y + row * (GARDEN.plotH + GARDEN.gapY);
  return { x, y, w: GARDEN.plotW, h: GARDEN.plotH, cx: x + GARDEN.plotW / 2, cy: y + GARDEN.plotH / 2 };
}

export function stageOf(plot) {
  if (!plot.crop) return -1;
  // Stages span even quarters of growth; only a fully grown crop (progress 1)
  // is ripe, so the last stretch of growth stays visible instead of reading
  // as "ready" from 80% on.
  if (plot.progress >= 1) return STAGES - 1;
  return Math.min(STAGES - 2, Math.floor(plot.progress * (STAGES - 1)));
}

/** Is the plot's soil damp enough for its crop to grow? */
export function isDamp(plot) {
  return plot.moisture > MOISTURE.dampAbove;
}

/** What one crop of this plot sells for (golden crops pay triple). */
export function plotValue(plot) {
  if (!plot.crop) return 0;
  return CROPS[plot.crop].sell * (plot.golden ? GROWTH.goldenPay : 1);
}

export function createGarden(random) {
  const plots = [];
  for (let i = 0; i < GARDEN.cols * GARDEN.rows; i += 1) {
    plots.push({ crop: null, progress: 0, moisture: 0, pest: 0, pestTime: 0, golden: false, pickings: 0 });
  }
  const state = {
    plots,
    season: 0,
    day: 1,
    dayTime: 0,
    weather: 'sunny',
    coins: START.coins,
    coinsThisSeason: 0,
    totalEarned: 0,
    goalMet: false,
    goalBonusPaid: false,
    seeds: { ...START.seeds },
    basket: { carrot: 0, tomato: 0, sunflower: 0, strawberry: 0, blueberry: 0, pumpkin: 0 },
    basketGolden: { carrot: 0, tomato: 0, sunflower: 0, strawberry: 0, blueberry: 0, pumpkin: 0 },
    orders: [],
    selected: { kind: 'seed', crop: 'carrot' },
    hoverPlot: -1,
    mouse: { x: 0, y: 0, inside: false },
    scarecrow: false,
    stats: { planted: 0, watered: 0, harvested: 0, pestsShooed: 0, sold: 0, golden: 0, composted: 0 },
    floats: [],
    particles: [],
    toasts: [],
    pestTimer: PEST.firstAfter,
    bees: [],
    dayFlash: 0,
    seasonFlash: 0,
    lastSeason: { season: 0, coins: 0, goalMet: false },
  };

  function rollWeather() {
    const roll = random();
    if (roll < WEATHER.sunny.chance) return 'sunny';
    if (roll < WEATHER.sunny.chance + WEATHER.rainy.chance) return 'rainy';
    return 'cloudy';
  }

  function newOrder() {
    const crop = CROP_IDS[Math.floor(random() * CROP_IDS.length)];
    const qty = ORDERS.qtyMin + Math.floor(random() * (ORDERS.qtyMax - ORDERS.qtyMin + 1));
    return { crop, qty, reward: Math.round(qty * CROPS[crop].sell * ORDERS.bonus) };
  }

  function toast(text) {
    state.toasts.unshift(text);
    if (state.toasts.length > 4) state.toasts.pop();
  }

  function floatText(x, y, text, color) {
    if (state.floats.length > 24) state.floats.shift();
    state.floats.push({ x, y, text, color: color || '#ffffff', life: 1.4 });
  }

  function burst(x, y, color, count, kind) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 160) return;
      const angle = random() * Math.PI * 2;
      const speed = 30 + random() * 70;
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0.5 + random() * 0.5,
        size: 2 + random() * 3,
        color,
        kind: kind || 'spark',
      });
    }
  }

  function reset() {
    for (const plot of plots) {
      plot.crop = null;
      plot.progress = 0;
      plot.moisture = 0;
      plot.pest = 0;
      plot.pestTime = 0;
      plot.golden = false;
      plot.pickings = 0;
    }
    state.season = 0;
    state.day = 1;
    state.dayTime = 0;
    state.weather = rollWeather();
    state.coins = START.coins;
    state.coinsThisSeason = 0;
    state.totalEarned = 0;
    state.goalMet = false;
    state.goalBonusPaid = false;
    state.seeds = { ...START.seeds };
    for (const id of CROP_IDS) {
      state.basket[id] = 0;
      state.basketGolden[id] = 0;
    }
    state.orders = [newOrder(), newOrder(), newOrder()];
    state.selected = { kind: 'seed', crop: 'carrot' };
    state.hoverPlot = -1;
    state.scarecrow = false;
    state.stats = { planted: 0, watered: 0, harvested: 0, pestsShooed: 0, sold: 0, golden: 0, composted: 0 };
    state.floats.length = 0;
    state.particles.length = 0;
    state.toasts.length = 0;
    state.pestTimer = PEST.firstAfter;
    state.bees.length = 0;
    state.dayFlash = 0;
    state.seasonFlash = 0;
    toast('Welcome to Bloom & Bounty! Plant a seed, water it, harvest it.');
  }

  function seasonGoal() {
    return SEASONS[state.season].goal;
  }

  function beePlots() {
    // A blooming sunflower (stage 3+) draws a bee that hurries its neighbours along.
    const bees = [];
    for (let i = 0; i < plots.length; i += 1) {
      const plot = plots[i];
      if (plot.crop === 'sunflower' && stageOf(plot) >= 3) {
        const rect = plotRect(i);
        bees.push({ x: rect.cx, y: rect.cy - 46, plot: i, phase: random() });
      }
    }
    return bees;
  }

  function hasBeeNeighbour(index) {
    const col = index % GARDEN.cols;
    const row = Math.floor(index / GARDEN.cols);
    for (const bee of state.bees) {
      const bcol = bee.plot % GARDEN.cols;
      const brow = Math.floor(bee.plot / GARDEN.cols);
      if (Math.abs(bcol - col) <= 1 && Math.abs(brow - row) <= 1 && bee.plot !== index) return true;
    }
    return false;
  }

  function addCoins(amount) {
    state.coins += amount;
    state.totalEarned += amount;
    state.coinsThisSeason += amount;
    if (!state.goalMet && state.coinsThisSeason >= seasonGoal()) {
      state.goalMet = true;
      toast(`Season goal met! ${SEASONS[state.season].icon} ${SEASONS[state.season].name} goal reached.`);
      return EVENT_GOAL;
    }
    return 0;
  }

  function pestDelay() {
    const base = PEST.intervalMin + random() * (PEST.intervalMax - PEST.intervalMin);
    return state.scarecrow ? base * SHOP.scarecrow.pestSlow : base;
  }

  /** Plant the selected seed on a plot. Returns 'ok' or a short reason. */
  function plantAt(index) {
    const plot = plots[index];
    if (plot.crop) return 'already planted';
    const crop = state.selected.crop;
    if (state.selected.kind !== 'seed') return 'pick a seed first';
    if ((state.seeds[crop] || 0) <= 0) return `no ${CROPS[crop].name} seeds — buy some`;
    state.seeds[crop] -= 1;
    plot.crop = crop;
    plot.progress = 0;
    plot.moisture = Math.max(plot.moisture, 35);
    plot.golden = random() < GROWTH.goldenChance;
    plot.pickings = 0;
    state.stats.planted += 1;
    const rect = plotRect(index);
    burst(rect.cx, rect.cy, '#8bc34a', 8, 'leaf');
    if (plot.golden) {
      state.stats.golden += 1;
      burst(rect.cx, rect.cy - 10, '#ffd54f', 10, 'spark');
      floatText(rect.cx, rect.cy - 30, '✨ Golden sprout! Worth 3×', '#ffd54f');
    } else {
      floatText(rect.cx, rect.cy - 30, `${CROPS[crop].icon} planted`, '#e8f5e9');
    }
    return 'ok';
  }

  function waterAt(index) {
    const plot = plots[index];
    if (plot.moisture > 92) return 'already soaked';
    plot.moisture = MOISTURE.max;
    state.stats.watered += 1;
    const rect = plotRect(index);
    for (let i = 0; i < 10; i += 1) {
      state.particles.push({
        x: rect.cx - 30 + random() * 60, y: rect.cy - 44,
        vx: (random() - 0.5) * 20, vy: 90 + random() * 60,
        life: 0.5, size: 2 + random() * 2, color: '#4fc3f7', kind: 'drop',
      });
    }
    return 'ok';
  }

  function compostAt(index) {
    const plot = plots[index];
    if (!plot.crop) return 'compost needs a growing crop';
    if (stageOf(plot) >= STAGES - 1) return 'already ripe — harvest it instead';
    if (state.coins < SHOP.compost.cost) return 'not enough coins for compost';
    state.coins -= SHOP.compost.cost;
    plot.progress = Math.min(1, plot.progress + SHOP.compost.boost);
    plot.moisture = MOISTURE.max;
    state.stats.composted += 1;
    const rect = plotRect(index);
    burst(rect.cx, rect.cy, '#a1887f', 10, 'leaf');
    floatText(rect.cx, rect.cy - 30, 'Compost! +45% growth', '#d7ccc8');
    return 'ok';
  }

  function harvestAt(index) {
    const plot = plots[index];
    if (!plot.crop) return 'nothing to harvest';
    if (stageOf(plot) < STAGES - 1) return 'not ripe yet — wait for it to sparkle';
    const crop = plot.crop;
    if (plot.golden) {
      state.basketGolden[crop] += 1;
      floatText(plotRect(index).cx, plotRect(index).cy - 34, `+1 golden ${CROPS[crop].icon} (3×)`, '#ffd54f');
    } else {
      state.basket[crop] += 1;
      floatText(plotRect(index).cx, plotRect(index).cy - 34, `+1 ${CROPS[crop].icon}`, '#fff59d');
    }
    state.stats.harvested += 1;
    const rect = plotRect(index);
    burst(rect.cx, rect.cy - 10, plot.golden ? '#ffd54f' : CROPS[crop].color, 12, 'spark');
    if (CROPS[crop].perennial > 0 && plot.pickings + 1 < CROPS[crop].perennial) {
      // A perennial bush grows back: it drops to the young stage and ripens again.
      plot.pickings += 1;
      plot.progress = 0.45;
      plot.golden = false;
      toast(`${CROPS[crop].name} bush grows back — ${CROPS[crop].perennial - plot.pickings} pickings left!`);
    } else {
      plot.crop = null;
      plot.progress = 0;
      plot.golden = false;
      plot.pickings = 0;
    }
    return 'ok';
  }

  function clearAt(index) {
    const plot = plots[index];
    if (plot.pest > 0) {
      plot.pest = 0;
      plot.pestTime = 0;
      state.stats.pestsShooed += 1;
      const rect = plotRect(index);
      burst(rect.cx, rect.cy, '#b0bec5', 8, 'leaf');
      floatText(rect.cx, rect.cy - 30, 'Snail shooed!', '#eceff1');
      return 'ok';
    }
    if (!plot.crop) return 'nothing here';
    plot.crop = null;
    plot.progress = 0;
    plot.golden = false;
    plot.pickings = 0;
    return 'ok';
  }

  function useTool(index) {
    if (index < 0 || index >= plots.length) return 'no plot there';
    if (state.selected.kind === 'seed') return plantAt(index);
    if (state.selected.kind === 'water') return waterAt(index);
    if (state.selected.kind === 'harvest') return harvestAt(index);
    if (state.selected.kind === 'compost') return compostAt(index);
    return clearAt(index);
  }

  function buySeed(crop) {
    const cost = CROPS[crop].seedCost;
    if (state.coins < cost) return 'not enough coins';
    state.coins -= cost;
    state.seeds[crop] = (state.seeds[crop] || 0) + 1;
    state.selected = { kind: 'seed', crop };
    return 'ok';
  }

  function buyScarecrow() {
    if (state.scarecrow) return 'scarecrow already standing';
    if (state.coins < SHOP.scarecrow.cost) return 'not enough coins for a scarecrow';
    state.coins -= SHOP.scarecrow.cost;
    state.scarecrow = true;
    toast('Scarecrow up! Snails visit far less often.');
    return 'ok';
  }

  function basketCount() {
    let total = 0;
    for (const id of CROP_IDS) total += state.basket[id] + state.basketGolden[id];
    return total;
  }

  function basketValue() {
    let total = 0;
    for (const id of CROP_IDS) {
      total += state.basket[id] * CROPS[id].sell;
      total += state.basketGolden[id] * CROPS[id].sell * GROWTH.goldenPay;
    }
    return total;
  }

  function sellAll() {
    const value = basketValue();
    if (value <= 0) return 'basket is empty';
    const count = basketCount();
    for (const id of CROP_IDS) {
      state.basket[id] = 0;
      state.basketGolden[id] = 0;
    }
    state.stats.sold += count;
    const event = addCoins(value);
    floatText(1140, 660, `+${value} 🪙`, '#ffd54f');
    toast(`Sold ${count} crops for ${value} coins.`);
    return event === EVENT_GOAL ? 'ok-goal' : 'ok';
  }

  function deliverOrder(slot) {
    const order = state.orders[slot];
    if (!order) return 'no order there';
    const have = (state.basket[order.crop] || 0) + (state.basketGolden[order.crop] || 0);
    if (have < order.qty) {
      return `need ${order.qty} ${CROPS[order.crop].name} in your basket`;
    }
    let remaining = order.qty;
    const fromGolden = Math.min(state.basketGolden[order.crop], remaining);
    state.basketGolden[order.crop] -= fromGolden;
    remaining -= fromGolden;
    state.basket[order.crop] -= remaining;
    state.stats.sold += order.qty;
    const event = addCoins(order.reward);
    state.orders[slot] = newOrder();
    toast(`Order delivered: ${order.qty} ${CROPS[order.crop].name} for ${order.reward} coins!`);
    return event === EVENT_GOAL ? 'ok-goal' : 'ok';
  }

  function endDay() {
    state.dayTime = DAY_SECONDS;
    return advanceDay();
  }

  function advanceDay() {
    let events = EVENT_DAY;
    state.dayTime = 0;
    // A rainy night keeps the soil soaked.
    if (state.weather === 'rainy') {
      for (const plot of plots) plot.moisture = MOISTURE.max;
    }
    if (state.day < DAYS_PER_SEASON) {
      state.day += 1;
    } else {
      // Season's end: pay the goal bonus, then roll into the next season.
      state.lastSeason = { season: state.season, coins: state.coinsThisSeason, goalMet: state.goalMet };
      if (state.goalMet && !state.goalBonusPaid) {
        state.goalBonusPaid = true;
        state.coins += 30;
        state.totalEarned += 30;
        toast(`${SEASONS[state.season].name} goal bonus: +30 coins!`);
      }
      if (state.season < SEASONS.length - 1) {
        state.season += 1;
        state.day = 1;
        state.coinsThisSeason = 0;
        state.goalMet = false;
        state.goalBonusPaid = false;
        events |= EVENT_SEASON;
        toast(`${SEASONS[state.season].icon} ${SEASONS[state.season].name} has arrived!`);
      } else {
        events |= EVENT_YEAR;
        return events;
      }
    }
    state.weather = rollWeather();
    if (state.weather === 'rainy') {
      events |= EVENT_RAIN;
      for (const plot of plots) plot.moisture = MOISTURE.max;
      toast('Rain today — the garden waters itself!');
    }
    // One fresh market order each morning (the oldest undelivered one is replaced).
    const slot = Math.floor(random() * ORDERS.slots);
    state.orders[slot] = newOrder();
    state.pestTimer = pestDelay();
    return events;
  }

  function spawnPest() {
    const candidates = [];
    for (let i = 0; i < plots.length; i += 1) {
      const plot = plots[i];
      if (plot.crop && stageOf(plot) >= 2 && plot.pest === 0) candidates.push(i);
    }
    if (candidates.length === 0) return 0;
    const index = candidates[Math.floor(random() * candidates.length)];
    plots[index].pest = 1;
    plots[index].pestTime = 0;
    const rect = plotRect(index);
    floatText(rect.cx, rect.cy - 40, '🐌 A snail!', '#ffccbc');
    toast('A snail is nibbling a crop — click it to shoo it away!');
    return EVENT_PEST;
  }

  /**
   * One fixed step. `dt` is seconds. Returns bit flags (EVENT_*): the day rolled
   * over, a season changed, the year ended, a snail arrived or ate, it rained.
   */
  function step(dt) {
    let events = 0;
    state.dayTime += dt;
    state.dayFlash = Math.max(0, state.dayFlash - dt);
    state.seasonFlash = Math.max(0, state.seasonFlash - dt);

    // Growth: a crop ripens only while its soil is damp; bees hurry neighbours along.
    for (let i = 0; i < plots.length; i += 1) {
      const plot = plots[i];
      if (state.weather !== 'rainy') {
        plot.moisture = Math.max(0, plot.moisture - MOISTURE.drainPerSecond * dt);
      }
      if (plot.crop) {
        if (isDamp(plot)) {
          const boost = hasBeeNeighbour(i) ? GROWTH.beeBoost : 1;
          plot.progress = Math.min(1, plot.progress + (dt / CROPS[plot.crop].growSeconds) * boost);
          if (plot.progress >= 1 && random() < dt * 0.5) {
            const rect = plotRect(i);
            state.particles.push({
              x: rect.cx + (random() - 0.5) * 60, y: rect.cy - 20 - random() * 20,
              vx: 0, vy: -18, life: 0.8, size: 2 + random() * 2, color: '#fff176', kind: 'spark',
            });
          }
        }
        // A thirsty crop wilts back a little.
        if (!isDamp(plot) && plot.progress > 0 && plot.progress < 1) {
          plot.progress = Math.max(0, plot.progress - dt * 0.004);
        }
      }
      // Snails nibble: left alone, one eats a whole growth stage, then wanders off.
      if (plot.pest > 0) {
        plot.pestTime += dt;
        if (plot.pestTime >= PEST.nibbleSeconds) {
          plot.pest = 0;
          plot.pestTime = 0;
          if (plot.crop) {
            // A snail eats one whole growth quarter, then wanders off.
            plot.progress = Math.max(0, plot.progress - 1 / (STAGES - 1));
            if (plot.progress <= 0) {
              plot.crop = null;
              plot.golden = false;
              plot.pickings = 0;
              toast('A snail ate a whole crop!');
            } else {
              toast('A snail nibbled a crop back a stage!');
            }
            events |= EVENT_PEST_EATS;
          }
        }
      }
    }

    // Snails wander in on a timer.
    state.pestTimer -= dt;
    if (state.pestTimer <= 0) {
      events |= spawnPest();
      state.pestTimer = pestDelay();
    }

    // Bees follow the blooming sunflowers.
    state.bees = beePlots();

    // Particles and floating text age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'drop') p.vy += 260 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      const f = state.floats[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) state.floats.splice(i, 1);
    }

    if (state.dayTime >= DAY_SECONDS) {
      events |= advanceDay();
      state.dayFlash = 1.2;
      if (events & EVENT_SEASON) state.seasonFlash = 1.6;
    }
    return events;
  }

  reset();
  return {
    state, reset, step, plantAt, waterAt, compostAt, harvestAt, clearAt, useTool,
    buySeed, buyScarecrow, sellAll, deliverOrder, endDay, seasonGoal,
    basketCount, basketValue, toast, floatText, burst,
  };
}
