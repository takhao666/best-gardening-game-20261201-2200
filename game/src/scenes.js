// The screenshot scenes behind ?shot=start|play|end. Each one sets the garden to a
// real, playable state — a fresh garden, a busy mid-game garden, and a season's
// end — so every frame is what the game itself looks like, and the same seed
// always gives the same frame.

import { CROP_IDS } from './settings.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_SUMMARY, SCREEN_TITLE } from './paint.js';

function setBed(garden, index, crop, progress, moisture, golden) {
  const plot = garden.state.plots[index];
  plot.crop = crop;
  plot.progress = progress;
  plot.moisture = moisture;
  plot.pest = 0;
  plot.pestTime = 0;
  plot.golden = !!golden;
  plot.pickings = 0;
}

/** A lush garden at several stages of growth, for the title backdrop. */
export function gardenBackdrop(garden) {
  const plan = [
    [0, 'carrot', 0.9, false], [1, 'tomato', 0.55, false], [2, 'sunflower', 1, false],
    [3, 'pumpkin', 0.7, false], [4, 'strawberry', 0.35, false], [5, 'carrot', 0.15, false],
    [6, 'tomato', 1, false], [7, 'blueberry', 0.8, false], [8, 'pumpkin', 0.25, false],
    [9, 'sunflower', 0.6, false], [10, 'strawberry', 1, true], [11, 'tomato', 0.2, false],
    [12, 'pumpkin', 1, false], [13, 'sunflower', 0.85, false], [14, 'carrot', 0.7, false],
    [15, 'blueberry', 0.5, false], [16, 'tomato', 0.8, false], [17, 'carrot', 0.3, false],
    [18, 'sunflower', 0.45, false], [19, 'pumpkin', 0.55, false],
    [20, 'strawberry', 0.75, false], [21, 'blueberry', 1, false], [22, 'carrot', 1, false],
    [23, 'sunflower', 0.95, false],
  ];
  for (const [index, crop, progress, golden] of plan) setBed(garden, index, crop, progress, 85, golden);
  garden.state.bees = [{ x: 560, y: 200, plot: 2, phase: 0.4 }];
}

export function stageShot(name, garden) {
  garden.reset();
  if (name === 'play') {
    // Mid-game: Summer, day 3, crops at every stage, the watering can in hand over
    // a thirsty tomato, coins and harvest in the basket, orders on the board, one
    // snail to shoo, a bee working a sunflower, and a golden strawberry.
    garden.state.season = 1;
    garden.state.day = 3;
    garden.state.dayTime = 22;
    garden.state.weather = 'sunny';
    garden.state.coins = 87;
    garden.state.coinsThisSeason = 64;
    garden.state.totalEarned = 148;
    garden.state.seeds = { carrot: 4, tomato: 2, sunflower: 1, strawberry: 3, blueberry: 2, pumpkin: 1 };
    garden.state.basket = { carrot: 3, tomato: 2, sunflower: 0, strawberry: 1, blueberry: 1, pumpkin: 0 };
    garden.state.basketGolden = { carrot: 0, tomato: 0, sunflower: 0, strawberry: 1, blueberry: 0, pumpkin: 0 };
    garden.state.orders = [
      { crop: 'tomato', qty: 3, reward: 50 },
      { crop: 'carrot', qty: 5, reward: 38 },
      { crop: 'pumpkin', qty: 2, reward: 84 },
    ];
    garden.state.selected = { kind: 'water' };
    garden.state.scarecrow = true;
    gardenBackdrop(garden);
    // One thirsty tomato under the watering can, one snail nibbling a pumpkin.
    garden.state.plots[1].moisture = 8;
    garden.state.plots[12].pest = 1;
    garden.state.plots[12].pestTime = 3;
    garden.state.hoverPlot = 1;
    garden.state.mouse = { x: 396, y: 200, inside: true };
    garden.state.toasts = ['A snail is nibbling a pumpkin — click it to shoo it away!'];
    garden.state.stats = { planted: 21, watered: 34, harvested: 9, pestsShooed: 2, sold: 12, golden: 2, composted: 3 };
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // Season's end: Autumn complete, a garden full of ripe pumpkins and sunflowers,
    // the goal met, the summary panel on screen.
    garden.state.season = 2;
    garden.state.day = 8;
    garden.state.dayTime = 47;
    garden.state.weather = 'cloudy';
    garden.state.coins = 214;
    garden.state.coinsThisSeason = 172;
    garden.state.totalEarned = 386;
    garden.state.goalMet = true;
    garden.state.seeds = { carrot: 2, tomato: 1, sunflower: 2, strawberry: 0, blueberry: 1, pumpkin: 2 };
    garden.state.basket = { carrot: 1, tomato: 4, sunflower: 2, strawberry: 2, blueberry: 2, pumpkin: 1 };
    garden.state.basketGolden = { carrot: 0, tomato: 0, sunflower: 0, strawberry: 0, blueberry: 0, pumpkin: 1 };
    garden.state.orders = [
      { crop: 'strawberry', qty: 4, reward: 96 },
      { crop: 'sunflower', qty: 3, reward: 59 },
      { crop: 'tomato', qty: 5, reward: 83 },
    ];
    gardenBackdrop(garden);
    for (const plot of garden.state.plots) {
      if (plot.crop === 'pumpkin' || plot.crop === 'sunflower') plot.progress = 1;
      plot.moisture = 70;
    }
    garden.state.stats = { planted: 58, watered: 96, harvested: 41, pestsShooed: 7, sold: 38, golden: 5, composted: 9 };
    return {
      screen: SCREEN_SUMMARY,
      best: 0,
      summary: { season: 2, coins: 172, goalMet: true },
    };
  }
  // start (and anything else): the title over a fresh, lush garden.
  garden.state.season = 0;
  garden.state.day = 1;
  garden.state.dayTime = 6;
  garden.state.weather = 'sunny';
  gardenBackdrop(garden);
  garden.state.coins = 30;
  return { screen: SCREEN_TITLE, best: 212 };
}

export { CROP_IDS };
