'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ThemeMode } from '@/lib/discs';
import { archiveAudio } from '@/lib/audio';

interface GlassSplashProps {
  theme: ThemeMode;
  muted: boolean;
  onComplete: () => void;
}

const DISSOLVE_DURATION = 1.75;

// Fullscreen quad vertex shader shared by simulation & render passes
const QUAD_VERT = /* glsl */ `
  attribute vec2 aPos;
  varying vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }
`;

// Exact zero-drift 16-bit fixed-point packing helpers for RGBA8 ping-pong buffers
// (guarantees 65,536 smooth wave levels on EVERY browser/GPU with zero float-extension failures)
const PACK16_GLSL = /* glsl */ `
  vec2 encode16(float v) {
    float s = floor(clamp(v * 32767.0 + 32768.0, 0.0, 65535.0) + 0.5);
    float hi = floor(s / 256.0);
    float lo = s - hi * 256.0;
    return vec2(hi / 255.0, lo / 255.0);
  }

  float decode16(vec2 b) {
    float hi = floor(b.x * 255.0 + 0.5);
    float lo = floor(b.y * 255.0 + 0.5);
    return ((hi * 256.0 + lo) - 32768.0) / 32767.0;
  }
`;

// Real 2D Shallow-Oil / Capillary Wave Equation PDE (Verlet integration in ping-pong FBOs)
// RG = current height h, BA = previous height prevH
const SIM_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uState;
  uniform vec2 uTexel;
  uniform float uAspect;
  uniform vec2 uPrevCursor;
  uniform vec2 uCursor;
  uniform float uCursorSpeed;
  uniform float uPointerActive;
  uniform vec2 uImpulsePos;
  uniform float uImpulseStrength;

  varying vec2 vUv;

  ${PACK16_GLSL}

  float distToSeg(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float denom = dot(ab, ab);
    float t = denom > 0.0000001 ? clamp(dot(p - a, ab) / denom, 0.0, 1.0) : 0.0;
    return length(p - (a + ab * t));
  }

  void main() {
    vec4 cState = texture2D(uState, vUv);
    float h = decode16(cState.rg);
    float prevH = decode16(cState.ba);

    // 4-neighbor Laplacian + gentle diagonal blend for perfectly circular isotropic wavefronts
    float hL = decode16(texture2D(uState, clamp(vUv + vec2(-uTexel.x, 0.0), 0.0, 1.0)).rg);
    float hR = decode16(texture2D(uState, clamp(vUv + vec2( uTexel.x, 0.0), 0.0, 1.0)).rg);
    float hU = decode16(texture2D(uState, clamp(vUv + vec2(0.0,  uTexel.y), 0.0, 1.0)).rg);
    float hD = decode16(texture2D(uState, clamp(vUv + vec2(0.0, -uTexel.y), 0.0, 1.0)).rg);

    float hUL = decode16(texture2D(uState, clamp(vUv + vec2(-uTexel.x,  uTexel.y), 0.0, 1.0)).rg);
    float hUR = decode16(texture2D(uState, clamp(vUv + vec2( uTexel.x,  uTexel.y), 0.0, 1.0)).rg);
    float hDL = decode16(texture2D(uState, clamp(vUv + vec2(-uTexel.x, -uTexel.y), 0.0, 1.0)).rg);
    float hDR = decode16(texture2D(uState, clamp(vUv + vec2( uTexel.x, -uTexel.y), 0.0, 1.0)).rg);

    // Isotropic 9-point stencil eliminates diamond/grid-aligned facets!
    float avg = (hL + hR + hU + hD) * 0.20 + (hUL + hUR + hDL + hDR) * 0.05;

    // Physical wave propagation with silky viscous oil damping (zero checkerboard instability)
    float damping = 0.982;
    float viscosity = 0.042;
    float nextH = (avg * 2.0 - prevH) * damping;
    nextH = mix(nextH, avg, viscosity);

    // Softly absorb energy at the architectural window glass bezel edges
    float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float edgeAbsorb = smoothstep(0.0, 0.045, edgeDist);
    nextH *= mix(0.84, 1.0, edgeAbsorb);

    vec2 p = vec2(vUv.x * uAspect, vUv.y);

    // Continuous capsule pressure wake as the cursor glides across the oil
    // Uses bounded meniscus blending so fast swipes carve rich V-wakes while resting still stays calm
    if (uPointerActive > 0.01) {
      vec2 pa = vec2(uPrevCursor.x * uAspect, uPrevCursor.y);
      vec2 pb = vec2(uCursor.x * uAspect, uCursor.y);
      float d = distToSeg(p, pa, pb);
      float brushRadius = 0.044 + min(uCursorSpeed * 0.022, 0.028);
      float press = exp(-(d * d) / (brushRadius * brushRadius));
      float moveFactor = clamp(uCursorSpeed * 0.9, 0.0, 1.0);
      float targetDepth = -(0.06 + moveFactor * 0.42);
      float inject = press * (0.04 + moveFactor * 0.34) * uPointerActive;
      nextH = mix(nextH, targetDepth, clamp(inject, 0.0, 0.68));
    }

    // Deep liquid plunge impulse when user clicks/taps to dissolve
    if (uImpulseStrength > 0.001) {
      vec2 ip = vec2(uImpulsePos.x * uAspect, uImpulsePos.y);
      float id = length(p - ip);
      float plunge = exp(-(id * id) / (0.105 * 0.105));
      nextH = mix(nextH, -0.78, clamp(plunge * uImpulseStrength, 0.0, 0.92));
    }

    // Snap microscopic noise to exact zero so idle glass stays spotless
    if (abs(nextH) < 0.00012 && abs(h) < 0.00012) {
      nextH = 0.0;
    }

    gl_FragColor = vec4(encode16(clamp(nextH, -0.98, 0.98)), encode16(clamp(h, -0.98, 0.98)));
  }
