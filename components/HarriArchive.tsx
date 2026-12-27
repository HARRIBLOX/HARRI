'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Disc3,
  List,
  Terminal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DISC_CATALOGUE, type ThemeMode } from '@/lib/discs';
import { archiveAudio } from '@/lib/audio';
import { assetUrl } from '@/lib/basePath';
import HarriStage, { type IntroPhase } from './HarriStage';
import ChapterOverlay from './ChapterOverlay';
import GlassSplash from './GlassSplash';
import DiscordLanyard from './DiscordLanyard';
import NervTerminal from './NervTerminal';

const SOUNDTRACK_SRC = assetUrl('/assets/aistudio/Iamvalenine_X_Horus_III_-_Conzept_7_128k_e792ae23.mp3');
const THEME_EVENT = 'harri-theme-change';

function subscribeTheme(cb: () => void) {
  window.addEventListener('storage', cb);
  window.addEventListener(THEME_EVENT, cb);
  return () => {
    window.removeEventListener('storage', cb);
    window.removeEventListener(THEME_EVENT, cb);
  };
}

function getThemeSnapshot(): ThemeMode {
  try {
    const saved = localStorage.getItem('harri_theme');
    return saved === 'rei' ? 'rei' : 'asuka';
  } catch {
    return 'asuka';
  }
}

