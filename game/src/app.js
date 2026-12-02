// Boot and the one loop: input is read every frame, the garden advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the painter draws
// what is there. The game moves between five screens: title, play, paused, season
// summary and year over.
//
// ?seed=N fixes the weather, pests and orders. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import {
  BEST_KEY, CROP_IDS, LAYOUT, ORDERS_PANEL, SEASONS,
  SHOP_PANEL, SIDEBAR, STEP,
} from './settings.js';
import { createRandom } from './rng.js';
import { createSounds } from './sounds.js';
import {
  EVENT_DAY, EVENT_GOAL, EVENT_PEST, EVENT_PEST_EATS, EVENT_RAIN, EVENT_SEASON,
  EVENT_YEAR, createGarden, plotRect,
} from './garden.js';
import { KEY_SEED, createControls } from './controls.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_SUMMARY, SCREEN_TITLE, createPainter } from './paint.js';
import { gardenBackdrop, stageShot } from './scenes.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const garden = createGarden(createRandom(seed));
const painter = createPainter(canvas);
const sounds = createSounds();
// The title screen shows a lush garden behind its panel; starting a game resets it.
gardenBackdrop(garden);
window.addEventListener('resize', painter.resize);
painter.resize();
// A small handle for automated play-tests; harmless in normal play.
window.__garden = garden;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function scoreOf(state) {
  return state.totalEarned + state.stats.harvested * 2;
}