`;

// Photorealistic thin-film oil rendering pass over the real PDE heightfield
const DISPLAY_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uState;
  uniform vec2 uSimSize;
  uniform vec2 uRes;
  uniform float uTime;
  uniform float uDissolve;
  uniform vec2 uClickPos;
  uniform vec3 uAccent;
  uniform vec3 uGlassBase;
  uniform sampler2D uTextTex;

  varying vec2 vUv;

  ${PACK16_GLSL}

  // Exact software bilinear reconstruction over 16-bit packed simulation heightfield
  // (completely eliminates pixel stair-stepping & faceted normal artifacts)
  float sampleH(vec2 uv) {
    vec2 px = uv * uSimSize - 0.5;
    vec2 i = floor(px);
    vec2 f = fract(px);
    // Smoothstep blend gives C1-continuous curvature for ultra-glossy reflections
    vec2 u = f * f * (3.0 - 2.0 * f);

    vec2 uv00 = (i + vec2(0.5, 0.5)) / uSimSize;
    vec2 uv10 = (i + vec2(1.5, 0.5)) / uSimSize;
    vec2 uv01 = (i + vec2(0.5, 1.5)) / uSimSize;
    vec2 uv11 = (i + vec2(1.5, 1.5)) / uSimSize;

    float h00 = decode16(texture2D(uState, clamp(uv00, 0.0, 1.0)).rg);
    float h10 = decode16(texture2D(uState, clamp(uv10, 0.0, 1.0)).rg);
    float h01 = decode16(texture2D(uState, clamp(uv01, 0.0, 1.0)).rg);
    float h11 = decode16(texture2D(uState, clamp(uv11, 0.0, 1.0)).rg);

    return mix(mix(h00, h10, u.x), mix(h01, h11, u.x), u.y);
  }

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(1.9, 7.3);
      a *= 0.5;
    }
    return v;
  }

  // Theme-locked liquid oil sheen driven by physical thin-film thickness & viewing angle
  // Shifts smoothly between deep dark body, saturated theme accent (Asuka Red / Rei Blue), and pale specular glint
  vec3 themeOilSheen(float thicknessNm, float cosThetaI, vec3 accent) {
    float nOil = 1.48;
    float sinT2 = (1.0 - cosThetaI * cosThetaI) / (nOil * nOil);
    float cosThetaT = sqrt(max(0.001, 1.0 - sinT2));
    float opd = 2.0 * nOil * thicknessNm * cosThetaT;

    float band = 0.5 + 0.5 * cos((opd / 540.0) * 6.283185);
    float subBand = 0.5 + 0.5 * cos((opd / 390.0) * 6.283185 + 0.9);
    float shimmer = pow(max(0.0001, mix(band, subBand, 0.45)), 1.35);

    vec3 deepTone = accent * 0.22;
    vec3 midTone = accent * 1.15;
    vec3 brightTone = mix(accent, vec3(1.0, 0.97, 0.98), 0.58);

    vec3 c = mix(deepTone, midTone, smoothstep(0.05, 0.65, shimmer));
    c = mix(c, brightTone, smoothstep(0.68, 1.0, shimmer) * 0.72);
    return c;
  }

  // Procedural dark studio softbox reflection environment tinted to the active theme
  vec3 sampleStudioEnv(vec3 R, vec3 accent) {
    vec3 env = accent * 0.025;

    // Primary long angled overhead softbox strip
    float s1 = smoothstep(0.18, 0.46, R.y * 0.85 + R.x * 0.45) *
               (1.0 - smoothstep(0.46, 0.62, R.y * 0.85 + R.x * 0.45));
    env += mix(accent, vec3(1.0), 0.62) * s1 * 1.1;

    // Secondary crisp lower-left fill strip
    float s2 = smoothstep(-0.55, -0.34, R.y - R.x * 0.35) *
               (1.0 - smoothstep(-0.34, -0.22, R.y - R.x * 0.35));
    env += accent * s2 * 0.65;

    // Subtle rim horizon glow matching active theme
    float horizon = exp(-pow(R.y * 4.5, 2.0));
    env += accent * horizon * 0.32;

    // Tight bright overhead bulb glint
    float bulb = pow(max(0.0001, dot(R, normalize(vec3(0.35, 0.62, 0.70)))), 72.0);
    env += mix(accent, vec3(1.0), 0.72) * bulb * 1.75;

    return env;
  }

  void main() {
    float aspect = uRes.x / max(1.0, uRes.y);
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    vec2 eps = vec2(1.35 / uSimSize.x, 1.35 / uSimSize.y);

    // Central difference over smooth bicubic-like bilinear heightfield
    float hL = sampleH(vUv - vec2(eps.x, 0.0));
    float hR = sampleH(vUv + vec2(eps.x, 0.0));
    float hD = sampleH(vUv - vec2(0.0, eps.y));
    float hU = sampleH(vUv + vec2(0.0, eps.y));
    float hC = sampleH(vUv);

    // Subtle organic liquid oil drift layered underneath the real wave simulation
    float oilDrift = fbm(p * 2.1 + vec2(uTime * 0.06, -uTime * 0.045));
    float oilDrift2 = fbm(p * 2.6 + vec2(-uTime * 0.05, uTime * 0.07) + oilDrift * 1.15);

    // Click dissolve front converting entire smoked pane into billowing oil film
    vec2 clickVec = vec2((vUv.x - uClickPos.x) * aspect, vUv.y - uClickPos.y);
    float clickDist = length(clickVec);
    float oilMask = 0.0;
    float edgeCrest = 0.0;
    float meltSlopeX = 0.0;
    float meltSlopeY = 0.0;

    if (uDissolve > 0.001) {
      float radius = uDissolve * 2.05;
      float organic = fbm(p * 3.8 + vec2(uTime * 0.25, -uTime * 0.2)) * 0.34;
      float ed = clickDist + organic - radius;
      oilMask = 1.0 - smoothstep(-0.28, 0.22, ed);
      edgeCrest = exp(-pow(ed / 0.14, 2.0)) * (1.0 - smoothstep(0.62, 1.0, uDissolve));
      float mL = fbm(vec2((vUv.x - 0.01) * aspect, vUv.y) * 3.0 + uTime * 0.22);
      float mR = fbm(vec2((vUv.x + 0.01) * aspect, vUv.y) * 3.0 + uTime * 0.22);
      float mD = fbm(vec2(vUv.x * aspect, vUv.y - 0.01) * 3.0 + uTime * 0.22);
      float mU = fbm(vec2(vUv.x * aspect, vUv.y + 0.01) * 3.0 + uTime * 0.22);
      meltSlopeX = (mR - mL) * oilMask * 4.5;
      meltSlopeY = (mU - mD) * oilMask * 4.5;
    }

    // True physical surface normal from the PDE wave derivatives + subtle melt swell
    float nx = (hL - hR) * 18.0 - meltSlopeX * 0.45;
    float ny = (hD - hU) * 18.0 - meltSlopeY * 0.45;
    vec3 N = normalize(vec3(nx, ny, 1.0));
    vec3 V = vec3(0.0, 0.0, 1.0);
    float cosTheta = clamp(dot(N, V), 0.001, 1.0);
    float slope = length(vec2(nx, ny));

    // Wave energy reveals glossy petroleum iridescence naturally wherever oil moves
    float waveEnergy = clamp(abs(hC) * 12.0 + slope * 0.85, 0.0, 1.0);
    float filmActivity = clamp(oilMask * 0.96 + waveEnergy * 0.92 + edgeCrest * 0.85, 0.0, 1.0);

    // Physical thin-film thickness in nanometers (shifts dynamically with wave crests!)
    float filmNm = 210.0 + oilDrift2 * 380.0 + hC * 320.0 + slope * 180.0 + oilMask * 240.0;
    vec3 oilTint = themeOilSheen(filmNm, cosTheta, uAccent);

    // Physical Schlick Fresnel reflection for oil (F0 ≈ 0.038 for n=1.48)
    float fresnel = 0.045 + 0.955 * pow(max(0.0001, 1.0 - cosTheta), 4.0);
    vec3 R = reflect(-V, N);
    vec3 envRefl = sampleStudioEnv(R, uAccent);

    // Crisp dark smoked glass base + subtle window diagonal reflection
    float diag = smoothstep(0.06, 0.34, vUv.x * 0.72 + (1.0 - vUv.y) * 0.54) *
                 (1.0 - smoothstep(0.34, 0.56, vUv.x * 0.72 + (1.0 - vUv.y) * 0.54));
    vec3 glassCol = uGlassBase + mix(vec3(1.0), uAccent, 0.35) * diag * 0.065;

    // Deep glossy theme-tinted oil body darkened on disturbed wave troughs
    vec3 oilBody = mix(uGlassBase * 0.45, uAccent * 0.045, clamp(oilMask * 0.88 + waveEnergy * 0.55, 0.0, 1.0));
    vec3 col = mix(glassCol, oilBody, clamp(oilMask * 0.82 + waveEnergy * 0.46, 0.0, 1.0));

    // Add rich Asuka Red / Rei Blue oil sheen + wet studio softbox reflections
    col += oilTint * (0.04 + filmActivity * 0.74) * (0.34 + fresnel * 1.45 + slope * 0.72);
    col += envRefl * (0.16 + fresnel * 0.95 + waveEnergy * 0.52);
    col += mix(oilTint, uAccent, 0.45) * edgeCrest * 0.62;

    // True Snell-law refraction of the etched luminous HARRI lettering through the oil surface
    vec3 refrDir = refract(-V, N, 1.0 / 1.48);
    vec2 refrOffset = refrDir.xy * (0.045 + oilMask * 0.14);
    float disp = 0.006 * (waveEnergy + oilMask * 1.35);
    vec2 tUv = clamp(vUv + refrOffset, 0.0, 1.0);
    vec2 dDir = slope > 0.001 ? normalize(vec2(nx, ny)) : vec2(0.0, 1.0);

    float tR = texture2D(uTextTex, clamp(tUv + dDir * disp, 0.0, 1.0)).r;
    float tG = texture2D(uTextTex, tUv).g;
    float tB = texture2D(uTextTex, clamp(tUv - dDir * disp, 0.0, 1.0)).b;
    float tA = texture2D(uTextTex, tUv).a;
    vec3 textCol = vec3(tR, tG, tB);
    textCol = mix(textCol, textCol * (0.88 + oilTint * 0.55), filmActivity * 0.42);

    float textFade = 1.0 - smoothstep(0.18, 0.78, uDissolve);
    col = mix(col, textCol + envRefl * 0.15, tA * textFade);

    // Organic thinning fade-out into the live 3D optical disc archive
    float baseAlpha = 0.76 + max(oilMask, waveEnergy * 0.42) * 0.15;
    float dissolveNoise = fbm(p * 4.2 - vec2(0.0, uTime * 0.28));
    float radialFade = 1.0 - smoothstep(
      uDissolve * 1.48 - 0.38,
      uDissolve * 1.48 + 0.16,
      clickDist * 0.68 + dissolveNoise * 0.32
    );
    float globalFade = 1.0 - smoothstep(0.58, 1.0, uDissolve);
    float finalAlpha = clamp(baseAlpha * mix(1.0, radialFade * globalFade, step(0.001, uDissolve)), 0.0, 0.96);

    gl_FragColor = vec4(col, finalAlpha);
  }
`;