export default function HarriArchive() {
  const theme = useSyncExternalStore<ThemeMode>(subscribeTheme, getThemeSnapshot, () => 'asuka');
  const [activeDiscId, setActiveDiscId] = useState<string | null>(null);
  const [focusedDiscId, setFocusedDiscId] = useState<string | null>(null);
  const [focusSpinNonce, setFocusSpinNonce] = useState(0);
  const [hoveredDiscId, setHoveredDiscId] = useState<string | null>(null);
  const [introPhase, setIntroPhase] = useState<IntroPhase>('complete');
  const [introReplayToken] = useState(0);
  const [skipIntroSignal] = useState(0);
  const [indexOpen, setIndexOpen] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.35);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [hardwareExploded, setHardwareExploded] = useState(0);
  const [webglFailed, setWebglFailed] = useState(false);
  const [splashDone, setSplashDone] = useState(false);

  const cursorVeilRef = useRef<HTMLDivElement>(null);
  const berserkOverlayRef = useRef<HTMLDivElement>(null);
  const terminalBtnRef = useRef<HTMLButtonElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const userPausedRef = useRef(false);
  const suppressBerserkRef = useRef(true);

  useEffect(() => {
    suppressBerserkRef.current = !splashDone || terminalOpen || Boolean(activeDiscId);
  }, [splashDone, terminalOpen, activeDiscId]);

  // Sync DOM data-theme attribute whenever theme changes
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  // Attempt to start looping uploaded soundtrack on first user gesture (browser autoplay safe)
  useEffect(() => {
    const audio = musicRef.current;
    if (!audio) return;
    audio.volume = volume;
    audio.muted = isMuted;

    const unlock = () => {
      if (audio.paused && !audio.muted && !userPausedRef.current) {
        audio
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            // Autoplay blocked until next click
          });
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [isMuted, volume]);

  const handleTogglePlay = useCallback(() => {
    const audio = musicRef.current;
    if (!audio) return;
    if (audio.paused) {
      userPausedRef.current = false;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {});
    } else {
      userPausedRef.current = true;
      audio.pause();
      setIsPlaying(false);
    }
  }, []);

  const handleVolumeChange = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(1, next));
    setVolume(clamped);
    if (musicRef.current) {
      musicRef.current.volume = clamped;
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const audio = musicRef.current;
    setIsMuted((prev) => {
      const next = !prev;
      if (audio) {
        audio.muted = next;
        if (!next) {
          audio
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {});
        }
      }
      if (!next) {
        archiveAudio.playGlassChime(theme === 'asuka' ? 660 : 780, false);
      }
      return next;
    });
  }, [theme]);

  // Theme switcher (Asuka Red <-> Rei Blue)
  const handleToggleTheme = useCallback(() => {
    const next: ThemeMode = theme === 'asuka' ? 'rei' : 'asuka';
    try {
      localStorage.setItem('harri_theme', next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(THEME_EVENT));
    archiveAudio.playGlassChime(next === 'asuka' ? 560 : 740, isMuted);
  }, [theme, isMuted]);

  // Progressive edge-triggered violet Japanese "BERSERK" (暴走 / バーサーク) glitch overlay + pointer light veil
  useEffect(() => {
    const veil = cursorVeilRef.current;
    let tx = -9999;
    let ty = -9999;
    let cx = -9999;
    let cy = -9999;
    let targetBerserk = 0;
    let currentBerserk = 0;
    let lastRendered = -1;
    let raf = 0;

    const onMove = (e: PointerEvent) => {
      tx = e.clientX - 180;
      ty = e.clientY - 180;

      // Progressive proximity ramp as cursor nears any viewport edge (0 center -> 1 edge)
      if (suppressBerserkRef.current) {
        targetBerserk = 0;
        return;
      }
      const w = window.innerWidth;
      const h = window.innerHeight;
      const zoneX = Math.max(64, Math.min(140, w * 0.11));
      const zoneY = Math.max(60, Math.min(120, h * 0.11));
      const distX = Math.min(e.clientX, w - e.clientX) / zoneX;
      const distY = Math.min(e.clientY, h - e.clientY) / zoneY;
      const nearest = Math.max(0, Math.min(1, Math.min(distX, distY)));
      const linear = 1 - nearest;
      // Smooth eased ramp so the interior stays completely calm
      targetBerserk = linear * linear * (3 - 2 * linear);
    };

    const onLeave = () => {
      targetBerserk = 0;
    };

    const loop = () => {
      cx += (tx - cx) * 0.14;
      cy += (ty - cy) * 0.14;
      if (veil) {
        veil.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
      }

      if (suppressBerserkRef.current) {
        targetBerserk = 0;
      }
      currentBerserk += (targetBerserk - currentBerserk) * 0.12;
      if (Math.abs(currentBerserk - targetBerserk) < 0.002) {
        currentBerserk = targetBerserk;
      }

      const overlay = berserkOverlayRef.current;
      if (overlay && Math.abs(currentBerserk - lastRendered) > 0.001) {
        lastRendered = currentBerserk;
        const clamped = Math.max(0, Math.min(1, currentBerserk));
        overlay.style.setProperty('--berserk', clamped.toFixed(3));
        overlay.style.visibility = clamped > 0.004 ? 'visible' : 'hidden';
      }

      raf = requestAnimationFrame(loop);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    raf = requestAnimationFrame(loop);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Global arrow-key selection: rotates and brings the disc cover up front with a chime sound!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!splashDone || introPhase !== 'complete' || terminalOpen) return;
      if (activeDiscId) return; // ChapterOverlay handles keys while open

      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        setIndexOpen(false);
        setFocusedDiscId((curr) => {
          const idx = curr ? DISC_CATALOGUE.findIndex((d) => d.id === curr) : dir === 1 ? -1 : 0;
          const nextIdx = (idx + dir + DISC_CATALOGUE.length) % DISC_CATALOGUE.length;
          archiveAudio.playGlassChime(
            theme === 'asuka' ? 580 + nextIdx * 24 : 700 + nextIdx * 26,
            isMuted
          );
          return DISC_CATALOGUE[nextIdx].id;
        });
        setFocusSpinNonce((n) => n + 1);
      } else if ((e.key === 'Enter' || e.key === ' ') && focusedDiscId) {
        e.preventDefault();
        archiveAudio.playGlassChime(theme === 'asuka' ? 760 : 880, isMuted);
        setActiveDiscId(focusedDiscId);
        setHardwareExploded(0);
      } else if (e.key === 'Escape' && focusedDiscId) {
        setFocusedDiscId(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    // Smooth throttled mouse-wheel scrolling to cycle & rotate discs up front on the 3D stage
    let lastWheelAt = 0;
    const onWheel = (e: WheelEvent) => {
      if (!splashDone || introPhase !== 'complete' || terminalOpen) return;
      if (activeDiscId || indexOpen) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.closest('.liquid-glass-scroll') || target.closest('.nerv-scroll'))) return;

      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 12) return;

      const now = performance.now();
      if (now - lastWheelAt < 340) return;
      lastWheelAt = now;

      const dir = delta > 0 ? 1 : -1;
      setFocusedDiscId((curr) => {
        const idx = curr ? DISC_CATALOGUE.findIndex((d) => d.id === curr) : dir === 1 ? -1 : 0;
        const nextIdx = (idx + dir + DISC_CATALOGUE.length) % DISC_CATALOGUE.length;
        archiveAudio.playGlassChime(
          theme === 'asuka' ? 580 + nextIdx * 24 : 700 + nextIdx * 26,
          isMuted
        );
        return DISC_CATALOGUE[nextIdx].id;
      });
      setFocusSpinNonce((n) => n + 1);
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('wheel', onWheel);
    };
  }, [splashDone, introPhase, terminalOpen, activeDiscId, focusedDiscId, indexOpen, theme, isMuted]);

  useEffect(() => {
    return () => {
      archiveAudio.dispose();
    };
  }, []);

  const activeDisc = DISC_CATALOGUE.find((d) => d.id === activeDiscId) ?? null;
  const focusedDisc = DISC_CATALOGUE.find((d) => d.id === focusedDiscId) ?? null;
  const hoveredDisc = DISC_CATALOGUE.find((d) => d.id === hoveredDiscId) ?? null;

  const handleSelectDisc = useCallback(
    (id: string | null) => {
      setActiveDiscId(id);
      setIndexOpen(false);
      setHardwareExploded(0);
      if (id) {
        setFocusedDiscId(id);
        archiveAudio.playGlassChime(theme === 'asuka' ? 680 : 820, isMuted);
      }
    },
    [theme, isMuted]
  );

  const handleFocusStep = useCallback(
    (dir: -1 | 1) => {
      setFocusedDiscId((curr) => {
        const idx = curr ? DISC_CATALOGUE.findIndex((d) => d.id === curr) : 0;
        const nextIdx = (idx + dir + DISC_CATALOGUE.length) % DISC_CATALOGUE.length;
        archiveAudio.playGlassChime(
          theme === 'asuka' ? 580 + nextIdx * 24 : 700 + nextIdx * 26,
          isMuted
        );
        return DISC_CATALOGUE[nextIdx].id;
      });
      setFocusSpinNonce((n) => n + 1);
    },
    [theme, isMuted]
  );

  const handleStep = useCallback(
    (dir: -1 | 1) => {
      setActiveDiscId((curr) => {
        const idx = DISC_CATALOGUE.findIndex((d) => d.id === curr);
        const nextIdx = (idx + dir + DISC_CATALOGUE.length) % DISC_CATALOGUE.length;
        archiveAudio.playGlassChime(
          theme === 'asuka' ? 600 + nextIdx * 22 : 720 + nextIdx * 24,
          isMuted
        );
        setFocusedDiscId(DISC_CATALOGUE[nextIdx].id);
        setFocusSpinNonce((n) => n + 1);
        setHardwareExploded(0);
        return DISC_CATALOGUE[nextIdx].id;
      });
    },
    [theme, isMuted]
  );

  const handleWebglError = useCallback(() => {
    setWebglFailed(true);
    setIntroPhase('complete');
  }, []);

  const isIntroRunning = introPhase !== 'complete' || !splashDone;
  const handleSplashComplete = useCallback(() => setSplashDone(true), []);

  return (
    <main className="relative min-h-[100svh] w-full overflow-hidden">
      {/* Uploaded Background Soundtrack Loop */}
      <audio ref={musicRef} src={SOUNDTRACK_SRC} loop preload="auto" playsInline />

      {/* Subtle radial glow following cursor */}
      <div ref={cursorVeilRef} aria-hidden="true" className="liquid-cursor-veil hidden md:block" />

      {/* Persistent WebGL2 Three.js Stage over NERV Headquarters Backdrop */}
      {!webglFailed ? (
        <HarriStage
          theme={theme}
          activeDiscId={activeDiscId}
          focusedDiscId={focusedDiscId}
          hoveredDiscId={hoveredDiscId}
          focusSpinNonce={focusSpinNonce}
          introReplayToken={introReplayToken}
          skipIntroSignal={skipIntroSignal}
          hardwareExploded={hardwareExploded}
          soundMuted={isMuted}
          onSelectDisc={handleSelectDisc}
          onHoverDisc={setHoveredDiscId}
          onIntroPhaseChange={setIntroPhase}
          onWebglError={handleWebglError}
        />
      ) : (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${assetUrl('/assets/aistudio/wallpaperflare.com_wallpaper_2ded252f.jpg')})`,
            filter: theme === 'asuka' ? 'brightness(0.46) contrast(1.16) saturate(0.75)' : 'brightness(0.46) contrast(1.14)',
          }}
        />
      )}

      {/* Full-Screen Iridescent Oil-Ripple Glass Splash Screen */}
      {!splashDone && (
        <GlassSplash
          theme={theme}
          muted={isMuted}
          onComplete={handleSplashComplete}
        />
      )}

      {/* Progressive Edge-Triggered Japanese "BERSERK" (暴走 / バーサーク) Violet Glitch Overlay */}
      {splashDone && (
        <div
          ref={berserkOverlayRef}
          aria-hidden="true"
          className="berserk-overlay"
        >
          <div className="berserk-scanlines" />
          <span
            data-text="暴走"
            className="berserk-glitch-text text-[clamp(5.5rem,20vw,15rem)] select-none"
          >
            暴走
          </span>
          <span className="berserk-katakana mt-3 text-[clamp(1rem,2.6vw,1.9rem)] select-none">
            バーサーク
          </span>
        </div>
      )}

      {/* Minimal Floating Top Bar */}
      <header
        className={`fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-4 px-4 py-3.5 md:px-7 md:py-4 pointer-events-none transition-opacity duration-500 ${
          splashDone ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setActiveDiscId(null);
            setFocusedDiscId(null);
          }}
          className="pointer-events-auto font-display text-2xl font-bold tracking-[0.08em] text-[var(--ink)] text-glow-strong hover:text-[var(--accent-bright)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          HARRI
        </button>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          {!isIntroRunning && (
            <button
              ref={terminalBtnRef}
              type="button"
              onClick={() => setTerminalOpen((v) => !v)}
              aria-expanded={terminalOpen}
              className={`liquid-btn px-3.5 py-2 text-xs font-mono tracking-wider whitespace-nowrap shrink-0 ${
                terminalOpen ? '!border-[var(--accent-bright)] !text-[var(--ink)]' : ''
              }`}
              style={
                terminalOpen
                  ? {
                      background: 'linear-gradient(180deg, rgba(255,255,255,0.18) 0%, var(--accent-soft) 100%)',
                      boxShadow: '0 0 20px -4px var(--accent-glow), inset 0 1px 0 rgba(255,255,255,0.42)',
                    }
                  : undefined
              }
            >
              <Terminal className="h-3.5 w-3.5 text-[var(--accent-bright)]" aria-hidden="true" />
              <span className="hidden sm:inline">Terminal</span>
            </button>
          )}

          {!isIntroRunning && (
            <button
              type="button"
              onClick={() => setIndexOpen((v) => !v)}
              aria-expanded={indexOpen}
              className="liquid-btn px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
            >
              {indexOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <List className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">{indexOpen ? 'Close Index' : 'Archive Index'}</span>
            </button>
          )}

          {/* Asuka Red <-> Rei Blue Theme Switcher */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={`Switch visual theme. Current theme: ${theme === 'asuka' ? 'Asuka Red' : 'Rei Blue'}`}
            className="liquid-btn px-3.5 py-2 text-xs font-mono tracking-wider uppercase whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{
                backgroundColor: theme === 'asuka' ? '#ff3847' : '#7dd3fc',
                boxShadow:
                  theme === 'asuka'
                    ? '0 0 10px rgba(255, 56, 71, 0.9)'
                    : '0 0 10px rgba(125, 211, 252, 0.9)',
              }}
            />
            <span>{theme === 'asuka' ? 'Asuka Red' : 'Rei Blue'}</span>
          </button>
        </div>
      </header>

      {/* Bottom-Left Mute Button for Looping Soundtrack */}
      <div
        className={`fixed bottom-5 left-5 z-40 flex items-center gap-2.5 md:bottom-7 md:left-7 transition-opacity duration-500 ${
          splashDone ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={handleToggleMute}
          aria-label={isMuted ? 'Unmute soundtrack' : 'Mute soundtrack'}
          className="liquid-btn px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0"
        >
          {isMuted ? (
            <VolumeX className="h-4 w-4 opacity-80" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4 text-[var(--accent-bright)]" aria-hidden="true" />
          )}
          <span>{isMuted ? 'Muted' : isPlaying ? 'Sound On' : 'Play Track'}</span>
        </button>
      </div>

      {/* Live Discord Lanyard Presence Card (bottom-center on desktop, bottom-right on mobile) */}
      <DiscordLanyard visible={splashDone} hideOnMobile={Boolean(activeDisc)} />

      {/* Arrow-Key Focused Front Disc Control Card */}
      <AnimatePresence mode="wait">
        {!isIntroRunning && !activeDisc && focusedDisc && !indexOpen && (
          <motion.div
            key={focusedDisc.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 300, damping: 28 }}
            className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 md:bottom-[5.75rem]"
          >
            <div className="liquid-glass radius-organic-md flex items-center gap-3 px-4 py-3 md:gap-5 md:px-6 md:py-3.5">
              <button
                type="button"
                onClick={() => handleFocusStep(-1)}
                aria-label="Previous disc"
                className="liquid-btn h-8 w-8 !p-0 shrink-0"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>

              <div className="min-w-[160px] text-center md:min-w-[220px]">
                <p className="font-mono text-[11px] tabular-nums text-[var(--accent-bright)] text-glow-accent">
                  Disc {focusedDisc.index} · {focusedDisc.subtitle}
                </p>
                <p className="font-display text-2xl font-semibold leading-none tracking-tight text-[var(--ink)] text-glow-strong md:text-3xl">
                  {focusedDisc.title}
                </p>
              </div>

              <button
                type="button"
                onClick={() => handleSelectDisc(focusedDisc.id)}
                className="liquid-btn px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
              >
                Open
              </button>

              <button
                type="button"
                onClick={() => handleFocusStep(1)}
                aria-label="Next disc"
                className="liquid-btn h-8 w-8 !p-0 shrink-0"
              >
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Right Quiet Editorial Anchor & Hover Caption when no disc is focused */}
      <AnimatePresence>
        {!isIntroRunning && !activeDisc && !focusedDisc && !indexOpen && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="fixed bottom-[12.8rem] left-5 right-5 z-20 flex flex-col gap-3 pointer-events-none md:bottom-8 md:left-auto md:right-8 md:items-end md:text-right"
          >
            <AnimatePresence mode="wait">
              {hoveredDisc ? (
                <motion.div
                  key={hoveredDisc.id}
                  initial={{ opacity: 0, y: 10, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                  className="liquid-glass radius-organic-sm hidden md:flex items-center gap-4 px-5 py-3 pointer-events-auto"
                >
                  <span className="font-mono text-sm tabular-nums text-[var(--accent-bright)] text-glow-accent">
                    {hoveredDisc.index}
                  </span>
                  <div className="text-left">
                    <p className="font-display text-2xl font-medium leading-none text-[var(--ink)] text-glow-strong">
                      {hoveredDisc.title}
                    </p>
                    <p className="mt-1 text-xs text-[var(--ink-muted)] text-glow">{hoveredDisc.subtitle}</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="anchor" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <p className="text-xs font-mono text-[var(--accent-bright)] text-glow-accent">
                    Personal Digital Archive
                  </p>
                  <h1
                    className="mt-1 font-display text-4xl font-semibold leading-[0.94] tracking-tight text-[var(--ink)] text-glow-strong md:text-5xl"
                    style={{ textWrap: 'balance' }}
                  >
                    A collection of creation.
                  </h1>
                  <p className="mt-2 text-xs text-[var(--ink-muted)] text-glow">
                    Scroll or press ← / → to rotate discs up front · Click any jewel case
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Touch Carousel Strip */}
      {!isIntroRunning && !activeDisc && (
        <div
          className={`fixed inset-x-0 bottom-[5.25rem] z-20 px-4 ${
            webglFailed ? 'block' : 'block md:hidden'
          }`}
        >
          <div className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory">
            {DISC_CATALOGUE.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => handleSelectDisc(d.id)}
                className="liquid-glass radius-organic-sm snap-start flex w-[205px] shrink-0 flex-col items-start p-3.5 text-left cursor-pointer"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="font-mono text-xs tabular-nums text-[var(--accent-bright)] text-glow-accent">
                    {d.index}
                  </span>
                  <Disc3 className="h-4 w-4 text-[var(--ink-muted)]" aria-hidden="true" />
                </div>
                <span className="mt-2.5 font-display text-2xl font-medium leading-none text-[var(--ink)] text-glow-strong">
                  {d.title}
                </span>
                <span className="mt-1 text-xs text-[var(--ink-muted)] text-glow truncate w-full">
                  {d.subtitle}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Floating Liquid-Glass Archive Catalogue Index */}
      <AnimatePresence>
        {indexOpen && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ type: 'spring', stiffness: 280, damping: 28 }}
            className="fixed inset-x-4 top-[4.6rem] z-35 md:left-auto md:right-7 md:w-[400px]"
          >
            <div className="liquid-glass liquid-glass-strong radius-organic-md max-h-[72svh] flex flex-col">
              <nav
                aria-label="Disc archive catalogue"
                className="archive-scroll liquid-glass-scroll flex-1 min-h-0 p-3"
              >
                {DISC_CATALOGUE.map((d) => {
                  const isSelected = activeDiscId === d.id || focusedDiscId === d.id;
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => handleSelectDisc(d.id)}
                      onMouseEnter={() => setHoveredDiscId(d.id)}
                      onMouseLeave={() => setHoveredDiscId(null)}
                      className={`flex w-full items-center justify-between gap-3 radius-organic-sm px-4 py-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent-soft)] text-[var(--ink)]'
                          : 'hover:bg-white/[0.05] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-baseline gap-3.5 min-w-0">
                        <span className="font-mono text-xs tabular-nums text-[var(--accent-bright)] text-glow-accent shrink-0">
                          {d.index}
                        </span>
                        <div className="min-w-0">
                          <p className="font-display text-xl font-medium leading-none text-[var(--ink)] text-glow truncate">
                            {d.title}
                          </p>
                          <p className="mt-1 text-xs text-[var(--ink-subtle)] truncate">
                            {d.subtitle}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] text-[var(--ink-subtle)] shrink-0 hidden sm:inline">
                        {d.status}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Open Chapter Sheet */}
      <ChapterOverlay
        disc={activeDisc}
        total={DISC_CATALOGUE.length}
        hardwareExploded={hardwareExploded}
        disabled={terminalOpen}
        onToggleExploded={() => setHardwareExploded((v) => (v > 0.5 ? 0 : 1))}
        onClose={() => handleSelectDisc(null)}
        onStep={handleStep}
      />

      {/* NERV OS // Field Terminal (Theme-Synced Liquid Glass + VHS CRT) */}
      <NervTerminal
        open={terminalOpen && splashDone}
        anchorRef={terminalBtnRef}
        onClose={() => setTerminalOpen(false)}
        onOpenDisc={handleSelectDisc}
        isPlaying={isPlaying}
        isMuted={isMuted}
        volume={volume}
        onTogglePlay={handleTogglePlay}
        onToggleMute={handleToggleMute}
        onVolumeChange={handleVolumeChange}
      />
    </main>
  );
}
