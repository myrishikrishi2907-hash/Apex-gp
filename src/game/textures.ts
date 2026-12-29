import * as THREE from 'three';
import { WEATHER_CONFIGS, type WeatherId } from './types';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  wrap = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createAsphaltTexture(
  maxAnisotropy: number,
  weather: WeatherId = 'pleasant'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);

  const baseFill: Record<WeatherId, string> = {
    pleasant: '#2d3138',
    hot: '#433f3b',
    wet: '#1d222b',
    sunset: '#362e34',
    fog: '#49505a',
    night: '#1b202b',
    snow: '#4f5866',
  };
  ctx.fillStyle = baseFill[weather];
  ctx.fillRect(0, 0, 512, 512);

  // Rubbered racing line (glossy dark in wet/night, warm dusty in hot)
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  if (weather === 'wet') {
    grad.addColorStop(0, 'rgba(12, 18, 28, 0.45)');
    grad.addColorStop(0.28, 'rgba(18, 26, 38, 0.16)');
    grad.addColorStop(0.5, 'rgba(8, 12, 20, 0.56)');
    grad.addColorStop(0.72, 'rgba(18, 26, 38, 0.16)');
    grad.addColorStop(1, 'rgba(12, 18, 28, 0.45)');
  } else if (weather === 'hot') {
    grad.addColorStop(0, 'rgba(92, 74, 52, 0.28)');
    grad.addColorStop(0.3, 'rgba(30, 26, 22, 0.08)');
    grad.addColorStop(0.5, 'rgba(18, 16, 15, 0.34)');
    grad.addColorStop(0.7, 'rgba(30, 26, 22, 0.08)');
    grad.addColorStop(1, 'rgba(92, 74, 52, 0.28)');
  } else {
    grad.addColorStop(0, 'rgba(20, 22, 27, 0.25)');
    grad.addColorStop(0.28, 'rgba(18, 20, 24, 0.08)');
    grad.addColorStop(0.5, 'rgba(12, 13, 16, 0.34)');
    grad.addColorStop(0.72, 'rgba(18, 20, 24, 0.08)');
    grad.addColorStop(1, 'rgba(20, 22, 27, 0.25)');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine mineral grain noise
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade =
      weather === 'snow'
        ? 85 + Math.floor(Math.random() * 55)
        : weather === 'hot'
        ? 58 + Math.floor(Math.random() * 34)
        : weather === 'wet' || weather === 'night'
        ? 22 + Math.floor(Math.random() * 24)
        : 38 + Math.floor(Math.random() * 28);
    ctx.fillStyle =
      weather === 'hot'
        ? `rgba(${shade + 8}, ${shade + 2}, ${shade - 4}, 0.24)`
        : weather === 'snow'
        ? `rgba(${shade}, ${shade + 6}, ${shade + 14}, 0.22)`
        : `rgba(${shade}, ${shade + 2}, ${shade + 6}, 0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Wet rain puddles & streaks
  if (weather === 'wet') {
    for (let i = 0; i < 16; i++) {
      const px = 40 + Math.random() * 432;
      const py = Math.random() * 512;
      const rx = 20 + Math.random() * 46;
      const ry = 35 + Math.random() * 68;
      const pGrad = ctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
      pGrad.addColorStop(0, 'rgba(130, 175, 225, 0.34)');
      pGrad.addColorStop(0.6, 'rgba(70, 108, 152, 0.18)');
      pGrad.addColorStop(1, 'rgba(30, 44, 62, 0)');
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Fine rain ripple streaks
    ctx.fillStyle = 'rgba(186, 214, 244, 0.14)';
    for (let i = 0; i < 90; i++) {
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 16 + Math.random() * 24);
    }
  }

  // Hot heat cracks & sunlit dusty shoulder patches
  if (weather === 'hot') {
    ctx.strokeStyle = 'rgba(34, 24, 18, 0.35)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      let cx = Math.random() * 512;
      let cy = Math.random() * 512;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (Math.random() - 0.5) * 32;
        cy += 10 + Math.random() * 20;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    const dustLeft = ctx.createLinearGradient(0, 0, 95, 0);
    dustLeft.addColorStop(0, 'rgba(217, 178, 114, 0.34)');
    dustLeft.addColorStop(1, 'rgba(217, 178, 114, 0)');
    ctx.fillStyle = dustLeft;
    ctx.fillRect(0, 0, 95, 512);
    const dustRight = ctx.createLinearGradient(512, 0, 417, 0);
    dustRight.addColorStop(0, 'rgba(217, 178, 114, 0.34)');
    dustRight.addColorStop(1, 'rgba(217, 178, 114, 0)');
    ctx.fillStyle = dustRight;
    ctx.fillRect(417, 0, 95, 512);
  }

  // Snow & frost patches clinging to edges and across track
  if (weather === 'snow') {
    const snowLeft = ctx.createLinearGradient(0, 0, 140, 0);
    snowLeft.addColorStop(0, 'rgba(235, 244, 255, 0.78)');
    snowLeft.addColorStop(0.55, 'rgba(215, 232, 248, 0.35)');
    snowLeft.addColorStop(1, 'rgba(215, 232, 248, 0)');
    ctx.fillStyle = snowLeft;
    ctx.fillRect(0, 0, 140, 512);
    const snowRight = ctx.createLinearGradient(512, 0, 372, 0);
    snowRight.addColorStop(0, 'rgba(235, 244, 255, 0.78)');
    snowRight.addColorStop(0.55, 'rgba(215, 232, 248, 0.35)');
    snowRight.addColorStop(1, 'rgba(215, 232, 248, 0)');
    ctx.fillStyle = snowRight;
    ctx.fillRect(372, 0, 140, 512);
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = `rgba(241, 248, 255, ${0.15 + Math.random() * 0.3})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 3 + Math.random() * 5, 2 + Math.random() * 4);
    }
  }

  // Sunset warm rim glow along asphalt
  if (weather === 'sunset') {
    ctx.fillStyle = 'rgba(245, 138, 82, 0.1)';
    ctx.fillRect(0, 0, 512, 512);
  }

  // Night floodlit specular center ribbon
  if (weather === 'night') {
    const flood = ctx.createLinearGradient(0, 0, 512, 0);
    flood.addColorStop(0, 'rgba(255,255,255,0)');
    flood.addColorStop(0.5, 'rgba(180, 212, 255, 0.12)');
    flood.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = flood;
    ctx.fillRect(0, 0, 512, 512);
  }

  // High-contrast edge track-limit lines
  ctx.fillStyle =
    weather === 'night' || weather === 'fog' || weather === 'wet'
      ? 'rgba(255, 255, 255, 0.96)'
      : weather === 'hot'
      ? 'rgba(255, 246, 224, 0.92)'
      : 'rgba(241, 245, 249, 0.88)';
  ctx.fillRect(14, 0, 9, 512);
  ctx.fillRect(489, 0, 9, 512);

  // Subtle dashed center reference
  ctx.fillStyle =
    weather === 'fog' || weather === 'night'
      ? 'rgba(226, 232, 240, 0.42)'
      : 'rgba(226, 232, 240, 0.25)';
  for (let y = 0; y < 512; y += 64) {
    ctx.fillRect(253, y, 6, 30);
  }

  return finalizeTexture(canvas, maxAnisotropy, 1, 1);
}

