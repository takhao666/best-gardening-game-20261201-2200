// Drawing only: the garden's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. All art is drawn with canvas shapes — no image files,
// no network — so the game runs from static files anywhere.

import {
  BOTTOM_BAR, CROPS, CROP_IDS, DAY_SECONDS, DAYS_PER_SEASON, FIELD, FONT, GARDEN, LAYOUT,
  ORDERS_PANEL, PALETTE, SEASONS, SHOP, SHOP_PANEL, SIDEBAR, STAGES,
} from './settings.js';
import { isDamp, plotRect, plotValue, stageOf } from './garden.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SUMMARY = 'summary';
export const SCREEN_OVER = 'over';

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createPainter(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  let coinsText = '';
  let coinsValue = -1;
  let dayText = '';
  let dayValue = -1;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    const key = `${size}|${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? weight + ' ' : ''}${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function disc(x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function leafShape(x, y, len, angle, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, -len / 2, len * 0.28, len / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- crop art: one little vector drawing per crop, growing with its stage ----
  function drawCropArt(cropId, stage, cx, cy, s, golden) {
    const crop = CROPS[cropId];
    const soilY = cy + 26 * s;
    if (stage === 0) {
      // Seeds: three dots in the soil.
      disc(cx - 10 * s, soilY - 4 * s, 3 * s, '#5d4037');
      disc(cx + 2 * s, soilY - 2 * s, 3 * s, '#5d4037');
      disc(cx + 12 * s, soilY - 5 * s, 3 * s, '#5d4037');
      return;
    }
    if (cropId === 'carrot') {
      leafShape(cx - 6 * s, soilY - 10 * s, 22 * s, -0.5, crop.leaf);
      leafShape(cx + 6 * s, soilY - 10 * s, 22 * s, 0.5, crop.leaf);
      leafShape(cx, soilY - 14 * s, 26 * s, 0, '#66bb6a');
      if (stage >= 2) {
        ctx.fillStyle = golden ? '#ffd54f' : crop.color;
        ctx.beginPath();
        ctx.moveTo(cx - 9 * s, soilY - 6 * s);
        ctx.lineTo(cx + 9 * s, soilY - 6 * s);
        ctx.lineTo(cx, soilY + (stage >= 4 ? 16 : 8) * s);
        ctx.closePath();
        ctx.fill();
      }
      if (stage >= 4) {
        ctx.strokeStyle = '#e65100';
        ctx.lineWidth = 1.5 * s;
        ctx.beginPath();
        ctx.moveTo(cx - 4 * s, soilY + 2 * s);
        ctx.lineTo(cx + 3 * s, soilY + 2 * s);
        ctx.moveTo(cx - 3 * s, soilY + 8 * s);
        ctx.lineTo(cx + 4 * s, soilY + 8 * s);
        ctx.stroke();
      }
      return;
    }
    if (cropId === 'tomato') {
      ctx.strokeStyle = '#2e7d32';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(cx, soilY);
      ctx.quadraticCurveTo(cx - 4 * s, soilY - 22 * s, cx, soilY - (stage >= 3 ? 40 : 26) * s);
      ctx.stroke();
      leafShape(cx - 8 * s, soilY - 16 * s, 14 * s, -0.9, crop.leaf);
      leafShape(cx + 8 * s, soilY - 22 * s, 14 * s, 0.9, crop.leaf);
      if (stage === 2) {
        disc(cx - 6 * s, soilY - 26 * s, 4 * s, '#ffeb3b');
        disc(cx + 6 * s, soilY - 30 * s, 4 * s, '#ffeb3b');
      }
      if (stage >= 3) {
        const fruit = stage >= 4 ? (golden ? '#ffd54f' : crop.color) : '#7cb342';
        disc(cx - 9 * s, soilY - 24 * s, 7 * s, fruit);
        disc(cx + 9 * s, soilY - 30 * s, 7 * s, fruit);
        disc(cx, soilY - 38 * s, 7 * s, fruit);
        disc(cx - 11 * s, soilY - 27 * s, 2 * s, 'rgba(255,255,255,0.55)');
      }
      return;
    }
    if (cropId === 'sunflower') {
      const top = soilY - (stage >= 4 ? 52 : stage >= 3 ? 40 : 24) * s;
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(cx, soilY);
      ctx.lineTo(cx, top + 8 * s);
      ctx.stroke();
      leafShape(cx - 8 * s, soilY - 10 * s, 14 * s, -0.8, crop.leaf);
      leafShape(cx + 8 * s, soilY - 14 * s, 14 * s, 0.8, crop.leaf);
      if (stage >= 3) {
        const r = stage >= 4 ? 15 * s : 9 * s;
        for (let i = 0; i < 8; i += 1) {
          const a = (i / 8) * Math.PI * 2;
          ctx.fillStyle = golden ? '#ffd54f' : crop.color;
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(a) * r, top + Math.sin(a) * r, r * 0.55, r * 0.3, a, 0, Math.PI * 2);
          ctx.fill();
        }
        disc(cx, top, r * 0.62, '#5d4037');
        disc(cx - 2 * s, top - 1 * s, 1.4 * s, '#8d6e63');
        disc(cx + 3 * s, top + 2 * s, 1.4 * s, '#8d6e63');
      } else {
        disc(cx, top + 6 * s, 5 * s, '#c0ca33');
      }
      return;
    }
    if (cropId === 'strawberry') {
      leafShape(cx - 10 * s, soilY - 8 * s, 16 * s, -0.7, crop.leaf);
      leafShape(cx + 10 * s, soilY - 8 * s, 16 * s, 0.7, crop.leaf);
      leafShape(cx, soilY - 14 * s, 18 * s, 0, '#81c784');
      if (stage === 2) {
        disc(cx - 8 * s, soilY - 18 * s, 3.5 * s, '#ffffff');
        disc(cx + 7 * s, soilY - 20 * s, 3.5 * s, '#ffffff');
      }
      if (stage >= 3) {
        const berry = stage >= 4 ? (golden ? '#ffd54f' : crop.color) : '#a5d6a7';
        const spots = [[-9, -14], [8, -18], [0, -8]];
        for (const [dx, dy] of spots) {
          ctx.fillStyle = berry;
          ctx.beginPath();
          ctx.moveTo(cx + dx * s, soilY + dy * s - 6 * s);
          ctx.quadraticCurveTo(cx + (dx + 6) * s, soilY + dy * s, cx + dx * s, soilY + dy * s + 7 * s);
          ctx.quadraticCurveTo(cx + (dx - 6) * s, soilY + dy * s, cx + dx * s, soilY + dy * s - 6 * s);
          ctx.fill();
        }
      }
      return;
    }
    if (cropId === 'blueberry') {
      // A bushy shrub: several stems, dark leaves, clusters of round berries.
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 3 * s;
      for (const dx of [-10, 0, 10]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * s, soilY);
        ctx.quadraticCurveTo(cx + dx * 1.2 * s, soilY - 20 * s, cx + dx * s, soilY - (stage >= 3 ? 34 : 22) * s);
        ctx.stroke();
      }
      leafShape(cx - 12 * s, soilY - 12 * s, 16 * s, -0.8, crop.leaf);
      leafShape(cx + 12 * s, soilY - 14 * s, 16 * s, 0.8, crop.leaf);
      leafShape(cx, soilY - 20 * s, 18 * s, 0, '#43a047');
      if (stage === 2) {
        disc(cx - 6 * s, soilY - 24 * s, 3 * s, '#e8f5e9');
        disc(cx + 7 * s, soilY - 26 * s, 3 * s, '#e8f5e9');
      }
      if (stage >= 3) {
        const berry = stage >= 4 ? (golden ? '#ffd54f' : crop.color) : '#7e57c2';
        const clusters = [[-10, -26], [6, -30], [0, -18], [12, -20], [-4, -34]];
        for (const [dx, dy] of clusters) disc(cx + dx * s, soilY + dy * s, 4.5 * s, berry);
      }
      return;
    }
    // pumpkin
    ctx.strokeStyle = '#558b2f';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx, soilY);
    ctx.quadraticCurveTo(cx - 16 * s, soilY - 8 * s, cx - 22 * s, soilY - 4 * s);
    ctx.quadraticCurveTo(cx + 16 * s, soilY - 10 * s, cx + 22 * s, soilY - 6 * s);
    ctx.stroke();
    leafShape(cx - 12 * s, soilY - 8 * s, 14 * s, -0.6, crop.leaf);
    leafShape(cx + 12 * s, soilY - 10 * s, 14 * s, 0.6, crop.leaf);
    if (stage >= 2) {
      const r = stage >= 4 ? 17 * s : stage === 3 ? 11 * s : 6 * s;
      const py = soilY - r * 0.7;
      ctx.fillStyle = stage >= 4 ? (golden ? '#ffd54f' : crop.color) : '#9ccc65';
      ctx.beginPath();
      ctx.ellipse(cx, py, r, r * 0.82, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,60,0,0.45)';
      ctx.lineWidth = 1.5 * s;
      for (const off of [-0.45, 0, 0.45]) {
        ctx.beginPath();
        ctx.ellipse(cx, py, r * Math.abs(off + 0.55) * 0.8, r * 0.82, 0, -Math.PI / 2.4, Math.PI / 2.4);
        ctx.stroke();
      }
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.moveTo(cx, py - r * 0.8);
      ctx.quadraticCurveTo(cx + 3 * s, py - r * 1.15, cx + 7 * s, py - r * 1.1);
      ctx.stroke();
    }
  }

  function drawSnail(cx, cy, t) {
    const bob = Math.sin(t * 3) * 2;
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.ellipse(cx, cy + bob, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d84315';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 6 + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d84315';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 6 + bob, 4.5, 0, Math.PI * 1.5);
    ctx.stroke();
    ctx.strokeStyle = '#5d4037';
    ctx.beginPath();
    ctx.moveTo(cx + 9, cy - 2 + bob);
    ctx.lineTo(cx + 13, cy - 9 + bob);
    ctx.moveTo(cx + 11, cy - 2 + bob);
    ctx.lineTo(cx + 15, cy - 7 + bob);
    ctx.stroke();
  }

  function drawBee(x, y, t) {
    const bob = Math.sin(t * 6 + x) * 5;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(x - 4, y - 8 + bob, 6, 3.5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + 4, y - 8 + bob, 6, 3.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fdd835';
    ctx.beginPath();
    ctx.ellipse(x, y + bob, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3e2723';
    ctx.fillRect(x - 2, y - 4 + bob, 2.5, 8);
    ctx.fillRect(x + 2, y - 4 + bob, 2.5, 8);
  }

  function drawScarecrow(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 26);
    ctx.moveTo(-16, 2);
    ctx.lineTo(16, 2);
    ctx.stroke();
    ctx.fillStyle = '#ffb300';
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(13, -6);
    ctx.lineTo(8, -18);
    ctx.lineTo(-8, -18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#795548';
    disc(0, -24, 8, '#795548');
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(-14, -4, 28, 14);
    ctx.restore();
  }

  function drawWateringCan(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#29b6f6';
    roundRectPath(ctx, -16, -12, 30, 20, 5);
    ctx.fill();
    ctx.fillStyle = '#0288d1';
    ctx.beginPath();
    ctx.moveTo(12, -8);
    ctx.lineTo(30, -20);
    ctx.lineTo(32, -14);
    ctx.lineTo(14, 0);
    ctx.closePath();
    ctx.fill();
    disc(32, -18, 5, '#4fc3f7');
    ctx.strokeStyle = '#0277bd';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-2, -12, 9, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#b3e5fc';
    for (const [dx, dy] of [[34, -8], [38, -2], [30, 0]]) disc(dx, dy, 2.2, '#b3e5fc');
    ctx.restore();
  }

  function drawBasketIcon(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#a1887f';
    roundRectPath(ctx, -16, -6, 32, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -6);
    ctx.lineTo(-8, 10);
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 10);
    ctx.moveTo(12, -6);
    ctx.lineTo(8, 10);
    ctx.stroke();
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 11, Math.PI, 0);
    ctx.stroke();
    disc(-8, -12, 4, '#e53935');
    disc(4, -13, 4, '#fb8c00');
    ctx.restore();
  }

  function drawShovelIcon(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.6);
    ctx.scale(s, s);
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(-2.5, -16, 5, 26);
    ctx.fillStyle = '#90a4ae';
    ctx.beginPath();
    ctx.moveTo(-7, 8);
    ctx.lineTo(7, 8);
    ctx.lineTo(4, 20);
    ctx.quadraticCurveTo(0, 24, -4, 20);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawCompostIcon(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#8d6e63';
    roundRectPath(ctx, -12, -10, 24, 22, 4);
    ctx.fill();
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(-12, -10, 24, 5);
    leafShape(-4, -12, 12, -0.5, '#66bb6a');
    leafShape(5, -12, 12, 0.5, '#43a047');
    ctx.restore();
  }

  function drawCoin(x, y, r) {
    disc(x, y, r, PALETTE.gold);
    ctx.strokeStyle = '#c17900';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r - 2, 0, Math.PI * 2);
    ctx.stroke();
    text('C', x, y + r * 0.45, r * 1.1, '#8d5a00', 'center', '700');
  }

  function drawWeatherIcon(weather, x, y, s) {
    if (weather === 'sunny') {
      disc(x, y, 10 * s, '#ffca28');
      ctx.strokeStyle = '#ffb300';
      ctx.lineWidth = 2 * s;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * 13 * s, y + Math.sin(a) * 13 * s);
        ctx.lineTo(x + Math.cos(a) * 17 * s, y + Math.sin(a) * 17 * s);
        ctx.stroke();
      }
    } else if (weather === 'rainy') {
      ctx.fillStyle = '#90a4ae';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 14 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#29b6f6';
      ctx.lineWidth = 2 * s;
      for (const dx of [-8, 0, 8]) {
        ctx.beginPath();
        ctx.moveTo(x + dx * s, y + 8 * s);
        ctx.lineTo(x + (dx - 2) * s, y + 15 * s);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#eceff1';
      ctx.beginPath();
      ctx.ellipse(x - 4, y, 10 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 6, y - 2, 9 * s, 6 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      disc(x + 10, y - 8, 6 * s, '#fff176');
    }
  }

  // ---- panels ----
  function panel(x, y, w, h, title) {
    ctx.fillStyle = PALETTE.panel;
    roundRectPath(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    if (title) {
      text(title, x + 14, y + 26, 17, PALETTE.ink, 'left', '700');
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 36);
      ctx.lineTo(x + w - 12, y + 36);
      ctx.stroke();
    }
  }

  function drawTopBar(state, ui) {
    ctx.fillStyle = 'rgba(255,248,231,0.96)';
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, 64, FIELD.width, 2);
    leafShape(28, 34, 18, -0.4, '#43a047');
    leafShape(40, 34, 18, 0.4, '#66bb6a');
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(34, 36);
    ctx.lineTo(34, 48);
    ctx.stroke();
    text('Bloom & Bounty', 52, 40, 26, PALETTE.ink, 'left', '800');
    text('a cozy garden game', 52, 58, 12, PALETTE.muted, 'left');
    drawCoin(330, 32, 13);
    if (state.coins !== coinsValue) {
      coinsValue = state.coins;
      coinsText = `Coins ${state.coins}`;
    }
    text(coinsText, 350, 40, 24, PALETTE.ink, 'left', '700');
    // Season calendar: name, day dots, goal progress.
    const season = SEASONS[state.season];
    text(`${season.name}`, 500, 28, 18, PALETTE.ink, 'left', '700');
    if (state.day !== dayValue) {
      dayValue = state.day;
      dayText = `Day ${state.day}`;
    }
    text(dayText, 500, 50, 14, PALETTE.muted, 'left');
    text(`/ ${DAYS_PER_SEASON}`, 545, 50, 14, PALETTE.muted, 'left');
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      disc(600 + d * 20, 24, 6, d < state.day ? '#66bb6a' : '#d7ccc8');
      if (d < state.day) {
        ctx.strokeStyle = '#2e7d32';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(600 + d * 20, 24, 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    const goal = season.goal;
    const frac = Math.min(1, state.coinsThisSeason / goal);
    text(`Season goal  ${state.coinsThisSeason}/${goal} coins`, 600, 52, 13, state.goalMet ? '#2e7d32' : PALETTE.muted, 'left', state.goalMet ? '700' : '');
    ctx.fillStyle = '#e0d3b8';
    roundRectPath(ctx, 770, 40, 130, 10, 5);
    ctx.fill();
    ctx.fillStyle = state.goalMet ? '#66bb6a' : PALETTE.gold;
    if (frac > 0) {
      roundRectPath(ctx, 770, 40, Math.max(10, 130 * frac), 10, 5);
      ctx.fill();
    }
    drawWeatherIcon(state.weather, 950, 30, 1);
    text(state.weather === 'sunny' ? 'Sunny' : state.weather === 'rainy' ? 'Rainy — free watering!' : 'Cloudy', 968, 36, 14, PALETTE.ink, 'left', '600');
    // Day clock.
    const dayFrac = state.dayTime / DAY_SECONDS;
    text('Day', 1130, 26, 12, PALETTE.muted, 'left');
    ctx.fillStyle = '#e0d3b8';
    roundRectPath(ctx, 1130, 32, 110, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#29b6f6';
    roundRectPath(ctx, 1130, 32, Math.max(8, 110 * dayFrac), 8, 4);
    ctx.fill();
    text(ui.audioMuted ? 'Sound off (M)' : 'Sound on (M)', 1130, 56, 12, PALETTE.muted, 'left');
  }

  function drawSidebar(state) {
    panel(SIDEBAR.x, SIDEBAR.y, SIDEBAR.w, LAYOUT.seedsPanelH, 'Seeds — click to plant');
    CROP_IDS.forEach((id, i) => {
      const y = SIDEBAR.y + LAYOUT.seedsListY + i * LAYOUT.seedsRowH;
      const selected = state.selected.kind === 'seed' && state.selected.crop === id;
      if (selected) {
        ctx.fillStyle = '#e8f5e9';
        roundRectPath(ctx, SIDEBAR.x + 6, y - 6, SIDEBAR.w - 12, LAYOUT.seedsRowH - 2, 8);
        ctx.fill();
        ctx.strokeStyle = '#43a047';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      drawCropArt(id, 4, SIDEBAR.x + 30, y + 8, 0.55, false);
      text(CROPS[id].name, SIDEBAR.x + 56, y + 12, 15, PALETTE.ink, 'left', '600');
      text(`own ${state.seeds[id] || 0} · ${CROPS[id].seedCost} coins`, SIDEBAR.x + 56, y + 30, 12, PALETTE.muted, 'left');
      text(`${i + 1}`, SIDEBAR.x + SIDEBAR.w - 20, y + 20, 13, PALETTE.muted, 'left');
    });
    panel(SIDEBAR.x, LAYOUT.toolsPanelY, SIDEBAR.w, LAYOUT.toolsPanelH, 'Tools');
    const tools = [
      { kind: 'water', label: 'Watering can', key: 'Q', draw: drawWateringCan },
      { kind: 'harvest', label: 'Harvest basket', key: 'E', draw: drawBasketIcon },
      { kind: 'shovel', label: 'Shovel / shoo', key: 'X', draw: drawShovelIcon },
    ];
    tools.forEach((tool, i) => {
      const y = LAYOUT.toolsPanelY + LAYOUT.toolsListY + i * LAYOUT.toolsRowH;
      const selected = state.selected.kind === tool.kind;
      if (selected) {
        ctx.fillStyle = '#e3f2fd';
        roundRectPath(ctx, SIDEBAR.x + 6, y - 6, SIDEBAR.w - 12, LAYOUT.toolsRowH - 2, 8);
        ctx.fill();
        ctx.strokeStyle = '#1e88e5';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      tool.draw(SIDEBAR.x + 30, y + 16, 0.9);
      text(tool.label, SIDEBAR.x + 56, y + 12, 15, PALETTE.ink, 'left', '600');
      text(`key ${tool.key}`, SIDEBAR.x + 56, y + 30, 12, PALETTE.muted, 'left');
    });
  }

  function drawOrders(state) {
    panel(ORDERS_PANEL.x, ORDERS_PANEL.y, ORDERS_PANEL.w, LAYOUT.ordersPanelH, 'Market orders');
    state.orders.forEach((order, i) => {
      const y = ORDERS_PANEL.y + LAYOUT.ordersListY + i * LAYOUT.orderRowH;
      const have = (state.basket[order.crop] || 0) + (state.basketGolden[order.crop] || 0);
      const ready = have >= order.qty;
      ctx.fillStyle = ready ? '#e8f5e9' : '#fdf6e3';
      roundRectPath(ctx, ORDERS_PANEL.x + 8, y - 6, ORDERS_PANEL.w - 16, 78, 8);
      ctx.fill();
      ctx.strokeStyle = ready ? '#43a047' : PALETTE.panelEdge;
      ctx.lineWidth = ready ? 2 : 1;
      ctx.stroke();
      drawCropArt(order.crop, 4, ORDERS_PANEL.x + 34, y + 14, 0.6, false);
      text(`${order.qty}× ${CROPS[order.crop].name}`, ORDERS_PANEL.x + 62, y + 14, 15, PALETTE.ink, 'left', '700');
      text(`have ${have}/${order.qty}`, ORDERS_PANEL.x + 62, y + 32, 12, ready ? '#2e7d32' : PALETTE.muted, 'left', ready ? '700' : '');
      drawCoin(ORDERS_PANEL.x + 30, y + 56, 9);
      text(`${order.reward} coins`, ORDERS_PANEL.x + 46, y + 61, 14, PALETTE.ink, 'left', '700');
      text(ready ? 'Click to deliver!' : '—', ORDERS_PANEL.x + 130, y + 61, 12, ready ? '#2e7d32' : PALETTE.muted, 'left', ready ? '700' : '');
    });
  }

  function drawShop(state) {
    panel(SHOP_PANEL.x, SHOP_PANEL.y, SHOP_PANEL.w, LAYOUT.shopPanelH, 'Garden shop');
    const rows = [
      {
        key: 'compost', label: `Compost · ${SHOP.compost.cost} coins`, hint: 'click a crop: +45% growth',
        draw: drawCompostIcon, owned: false, affordable: state.coins >= SHOP.compost.cost,
      },
      {
        key: 'scarecrow', label: state.scarecrow ? 'Scarecrow · owned' : `Scarecrow · ${SHOP.scarecrow.cost} coins`,
        hint: state.scarecrow ? 'snails visit far less' : 'click to buy: fewer snails',
        draw: drawScarecrow, owned: state.scarecrow, affordable: state.coins >= SHOP.scarecrow.cost,
      },
    ];
    rows.forEach((row, i) => {
      const y = SHOP_PANEL.y + LAYOUT.shopListY + i * LAYOUT.shopRowH;
      const selected = state.selected.kind === row.key;
      ctx.fillStyle = selected ? '#efebe9' : '#fdf6e3';
      roundRectPath(ctx, SHOP_PANEL.x + 8, y - 6, SHOP_PANEL.w - 16, LAYOUT.shopRowH - 6, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#6d4c41' : PALETTE.panelEdge;
      ctx.lineWidth = selected ? 2 : 1;
      ctx.stroke();
      row.draw(SHOP_PANEL.x + 32, y + 18, 0.9);
      text(row.label, SHOP_PANEL.x + 56, y + 12, 14, row.owned ? '#2e7d32' : PALETTE.ink, 'left', '700');
      text(row.hint, SHOP_PANEL.x + 56, y + 30, 11, PALETTE.muted, 'left');
    });
    const season = SEASONS[state.season];
    text(state.goalMet ? 'Season goal met! +30 bonus.' : `Goal: ${state.coinsThisSeason}/${season.goal} coins this season`, SHOP_PANEL.x + 14, SHOP_PANEL.y + LAYOUT.shopPanelH - 12, 12, state.goalMet ? '#2e7d32' : PALETTE.muted, 'left');
  }

  function drawGarden(state, ui, time) {
    // Grass, a few decorative tufts, and the wooden bed frames.
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(GARDEN.x - 14, GARDEN.y - 14, GARDEN.cols * (GARDEN.plotW + GARDEN.gapX) - GARDEN.gapX + 28, GARDEN.rows * (GARDEN.plotH + GARDEN.gapY) - GARDEN.gapY + 28);
    ctx.fillStyle = PALETTE.grassDark;
    for (let i = 0; i < 40; i += 1) {
      const gx = GARDEN.x - 10 + ((i * 137) % 830);
      const gy = GARDEN.y - 10 + ((i * 89) % 480);
      ctx.fillRect(gx, gy, 3, 3);
    }
    if (state.scarecrow) drawScarecrow(GARDEN.x - 2, GARDEN.y + 8, 0.9);
    for (let index = 0; index < state.plots.length; index += 1) {
      const rect = plotRect(index);
      const plot = state.plots[index];
      ctx.fillStyle = PALETTE.bedWood;
      roundRectPath(ctx, rect.x - 4, rect.y - 4, rect.w + 8, rect.h + 8, 10);
      ctx.fill();
      ctx.fillStyle = isDamp(plot) ? PALETTE.soilDamp : PALETTE.soilDry;
      roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, 8);
      ctx.fill();
      // Soil furrows.
      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 2;
      for (const fy of [rect.y + rect.h * 0.33, rect.y + rect.h * 0.66]) {
        ctx.beginPath();
        ctx.moveTo(rect.x + 8, fy);
        ctx.lineTo(rect.x + rect.w - 8, fy);
        ctx.stroke();
      }
      // A damp drop on watered soil.
      if (isDamp(plot)) {
        disc(rect.x + rect.w - 14, rect.y + 14, 4, '#4fc3f7');
        disc(rect.x + rect.w - 15.5, rect.y + 12.5, 1.4, 'rgba(255,255,255,0.7)');
      }
      if (plot.crop) {
        const stage = stageOf(plot);
        drawCropArt(plot.crop, stage, rect.cx, rect.cy + 6, 1, plot.golden);
        // Golden crops wear a gold ring.
        if (plot.golden) {
          ctx.strokeStyle = 'rgba(255,213,79,0.9)';
          ctx.lineWidth = 2.5;
          roundRectPath(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, 8);
          ctx.stroke();
        }
        // Growth progress ring under a growing crop (fills within its stage).
        if (stage < STAGES - 1) {
          const frac = (plot.progress * (STAGES - 1)) % 1;
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(rect.cx, rect.cy + 34, 7, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
          ctx.stroke();
        }
        // Ready crops sparkle.
        if (stage === STAGES - 1) {
          const tw = Math.sin(time * 4 + index) * 0.5 + 0.5;
          ctx.fillStyle = `rgba(255,241,118,${0.5 + tw * 0.5})`;
          for (const [dx, dy] of [[-26, -30], [24, -34], [30, 6]]) {
            ctx.beginPath();
            ctx.moveTo(rect.cx + dx, rect.cy + dy - 5);
            ctx.lineTo(rect.cx + dx + 2, rect.cy + dy);
            ctx.lineTo(rect.cx + dx, rect.cy + dy + 5);
            ctx.lineTo(rect.cx + dx - 2, rect.cy + dy);
            ctx.closePath();
            ctx.fill();
          }
        }
        // A perennial bush shows how many pickings are left.
        if (CROPS[plot.crop].perennial > 0 && plot.pickings > 0) {
          text(`pick ${plot.pickings + 1}/${CROPS[plot.crop].perennial}`, rect.cx, rect.y + rect.h - 6, 11, '#e8f5e9', 'center', '700');
        }
      }
      if (plot.pest > 0) drawSnail(rect.cx + 18, rect.cy + 30, time);
      // Hover highlight, and a pulsing gold frame on ripe crops while harvesting.
      if (ui.hoverPlot === index) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        roundRectPath(ctx, rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, 10);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(46,125,50,0.8)';
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, rect.x - 5, rect.y - 5, rect.w + 10, rect.h + 10, 12);
        ctx.stroke();
      }
      if (state.selected.kind === 'harvest' && plot.crop && stageOf(plot) === STAGES - 1) {
        ctx.strokeStyle = `rgba(242,183,5,${0.55 + 0.45 * Math.sin(time * 5 + index)})`;
        ctx.lineWidth = 3;
        roundRectPath(ctx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 11);
        ctx.stroke();
      }
    }
    // Bees hover over blooming sunflowers.
    for (const bee of state.bees) drawBee(bee.x + Math.sin(time * 2 + bee.phase) * 14, bee.y, time);
    // Particles.
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      if (p.kind === 'drop') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x, p.y + 8);
        ctx.stroke();
      } else {
        disc(p.x, p.y, p.size, p.color);
      }
    }
    ctx.globalAlpha = 1;
    // Floating texts.
    for (const f of state.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      text(f.text, f.x, f.y, 16, f.color, 'center', '700');
    }
    ctx.globalAlpha = 1;
    // Rain.
    if (state.weather === 'rainy') {
      ctx.strokeStyle = 'rgba(41,182,246,0.55)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 26; i += 1) {
        const rx = GARDEN.x + ((i * 97 + time * 160) % 830);
        const ry = GARDEN.y + ((i * 61 + time * 320) % 480);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 4, ry + 12);
        ctx.stroke();
      }
    }
    // Hover tooltip.
    if (ui.hoverPlot >= 0 && state.mouse.inside) {
      const plot = state.plots[ui.hoverPlot];
      let tip = 'Empty bed — plant a seed!';
      if (plot.pest > 0) tip = 'A snail! Click to shoo it away.';
      else if (plot.crop) {
        const stage = stageOf(plot);
        const names = ['Seed', 'Sprout', 'Growing', 'Mature', 'Ready!'];
        const golden = plot.golden ? ' · ✨ golden (3×)' : '';
        const back = CROPS[plot.crop].perennial > 0 && plot.pickings > 0 ? ` · pick ${plot.pickings + 1}/${CROPS[plot.crop].perennial}` : '';
        tip = `${CROPS[plot.crop].name} · ${names[stage]}${isDamp(plot) ? ' · watered' : ' · thirsty — water it!'}${golden}${back}`;
      }
      const tx = Math.min(state.mouse.x + 16, FIELD.width - 320);
      const ty = Math.min(state.mouse.y + 22, FIELD.height - 40);
      ctx.fillStyle = 'rgba(61,43,31,0.92)';
      roundRectPath(ctx, tx, ty, 304, 26, 8);
      ctx.fill();
      text(tip, tx + 12, ty + 18, 13, '#fff8e7', 'left', '600');
    }
  }

  function drawBottomBar(state) {
    ctx.fillStyle = 'rgba(255,248,231,0.96)';
    ctx.fillRect(0, BOTTOM_BAR.y, FIELD.width, BOTTOM_BAR.h);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, BOTTOM_BAR.y, FIELD.width, 2);
    // Harvest basket.
    drawBasketIcon(36, 668, 1);
    text('Basket', 60, 656, 15, PALETTE.ink, 'left', '700');
    let bx = 60;
    let any = false;
    for (const id of CROP_IDS) {
      const count = (state.basket[id] || 0) + (state.basketGolden[id] || 0);
      if (count === 0) continue;
      any = true;
      drawCropArt(id, 4, bx + 16, 678, 0.42, (state.basketGolden[id] || 0) > 0);
      text(`×${count}`, bx + 32, 690, 14, PALETTE.ink, 'left', '700');
      bx += 56; // Six crops in the basket must still clear the Sell all button.
    }
    if (!any) text('empty — harvest ripe crops', 60, 688, 13, PALETTE.muted, 'left');
    // Sell all button.
    const value = CROP_IDS.reduce((s, id) => s + plotValue({ crop: id, golden: false }) * (state.basket[id] || 0) + plotValue({ crop: id, golden: true }) * (state.basketGolden[id] || 0), 0);
    ctx.fillStyle = value > 0 ? '#43a047' : '#bcaaa4';
    roundRectPath(ctx, LAYOUT.sellBtn.x, LAYOUT.sellBtn.y, LAYOUT.sellBtn.w, LAYOUT.sellBtn.h, 10);
    ctx.fill();
    drawCoin(LAYOUT.sellBtn.x + 22, LAYOUT.sellBtn.y + 22, 10);
    text(value > 0 ? `Sell all +${value}` : 'Sell all', LAYOUT.sellBtn.x + 38, LAYOUT.sellBtn.y + 28, 15, '#ffffff', 'left', '700');
    // End day button.
    ctx.fillStyle = '#5d4037';
    roundRectPath(ctx, LAYOUT.endDayBtn.x, LAYOUT.endDayBtn.y, LAYOUT.endDayBtn.w, LAYOUT.endDayBtn.h, 10);
    ctx.fill();
    text('End day (N)', LAYOUT.endDayBtn.x + LAYOUT.endDayBtn.w / 2, LAYOUT.endDayBtn.y + 28, 15, '#ffffff', 'center', '700');
    // Selected tool + hint.
    const sel = state.selected;
    const toolName = sel.kind === 'seed' ? `${CROPS[sel.crop].name} seed` : sel.kind === 'water' ? 'Watering can' : sel.kind === 'harvest' ? 'Harvest basket' : sel.kind === 'compost' ? 'Compost' : 'Shovel';
    text(`Holding: ${toolName}`, 730, 656, 15, PALETTE.ink, 'left', '700');
    // How many crops are ripe right now — the thing a player most wants to know.
    const ripe = state.plots.reduce((n, p) => n + (p.crop && stageOf(p) === STAGES - 1 ? 1 : 0), 0);
    if (ripe > 0) text(`${ripe} crop${ripe === 1 ? '' : 's'} ripe — harvest them!`, 1268, 656, 15, '#b8860b', 'right', '700');
    text('Click a bed to use it · 1–6 seeds · Q water · E harvest · C compost · X shovel · P pause', 730, 680, 13, PALETTE.muted, 'left');
    // Toasts.
    state.toasts.slice(0, 2).forEach((toastText, i) => {
      text(toastText, 730, 706 - i * 14, 12, PALETTE.muted, 'left');
    });
  }

  function drawSky(state, time) {
    const season = SEASONS[state.season];
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, season.sky[0]);
    gradient.addColorStop(1, season.sky[1]);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun and drifting clouds.
    drawWeatherIcon('sunny', 1180, 40, 1.4);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 3; i += 1) {
      const cx = ((time * 12 + i * 420) % 1400) - 60;
      const cy = 30 + i * 22;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 34, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 22, cy + 4, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDayBanner(state) {
    if (state.dayFlash <= 0) return;
    const alpha = Math.min(1, state.dayFlash);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(61,43,31,0.75)';
    roundRectPath(ctx, FIELD.width / 2 - 190, 84, 380, 54, 12);
    ctx.fill();
    text(`${SEASONS[state.season].name} · Day ${state.day} of ${DAYS_PER_SEASON}`, FIELD.width / 2, 106, 22, '#fff8e7', 'center', '700');
    text(state.weather === 'rainy' ? 'Rain waters the garden today' : 'A fresh day in the garden', FIELD.width / 2, 128, 13, '#ffe0b2', 'center');
    ctx.globalAlpha = 1;
  }

  function drawCenterPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    ctx.fillStyle = 'rgba(61,43,31,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.panel;
    roundRectPath(ctx, x, y, width, height, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(title, FIELD.width / 2, y + 62, 40, PALETTE.ink, 'center', '800');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 112 + i * 34, 19, PALETTE.muted, 'center');
    });
    text(prompt, FIELD.width / 2, y + height - 34, 20, accent || PALETTE.gold, 'center', '700');
  }

  function draw(state, screen, best, ui, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawSky(state, time);
    drawGarden(state, ui, time);
    drawTopBar(state, ui);
    drawSidebar(state);
    drawOrders(state);
    drawShop(state);
    drawBottomBar(state);
    drawDayBanner(state);

    if (screen === SCREEN_TITLE) {
      drawCenterPanel(
        'Bloom & Bounty',
        ['Plant seeds, water them, chase off snails,', 'harvest ripe crops and sell them at the market.', 'Golden sprouts pay triple — and blueberry bushes keep on giving!'],
        'Click or press Space to start  ·  Best ' + best,
      );
    } else if (screen === SCREEN_PAUSED) {
      drawCenterPanel('Paused', ['The garden waits for you.'], 'Press P or click to keep gardening');
    } else if (screen === SCREEN_SUMMARY) {
      const season = SEASONS[ui.summarySeason ?? state.season];
      drawCenterPanel(
        `${season.name} complete!`,
        [
          `Coins earned this season: ${ui.summaryCoins ?? state.coinsThisSeason}`,
          `Harvests so far: ${state.stats.harvested}   ·   Snails shooed: ${state.stats.pestsShooed}`,
          (ui.summaryGoalMet ? 'Season goal met — +30 bonus coins!' : 'Season goal missed — next season, aim higher!'),
        ],
        'Click or press Space for the next season',
        '#43a047',
      );
    } else if (screen === SCREEN_OVER) {
      const score = state.totalEarned + state.stats.harvested * 2;
      drawCenterPanel(
        'A year in the garden!',
        [
          `Final score: ${score}  ·  Coins earned: ${state.totalEarned}`,
          `Crops harvested: ${state.stats.harvested}   ·   Seeds planted: ${state.stats.planted}`,
          best > score ? `Best score: ${best}` : 'A new best score!',
        ],
        'Click or press Space to plant a new year',
        '#43a047',
      );
    }

    // The tool in hand: draw the held tool at the cursor while playing.
    if (screen === SCREEN_PLAY && state.mouse.inside) {
      const sel = state.selected;
      ctx.save();
      ctx.globalAlpha = 0.95;
      if (sel.kind === 'water') drawWateringCan(state.mouse.x + 14, state.mouse.y - 6, 1.1);
      else if (sel.kind === 'harvest') drawBasketIcon(state.mouse.x + 14, state.mouse.y, 1);
      else if (sel.kind === 'shovel') drawShovelIcon(state.mouse.x + 14, state.mouse.y, 1);
      else if (sel.kind === 'compost') drawCompostIcon(state.mouse.x + 14, state.mouse.y, 1);
      else drawCropArt(sel.crop, 0, state.mouse.x + 14, state.mouse.y - 8, 0.9, false);
      ctx.restore();
    }
  }

  return { draw, resize };
}
