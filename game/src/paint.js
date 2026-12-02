// Drawing only: the garden's state and the current screen in, pixels out.
// The 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. All art is drawn with canvas shapes — no
// image files, no network — so the game runs from static files anywhere.
// Nothing in here changes the garden; it only looks at state and paints it.

import {
  BOTTOM_BAR, CROP_IDS, CROPS, DAY_SECONDS, DAYS_PER_SEASON, FIELD, FONT,
  GARDEN, LAYOUT, ORDERS_PANEL, PALETTE, SEASONS, SHOP, SHOP_PANEL, SIDEBAR,
  SPRINKLER, STAGES, TOOLS,
} from './settings.js';
import { isDamp, plotRect, plotValue, stageOf } from './garden.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_SUMMARY = 'summary';
export const SCREEN_OVER = 'over';

/** Words for the five growth stages, shown in the hover tooltip. */
const STAGE_WORDS = ['Seed', 'Sprout', 'Growing', 'Mature', 'Ready!'];

/** Small drawing helpers, shared by every panel and creature. */
function roundPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function disc(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function petal(ctx, x, y, angle, len, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, -len / 2, len * 0.3, len / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function write(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

export function createPainter(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * ratio));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * ratio));
  }

  // --- The world behind the panels -----------------------------------------

  function paintSky(state, time) {
    const sky = SEASONS[state.season].sky;
    const grad = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, sky[0]);
    grad.addColorStop(1, sky[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Clouds drift slowly across the top of the field.
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const drift = (base, speed) => ((base + time * speed) % 1500) - 110;
    cloud(drift(760, 7), 44, 1);
    cloud(drift(180, 5), 66, 0.7);
    if (state.weather === 'rainy') {
      ctx.fillStyle = 'rgba(120,130,150,0.25)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.strokeStyle = 'rgba(90,120,180,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 46; i += 1) {
        const x = (i * 97 + time * 320) % 1340 - 30;
        const y = (i * 53 + time * 520) % 760 - 20;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 7, y + 16);
      }
      ctx.stroke();
    }
  }

  function cloud(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    disc(ctx, 0, 0, 22);
    disc(ctx, 26, 4, 17);
    disc(ctx, -26, 5, 15);
    disc(ctx, 8, -10, 15);
    ctx.restore();
  }

  function paintGrass() {
    const x = GARDEN.x - 14;
    const y = GARDEN.y - 14;
    const w = GARDEN.cols * (GARDEN.plotW + GARDEN.gapX) - GARDEN.gapX + 28;
    const h = GARDEN.rows * (GARDEN.plotH + GARDEN.gapY) - GARDEN.gapY + 28;
    ctx.fillStyle = PALETTE.grass;
    roundPath(ctx, x, y, w, h, 16);
    ctx.fill();
    // Alternating mown bands, and a few darker tufts between the beds.
    ctx.fillStyle = PALETTE.grassDark;
    for (let row = 0; row < GARDEN.rows; row += 1) {
      if (row % 2 === 0) continue;
      const by = GARDEN.y + row * (GARDEN.plotH + GARDEN.gapY) - 5;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(x + 6, by, w - 12, GARDEN.plotH + 4);
    }
    ctx.globalAlpha = 1;
  }

  // --- Plants, creatures and beds -------------------------------------------

  /** One crop at one stage, drawn around (cx, cy) at scale s. */
  function paintCrop(cropId, stage, cx, cy, s, golden, time) {
    const crop = CROPS[cropId];
    const sway = stage >= 2 ? Math.sin(time * 1.3 + cx * 0.05) * 0.035 : 0;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.rotate(sway);
    const ground = 16;
    if (stage === 0) {
      // Three seeds in the soil and the first green nub.
      ctx.fillStyle = '#e8d8a8';
      disc(ctx, -7, ground - 2, 2.4);
      disc(ctx, 0, ground, 2.4);
      disc(ctx, 7, ground - 2, 2.4);
      ctx.strokeStyle = crop.leaf;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, ground);
      ctx.lineTo(0, ground - 5);
      ctx.stroke();
      ctx.restore();
      return;
    }
    const height = [0, 13, 22, 30, 34][stage];
    const top = ground - height;
    // Stem.
    ctx.strokeStyle = crop.leaf;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(0, top);
    ctx.stroke();
    // Leaves along the stem.
    const leaves = stage + 1;
    for (let i = 0; i < leaves; i += 1) {
      const ly = ground - 4 - (i * (height - 6)) / Math.max(1, leaves - 1);
      petal(ctx, 0, ly, i % 2 === 0 ? -0.9 : 0.9, 13, crop.leaf);
    }
    if (cropId === 'carrot') {
      // The orange root shows at the soil line, leaves on top.
      ctx.fillStyle = crop.color;
      ctx.beginPath();
      ctx.moveTo(-6, ground - 6);
      ctx.lineTo(6, ground - 6);
      ctx.lineTo(0, ground + 9);
      ctx.closePath();
      ctx.fill();
    } else if (cropId === 'sunflower') {
      // A yellow face on a tall stalk.
      const head = stage >= 4 ? 13 : 9;
      for (let p = 0; p < 8; p += 1) {
        petal(ctx, 0, top - 2, (p / 8) * Math.PI * 2, head + 7, crop.color);
      }
      ctx.fillStyle = '#6d4c41';
      disc(ctx, 0, top - 2, head * 0.62);
    } else if (cropId === 'pumpkin') {
      // A ribbed orange globe sitting on the soil.
      const r = stage >= 4 ? 15 : 10;
      ctx.fillStyle = crop.color;
      disc(ctx, 0, ground - r + 4, r);
      ctx.strokeStyle = '#e65100';
      ctx.lineWidth = 1.6;
      for (const off of [-6, 0, 6]) {
        ctx.beginPath();
        ctx.ellipse(0, ground - r + 4, Math.abs(off) + 3, r, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      }
      ctx.strokeStyle = crop.leaf;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, ground - 2 * r + 4);
      ctx.lineTo(3, ground - 2 * r - 2);
      ctx.stroke();
    } else {
      // Berry crops: coloured fruit hanging off the leaves.
      const fruit = cropId === 'blueberry' ? 4 : 5;
      const count = stage >= 4 ? 5 : 3;
      const spread = stage >= 4 ? 11 : 8;
      for (let i = 0; i < count; i += 1) {
        const ang = -Math.PI / 2 + (i - (count - 1) / 2) * 0.55;
        const fx = Math.cos(ang) * spread;
        const fy = top + 8 + Math.sin(ang) * 6;
        ctx.fillStyle = crop.color;
        disc(ctx, fx, fy, fruit);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        disc(ctx, fx - 1.4, fy - 1.4, 1.3);
      }
    }
    if (golden) {
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, top - 2, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** A sparkle that twinkles with time; used for ripe and golden crops. */
  function sparkle(x, y, r, time, offset) {
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * 2.4 + offset));
    ctx.save();
    ctx.globalAlpha = tw;
    ctx.fillStyle = '#fff176';
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
    ctx.restore();
  }

  function paintSnail(x, y, time) {
    const wobble = Math.sin(time * 2) * 2;
    ctx.save();
    ctx.translate(x + wobble, y);
    // Body and shell, with two feelers up front.
    ctx.fillStyle = '#a1887f';
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d6e63';
    disc(ctx, -2, -5, 8);
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-2, -5, 4.5, 0.5, Math.PI * 1.7);
    ctx.stroke();
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(10, -4);
    ctx.lineTo(14, -11);
    ctx.moveTo(6, -5);
    ctx.lineTo(8, -12);
    ctx.stroke();
    ctx.fillStyle = '#3e2723';
    disc(ctx, 14, -11, 1.6);
    disc(ctx, 8, -12, 1.6);
    ctx.restore();
  }

  function paintBee(x, y, time, phase) {
    const flap = Math.sin(time * 26 + phase * 9) * 0.5;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(-3, -7 - flap, 6, 3.4, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(3, -7 + flap, 6, 3.4, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fdd835';
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, -4);
    ctx.lineTo(-2, 4);
    ctx.moveTo(2, -4);
    ctx.lineTo(2, 4);
    ctx.stroke();
    ctx.restore();
  }

  function paintScarecrow(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Post, shirt, head and a straw hat.
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 34);
    ctx.moveTo(-13, 14);
    ctx.lineTo(13, 14);
    ctx.stroke();
    ctx.fillStyle = '#fb8c00';
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(11, 8);
    ctx.lineTo(8, 24);
    ctx.lineTo(-8, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d7a86e';
    disc(ctx, 0, 0, 7);
    ctx.fillStyle = '#fdd835';
    ctx.beginPath();
    ctx.moveTo(-9, -3);
    ctx.lineTo(9, -3);
    ctx.lineTo(0, -13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f9a825';
    ctx.fillRect(-11, -4, 22, 3);
    ctx.restore();
  }

  // --- Tool and crop icons ---------------------------------------------------

  function paintCoin(x, y, r) {
    ctx.fillStyle = '#f2b705';
    disc(ctx, x, y, r);
    ctx.fillStyle = '#ffd54f';
    disc(ctx, x, y, r * 0.62);
    ctx.fillStyle = '#b8860b';
    ctx.font = `bold ${Math.round(r * 0.9)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('¢', x, y + 1);
  }

  function paintCan(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#29b6f6';
    roundPath(ctx, -13, -6, 24, 15, 5);
    ctx.fill();
    ctx.strokeStyle = '#0288d1';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-14, -6, 8, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(11, -2);
    ctx.lineTo(22, -9);
    ctx.stroke();
    ctx.fillStyle = '#4fc3f7';
    disc(ctx, 24, -10, 3);
    disc(ctx, 27, -4, 2.4);
    disc(ctx, 22, -3, 2.4);
    ctx.restore();
  }

  function paintBasket(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -2, 12, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#a1887f';
    ctx.beginPath();
    ctx.moveTo(-14, -2);
    ctx.lineTo(14, -2);
    ctx.lineTo(10, 12);
    ctx.lineTo(-10, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(-14, -4, 28, 4);
    ctx.fillStyle = '#e53935';
    disc(ctx, -5, -5, 3.4);
    ctx.fillStyle = '#fdd835';
    disc(ctx, 4, -6, 3.4);
    ctx.restore();
  }

  function paintShovel(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.rotate(-0.6);
    ctx.strokeStyle = '#8d6e63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(0, 8);
    ctx.stroke();
    ctx.fillStyle = '#b0bec5';
    ctx.beginPath();
    ctx.moveTo(-7, 6);
    ctx.lineTo(7, 6);
    ctx.lineTo(0, 18);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function paintCompostPot(x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath();
    ctx.moveTo(-11, -2);
    ctx.lineTo(11, -2);
    ctx.lineTo(8, 12);
    ctx.lineTo(-8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a1887f';
    ctx.fillRect(-12, -5, 24, 4);
    petal(ctx, 0, -6, -0.7, 11, '#66bb6a');
    petal(ctx, 0, -6, 0.7, 11, '#43a047');
    ctx.restore();
  }

  function paintSprinklerIcon(x, y, s, time) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.strokeStyle = '#90a4ae';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(0, -6);
    ctx.stroke();
    ctx.fillStyle = '#78909c';
    disc(ctx, 0, -8, 5);
    ctx.strokeStyle = '#29b6f6';
    ctx.lineWidth = 2.4;
    const spin = time * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(Math.cos(spin) * 10, -8 + Math.sin(spin) * 4 - 4);
    ctx.stroke();
    ctx.fillStyle = '#4fc3f7';
    disc(ctx, -11, 2, 2.2);
    disc(ctx, 11, 3, 2.2);
    disc(ctx, 0, 8, 2.2);
    ctx.restore();
  }

  function paintWeather(weather, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (weather === 'sunny') {
      ctx.strokeStyle = '#f9a825';
      ctx.lineWidth = 2.6;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.lineTo(Math.cos(a) * 17, Math.sin(a) * 17);
        ctx.stroke();
      }
      ctx.fillStyle = '#fdd835';
      disc(ctx, 0, 0, 10);
    } else if (weather === 'rainy') {
      ctx.fillStyle = '#90a4ae';
      disc(ctx, -6, 0, 8);
      disc(ctx, 6, 0, 8);
      disc(ctx, 0, -5, 8);
      ctx.fillStyle = '#29b6f6';
      disc(ctx, -7, 10, 2.2);
      disc(ctx, 0, 12, 2.2);
      disc(ctx, 7, 10, 2.2);
    } else {
      ctx.fillStyle = '#fdd835';
      disc(ctx, -7, -4, 7);
      ctx.fillStyle = '#eceff1';
      disc(ctx, -2, 2, 8);
      disc(ctx, 8, 2, 7);
      disc(ctx, 3, -3, 7);
    }
    ctx.restore();
  }

  /** The icon for the tool or seed the player is holding. */
  function paintHeld(kind, crop, x, y, s, time) {
    if (kind === 'water') paintCan(x, y, s);
    else if (kind === 'harvest') paintBasket(x, y, s);
    else if (kind === 'shovel') paintShovel(x, y, s);
    else if (kind === 'compost') paintCompostPot(x, y, s);
    else if (kind === 'sprinkler') paintSprinklerIcon(x, y, s, time);
    else if (kind === 'seed' && crop) paintCrop(crop, 2, x, y, s * 0.8, false, time);
  }

  function holdingLabel(selected) {
    if (selected.kind === 'seed') return `${CROPS[selected.crop].name} seed`;
    if (selected.kind === 'water') return 'Watering can';
    if (selected.kind === 'harvest') return 'Harvest basket';
    if (selected.kind === 'compost') return 'Compost';
    if (selected.kind === 'shovel') return 'Shovel';
    if (selected.kind === 'sprinkler') return 'Sprinkler';
    return 'Nothing';
  }

  // --- The garden beds -------------------------------------------------------

  function paintBeds(state, ui, time) {
    for (let i = 0; i < state.plots.length; i += 1) {
      const bed = state.plots[i];
      const rect = plotRect(i);
      // Soil: dark when damp, pale when dry, with two furrow lines.
      ctx.fillStyle = isDamp(bed) ? PALETTE.soilDamp : PALETTE.soilDry;
      roundPath(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();
      ctx.strokeStyle = PALETTE.soilEdge;
      ctx.lineWidth = 2;
      roundPath(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.stroke();
      ctx.strokeStyle = isDamp(bed) ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.1)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rect.x + 12, rect.y + 38);
      ctx.lineTo(rect.x + rect.w - 12, rect.y + 38);
      ctx.moveTo(rect.x + 12, rect.y + 76);
      ctx.lineTo(rect.x + rect.w - 12, rect.y + 76);
      ctx.stroke();
      // A blue drop in the corner shows a bed that still holds water.
      if (bed.moisture > 0) {
        ctx.globalAlpha = isDamp(bed) ? 1 : 0.45;
        ctx.fillStyle = '#29b6f6';
        disc(ctx, rect.x + rect.w - 13, rect.y + 13, 4.5);
        ctx.fillStyle = '#b3e5fc';
        disc(ctx, rect.x + rect.w - 14.5, rect.y + 11.5, 1.6);
        ctx.globalAlpha = 1;
      }
      if (bed.crop) {
        const stage = stageOf(bed);
        paintCrop(bed.crop, stage, rect.cx, rect.cy - 4, 1, bed.golden, time);
        if (stage === STAGES - 1) {
          sparkle(rect.cx - 26, rect.cy - 26, 5, time, i * 1.3);
          sparkle(rect.cx + 28, rect.cy - 34, 4, time, i * 2.1);
          sparkle(rect.cx + 24, rect.cy + 6, 4, time, i * 0.7);
        }
        if (bed.golden) {
          sparkle(rect.cx - 18, rect.cy - 40, 5, time, i * 1.7);
          sparkle(rect.cx + 20, rect.cy - 44, 4, time, i * 2.9);
        }
      }
      if (bed.sprinkler) paintBedSprinkler(rect, bed, time);
      if (bed.pest) paintSnail(rect.cx, rect.cy + 22, time);
    }
    // Bees hover over their sunflowers, looping on a small path.
    for (const bee of state.bees) {
      const bx = bee.x + Math.cos(time * 1.6 + bee.phase * 6.28) * 15;
      const by = bee.y + Math.sin(time * 2.2 + bee.phase * 6.28) * 9;
      paintBee(bx, by, time, bee.phase);
    }
    if (state.scarecrow) paintScarecrow(GARDEN.x + 6, GARDEN.y - 22, 1);
  }

  /** A sprinkler on its bed, with a spray of drops while it pulses. */
  function paintBedSprinkler(rect, bed, time) {
    const hx = rect.x + 16;
    const hy = rect.y + 18;
    ctx.strokeStyle = '#90a4ae';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy + 12);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.fillStyle = '#78909c';
    disc(ctx, hx, hy, 5);
    ctx.strokeStyle = '#29b6f6';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + Math.cos(time * 2.2) * 9, hy - 5 + Math.sin(time * 2.2) * 3);
    ctx.stroke();
    if (bed.spray > 0) {
      const done = 1 - bed.spray / 0.6;
      ctx.fillStyle = '#4fc3f7';
      for (let k = 0; k < 6; k += 1) {
        const ang = -Math.PI / 2 + (k - 2.5) * 0.42;
        const dist = 12 + done * 42;
        disc(ctx, hx + Math.cos(ang) * dist, hy + Math.sin(ang) * dist * 0.7 + 6, 2.6);
      }
    }
  }

  /** The hovered bed: a white rim, the held tool, and its tooltip. */
  function paintHover(state, ui, time, screen) {
    const index = ui.hoverPlot;
    if (screen !== SCREEN_PLAY || index < 0 || index >= state.plots.length) return;
    const bed = state.plots[index];
    const rect = plotRect(index);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    roundPath(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 9);
    ctx.stroke();
    const held = state.selected;
    // With a sprinkler in hand, outline the beds it would water.
    if (held.kind === 'sprinkler') {
      const col = index % GARDEN.cols;
      const row = Math.floor(index / GARDEN.cols);
      ctx.strokeStyle = 'rgba(41,182,246,0.8)';
      ctx.lineWidth = 2;
      for (let dc = -SPRINKLER.range; dc <= SPRINKLER.range; dc += 1) {
        for (let dr = -SPRINKLER.range; dr <= SPRINKLER.range; dr += 1) {
          const nc = col + dc;
          const nr = row + dr;
          if (nc < 0 || nc >= GARDEN.cols || nr < 0 || nr >= GARDEN.rows) continue;
          const near = plotRect(nr * GARDEN.cols + nc);
          roundPath(ctx, near.x + 3, near.y + 3, near.w - 6, near.h - 6, 8);
          ctx.stroke();
        }
      }
    }
    if (held.kind === 'seed') {
      // Seeds fall as a little cluster under the cursor.
      if (ui.mouse && ui.mouse.inside) {
        ctx.fillStyle = '#e8d8a8';
        disc(ctx, ui.mouse.x - 5, ui.mouse.y + 4, 2.6);
        disc(ctx, ui.mouse.x + 1, ui.mouse.y + 7, 2.6);
        disc(ctx, ui.mouse.x + 6, ui.mouse.y + 3, 2.6);
      }
    } else {
      ctx.globalAlpha = 0.92;
      paintHeld(held.kind, held.crop, rect.cx, rect.cy - 2, 1.05, time);
      ctx.globalAlpha = 1;
    }
    if (!bed.crop) return;
    const stage = stageOf(bed);
    let tip = `${CROPS[bed.crop].name} · ${STAGE_WORDS[stage]}`;
    tip += isDamp(bed) ? ' · watered' : ' · thirsty — water it!';
    if (bed.golden) tip += ' ✨ Golden';
    if ((CROPS[bed.crop].perennial || 0) > 0 && bed.pickings < CROPS[bed.crop].perennial) tip += ' · grows back';
    ctx.font = `14px ${FONT}`;
    const tw = ctx.measureText(tip).width + 22;
    let tx = rect.cx - tw / 2;
    tx = Math.max(GARDEN.x - 8, Math.min(tx, GARDEN.x + 6 * (GARDEN.plotW + GARDEN.gapX) - tw + 8));
    const below = index < GARDEN.cols * (GARDEN.rows - 1);
    const ty = below ? rect.y + rect.h + 8 : rect.y - 36;
    ctx.fillStyle = 'rgba(61,43,31,0.92)';
    roundPath(ctx, tx, ty, tw, 28, 14);
    ctx.fill();
    write(ctx, tip, tx + 11, ty + 19, `14px ${FONT}`, '#ffffff');
  }

  function paintFx(state) {
    for (const bit of state.particles) {
      const alpha = Math.max(0, bit.life / bit.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = bit.color;
      if (bit.kind === 'leaf') {
        ctx.translate(bit.x, bit.y);
        ctx.rotate(bit.life * 6);
        ctx.beginPath();
        ctx.ellipse(0, 0, bit.size, bit.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (bit.kind === 'spark') {
        sparkle(bit.x, bit.y, bit.size, bit.life * 4, 0);
      } else {
        disc(ctx, bit.x, bit.y, bit.size * 0.7);
      }
      ctx.restore();
    }
    ctx.textAlign = 'center';
    for (const label of state.floats) {
      const alpha = Math.max(0, Math.min(1, label.life / 0.6));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillStyle = 'rgba(61,43,31,0.85)';
      ctx.fillText(label.text, label.x + 1, label.y + 1);
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, label.x, label.y);
      ctx.restore();
    }
  }

  // --- Panels ----------------------------------------------------------------

  function paintPanel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    roundPath(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    roundPath(ctx, x, y, w, h, 12);
    ctx.stroke();
  }

  function paintTopBar(state, ui) {
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(0, 0, FIELD.width, 64);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, 64);
    ctx.lineTo(FIELD.width, 64);
    ctx.stroke();
    // Sprout logo and title.
    ctx.strokeStyle = '#43a047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(28, 46);
    ctx.lineTo(28, 30);
    ctx.stroke();
    petal(ctx, 28, 30, -0.9, 15, '#66bb6a');
    petal(ctx, 28, 30, 0.9, 15, '#43a047');
    write(ctx, 'Bloom & Bounty', 56, 33, `bold 27px ${FONT}`, PALETTE.ink);
    write(ctx, 'a cozy garden game', 56, 53, `13px ${FONT}`, PALETTE.muted);
    // Coins.
    paintCoin(322, 32, 12);
    write(ctx, `Coins ${state.coins}`, 342, 35, `bold 23px ${FONT}`, PALETTE.ink);
    // Season, day dots and the goal bar.
    const season = SEASONS[state.season];
    write(ctx, season.name, 482, 27, `bold 19px ${FONT}`, PALETTE.ink);
    write(ctx, `Day ${state.day} / ${DAYS_PER_SEASON}`, 482, 48, `13px ${FONT}`, PALETTE.muted);
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      ctx.fillStyle = d < state.day ? '#43a047' : '#cfc4ae';
      disc(ctx, 566 + d * 16, 30, 5);
    }
    const goal = season.goal;
    write(ctx, `Season goal ${state.coinsThisSeason}/${goal} coins`, 566, 50, `13px ${FONT}`, PALETTE.muted);
    ctx.fillStyle = '#e8ddc4';
    roundPath(ctx, 745, 42, 120, 10, 5);
    ctx.fill();
    ctx.fillStyle = state.goalMet ? '#43a047' : PALETTE.gold;
    const fill = Math.min(1, state.coinsThisSeason / goal);
    if (fill > 0) {
      roundPath(ctx, 745, 42, Math.max(10, 120 * fill), 10, 5);
      ctx.fill();
    }
    // Weather.
    paintWeather(state.weather, 884, 32, 1);
    write(ctx, state.weather[0].toUpperCase() + state.weather.slice(1), 908, 35, `15px ${FONT}`, PALETTE.ink);
    // Day progress and sound, top right.
    write(ctx, 'Day', 1105, 20, `12px ${FONT}`, PALETTE.muted);
    ctx.fillStyle = '#e8ddc4';
    roundPath(ctx, 1105, 26, 110, 8, 4);
    ctx.fill();
    ctx.fillStyle = '#29b6f6';
    roundPath(ctx, 1105, 26, Math.max(8, 110 * (state.dayTime / DAY_SECONDS)), 8, 4);
    ctx.fill();
    write(ctx, ui.audioMuted ? 'Sound off (M)' : 'Sound on (M)', 1105, 52, `13px ${FONT}`, PALETTE.muted);
  }

  function paintSeedPanel(state) {
    paintPanel(SIDEBAR.x, SIDEBAR.y, SIDEBAR.w, LAYOUT.seedsPanelH);
    write(ctx, 'Seeds — click to plant', SIDEBAR.x + 14, SIDEBAR.y + 26, `bold 16px ${FONT}`, PALETTE.ink);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(SIDEBAR.x + 12, SIDEBAR.y + 36);
    ctx.lineTo(SIDEBAR.x + SIDEBAR.w - 12, SIDEBAR.y + 36);
    ctx.stroke();
    for (let i = 0; i < CROP_IDS.length; i += 1) {
      const id = CROP_IDS[i];
      const crop = CROPS[id];
      const y = SIDEBAR.y + LAYOUT.seedsListY + i * LAYOUT.seedsRowH;
      if (state.selected.kind === 'seed' && state.selected.crop === id) {
        ctx.strokeStyle = '#43a047';
        ctx.lineWidth = 2.5;
        roundPath(ctx, SIDEBAR.x + 4, y + 2, SIDEBAR.w - 8, LAYOUT.seedsRowH - 4, 9);
        ctx.stroke();
      }
      paintCrop(id, 3, SIDEBAR.x + 32, y + 16, 0.42, false, 0);
      write(ctx, crop.name, SIDEBAR.x + 56, y + 18, `bold 15px ${FONT}`, PALETTE.ink);
      write(ctx, `own ${state.seeds[id] || 0} · ${crop.seedCost} coins`, SIDEBAR.x + 56, y + 36, `12px ${FONT}`, PALETTE.muted);
      write(ctx, String(i + 1), SIDEBAR.x + SIDEBAR.w - 16, y + 23, `13px ${FONT}`, PALETTE.muted, 'right');
    }
  }

  function paintToolPanel(state) {
    paintPanel(SIDEBAR.x, LAYOUT.toolsPanelY, SIDEBAR.w, LAYOUT.toolsPanelH);
    write(ctx, 'Tools', SIDEBAR.x + 14, LAYOUT.toolsPanelY + 26, `bold 16px ${FONT}`, PALETTE.ink);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(SIDEBAR.x + 12, LAYOUT.toolsPanelY + 36);
    ctx.lineTo(SIDEBAR.x + SIDEBAR.w - 12, LAYOUT.toolsPanelY + 36);
    ctx.stroke();
    const rows = [
      { kind: 'water', name: TOOLS.water.name, key: TOOLS.water.key },
      { kind: 'harvest', name: TOOLS.harvest.name, key: TOOLS.harvest.key },
      { kind: 'shovel', name: 'Shovel / shoo', key: TOOLS.shovel.key },
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const y = LAYOUT.toolsPanelY + LAYOUT.toolsListY + i * LAYOUT.toolsRowH;
      if (state.selected.kind === row.kind) {
        ctx.strokeStyle = '#1e88e5';
        ctx.lineWidth = 2.5;
        roundPath(ctx, SIDEBAR.x + 4, y + 2, SIDEBAR.w - 8, LAYOUT.toolsRowH - 4, 9);
        ctx.stroke();
      }
      paintHeld(row.kind, null, SIDEBAR.x + 32, y + 22, 0.85, 0);
      write(ctx, row.name, SIDEBAR.x + 56, y + 18, `bold 15px ${FONT}`, PALETTE.ink);
      write(ctx, `key ${row.key}`, SIDEBAR.x + 56, y + 36, `12px ${FONT}`, PALETTE.muted);
    }
  }

  function paintOrdersPanel(state) {
    paintPanel(ORDERS_PANEL.x, ORDERS_PANEL.y, ORDERS_PANEL.w, LAYOUT.ordersPanelH);
    write(ctx, 'Market orders', ORDERS_PANEL.x + 14, ORDERS_PANEL.y + 26, `bold 16px ${FONT}`, PALETTE.ink);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ORDERS_PANEL.x + 12, ORDERS_PANEL.y + 36);
    ctx.lineTo(ORDERS_PANEL.x + ORDERS_PANEL.w - 12, ORDERS_PANEL.y + 36);
    ctx.stroke();
    for (let i = 0; i < state.orders.length; i += 1) {
      const order = state.orders[i];
      const crop = CROPS[order.crop];
      const y = ORDERS_PANEL.y + LAYOUT.ordersListY + i * LAYOUT.orderRowH;
      const have = (state.basket[order.crop] || 0) + (state.basketGolden[order.crop] || 0);
      const ready = have >= order.qty;
      ctx.fillStyle = ready ? '#f1f8e9' : '#fffdf6';
      roundPath(ctx, ORDERS_PANEL.x + 8, y, ORDERS_PANEL.w - 16, LAYOUT.orderRowH - 8, 10);
      ctx.fill();
      ctx.strokeStyle = ready ? '#aed581' : '#e3d3a8';
      ctx.lineWidth = 1.5;
      roundPath(ctx, ORDERS_PANEL.x + 8, y, ORDERS_PANEL.w - 16, LAYOUT.orderRowH - 8, 10);
      ctx.stroke();
      paintCrop(order.crop, 3, ORDERS_PANEL.x + 32, y + 32, 0.5, false, 0);
      write(ctx, `${order.qty}× ${crop.name}`, ORDERS_PANEL.x + 58, y + 26, `bold 15px ${FONT}`, PALETTE.ink);
      write(ctx, `have ${have}/${order.qty}`, ORDERS_PANEL.x + 58, y + 46, `12px ${FONT}`, PALETTE.muted);
      paintCoin(ORDERS_PANEL.x + 64, y + 64, 7);
      write(ctx, `${order.reward} coins`, ORDERS_PANEL.x + 76, y + 68, `bold 13px ${FONT}`, PALETTE.ink);
      if (ready) {
        write(ctx, '✓', ORDERS_PANEL.x + ORDERS_PANEL.w - 24, y + 30, `bold 18px ${FONT}`, '#43a047', 'center');
        write(ctx, 'Deliver', ORDERS_PANEL.x + ORDERS_PANEL.w - 10, y + 52, `11px ${FONT}`, '#43a047', 'right');
      } else {
        write(ctx, '—', ORDERS_PANEL.x + ORDERS_PANEL.w - 24, y + 42, `bold 16px ${FONT}`, PALETTE.muted, 'center');
      }
    }
  }

  function paintShopPanel(state) {
    paintPanel(SHOP_PANEL.x, SHOP_PANEL.y, SHOP_PANEL.w, LAYOUT.shopPanelH);
    write(ctx, 'Garden shop', SHOP_PANEL.x + 14, SHOP_PANEL.y + 26, `bold 16px ${FONT}`, PALETTE.ink);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(SHOP_PANEL.x + 12, SHOP_PANEL.y + 36);
    ctx.lineTo(SHOP_PANEL.x + SHOP_PANEL.w - 12, SHOP_PANEL.y + 36);
    ctx.stroke();
    const rows = [
      {
        kind: 'compost', icon: 'compost',
        title: `${SHOP.compost.name} · ${SHOP.compost.cost} coins`,
        sub: 'click a crop: +45% growth',
      },
      {
        kind: 'scarecrow', icon: 'scarecrow',
        title: state.scarecrow ? 'Scarecrow · owned' : `${SHOP.scarecrow.name} · ${SHOP.scarecrow.cost} coins`,
        sub: state.scarecrow ? 'snails visit far less' : 'click to buy: fewer snails',
        owned: state.scarecrow,
      },
      {
        kind: 'sprinkler', icon: 'sprinkler',
        title: `${SHOP.sprinkler.name} · ${SHOP.sprinkler.cost} coins`,
        sub: 'click a bed: waters neighbours',
      },
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const y = SHOP_PANEL.y + LAYOUT.shopListY + i * LAYOUT.shopRowH;
      if ((row.kind === 'compost' && state.selected.kind === 'compost')
        || (row.kind === 'sprinkler' && state.selected.kind === 'sprinkler')) {
        ctx.strokeStyle = '#1e88e5';
        ctx.lineWidth = 2.5;
        roundPath(ctx, SHOP_PANEL.x + 4, y + 2, SHOP_PANEL.w - 8, LAYOUT.shopRowH - 4, 9);
        ctx.stroke();
      }
      const ix = SHOP_PANEL.x + 30;
      const iy = y + LAYOUT.shopRowH / 2;
      if (row.icon === 'compost') paintCompostPot(ix, iy, 0.9);
      else if (row.icon === 'scarecrow') paintScarecrow(ix, iy + 4, 0.62);
      else paintSprinklerIcon(ix, iy, 0.9, 0);
      write(ctx, row.title, SHOP_PANEL.x + 58, y + 18, `bold 14px ${FONT}`, row.owned ? '#43a047' : PALETTE.ink);
      write(ctx, row.sub, SHOP_PANEL.x + 58, y + 35, `11px ${FONT}`, PALETTE.muted);
    }
    const goal = SEASONS[state.season].goal;
    if (state.goalMet) {
      write(ctx, 'Season goal met! +30 bonus.', SHOP_PANEL.x + 14, SHOP_PANEL.y + LAYOUT.shopPanelH - 12, `bold 12px ${FONT}`, '#43a047');
    } else {
      write(ctx, `Goal: ${state.coinsThisSeason}/${goal} coins this season`, SHOP_PANEL.x + 14, SHOP_PANEL.y + LAYOUT.shopPanelH - 12, `12px ${FONT}`, PALETTE.muted);
    }
  }

  function paintBottomBar(state) {
    ctx.fillStyle = '#fdf6e3';
    ctx.fillRect(0, BOTTOM_BAR.y, FIELD.width, BOTTOM_BAR.h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, BOTTOM_BAR.y);
    ctx.lineTo(FIELD.width, BOTTOM_BAR.y);
    ctx.stroke();
    // The harvest basket, with one icon per crop type it holds.
    paintBasket(34, 668, 1);
    write(ctx, 'Basket', 62, 652, `bold 15px ${FONT}`, PALETTE.ink);
    let bx = 62;
    let any = false;
    for (const id of CROP_IDS) {
      const count = (state.basket[id] || 0) + (state.basketGolden[id] || 0);
      if (count === 0) continue;
      any = true;
      paintCrop(id, 3, bx + 8, 660, 0.34, (state.basketGolden[id] || 0) > 0, 0);
      write(ctx, `×${count}`, bx + 22, 676, `bold 13px ${FONT}`, (state.basketGolden[id] || 0) > 0 ? '#b8860b' : PALETTE.ink);
      bx += 56;
    }
    if (!any) write(ctx, 'empty — harvest ripe crops', 62, 674, `13px ${FONT}`, PALETTE.muted);
    // Sell all and end day.
    const value = CROP_IDS.reduce((sum, id) => sum
      + plotValue({ crop: id, golden: false }) * (state.basket[id] || 0)
      + plotValue({ crop: id, golden: true }) * (state.basketGolden[id] || 0), 0);
    const sell = LAYOUT.sellBtn;
    ctx.fillStyle = value > 0 ? '#43a047' : '#bcae9c';
    roundPath(ctx, sell.x, sell.y, sell.w, sell.h, 10);
    ctx.fill();
    const sellLabel = value > 0 ? `Sell all +${value}` : 'Sell all';
    ctx.font = `bold 16px ${FONT}`;
    const sellWidth = ctx.measureText(sellLabel).width;
    const sellTotal = value > 0 ? sellWidth + 22 : sellWidth;
    const sellX = sell.x + (sell.w - sellTotal) / 2;
    if (value > 0) paintCoin(sellX + 9, sell.y + 22, 9);
    write(ctx, sellLabel, sellX + (value > 0 ? 22 : 0), sell.y + 28, `bold 16px ${FONT}`, '#ffffff');
    const end = LAYOUT.endDayBtn;
    ctx.fillStyle = '#5d4037';
    roundPath(ctx, end.x, end.y, end.w, end.h, 10);
    ctx.fill();
    write(ctx, 'End day (N)', end.x + end.w / 2, end.y + 28, `bold 16px ${FONT}`, '#ffffff', 'center');
    // What the player is holding, a hint, and the latest toast.
    write(ctx, `Holding: ${holdingLabel(state.selected)}`, 730, 652, `bold 15px ${FONT}`, PALETTE.ink);
    write(ctx, 'Click a bed to use it · 1–6 seeds · Q water · E harvest · C compost · B sprinkler · X shovel · P pause', 730, 674, `13px ${FONT}`, PALETTE.muted);
    if (state.toasts.length > 0) {
      write(ctx, state.toasts[0], 730, 694, `13px ${FONT}`, PALETTE.muted);
    }
    // How many crops are ripe, in gold, top right.
    let ripe = 0;
    for (const bed of state.plots) {
      if (bed.crop && stageOf(bed) === STAGES - 1) ripe += 1;
    }
    if (ripe > 0) {
      write(ctx, ripe === 1 ? '1 crop ripe — harvest it!' : `${ripe} crops ripe — harvest them!`, 1262, 652, `bold 15px ${FONT}`, '#b8860b', 'right');
    }
  }

  // --- Banners and full-screen panels -----------------------------------------

  function paintDayBanner(state) {
    let title = '';
    let sub = '';
    let alpha = 0;
    if (state.seasonFlash > 0.25) {
      title = `${SEASONS[state.season].name} has begun`;
      sub = 'A fresh season in the garden';
      alpha = Math.min(1, state.seasonFlash);
    } else if (state.dayFlash > 0) {
      title = `${SEASONS[state.season].name} · Day ${state.day} of ${DAYS_PER_SEASON}`;
      sub = 'A fresh day in the garden';
      alpha = Math.min(1, state.dayFlash);
    } else {
      return;
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(61,43,31,0.78)';
    roundPath(ctx, FIELD.width / 2 - 180, 96, 360, 58, 14);
    ctx.fill();
    write(ctx, title, FIELD.width / 2, 120, `bold 20px ${FONT}`, '#ffffff', 'center');
    write(ctx, sub, FIELD.width / 2, 142, `14px ${FONT}`, '#ffe0b2', 'center');
    ctx.restore();
  }

  function paintCenterPanel(title, lines, prompt) {
    ctx.fillStyle = 'rgba(61,43,31,0.45)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const shown = lines.filter((line) => line);
    const h = 150 + shown.length * 32;
    const x = FIELD.width / 2 - 330;
    const y = 350 - h / 2;
    ctx.fillStyle = PALETTE.panel;
    roundPath(ctx, x, y, 660, h, 20);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    roundPath(ctx, x, y, 660, h, 20);
    ctx.stroke();
    write(ctx, title, FIELD.width / 2, y + 62, `bold 38px ${FONT}`, PALETTE.ink, 'center');
    let ly = y + 108;
    for (const line of shown) {
      write(ctx, line, FIELD.width / 2, ly, `18px ${FONT}`, PALETTE.muted, 'center');
      ly += 32;
    }
    write(ctx, prompt, FIELD.width / 2, y + h - 26, `bold 18px ${FONT}`, '#43a047', 'center');
  }

  function paintScreen(state, screen, best, ui) {
    if (screen === SCREEN_TITLE) {
      paintCenterPanel('Bloom & Bounty', [
        'Plant seeds, water them, chase off snails,',
        'harvest ripe crops and sell them at the market.',
        'Golden sprouts pay triple — and blueberry bushes keep on giving!',
      ], `Click or press Space to start · Best ${best}`);
    } else if (screen === SCREEN_PAUSED) {
      paintCenterPanel('Paused', [
        'The garden waits for you.',
      ], 'Press P or click to keep gardening');
    } else if (screen === SCREEN_SUMMARY) {
      const season = SEASONS[ui.summarySeason || 0];
      paintCenterPanel(`${season.name} complete!`, [
        `Coins earned this season: ${ui.summaryCoins || 0}`,
        `Harvests so far: ${state.stats.harvested} · Snails shooed: ${state.stats.pestsShooed}`,
        ui.summaryGoalMet ? 'Season goal met — +30 bonus coins!' : 'Season goal missed — the garden still grew.',
      ], 'Click or press Space for the next season');
    } else if (screen === SCREEN_OVER) {
      const score = state.totalEarned + state.stats.harvested * 2;
      paintCenterPanel('A year in the garden!', [
        `Final score: ${score} · Coins earned: ${state.totalEarned}`,
        `Crops harvested: ${state.stats.harvested} · Seeds planted: ${state.stats.planted}`,
        score >= best ? 'A new best score!' : '',
      ], 'Click or press Space to plant a new year');
    }
  }

  // --- The frame --------------------------------------------------------------

  function draw(state, screen, best, ui, time) {
    const ratio = window.devicePixelRatio || 1;
    const cw = canvas.width / ratio;
    const ch = canvas.height / ratio;
    view.scale = Math.min(cw / FIELD.width, ch / FIELD.height);
    view.ox = (cw - FIELD.width * view.scale) / 2;
    view.oy = (ch - FIELD.height * view.scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale * ratio, 0, 0, view.scale * ratio, view.ox * ratio, view.oy * ratio);
    paintSky(state, time);
    paintGrass();
    paintBeds(state, ui, time);
    paintHover(state, ui, time, screen);
    paintFx(state);
    paintTopBar(state, ui);
    paintSeedPanel(state);
    paintToolPanel(state);
    paintOrdersPanel(state);
    paintShopPanel(state);
    paintBottomBar(state);
    paintDayBanner(state);
    if (screen !== SCREEN_PLAY) paintScreen(state, screen, best, ui);
  }

  return { draw, resize };
}