export function createKerbTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const stripeCount = 4;
  const h = 256 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f1f5f9';
    ctx.fillRect(0, i * h, 256, h);
    // Subtle bevel shadow between blocks
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(0, i * h, 256, 4);
  }
  // Light tyre scuffing
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = 'rgba(25,25,28,0.1)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 8, 2);
  }
  return finalizeTexture(canvas, maxAnisotropy, 1, 1);
}

export function createGrassTexture(
  maxAnisotropy: number,
  weather: WeatherId = 'pleasant'
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const palettes: Record<WeatherId, [string, string, [number, number, number]]> = {
    pleasant: ['#2f6d3f', '#296037', [34, 88, 44]],
    hot: ['#7d7c3f', '#6e6c34', [112, 108, 46]],
    wet: ['#1e4c30', '#183f28', [22, 62, 38]],
    sunset: ['#495836', '#3f4c2e', [72, 78, 42]],
    fog: ['#4f655c', '#455951', [70, 92, 82]],
    night: ['#1a3533', '#142b2a', [20, 48, 46]],
    snow: ['#d5e4f2', '#c3d5e6', [218, 232, 246]],
  };
  const [c1, c2, [rBase, gBase, bBase]] = palettes[weather];
  const stripeW = 64;
  for (let x = 0; x < 512; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? c1 : c2;
    ctx.fillRect(x, 0, stripeW, 512);
  }
  // Organic turf / snow variation
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const delta = Math.floor(Math.random() * 32) - 10;
    ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, rBase + delta))}, ${Math.max(
      0,
      Math.min(255, gBase + delta)
    )}, ${Math.max(0, Math.min(255, bBase + delta))}, 0.18)`;
    ctx.fillRect(x, y, 3, 3);
  }
  return finalizeTexture(canvas, maxAnisotropy, 28, 28);
}

export function createCheckeredTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createPitBoxTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 384);
  ctx.fillStyle = '#3b3f46';
  ctx.fillRect(0, 0, 256, 384);

  // Outer yellow frame
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 220, 348);

  // Corner stop bars
  ctx.fillStyle = '#facc15';
  ctx.fillRect(36, 70, 184, 14);
  ctx.fillRect(36, 300, 184, 14);

  // Stencil text
  ctx.save();
  ctx.translate(128, 192);
  ctx.fillStyle = '#facc15';
  ctx.font = 'bold 72px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIT', 0, 0);
  ctx.restore();

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createDrsBoardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, 496, 112);

  ctx.fillStyle = '#34d399';
  ctx.font = '800 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('DRS ZONE', 256, 66);

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  const grad = ctx.createRadialGradient(64, 128, 10, 64, 128, 62);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.save();
  ctx.scale(1, 2);
  ctx.translate(0, -64);
  ctx.fillRect(0, 0, 128, 256);
  ctx.restore();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyDomeTexture(weather: WeatherId = 'pleasant'): THREE.CanvasTexture {
  const cfg = WEATHER_CONFIGS[weather];
  const [canvas, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, cfg.skyTop);
  grad.addColorStop(0.32, cfg.skyMid);
  grad.addColorStop(0.5, cfg.skyHorizon);
  grad.addColorStop(0.56, cfg.skyGround);
  grad.addColorStop(1, cfg.skyGround);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  if (weather === 'night') {
    ctx.fillStyle = 'rgba(240, 248, 255, 0.85)';
    for (let i = 0; i < 48; i++) {
      ctx.fillRect(Math.random() * 64, Math.random() * 210, 1.5, 1.5);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function drawGarageSign(
  canvas: HTMLCanvasElement,
  teamName: string,
  teamNumber: string,
  primaryColor: string,
  accentColor: string
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);

  // Team livery top & bottom accent bands
  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, w, 20);
  ctx.fillRect(0, h - 14, w, 14);

  // Number box on left
  ctx.fillStyle = primaryColor;
  ctx.fillRect(28, 34, 130, h - 62);
  ctx.fillStyle = accentColor;
  ctx.font = '800 56px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`#${teamNumber || '1'}`, 93, h / 2 + 4);

  // Team name
  const display = (teamName.trim() || 'APEX RACING').toUpperCase().slice(0, 22);
  ctx.fillStyle = '#f8fafc';
  ctx.font = display.length > 15 ? '800 44px sans-serif' : '800 56px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(display, 186, h / 2 + 3);
}

