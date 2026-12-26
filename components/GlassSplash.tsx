'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '@/lib/discs';
import { archiveAudio } from '@/lib/audio';

interface GlassSplashProps {
  theme: ThemeMode;
  muted: boolean;
  onComplete: () => void;
}

interface Pt {
  x: number;
  y: number;
}

interface Shard {
  poly: Pt[]; // vertices relative to centroid
  cx: number;
  cy: number;
  ox: number; // original centroid for offscreen pane clipping
  oy: number;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  tilt: number;
  vTilt: number;
  alpha: number;
  delay: number;
  glintPhase: number;
  tintMix: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  alpha: number;
  isAccent: boolean;
}

export default function GlassSplash({ theme, muted, onComplete }: GlassSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [shattering, setShattering] = useState(false);
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const startedRef = useRef(false);
  const rafRef = useRef<number>(0);

  const isAsuka = theme === 'asuka';
  const accentHex = isAsuka ? '#ff3847' : '#7dd3fc';
  const accentRgb = isAsuka ? '255, 56, 71' : '125, 211, 252';
  const paneTint = isAsuka ? 'rgba(18, 5, 8, 0.56)' : 'rgba(5, 14, 30, 0.56)';

  const triggerShatter = useCallback(
    (clientX: number, clientY: number) => {
      if (startedRef.current) return;
      startedRef.current = true;
      setShattering(true);
      archiveAudio.playGlassShatter(muted);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion) {
        window.setTimeout(onComplete, 260);
        return;
      }

      const canvas = canvasRef.current;
      if (!canvas) {
        onComplete();
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        onComplete();
        return;
      }
      ctx.scale(dpr, dpr);

      // Snapshot the intact glass window + luminous HARRI text onto an offscreen canvas
      // so every flying shard carries its exact real slice of the glass & letters!
      const paneCanvas = document.createElement('canvas');
      paneCanvas.width = Math.floor(w * dpr);
      paneCanvas.height = Math.floor(h * dpr);
      const pCtx = paneCanvas.getContext('2d')!;
      pCtx.scale(dpr, dpr);

      // Tinted liquid-glass base fill
      const baseGrad = pCtx.createLinearGradient(0, 0, w, h);
      baseGrad.addColorStop(0, isAsuka ? 'rgba(26, 7, 11, 0.72)' : 'rgba(7, 19, 40, 0.72)');
      baseGrad.addColorStop(0.5, isAsuka ? 'rgba(14, 4, 7, 0.64)' : 'rgba(4, 12, 26, 0.64)');
      baseGrad.addColorStop(1, isAsuka ? 'rgba(22, 6, 10, 0.76)' : 'rgba(6, 17, 36, 0.76)');
      pCtx.fillStyle = baseGrad;
      pCtx.fillRect(0, 0, w, h);

      // Diagonal glass window reflection sheen
      const sheen = pCtx.createLinearGradient(0, 0, w * 0.85, h * 0.9);
      sheen.addColorStop(0.18, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.32, 'rgba(255,255,255,0.12)');
      sheen.addColorStop(0.42, 'rgba(255,255,255,0.03)');
      sheen.addColorStop(0.68, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.76, `rgba(${accentRgb}, 0.08)`);
      sheen.addColorStop(0.86, 'rgba(255,255,255,0)');
      pCtx.fillStyle = sheen;
      pCtx.fillRect(0, 0, w, h);

      // Subtle window pane outer bevel border
      pCtx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      pCtx.lineWidth = 2;
      pCtx.strokeRect(18, 18, w - 36, h - 36);

      // Luminous etched HARRI typography on the snapshot canvas
      const fontSize = Math.round(Math.max(76, Math.min(w * 0.22, 240)));
      pCtx.save();
      pCtx.font = `700 ${fontSize}px "Barlow Condensed", sans-serif`;
      pCtx.textAlign = 'center';
      pCtx.textBaseline = 'middle';
      pCtx.shadowColor = accentHex;
      pCtx.shadowBlur = 42;
      pCtx.fillStyle = '#fff9f9';
      pCtx.fillText('HARRI', w / 2, h / 2 - 10);
      pCtx.shadowBlur = 18;
      pCtx.fillText('HARRI', w / 2, h / 2 - 10);
      pCtx.restore();

      // Build radial spiderweb fracture grid centered on the exact click point
      const maxR = Math.hypot(Math.max(clientX, w - clientX), Math.max(clientY, h - clientY)) + 140;
      const spokeCount = w < 640 ? 16 : 22;
      const rings = [0.06, 0.14, 0.25, 0.39, 0.56, 0.78, 1.04];

      const spokeAngles: number[] = [];
      for (let i = 0; i < spokeCount; i++) {
        spokeAngles.push((i / spokeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14);
      }

      const ringPts: Pt[][] = rings.map((rFrac, rIdx) =>
        spokeAngles.map((ang) => {
          const jitter = rIdx === rings.length - 1 ? 1.0 : 0.84 + Math.random() * 0.32;
          const dist = maxR * rFrac * jitter;
          return {
            x: clientX + Math.cos(ang) * dist,
            y: clientY + Math.sin(ang) * dist,
          };
        })
      );

      const shards: Shard[] = [];
      const addShard = (verts: Pt[], ringIdx: number) => {
        const cx = verts.reduce((s, v) => s + v.x, 0) / verts.length;
        const cy = verts.reduce((s, v) => s + v.y, 0) / verts.length;
        const dx = cx - clientX;
        const dy = cy - clientY;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        const speed = (280 + Math.random() * 520) * (1.28 - ringIdx * 0.12);

        shards.push({
          poly: verts.map((v) => ({ x: v.x - cx, y: v.y - cy })),
          cx,
          cy,
          ox: cx,
          oy: cy,
          vx: nx * speed + (Math.random() - 0.5) * 180,
          vy: ny * speed - (90 + Math.random() * 140),
          rot: 0,
          vRot: (Math.random() - 0.5) * (5.2 - ringIdx * 0.4),
          tilt: 0,
          vTilt: (Math.random() - 0.5) * 3.8,
          alpha: 1,
          delay: ringIdx * 0.018 + Math.random() * 0.025,
          glintPhase: Math.random() * Math.PI * 2,
          tintMix: Math.random(),
        });
      };

      // Inner core triangles right around impact point
      for (let i = 0; i < spokeCount; i++) {
        const next = (i + 1) % spokeCount;
        addShard([{ x: clientX, y: clientY }, ringPts[0][i], ringPts[0][next]], 0);
      }

      // Outer concentric shards split diagonally into sharp jagged glass triangles
      for (let r = 0; r < rings.length - 1; r++) {
        for (let i = 0; i < spokeCount; i++) {
          const next = (i + 1) % spokeCount;
          const a = ringPts[r][i];
          const b = ringPts[r][next];
          const c = ringPts[r + 1][next];
          const d = ringPts[r + 1][i];
          if ((i + r) % 2 === 0) {
            addShard([a, b, c], r + 1);
            addShard([a, c, d], r + 1);
          } else {
            addShard([a, b, d], r + 1);
            addShard([b, c, d], r + 1);
          }
        }
      }

      // Fine glittering glass particle burst for the signature particle shatter look
      const dust: DustParticle[] = [];
      const dustCount = w < 640 ? 60 : 120;
      for (let i = 0; i < dustCount; i++) {
        const ang = Math.random() * Math.PI * 2;
        const speed = 140 + Math.random() * 820;
        const spread = Math.random() * 140;
        dust.push({
          x: clientX + Math.cos(ang) * spread,
          y: clientY + Math.sin(ang) * spread,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 120 * Math.random(),
          size: 2.5 + Math.random() * 9.5,
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 11,
          alpha: 0.9 + Math.random() * 0.1,
          isAccent: Math.random() < 0.42,
        });
      }

      let start = 0;
      let last = 0;
      const crackDuration = 0.14; // brief radial fracture flash before pieces fly apart
      const totalDuration = 1.65;

      const draw = (now: number) => {
        if (start === 0) {
          start = now;
          last = now;
        }
        const elapsed = Math.max(0, (now - start) * 0.001);
        const dt = Math.max(0, Math.min(0.035, (now - last) * 0.001));
        last = now;

        ctx.clearRect(0, 0, w, h);

        if (elapsed < crackDuration) {
          // Stage 1: Intact snapshot + bright electric spiderweb fracture lines radiating from click
          ctx.drawImage(paneCanvas, 0, 0, w, h);
          const crackProgress = Math.max(0, Math.min(1, elapsed / crackDuration));

          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * crackProgress})`;
          ctx.shadowColor = accentHex;
          ctx.shadowBlur = 14;
          ctx.lineWidth = 1.8;

          for (let i = 0; i < spokeCount; i++) {
            ctx.beginPath();
            ctx.moveTo(clientX, clientY);
            const end = ringPts[rings.length - 1][i];
            ctx.lineTo(
              clientX + (end.x - clientX) * crackProgress,
              clientY + (end.y - clientY) * crackProgress
            );
            ctx.stroke();
          }

          for (let r = 0; r < 5; r++) {
            if (crackProgress < r * 0.15) continue;
            ctx.beginPath();
            ringPts[r].forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.closePath();
            ctx.stroke();
          }
          ctx.restore();

          // Soft impact flash bloom at click point (guarded radius >= 1)
          const flashRadius = Math.max(1, 220 * crackProgress);
          const flash = ctx.createRadialGradient(clientX, clientY, 0, clientX, clientY, flashRadius);
          flash.addColorStop(0, 'rgba(255,255,255,0.65)');
          flash.addColorStop(0.4, `rgba(${accentRgb}, 0.25)`);
          flash.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = flash;
          ctx.fillRect(0, 0, w, h);
        } else {
          // Stage 2: Shards fly outward, tumble with realistic specular glints & turn into glass particles
          const flyT = elapsed - crackDuration;
          const fadeOut = Math.max(0, 1 - Math.max(0, flyT - 0.55) / (totalDuration - crackDuration - 0.55));

          for (let i = 0; i < shards.length; i++) {
            const s = shards[i];
            const activeT = flyT - s.delay;
            if (activeT <= 0) {
              // Brief moment right before outer ring detaches
              ctx.save();
              ctx.beginPath();
              s.poly.forEach((v, idx) => {
                if (idx === 0) ctx.moveTo(s.ox + v.x, s.oy + v.y);
                else ctx.lineTo(s.ox + v.x, s.oy + v.y);
              });
              ctx.closePath();
              ctx.clip();
              ctx.drawImage(paneCanvas, 0, 0, w, h);
              ctx.strokeStyle = 'rgba(255,255,255,0.65)';
              ctx.lineWidth = 1.1;
              ctx.stroke();
              ctx.restore();
              continue;
            }

            s.vy += 980 * dt; // gravity
            s.vx *= Math.exp(-0.45 * dt);
            s.cx += s.vx * dt;
            s.cy += s.vy * dt;
            s.rot += s.vRot * dt;
            s.tilt += s.vTilt * dt;
            const alpha = fadeOut * s.alpha;
            if (alpha <= 0.01) continue;

            const scaleX = 0.25 + Math.abs(Math.cos(s.tilt)) * 0.75;
            const glint = Math.pow(Math.max(0, Math.sin(s.tilt * 2.2 + s.glintPhase)), 6);

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.translate(s.cx, s.cy);
            ctx.rotate(s.rot);
            ctx.scale(scaleX, 1);

            ctx.beginPath();
            s.poly.forEach((v, idx) => {
              if (idx === 0) ctx.moveTo(v.x, v.y);
              else ctx.lineTo(v.x, v.y);
            });
            ctx.closePath();

            // Draw real clipped piece of the glass pane & HARRI letters
            ctx.save();
            ctx.clip();
            ctx.drawImage(paneCanvas, -s.ox, -s.oy, w, h);

            // Dynamic specular reflection flash as the shard tumbles
            if (glint > 0.05) {
              ctx.fillStyle =
                s.tintMix > 0.45
                  ? `rgba(255, 255, 255, ${glint * 0.65})`
                  : `rgba(${accentRgb}, ${glint * 0.52})`;
              ctx.fill();
            }
            ctx.restore();

            // Crisp razor glass facet edge
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.38 + glint * 0.55})`;
            ctx.lineWidth = 1.0;
            ctx.stroke();
            ctx.restore();
          }

          // Glittering glass dust particles spinning outward into the archive shards
          for (let i = 0; i < dust.length; i++) {
            const p = dust[i];
            p.vy += 420 * dt;
            p.vx *= Math.exp(-0.9 * dt);
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.rot += p.vRot * dt;
            const pAlpha = fadeOut * p.alpha;
            if (pAlpha <= 0.02) continue;

            ctx.save();
            ctx.globalAlpha = pAlpha;
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.isAccent ? accentHex : '#ffffff';
            ctx.shadowColor = p.isAccent ? accentHex : '#ffffff';
            ctx.shadowBlur = 10;
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.62, p.size * 0.45);
            ctx.lineTo(-p.size * 0.55, p.size * 0.35);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }
        }

        if (elapsed < totalDuration) {
          rafRef.current = requestAnimationFrame(draw);
        } else {
          onComplete();
        }
      };

      rafRef.current = requestAnimationFrame(draw);
    },
    [accentHex, accentRgb, isAsuka, muted, onComplete]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerShatter(window.innerWidth / 2, window.innerHeight / 2);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      cancelAnimationFrame(rafRef.current);
    };
  }, [triggerShatter]);

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Enter archive — click to shatter glass window"
      onClick={(e) => triggerShatter(e.clientX, e.clientY)}
      onPointerMove={(e) => {
        if (!shattering) {
          setHoverPos({ x: e.clientX, y: e.clientY });
        }
      }}
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        shattering ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      {/* Intact Full-Screen Liquid-Glass Window Pane */}
      {!shattering && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-200"
          style={{
            background: paneTint,
            backdropFilter: 'blur(9px) saturate(145%)',
            WebkitBackdropFilter: 'blur(9px) saturate(145%)',
          }}
        >
          {/* Architectural subtle glass reflection sheen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(125deg, transparent 18%, rgba(255,255,255,0.11) 31%, rgba(255,255,255,0.02) 41%, transparent 66%)',
            }}
          />

          {/* Interactive refractive cursor glint on the glass */}
          {hoverPos && (
            <div
              aria-hidden="true"
              className="pointer-events-none fixed h-[360px] w-[360px] rounded-full"
              style={{
                left: hoverPos.x - 180,
                top: hoverPos.y - 180,
                background: `radial-gradient(circle, rgba(${accentRgb}, 0.20) 0%, rgba(255,255,255,0.08) 32%, transparent 68%)`,
              }}
            />
          )}

          {/* Subtle glass window inset border */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-4 rounded-[22px] md:inset-6"
            style={{
              border: '1px solid rgba(255, 255, 255, 0.22)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 255, 255, 0.36), inset 0 -1px 0 rgba(255, 255, 255, 0.08), 0 0 80px rgba(0,0,0,0.45)',
            }}
          />

          {/* Giant Glowing Etched Name */}
          <h1
            className="relative font-display font-bold leading-none tracking-[0.12em] text-[#fff8f8] text-glow-strong transition-transform duration-300"
            style={{
              fontSize: 'clamp(4.75rem, 22vw, 15rem)',
              textShadow: `0 0 24px rgba(${accentRgb}, 0.85), 0 0 64px rgba(${accentRgb}, 0.45), 0 2px 16px rgba(0,0,0,0.75)`,
            }}
          >
            HARRI
          </h1>

          {/* Quiet Clean Enter Prompt */}
          <p className="relative mt-5 text-xs font-mono tracking-[0.26em] uppercase text-[var(--ink-muted)] text-glow">
            Click glass to shatter
          </p>
        </div>
      )}

      {/* High-FPS Shatter & Glass Particle Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full ${shattering ? 'block' : 'hidden'}`}
      />
    </div>
  );
}
