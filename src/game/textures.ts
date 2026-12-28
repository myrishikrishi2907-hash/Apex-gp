import * as THREE from 'three';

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

export function createAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle rubbered racing line
  const grad = ctx.createLinearGradient(0, 0, 512, 0);
  grad.addColorStop(0, 'rgba(20, 22, 27, 0.25)');
  grad.addColorStop(0.28, 'rgba(18, 20, 24, 0.08)');
  grad.addColorStop(0.5, 'rgba(12, 13, 16, 0.34)');
  grad.addColorStop(0.72, 'rgba(18, 20, 24, 0.08)');
  grad.addColorStop(1, 'rgba(20, 22, 27, 0.25)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Fine mineral grain noise
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 38 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 6}, 0.22)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // White edge track-limit lines
  ctx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  ctx.fillRect(14, 0, 9, 512);
  ctx.fillRect(489, 0, 9, 512);

  // Subtle dashed center reference
  ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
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

export function createGrassTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 512);
  const stripeW = 64;
  for (let x = 0; x < 512; x += stripeW) {
    ctx.fillStyle = (x / stripeW) % 2 === 0 ? '#2f6d3f' : '#296037';
    ctx.fillRect(x, 0, stripeW, 512);
  }
  // Subtle organic turf variation
  for (let i = 0; i < 8000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 88 + Math.floor(Math.random() * 44);
    ctx.fillStyle = `rgba(${34 + Math.floor(Math.random() * 18)}, ${g}, ${44 + Math.floor(Math.random() * 16)}, 0.16)`;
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

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#1e4f8a');
  grad.addColorStop(0.32, '#4a89c7');
  grad.addColorStop(0.5, '#9ec5e6');
  grad.addColorStop(0.56, '#d9e8f5');
  grad.addColorStop(1, '#c8dce8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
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