export function createGarageSignTexture(
  teamName: string,
  teamNumber: string,
  primaryColor: string,
  accentColor: string,
  maxAnisotropy: number
): { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture } {
  const [canvas] = makeCanvas(1024, 160);
  drawGarageSign(canvas, teamName, teamNumber, primaryColor, accentColor);
  const texture = finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
  return { canvas, texture };
}

export function createLollipopTexture(label: string, bg: string, fg: string): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#111827';
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.font = '800 32px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 64, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createPodiumNumberTexture(
  place: 1 | 2 | 3,
  accent: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#11161f';
  ctx.fillRect(0, 0, 256, 256);

  // Outer trim frame
  ctx.strokeStyle = accent;
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 236, 236);

  // Subtle corner stripes
  ctx.fillStyle = accent;
  ctx.fillRect(10, 10, 236, 22);

  // Bold place number
  ctx.fillStyle = accent;
  ctx.font = '900 132px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(place), 128, 134);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 28px sans-serif';
  ctx.fillText(place === 1 ? 'WINNER' : place === 2 ? 'SECOND' : 'THIRD', 128, 212);

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}

export function createPodiumBackdropTexture(
  winnerName: string,
  primaryColor: string,
  accentColor: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 384);
  const bg = ctx.createLinearGradient(0, 0, 0, 384);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#1e293b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 384);

  // Diagonal checkered accent bars on left & right
  for (let side = 0; side < 2; side++) {
    const startX = side === 0 ? 0 : 896;
    for (let r = 0; r < 12; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(248,250,252,0.16)' : 'rgba(15,23,42,0.3)';
        ctx.fillRect(startX + c * 32, r * 32, 32, 32);
      }
    }
  }

  // Winner team color bars
  ctx.fillStyle = primaryColor;
  ctx.fillRect(0, 0, 1024, 24);
  ctx.fillRect(0, 360, 1024, 24);
  ctx.fillStyle = accentColor;
  ctx.fillRect(128, 24, 768, 8);

  // Title text
  ctx.fillStyle = '#facc15';
  ctx.font = '800 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('APEX GP 3D · CHAMPIONSHIP PODIUM', 512, 106);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 76px sans-serif';
  ctx.fillText(winnerName.toUpperCase().slice(0, 18), 512, 198);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '700 32px sans-serif';
  ctx.fillText('P1   ·   P2   ·   P3', 512, 286);

  return finalizeTexture(canvas, maxAnisotropy, 1, 1, false);
}