function runShot(name) {
  const staged = stageShot(name, garden);
  const ui = {
    hoverPlot: garden.state.hoverPlot,
    mouse: garden.state.mouse,
    audioMuted: false,
    summarySeason: staged.summary ? staged.summary.season : undefined,
    summaryCoins: staged.summary ? staged.summary.coins : undefined,
    summaryGoalMet: staged.summary ? staged.summary.goalMet : undefined,
  };
  let painted = 0;
  function paint() {
    painter.draw(garden.state, staged.screen, staged.best, ui, 2.5);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const controls = createControls(canvas, {
    onMove: (mouse) => {
      garden.state.mouse = mouse;
      garden.state.hoverPlot = plotAt(mouse.x, mouse.y);
    },
    onDown: () => {
      sounds.unlock();
    },
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let time = 0;
  let summary = { season: 0, coins: 0, goalMet: false };

  function plotAt(x, y) {
    for (let index = 0; index < garden.state.plots.length; index += 1) {
      const rect = plotRect(index);
      if (x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h) return index;
    }
    return -1;
  }

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    garden.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Plant a seed, water it, harvest it.');
  }

  function endYear() {
    screen = SCREEN_OVER;
    const score = scoreOf(garden.state);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    announce(`A year in the garden! Final score ${score}. Best ${best}.`);
  }

  function pickSeed(crop) {
    if ((garden.state.seeds[crop] || 0) > 0) {
      garden.state.selected = { kind: 'seed', crop };
      sounds.pop();
    } else {
      const result = garden.buySeed(crop);
      if (result === 'ok') {
        sounds.coin();
        garden.toast(`Bought 1 ${crop} seed.`);
      } else {
        sounds.error();
        garden.toast(result);
      }
    }
  }

  function handleClick(point) {
    // Title / summary / over screens: any click starts or continues.
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen === SCREEN_SUMMARY) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;

    // Mute toggle lives in the top bar's right corner.
    if (point.y < LAYOUT.muteZone.h && point.x > LAYOUT.muteZone.x) {
      const muted = sounds.toggleMute();
      garden.toast(muted ? 'Sound off.' : 'Sound on.');
      return;
    }
    // Sidebar: seed packets buy/select, tool rows select.
    if (point.x >= SIDEBAR.x && point.x < SIDEBAR.x + SIDEBAR.w && point.y >= SIDEBAR.y && point.y < SIDEBAR.y + LAYOUT.seedsPanelH) {
      const row = Math.floor((point.y - SIDEBAR.y - LAYOUT.seedsListY) / LAYOUT.seedsRowH);
      if (row >= 0 && row < CROP_IDS.length) {
        const crop = CROP_IDS[row];
        if (garden.state.selected.kind === 'seed' && garden.state.selected.crop === crop && (garden.state.seeds[crop] || 0) > 0) {
          return; // Already holding this seed.
        }
        pickSeed(crop);
      }
      return;
    }
    if (point.x >= SIDEBAR.x && point.x < SIDEBAR.x + SIDEBAR.w && point.y >= LAYOUT.toolsPanelY && point.y < LAYOUT.toolsPanelY + LAYOUT.toolsPanelH) {
      const row = Math.floor((point.y - LAYOUT.toolsPanelY - LAYOUT.toolsListY) / LAYOUT.toolsRowH);
      const kinds = ['water', 'harvest', 'shovel'];
      if (row >= 0 && row < kinds.length) {
        garden.state.selected = { kind: kinds[row] };
        sounds.pop();
      }
      return;
    }
    // Orders panel: click a ready order to deliver it.
    if (point.x >= ORDERS_PANEL.x && point.x < ORDERS_PANEL.x + ORDERS_PANEL.w && point.y >= ORDERS_PANEL.y + LAYOUT.ordersListY && point.y < ORDERS_PANEL.y + LAYOUT.ordersListY + garden.state.orders.length * LAYOUT.orderRowH) {
      const row = Math.floor((point.y - ORDERS_PANEL.y - LAYOUT.ordersListY) / LAYOUT.orderRowH);
      if (row >= 0 && row < garden.state.orders.length) {
        const result = garden.deliverOrder(row);
        if (result === 'ok' || result === 'ok-goal') sounds.coin();
        else {
          sounds.error();
          garden.toast(result);
        }
      }
      return;
    }
    // Garden shop: compost arms the compost tool, the sprinkler arms the sprinkler tool, scarecrow buys once.
    if (point.x >= SHOP_PANEL.x && point.x < SHOP_PANEL.x + SHOP_PANEL.w && point.y >= SHOP_PANEL.y + LAYOUT.shopListY && point.y < SHOP_PANEL.y + LAYOUT.shopListY + 3 * LAYOUT.shopRowH) {
      const row = Math.floor((point.y - SHOP_PANEL.y - LAYOUT.shopListY) / LAYOUT.shopRowH);
      if (row === 0) {
        garden.state.selected = { kind: 'compost' };
        sounds.pop();
      } else if (row === 1) {
        const result = garden.buyScarecrow();
        if (result === 'ok') sounds.coin();
        else {
          sounds.error();
          garden.toast(result);
        }
      } else if (row === 2) {
        garden.state.selected = { kind: 'sprinkler' };
        sounds.pop();
      }
      return;
    }
    // Bottom bar: sell-all and end-day buttons.
    if (point.y >= LAYOUT.sellBtn.y && point.y < LAYOUT.sellBtn.y + LAYOUT.sellBtn.h) {
      if (point.x >= LAYOUT.sellBtn.x && point.x < LAYOUT.sellBtn.x + LAYOUT.sellBtn.w) {
        const result = garden.sellAll();
        if (result === 'ok' || result === 'ok-goal') sounds.coin();
        else {
          sounds.error();
          garden.toast(result);
        }
        return;
      }
      if (point.x >= LAYOUT.endDayBtn.x && point.x < LAYOUT.endDayBtn.x + LAYOUT.endDayBtn.w) {
        const events = garden.endDay();
        sounds.day();
        handleEvents(events);
        return;
      }
    }
    // The garden itself: use the held tool on the plot under the cursor.
    const index = plotAt(point.x, point.y);
    if (index >= 0) {
      const before = garden.state.plots[index].pest;
      const wasGolden = garden.state.plots[index].golden;
      const result = garden.useTool(index);
      if (result === 'ok') {
        const sel = garden.state.selected;
        if (sel.kind === 'seed') {
          if (garden.state.plots[index].golden || wasGolden) sounds.golden();
          else sounds.plant();
        } else if (sel.kind === 'water') sounds.water();
        else if (sel.kind === 'harvest') sounds.harvest();
        else if (sel.kind === 'compost') sounds.pop();
        else if (before > 0) sounds.pest();
        else sounds.pop();
      } else {
        sounds.error();
        garden.toast(result);
      }
    }
  }

  function handleKeys(codes) {
    for (const code of codes) {
      if (code === 'Space' || code === 'Enter') {
        if (screen === SCREEN_TITLE || screen === SCREEN_OVER) startGame();
        else if (screen === SCREEN_SUMMARY) screen = SCREEN_PLAY;
        else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
        continue;
      }
      if (code === 'KeyP' || code === 'Escape') {
        if (screen === SCREEN_PLAY) {
          screen = SCREEN_PAUSED;
          announce('Paused.');
        } else if (screen === SCREEN_PAUSED) {
          screen = SCREEN_PLAY;
          announce('Playing.');
        }
        continue;
      }
      if (screen !== SCREEN_PLAY) continue;
      if (code === 'KeyM') {
        sounds.toggleMute();
        continue;
      }
      if (code === 'KeyN') {
        const events = garden.endDay();
        sounds.day();
        handleEvents(events);
        continue;
      }
      const seedIndex = KEY_SEED.indexOf(code);
      if (seedIndex >= 0) {
        pickSeed(CROP_IDS[seedIndex]);
        continue;
      }
      if (code === 'KeyQ') garden.state.selected = { kind: 'water' };
      else if (code === 'KeyE') garden.state.selected = { kind: 'harvest' };
      else if (code === 'KeyX') garden.state.selected = { kind: 'shovel' };
      else if (code === 'KeyC') garden.state.selected = { kind: 'compost' };
      else if (code === 'KeyB') garden.state.selected = { kind: 'sprinkler' };
      else if (code === 'KeyV') {
        const result = garden.buyScarecrow();
        if (result === 'ok') sounds.coin();
        else {
          sounds.error();
          garden.toast(result);
        }
        continue;
      }
      if (['KeyQ', 'KeyE', 'KeyX', 'KeyC', 'KeyB'].includes(code)) sounds.pop();
    }
  }

  function handleEvents(events) {
    if (events & EVENT_DAY) sounds.day();
    if (events & EVENT_PEST) sounds.pest();
    if (events & EVENT_PEST_EATS) sounds.error();
    if (events & EVENT_RAIN) sounds.water();
    if (events & EVENT_GOAL) sounds.coin();
    if (events & EVENT_SEASON) {
      // The summary shows the season that just ended; the garden already rolled over.
      const ended = garden.state.lastSeason;
      summary = { season: ended.season, coins: ended.coins, goalMet: ended.goalMet };
      screen = SCREEN_SUMMARY;
      announce(`${SEASONS[summary.season].name} complete.`);
    }
    if (events & EVENT_YEAR) endYear();
  }

  function step() {
    if (screen !== SCREEN_PLAY) return;
    const events = garden.step(STEP);
    if (events) handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    time = now / 1000;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const click = controls.takeClick();
    if (click) handleClick(click);
    handleKeys(controls.takeKeys());
    if (screen === SCREEN_TITLE) {
      // A gentle backdrop: the garden grows behind the title.
      garden.step(STEP);
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const ui = {
      hoverPlot: garden.state.hoverPlot,
      mouse: garden.state.mouse,
      audioMuted: sounds.muted,
      summarySeason: summary.season,
      summaryCoins: summary.coins,
      summaryGoalMet: summary.goalMet,
    };
    painter.draw(garden.state, screen, best, ui, time);
  }

  announce('Bloom and Bounty. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
