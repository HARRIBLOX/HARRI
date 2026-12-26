import * as THREE from 'three';
import type { DiscChapter, ThemeMode } from './discs';

/**
 * Generates high-resolution bespoke optical disc cover artwork on offscreen canvas.
 * Zero external texture requests; sharp at grazing camera angles via max anisotropy.
 */
export function createDiscArtworkTexture(
  disc: DiscChapter,
  theme: ThemeMode,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const accent = theme === 'asuka' ? disc.accentHexAsuka : disc.accentHexRei;
  const secondary = theme === 'asuka' ? disc.secondaryHexAsuka : disc.secondaryHexRei;
  const bg = theme === 'asuka' ? '#0b0506' : '#050b16';
  const cx = size / 2;
  const cy = size / 2;

  // Base plate
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Radial atmospheric base
  const rad = ctx.createRadialGradient(cx, cy * 0.72, 60, cx, cy, 560);
  rad.addColorStop(0, `${accent}30`);
  rad.addColorStop(0.45, `${accent}0e`);
  rad.addColorStop(1, '#020204');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Distinct per-disc graphic composition (never identical!)
  ctx.save();
  switch (disc.artStyle) {
    case 'human': {
      // Fragmented geometric mirror portrait arcs + crosshairs
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(a);
        ctx.strokeStyle = i % 3 === 0 ? `${accent}aa` : 'rgba(255,255,255,0.22)';
        ctx.lineWidth = i % 3 === 0 ? 3 : 1;
        ctx.beginPath();
        ctx.moveTo(155, 0);
        ctx.lineTo(395 + (i % 2) * 55, (i % 2 === 0 ? 1 : -1) * 40);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = secondary;
      ctx.globalAlpha = 0.25;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 290, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 380, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.globalAlpha = 1;
      break;
    }

    case 'machine': {
      // Silicon PCB traces + architectural die geometry
      ctx.strokeStyle = `${accent}66`;
      ctx.lineWidth = 2;
      for (let r = 180; r <= 440; r += 34) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, r * 0.02, r * 0.02 + Math.PI * 1.1);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 18; i++) {
        const y = 120 + i * 46;
        ctx.beginPath();
        ctx.moveTo(90, y);
        ctx.lineTo(320 + (i % 3) * 140, y);
        ctx.lineTo(360 + (i % 3) * 140, y + 22);
        ctx.stroke();
      }
      // Subtle IC grid block
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(cx - 210, cy - 210, 420, 420);
      break;
    }

    case 'unit01': {
      // Industrial hazard diagonal bars + technical ticks
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = accent;
      for (let x = -400; x < size + 400; x += 68) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 28, 0);
        ctx.lineTo(x - 180, 260);
        ctx.lineTo(x - 208, 260);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // Concentric signal radar rings
      for (let r = 160; r <= 450; r += 58) {
        ctx.strokeStyle = r === 334 ? accent : 'rgba(255,255,255,0.18)';
        ctx.lineWidth = r === 334 ? 3 : 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }

    case 'harrdns': {
      // Bold typographic grid blocks
      ctx.fillStyle = accent;
      ctx.fillRect(0, size * 0.62, size, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(88, 96, size - 176, size * 0.42);
      ctx.font = '700 184px "Barlow Condensed", sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.textAlign = 'center';
      ctx.fillText('HARRDNS', cx, 320);
      break;
    }

    case 'bloxwatch': {
      // Layered aperture geometry
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 6 + 0.12);
        ctx.strokeStyle = i === 0 ? accent : 'rgba(255,255,255,0.28)';
        ctx.lineWidth = i === 0 ? 4 : 1.5;
        ctx.strokeRect(-260 + i * 16, -260 + i * 16, 520 - i * 32, 520 - i * 32);
        ctx.restore();
      }
      break;
    }

    case 'blender': {
      // Studio specular caustic rings + wireframe meridian
      const ringGrad = ctx.createLinearGradient(120, 120, 900, 900);
      ringGrad.addColorStop(0, '#ffffffaa');
      ringGrad.addColorStop(0.5, accent);
      ringGrad.addColorStop(1, 'rgba(255,255,255,0.12)');
      ctx.strokeStyle = ringGrad;
      for (let i = 0; i < 12; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i / 12) * Math.PI);
        ctx.lineWidth = i % 3 === 0 ? 3 : 1;
        ctx.beginPath();
        ctx.ellipse(0, 0, 390, 165, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'roblox': {
      // Brutalist stepped geometric perspective planes
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 9; i++) {
        const inset = 90 + i * 38;
        ctx.strokeRect(inset, inset * 0.8 + 40, size - inset * 2, size - inset * 1.6 - 60);
      }
      ctx.fillStyle = `${accent}33`;
      ctx.fillRect(cx - 320, cy + 160, 640, 26);
      ctx.fillRect(cx - 210, cy + 196, 420, 18);
      break;
    }

    case 'experiments': {
      // Oscilloscope sine waves & lab grid
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      for (let i = 64; i < size; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(size, i);
        ctx.stroke();
      }
      for (let w = 0; w < 3; w++) {
        ctx.strokeStyle = w === 1 ? accent : 'rgba(255,255,255,0.4)';
        ctx.lineWidth = w === 1 ? 4 : 2;
        ctx.beginPath();
        for (let x = 0; x <= size; x += 6) {
          const y = cy + Math.sin(x * 0.018 * (w + 1) + w * 1.4) * (95 + w * 28);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      break;
    }

    case 'future': {
      // Atmospheric icy horizon rings
      const horizon = ctx.createLinearGradient(0, 180, 0, size);
      horizon.addColorStop(0, `${accent}44`);
      horizon.addColorStop(0.52, 'rgba(255,255,255,0.06)');
      horizon.addColorStop(1, '#02040a');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#ffffffaa';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, cy);
      ctx.lineTo(size, cy);
      ctx.stroke();
      ctx.strokeStyle = `${accent}aa`;
      ctx.beginPath();
      ctx.arc(cx, cy, 240, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 340, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      break;
    }
  }
  ctx.restore();

  // Subtle concentric micro-grooves
  ctx.save();
  for (let r = 138; r < 486; r += 5) {
    ctx.strokeStyle = r % 20 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.022)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Editorial typography printed onto the physical disc label (auto-fitted & softly glowing)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.fillStyle = secondary;
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText(`HARRI ARCHIVE · ${disc.index}`, cx, 232, 540);

  const upperTitle = disc.title.toUpperCase();
  const maxDiscTitleW = 580;
  let discTitleSize = 78;
  ctx.font = `700 ${discTitleSize}px "Barlow Condensed", sans-serif`;
  while (discTitleSize > 44 && ctx.measureText(upperTitle).width > maxDiscTitleW) {
    discTitleSize -= 2;
    ctx.font = `700 ${discTitleSize}px "Barlow Condensed", sans-serif`;
  }
  ctx.shadowColor = accent;
  ctx.shadowBlur = 32;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(upperTitle, cx, 785, maxDiscTitleW);

  const maxDiscSubW = 480;
  let discSubSize = 24;
  ctx.font = `500 ${discSubSize}px "Plus Jakarta Sans", sans-serif`;
  while (discSubSize > 16 && ctx.measureText(disc.subtitle).width > maxDiscSubW) {
    discSubSize -= 1;
    ctx.font = `500 ${discSubSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.shadowColor = accent;
  ctx.shadowBlur = 20;
  ctx.fillStyle = accent;
  ctx.fillText(disc.subtitle, cx, 832, maxDiscSubW);
  ctx.restore();

  // Outer perimeter ring
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 488, 0, Math.PI * 2);
  ctx.stroke();

  // Inner metallic hub collar indicator
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.stroke();

  // Soft edge shading for jewel case depth
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates rectangular front jacket cover art for the liquid-glass jewel case booklet.
 */
export function createCaseJacketTexture(
  disc: DiscChapter,
  theme: ThemeMode,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 768;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const accent = theme === 'asuka' ? disc.accentHexAsuka : disc.accentHexRei;
  const bg = theme === 'asuka' ? '#070204' : '#030812';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, `${accent}1e`);
  grad.addColorStop(0.5, 'rgba(0,0,0,0)');
  grad.addColorStop(1, `${accent}14`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 120);
  ctx.lineTo(w - 64, 120);
  ctx.moveTo(64, h - 140);
  ctx.lineTo(w - 64, h - 140);
  ctx.stroke();

  // Giant sculptural index numeral
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.font = '700 320px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(disc.index, w - 48, 430);

  // Glowing accent optical bar
  ctx.save();
  ctx.shadowColor = accent;
  ctx.shadowBlur = 24;
  ctx.fillStyle = accent;
  ctx.fillRect(64, 152, 74, 6);
  ctx.restore();

  // Glowing Title block
  ctx.save();
  ctx.textAlign = 'left';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = '500 22px "JetBrains Mono", monospace';
  ctx.fillText(`DISC ${disc.index}`, 64, 96);

  const maxJacketW = w - 128;
  const upperJacketTitle = disc.title.toUpperCase();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 34;

  let jacketTitleSize = 94;
  ctx.font = `700 ${jacketTitleSize}px "Barlow Condensed", sans-serif`;

  if (ctx.measureText(upperJacketTitle).width <= maxJacketW) {
    ctx.fillText(upperJacketTitle, 64, h - 220, maxJacketW);
  } else {
    // Wrap cleanly onto two balanced editorial lines for longer titles (e.g. "ROBLOX DEVELOPMENT")
    const words = upperJacketTitle.split(' ');
    const splitAt = Math.max(1, Math.ceil(words.length / 2));
    const line1 = words.slice(0, splitAt).join(' ');
    const line2 = words.slice(splitAt).join(' ');
    jacketTitleSize = 82;
    ctx.font = `700 ${jacketTitleSize}px "Barlow Condensed", sans-serif`;
    while (
      jacketTitleSize > 48 &&
      (ctx.measureText(line1).width > maxJacketW || ctx.measureText(line2).width > maxJacketW)
    ) {
      jacketTitleSize -= 2;
      ctx.font = `700 ${jacketTitleSize}px "Barlow Condensed", sans-serif`;
    }
    const lineStep = jacketTitleSize * 0.9;
    ctx.fillText(line1, 64, h - 220 - lineStep, maxJacketW);
    ctx.fillText(line2, 64, h - 220, maxJacketW);
  }

  let jacketSubSize = 26;
  ctx.font = `500 ${jacketSubSize}px "Plus Jakarta Sans", sans-serif`;
  while (jacketSubSize > 18 && ctx.measureText(disc.subtitle).width > maxJacketW) {
    jacketSubSize -= 1;
    ctx.font = `500 ${jacketSubSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.shadowColor = accent;
  ctx.shadowBlur = 22;
  ctx.fillStyle = accent;
  ctx.fillText(disc.subtitle, 64, h - 172, maxJacketW);

  ctx.shadowColor = 'rgba(255,255,255,0.45)';
  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('HARRI — Personal Digital Archive', 64, h - 82, maxJacketW);
  ctx.restore();

  // Subtle concentric rounded hairline edge matching the die-cut film insert
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(14, 14, w - 28, h - 28, 46);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates radial contact shadow texture for spatial grounding.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 12, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.22)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