function renderTextCanvas(w: number, h: number, dpr: number, theme: ThemeMode): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.floor(w * dpr));
  c.height = Math.max(1, Math.floor(h * dpr));
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  ctx.scale(dpr, dpr);
  const isAsuka = theme === 'asuka';
  const accentHex = isAsuka ? '#ff3847' : '#7dd3fc';

  const pad = w < 640 ? 16 : 26;
  const r = 22;
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(w - pad - r, pad);
  ctx.quadraticCurveTo(w - pad, pad, w - pad, pad + r);
  ctx.lineTo(w - pad, h - pad - r);
  ctx.quadraticCurveTo(w - pad, h - pad, w - pad - r, h - pad);
  ctx.lineTo(pad + r, h - pad);
  ctx.quadraticCurveTo(pad, h - pad, pad, h - pad - r);
  ctx.lineTo(pad, pad + r);
  ctx.quadraticCurveTo(pad, pad, pad + r, pad);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  const fontSize = Math.round(Math.max(76, Math.min(w * 0.22, 240)));
  ctx.save();
  ctx.font = `700 ${fontSize}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accentHex;
  ctx.shadowBlur = 46;
  ctx.fillStyle = '#fff9f9';
  ctx.fillText('HARRI', w / 2, h / 2 - 12);
  ctx.shadowBlur = 18;
  ctx.fillText('HARRI', w / 2, h / 2 - 12);
  ctx.restore();

  return c;
}

export default function GlassSplash({ theme, muted, onComplete }: GlassSplashProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dissolving, setDissolving] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);

  const stateRef = useRef({
    dissolving: false,
    dissolveStart: 0,
    clickX: 0.5,
    clickY: 0.5,
    targetX: 0.5,
    targetY: 0.5,
    curX: 0.5,
    curY: 0.5,
    prevSimX: 0.5,
    prevSimY: 0.5,
    pointerActive: 0,
    hasMoved: false,
    pendingImpulse: 0,
    theme,
    muted,
    onComplete,
  });

  useEffect(() => {
    stateRef.current.theme = theme;
    stateRef.current.muted = muted;
    stateRef.current.onComplete = onComplete;
  }, [theme, muted, onComplete]);

  const triggerDissolve = useCallback(
    (clientX: number, clientY: number) => {
      const s = stateRef.current;
      if (s.dissolving) return;
      s.dissolving = true;
      setDissolving(true);
      archiveAudio.playOilRipple(s.muted);

      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reducedMotion || fallbackMode) {
        window.setTimeout(() => s.onComplete(), 420);
        return;
      }

      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      s.clickX = clientX / w;
      s.clickY = 1.0 - clientY / h;
      s.dissolveStart = performance.now() * 0.001;
      s.pendingImpulse = 0.85;
    },
    [fallbackMode]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: false,
    });
    if (!gl) {
      setFallbackMode(true);
      return;
    }

    const compileShader = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const createProgram = (fragSrc: string) => {
      const vs = compileShader(gl.VERTEX_SHADER, QUAD_VERT);
      const fs = compileShader(gl.FRAGMENT_SHADER, fragSrc);
      if (!vs || !fs) return null;
      const p = gl.createProgram();
      if (!p) return null;
      gl.attachShader(p, vs);
      gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        gl.deleteProgram(p);
        return null;
      }
      return p;
    };

    const simProg = createProgram(SIM_FRAG);
    const dispProg = createProgram(DISPLAY_FRAG);
    if (!simProg || !dispProg) {
      setFallbackMode(true);
      return;
    }

    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const bindQuad = (prog: WebGLProgram) => {
      const loc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    };

    // Uniform locations — simulation pass
    const sU = {
      state: gl.getUniformLocation(simProg, 'uState'),
      texel: gl.getUniformLocation(simProg, 'uTexel'),
      aspect: gl.getUniformLocation(simProg, 'uAspect'),
      prevCursor: gl.getUniformLocation(simProg, 'uPrevCursor'),
      cursor: gl.getUniformLocation(simProg, 'uCursor'),
      cursorSpeed: gl.getUniformLocation(simProg, 'uCursorSpeed'),
      pointerActive: gl.getUniformLocation(simProg, 'uPointerActive'),
      impulsePos: gl.getUniformLocation(simProg, 'uImpulsePos'),
      impulseStrength: gl.getUniformLocation(simProg, 'uImpulseStrength'),
    };

    // Uniform locations — display pass
    const dU = {
      state: gl.getUniformLocation(dispProg, 'uState'),
      simSize: gl.getUniformLocation(dispProg, 'uSimSize'),
      res: gl.getUniformLocation(dispProg, 'uRes'),
      time: gl.getUniformLocation(dispProg, 'uTime'),
      dissolve: gl.getUniformLocation(dispProg, 'uDissolve'),
      clickPos: gl.getUniformLocation(dispProg, 'uClickPos'),
      accent: gl.getUniformLocation(dispProg, 'uAccent'),
      glassBase: gl.getUniformLocation(dispProg, 'uGlassBase'),
      textTex: gl.getUniformLocation(dispProg, 'uTextTex'),
    };

    // Create ping-pong FBO pair for the exact 16-bit packed Verlet wave simulation
    let simW = 240;
    let simH = 136;
    const createSimTarget = (w: number, h: number) => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

      // Initialize every pixel to exact zero height & zero previous height: (128, 0, 128, 0)
      const zeroData = new Uint8Array(w * h * 4);
      for (let i = 0; i < zeroData.length; i += 4) {
        zeroData[i + 0] = 128;
        zeroData[i + 1] = 0;
        zeroData[i + 2] = 128;
        zeroData[i + 3] = 0;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, zeroData);

      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { tex, fb };
    };

    let targets = [createSimTarget(simW, simH), createSimTarget(simW, simH)];
    let readIdx = 0;

    const textTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    let disposed = false;
    let lastTheme: ThemeMode | null = null;

    const rebuildTargetsForAspect = (w: number, h: number) => {
      if (gl.isContextLost()) return;
      const targetW = w < 640 ? 180 : 256;
      const targetH = Math.max(96, Math.min(280, Math.round(targetW * (h / w))));
      if (targetW === simW && targetH === simH) return;
      simW = targetW;
      simH = targetH;
      targets.forEach((t) => {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fb);
      });
      targets = [createSimTarget(simW, simH), createSimTarget(simW, simH)];
      readIdx = 0;
    };

    const syncSizeAndTexture = () => {
      if (disposed || gl.isContextLost()) return;
      const curDpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      canvas.width = Math.floor(w * curDpr);
      canvas.height = Math.floor(h * curDpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;

      rebuildTargetsForAspect(w, h);

      const textCanvas = renderTextCanvas(w, h, curDpr, stateRef.current.theme);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textCanvas);
      lastTheme = stateRef.current.theme;
    };

    syncSizeAndTexture();
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!disposed) syncSizeAndTexture();
      });
    }

    const onResize = () => syncSizeAndTexture();
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastMs = performance.now();
    let simAccum = 0;
    const FIXED_STEP = 1 / 60;

    const runSimStep = (aspect: number, dtStep: number) => {
      const s = stateRef.current;
      const writeIdx = 1 - readIdx;

      const follow = 1 - Math.exp(-18 * dtStep);
      s.prevSimX = s.curX;
      s.prevSimY = s.curY;
      s.curX += (s.targetX - s.curX) * follow;
      s.curY += (s.targetY - s.curY) * follow;

      const moveDist = Math.hypot((s.curX - s.prevSimX) * aspect, s.curY - s.prevSimY);
      const speed = Math.min(3.5, moveDist / Math.max(0.004, dtStep));
      const targetActive = s.hasMoved && !s.dissolving ? 1 : 0;
      s.pointerActive += (targetActive - s.pointerActive) * (1 - Math.exp(-9 * dtStep));

      gl.useProgram(simProg);
      gl.disable(gl.BLEND);
      bindQuad(simProg);

      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[writeIdx].fb);
      gl.viewport(0, 0, simW, simH);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targets[readIdx].tex);
      gl.uniform1i(sU.state, 0);
      gl.uniform2f(sU.texel, 1 / simW, 1 / simH);
      gl.uniform1f(sU.aspect, aspect);
      gl.uniform2f(sU.prevCursor, s.prevSimX, s.prevSimY);
      gl.uniform2f(sU.cursor, s.curX, s.curY);
      gl.uniform1f(sU.cursorSpeed, speed);
      gl.uniform1f(sU.pointerActive, s.pointerActive);
      gl.uniform2f(sU.impulsePos, s.clickX, s.clickY);
      gl.uniform1f(sU.impulseStrength, s.pendingImpulse);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      s.pendingImpulse = 0;
      readIdx = writeIdx;
    };

    const tick = () => {
      if (disposed) return;
      if (gl.isContextLost()) {
        setFallbackMode(true);
        return;
      }
      const nowMs = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) * 0.001));
      lastMs = nowMs;
      const nowSec = nowMs * 0.001;
      const s = stateRef.current;

      if (s.theme !== lastTheme) {
        syncSizeAndTexture();
      }

      const aspect = canvas.width / Math.max(1, canvas.height);

      // Fixed-timestep wave simulation keeps wave physics identical across 60Hz/120Hz/144Hz monitors
      simAccum += dt;
      let steps = 0;
      while (simAccum >= FIXED_STEP && steps < 2) {
        runSimStep(aspect, FIXED_STEP);
        simAccum -= FIXED_STEP;
        steps++;
      }
      if (steps === 0) {
        simAccum = Math.min(simAccum, FIXED_STEP);
      }

      const dissolveT = s.dissolving
        ? Math.min(1, Math.max(0, (nowSec - s.dissolveStart) / DISSOLVE_DURATION))
        : 0;
      const isAsuka = s.theme === 'asuka';

      // Display pass — photorealistic thin-film oil + softbox reflections + Snell text refraction
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(dispProg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      bindQuad(dispProg);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targets[readIdx].tex);
      gl.uniform1i(dU.state, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, textTex);
      gl.uniform1i(dU.textTex, 1);

      gl.uniform2f(dU.simSize, simW, simH);
      gl.uniform2f(dU.res, canvas.width, canvas.height);
      gl.uniform1f(dU.time, nowSec);
      gl.uniform1f(dU.dissolve, dissolveT);
      gl.uniform2f(dU.clickPos, s.clickX, s.clickY);
      if (isAsuka) {
        gl.uniform3f(dU.accent, 1.0, 0.22, 0.28);
        gl.uniform3f(dU.glassBase, 0.064, 0.017, 0.026);
      } else {
        gl.uniform3f(dU.accent, 0.49, 0.83, 0.99);
        gl.uniform3f(dU.glassBase, 0.017, 0.046, 0.100);
      }

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (s.dissolving && dissolveT >= 1) {
        s.onComplete();
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      targets.forEach((t) => {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fb);
      });
      gl.deleteTexture(textTex);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(simProg);
      gl.deleteProgram(dispProg);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        triggerDissolve(window.innerWidth / 2, window.innerHeight / 2);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [triggerDissolve]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (s.dissolving || fallbackMode) return;
    const ux = e.clientX / Math.max(1, window.innerWidth);
    const uy = 1.0 - e.clientY / Math.max(1, window.innerHeight);
    if (!s.hasMoved) {
      s.curX = ux;
      s.curY = uy;
      s.prevSimX = ux;
      s.prevSimY = uy;
      s.hasMoved = true;
    }
    s.targetX = ux;
    s.targetY = uy;
  };

  const handlePointerLeave = () => {
    stateRef.current.hasMoved = false;
  };

  const isAsuka = theme === 'asuka';
  const accentRgb = isAsuka ? '255, 56, 71' : '125, 211, 252';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Enter archive — touch glass to dissolve"
      onClick={(e) => triggerDissolve(e.clientX, e.clientY)}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`fixed inset-0 z-50 overflow-hidden select-none ${
        dissolving ? 'pointer-events-none' : 'cursor-pointer'
      }`}
    >
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ${
          dissolving ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          backdropFilter: 'blur(7px) saturate(130%)',
          WebkitBackdropFilter: 'blur(7px) saturate(130%)',
        }}
      />

      {!fallbackMode ? (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="block h-full w-full"
        />
      ) : (
        <div
          className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-500 ${
            dissolving ? 'opacity-0' : 'opacity-100'
          }`}
          style={{
            background: isAsuka
              ? 'radial-gradient(circle at 50% 45%, rgba(28,8,14,0.72), rgba(10,3,6,0.88))'
              : 'radial-gradient(circle at 50% 45%, rgba(8,22,42,0.72), rgba(3,8,18,0.88))',
          }}
        >
          <h1
            className="font-display font-bold leading-none tracking-[0.12em] text-[#fff8f8]"
            style={{
              fontSize: 'clamp(4.75rem, 22vw, 15rem)',
              textShadow: `0 0 24px rgba(${accentRgb}, 0.85), 0 0 64px rgba(${accentRgb}, 0.45)`,
            }}
          >
            HARRI
          </h1>
        </div>
      )}

      <p
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-[calc(50%+clamp(3.6rem,11vw,8.2rem))] text-center text-xs font-mono tracking-[0.26em] uppercase text-[var(--ink-muted)] text-glow transition-opacity duration-300 ${
          dissolving ? 'opacity-0' : 'opacity-100'
        }`}
      >
        Touch glass to dissolve
      </p>
    </div>
  );
}
