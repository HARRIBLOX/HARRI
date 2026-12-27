'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Compass,
  Droplets,
  ExternalLink,
  LocateFixed,
  Minus,
  Pause,
  Play,
  RefreshCw,
  Sun,
  Terminal,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import {
  KNOWN_COMMANDS,
  SUGGESTED_COMMANDS,
  executeTerminalCommand,
  nextBlockId,
} from '@/lib/terminal/commands';
import { getAutocompleteMatches } from '@/lib/terminal/filesystem';
import { createInitialSyslog, generateNextSyslogEntry } from '@/lib/terminal/syslog';
import type {
  CommandActions,
  FastfetchPayload,
  SyslogEntry,
  TerminalBlock,
  TerminalTone,
} from '@/lib/terminal/types';

interface NervTerminalProps {
  open: boolean;
  anchorRef?: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onOpenDisc: (discId: string) => void;
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  onTogglePlay: () => void;
  onToggleMute: () => void;
  onVolumeChange: (v: number) => void;
}

const HISTORY_STORAGE_KEY = 'nerv_os_cmd_history';

function loadSavedHistory(): string[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(-50) : [];
  } catch {
    return [];
  }
}

function createBootBlocks(): TerminalBlock[] {
  return [
    {
      id: 'boot-header',
      kind: 'lines',
      lines: [
        { text: 'NERV OS // FIELD TERMINAL  [UNIT 01 ARCHIVE DECK]', tone: 'accent' },
        { text: 'Session isolated · Logs simulated · Weather live via Open-Meteo', tone: 'muted' },
        { text: 'Type `help` or select a command below to begin.', tone: 'green' },
      ],
    },
  ];
}

function WeatherGlyph({ code, isDay }: { code: number; isDay: boolean }) {
  const cls = 'h-5 w-5 text-[var(--term-ink)] shrink-0';
  if (code === 0) return <Sun className={cls} aria-hidden="true" />;
  if (code === 1 || code === 2) return isDay ? <CloudSun className={cls} aria-hidden="true" /> : <Cloud className={cls} aria-hidden="true" />;
  if (code >= 95) return <CloudLightning className="h-5 w-5 text-[var(--term-ink-warn)] shrink-0" aria-hidden="true" />;
  if (code >= 71 && code <= 77) return <CloudSnow className={cls} aria-hidden="true" />;
  if (code >= 51) return <CloudRain className={cls} aria-hidden="true" />;
  return <Cloud className={cls} aria-hidden="true" />;
}

function toneClass(tone?: TerminalTone): string {
  switch (tone) {
    case 'warn':
      return 'nerv-phosphor-warn';
    case 'muted':
      return 'nerv-phosphor-muted';
    case 'accent':
      return 'nerv-phosphor-accent font-semibold';
    case 'ascii':
      return 'nerv-phosphor whitespace-pre';
    case 'green':
    default:
      return 'nerv-phosphor';
  }
}

function FastfetchBlockView({
  payload,
  onProgress,
}: {
  payload: FastfetchPayload;
  onProgress?: () => void;
}) {
  const totalChars = payload.rows.reduce((sum, r) => sum + r.value.length, 0);
  const [revealed, setRevealed] = useState<number>(() => {
    if (!payload.animate) return totalChars;
    if (typeof window !== 'undefined') {
      try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          return totalChars;
        }
      } catch {
        // ignore
      }
    }
    return 0;
  });

  useEffect(() => {
    if (revealed >= totalChars) return;
    // Fast, crisp character-by-character stream (~450ms total)
    const step = Math.max(2, Math.ceil(totalChars / 32));
    const id = window.setTimeout(() => {
      setRevealed((prev) => Math.min(totalChars, prev + step));
      onProgress?.();
    }, 16);
    return () => window.clearTimeout(id);
  }, [revealed, totalChars, onProgress]);

  const maxLabelLen = payload.rows.reduce((m, r) => Math.max(m, r.label.length), 6);
  const isDone = revealed >= totalChars;

  const rowRanges = payload.rows.map((row, idx) => {
    const start = payload.rows.slice(0, idx).reduce((sum, r) => sum + r.value.length, 0);
    return { row, start, end: start + row.value.length };
  });

  return (
    <div className="my-1 rounded-xl border border-[var(--term-border-soft)] bg-black/40 p-3 font-mono text-[10.5px] leading-[1.5] overflow-hidden">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:gap-3.5">
        {payload.art && payload.art.length > 0 && (
          <pre
            aria-hidden="true"
            className="hidden sm:block shrink-0 nerv-phosphor-accent text-[10px] leading-[1.35] select-none opacity-90 pt-0.5"
          >
            {payload.art.join('\n')}
          </pre>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <span className="nerv-phosphor-accent font-semibold tracking-wide break-all">
              {payload.header}
            </span>
            {payload.subtitle && (
              <span className="text-[9.5px] nerv-phosphor-muted truncate">
                {payload.subtitle}
              </span>
            )}
          </div>
          <div className="my-1 border-b border-[var(--term-border-soft)]" />

          <div className="space-y-0.5">
            {rowRanges.map(({ row, start, end }) => {
              if (revealed <= start && !isDone) return null;
              const shownCount = isDone
                ? row.value.length
                : Math.max(0, Math.min(row.value.length, revealed - start));
              const shownText = row.value.slice(0, shownCount);
              const showCaret = !isDone && revealed >= start && revealed < end;

              return (
                <div key={row.label} className="flex items-baseline gap-2 min-w-0">
                  <span
                    className="nerv-phosphor-accent shrink-0 select-none"
                    style={{ width: `${Math.min(11, maxLabelLen + 1)}ch` }}
                  >
                    {row.label}
                  </span>
                  <span className={`${toneClass(row.tone)} min-w-0 flex-1 break-words`}>
                    {shownText}
                    {showCaret && (
                      <span className="inline-block h-[10px] w-[5px] bg-[var(--term-cursor)] align-middle ml-0.5" />
                    )}
                  </span>
                </div>
              );
            })}
          </div>

          {payload.swatches && isDone && (
            <div aria-hidden="true" className="mt-2 flex items-center gap-1.5">
              {['var(--term-ink-muted)', 'var(--term-ink)', 'var(--term-ink-accent)', 'var(--term-cursor)', 'var(--term-ink-warn)'].map((color, idx) => (
                <span
                  key={idx}
                  className="h-2.5 w-4 rounded-[3px] opacity-85"
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          )}

          {payload.footer && isDone && (
            <>
              <div className="mt-2 mb-1 border-b border-[var(--term-border-soft)]" />
              <p className="text-[9.5px] tracking-[0.08em] nerv-phosphor-muted break-words">
                {payload.footer}
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function computeAnchoredPos(anchorEl: HTMLElement | null): { x: number; y: number } {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const panelW = Math.min(476, vw - 24);
  const pad = 12;

  if (!anchorEl) {
    return {
      x: Math.max(pad, Math.min(vw - panelW - pad, vw - panelW - 20)),
      y: 62,
    };
  }

  const rect = anchorEl.getBoundingClientRect();
  const top = Math.max(52, Math.round(rect.bottom + 8));

  if (vw < 640) {
    return {
      x: Math.round((vw - panelW) / 2),
      y: top,
    };
  }

  // Align cleanly near the Terminal button (centered-to-right clamped inside viewport)
  const idealX = Math.round(rect.left - 36);
  const x = Math.max(pad, Math.min(vw - panelW - pad, idealX));
  return { x, y: top };
}

export default function NervTerminal({
  open,
  anchorRef,
  onClose,
  onOpenDisc,
  isPlaying,
  isMuted,
  volume,
  onTogglePlay,
  onToggleMute,
  onVolumeChange,
}: NervTerminalProps) {
  const [blocks, setBlocks] = useState<TerminalBlock[]>(() => createBootBlocks());
  const [input, setInput] = useState('');
  const [cwd, setCwd] = useState('/');
  const [history, setHistory] = useState<string[]>(() => loadSavedHistory());
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const [isBusy, setIsBusy] = useState(false);
  const [audioDeckOpen, setAudioDeckOpen] = useState(false);
  const [syslogEntries, setSyslogEntries] = useState<SyslogEntry[]>(() => createInitialSyslog());
  const [syslogFollowing, setSyslogFollowing] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [clockText, setClockText] = useState('');

  const inputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const draggedRef = useRef(false);
  const dragStateRef = useRef<{ active: boolean; ox: number; oy: number }>({
    active: false,
    ox: 0,
    oy: 0,
  });
  const historyRef = useRef(history);
  const syslogRef = useRef(syslogEntries);
  const nextLogIdRef = useRef(syslogEntries.length + 1);
  const audioRef = useRef({ isPlaying, isMuted, volume });

  useEffect(() => {
    historyRef.current = history;
  }, [history]);
  useEffect(() => {
    syslogRef.current = syslogEntries;
  }, [syslogEntries]);
  useEffect(() => {
    audioRef.current = { isPlaying, isMuted, volume };
  }, [isPlaying, isMuted, volume]);

  // Subtle VHS deck clock tick while open
  useEffect(() => {
    if (!open) return;
    const updateClock = () => {
      setClockText(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  // Anchor terminal directly near the top-bar Terminal button whenever opened
  useLayoutEffect(() => {
    if (!open) return;
    draggedRef.current = false;
    setPos(computeAnchoredPos(anchorRef?.current ?? null));
  }, [open, anchorRef]);

  // Keep anchored near the button on viewport resize until the user drags it
  useEffect(() => {
    if (!open) return;
    const handleResize = () => {
      if (!draggedRef.current) {
        setPos(computeAnchoredPos(anchorRef?.current ?? null));
      } else {
        setPos((prev) => {
          if (!prev) return computeAnchoredPos(anchorRef?.current ?? null);
          const maxX = Math.max(12, window.innerWidth - Math.min(476, window.innerWidth - 24) - 12);
          const maxY = Math.max(52, window.innerHeight - 160);
          return {
            x: Math.max(12, Math.min(maxX, prev.x)),
            y: Math.max(52, Math.min(maxY, prev.y)),
          };
        });
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [open, anchorRef]);

  // Focus input when opened
  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  // Auto-scroll terminal buffer only when user is already near the bottom
  const scrollToBottom = useCallback((force = false) => {
    const el = scrollRef.current;
    if (!el) return;
    if (force || el.scrollHeight - el.scrollTop - el.clientHeight < 72) {
      el.scrollTop = el.scrollHeight;
    }
  }, []);

  useEffect(() => {
    scrollToBottom(true);
  }, [blocks, syslogEntries, scrollToBottom]);

  // Simulated syslog follow stream (runs only when user enables `syslog -f` while open)
  useEffect(() => {
    if (!open || !syslogFollowing) return;
    const id = window.setInterval(() => {
      const entry = generateNextSyslogEntry(nextLogIdRef.current++);
      setSyslogEntries((prev) => [...prev.slice(-29), entry]);
    }, 2600);
    return () => window.clearInterval(id);
  }, [open, syslogFollowing]);

  const appendBlock = useCallback((block: TerminalBlock) => {
    setBlocks((prev) => [...prev.slice(-60), block]);
  }, []);

  const replaceBlock = useCallback((id: string, block: TerminalBlock) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? block : b)));
  }, []);

  const buildActions = useCallback(
    (): CommandActions => ({
      openDisc: onOpenDisc,
      setAudioOpen: setAudioDeckOpen,
      toggleMute: onToggleMute,
      togglePlay: onTogglePlay,
      closeTerminal: onClose,
      clearOutput: () => setBlocks([]),
      startSyslogFollow: () => setSyslogFollowing(true),
      stopSyslogFollow: () => setSyslogFollowing(false),
      clearSyslog: () => {
        setSyslogEntries([]);
        setSyslogFollowing(false);
      },
      appendBlock,
      replaceBlock,
      getHistory: () => historyRef.current,
      getSyslog: () => syslogRef.current,
      getAudioState: () => audioRef.current,
    }),
    [appendBlock, onClose, onOpenDisc, onToggleMute, onTogglePlay, replaceBlock]
  );

  const runCommand = useCallback(
    async (raw: string) => {
      const trimmed = raw.trim();
      if (trimmed) {
        setHistory((prev) => {
          const next = prev[prev.length - 1] === trimmed ? prev : [...prev.slice(-49), trimmed];
          try {
            localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore storage limits
          }
          return next;
        });
      }
      setHistoryIdx(-1);
      setInput('');
      setIsBusy(true);
      try {
        await executeTerminalCommand(raw, { cwd, setCwd, actions: buildActions() });
      } finally {
        setIsBusy(false);
        window.setTimeout(() => inputRef.current?.focus(), 20);
      }
    },
    [buildActions, cwd]
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Stop arrow keys / space / enter from reaching the global 3D archive shortcuts
    e.stopPropagation();

    if (e.key === 'Enter') {
      e.preventDefault();
      void runCommand(input);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = historyIdx === -1 ? history.length - 1 : Math.max(0, historyIdx - 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx === -1) return;
      const nextIdx = historyIdx + 1;
      if (nextIdx >= history.length) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.trimStart().split(/\s+/);
      if (parts.length <= 1 && !/\s$/.test(input)) {
        const partial = parts[0].toLowerCase();
        const matches = KNOWN_COMMANDS.filter((c) => c.startsWith(partial));
        if (matches.length === 1) {
          setInput(`${matches[0]} `);
        } else if (matches.length > 1) {
          appendBlock({
            id: nextBlockId(),
            kind: 'lines',
            lines: [{ text: matches.join('   '), tone: 'muted' }],
          });
        }
      } else {
        const hasTrailingSpace = /\s$/.test(input);
        const last = hasTrailingSpace ? '' : parts[parts.length - 1];
        const matches = getAutocompleteMatches(cwd, last);
        if (matches.length === 1) {
          const nextParts = hasTrailingSpace ? [...parts, matches[0]] : [...parts.slice(0, -1), matches[0]];
          setInput(nextParts.join(' '));
        } else if (matches.length > 1) {
          appendBlock({
            id: nextBlockId(),
            kind: 'lines',
            lines: [{ text: matches.join('   '), tone: 'muted' }],
          });
        }
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  // Drag handler for compact workstation header bar (desktop)
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (window.innerWidth < 768) return;
    const rect = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect();
    dragStateRef.current = {
      active: true,
      ox: e.clientX - rect.left,
      oy: e.clientY - rect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.active) return;
    draggedRef.current = true;
    const maxX = Math.max(12, window.innerWidth - Math.min(476, window.innerWidth - 24) - 12);
    const maxY = Math.max(52, window.innerHeight - 160);
    const x = Math.max(12, Math.min(maxX, e.clientX - dragStateRef.current.ox));
    const y = Math.max(52, Math.min(maxY, e.clientY - dragStateRef.current.oy));
    setPos({ x, y });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const renderAudioDeck = (key: string) => (
    <div
      key={key}
      className="my-1.5 rounded-xl border border-[var(--term-border)] bg-black/45 p-3 font-mono text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="nerv-phosphor-accent tracking-wider">TAPE DECK · CONZEPT 7</span>
        <span className="nerv-phosphor-muted">{isMuted ? 'MUTED' : isPlaying ? 'PLAY' : 'PAUSED'}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onTogglePlay}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[var(--term-border)] bg-[var(--term-tint)] px-2.5 nerv-phosphor hover:bg-[var(--term-tint-hover)] cursor-pointer"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--term-border-soft)] bg-white/5 nerv-phosphor hover:bg-[var(--term-tint)] cursor-pointer"
        >
          {isMuted ? <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> : <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
          aria-label="Music volume"
          className="h-1 flex-1 accent-[var(--term-cursor)] cursor-pointer"
        />
        <span className="w-8 text-right tabular-nums nerv-phosphor-muted">
          {Math.round(volume * 100)}%
        </span>
      </div>
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.section
          key="nerv-field-terminal"
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          aria-label="NERV OS Field Terminal"
          onWheel={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="fixed z-45 w-[min(476px,calc(100vw-1.5rem))] max-h-[min(520px,calc(100svh-6rem))] flex flex-col nerv-terminal-shell"
          style={{
            ...(pos
              ? { left: pos.x, top: pos.y }
              : { right: '1.25rem', top: '3.95rem' }),
            transformOrigin: 'top center',
          }}
        >
          {/* Subtle CRT Scanlines & Slow VHS Tracking Shimmer */}
          <div aria-hidden="true" className="nerv-crt-scanlines" />
          <div aria-hidden="true" className="nerv-vhs-tracking" />

          {/* Draggable Old-School Workstation Header */}
          <div
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerUp}
            onPointerCancel={handleHeaderPointerUp}
            className="relative z-10 flex items-center justify-between gap-2 border-b border-[var(--term-border-soft)] bg-black/35 px-3.5 py-2.5 select-none md:cursor-move"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="h-3.5 w-3.5 text-[var(--term-ink)] shrink-0" aria-hidden="true" />
              <span className="font-mono text-[11px] font-semibold tracking-[0.12em] nerv-phosphor-accent truncate">
                NERV OS // FIELD TERMINAL
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-[10px] tabular-nums nerv-phosphor-muted hidden sm:inline">
                {clockText || 'VHS 1999'}
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Minimise terminal"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[var(--term-ink-muted)] hover:border-[var(--term-border-strong)] hover:text-[var(--term-ink-accent)] cursor-pointer"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close terminal"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[var(--term-ink-muted)] hover:border-[var(--term-warn-border)] hover:text-[var(--term-ink-warn)] cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Phosphor Output Buffer */}
          <div
            ref={scrollRef}
            onClick={() => inputRef.current?.focus()}
            className="nerv-scroll relative z-10 flex-1 min-h-0 max-h-[min(360px,calc(100svh-13.5rem))] overflow-y-auto overscroll-contain px-3.5 py-3 font-mono text-[11.5px] leading-[1.55] space-y-2"
          >
            {blocks.map((block) => {
              if (block.kind === 'command') {
                return (
                  <div key={block.id} className="flex items-baseline gap-1.5 break-all">
                    <span className="nerv-phosphor-muted shrink-0">{`unit01:${block.cwd}$`}</span>
                    <span className="nerv-phosphor-accent">{block.text}</span>
                  </div>
                );
              }

              if (block.kind === 'lines') {
                return (
                  <div key={block.id} className="space-y-0.5">
                    {block.lines.map((line, i) => (
                      <p key={i} className={`${toneClass(line.tone)} break-words whitespace-pre-wrap`}>
                        {line.text || '\u00A0'}
                      </p>
                    ))}
                  </div>
                );
              }

              if (block.kind === 'fastfetch') {
                return (
                  <FastfetchBlockView
                    key={block.id}
                    payload={block.payload}
                    onProgress={scrollToBottom}
                  />
                );
              }

              if (block.kind === 'weather') {
                const { report } = block;
                return (
                  <div
                    key={block.id}
                    className="rounded-xl border border-[var(--term-border-soft)] bg-black/40 p-3 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <WeatherGlyph code={report.weatherCode} isDay={report.isDay} />
                        <div className="min-w-0">
                          <p className="nerv-phosphor-accent font-semibold truncate">
                            {report.locationName}
                            {report.region ? `, ${report.region}` : ''}
                          </p>
                          <p className="text-[10.5px] nerv-phosphor-muted">
                            {report.condition} · Updated {report.updatedAt}
                          </p>
                        </div>
                      </div>
                      <span className="text-lg font-semibold tabular-nums nerv-phosphor-accent shrink-0">
                        {report.temperature}°C
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] nerv-phosphor">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        Feels {report.apparentTemperature}°C
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Droplets className="h-3 w-3" aria-hidden="true" />
                        {report.humidity}%
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Wind className="h-3 w-3" aria-hidden="true" />
                        {report.windSpeed} km/h
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--term-border-soft)] pt-2 sm:grid-cols-4">
                      {report.forecast.map((day) => (
                        <div key={day.date} className="text-[10px]">
                          <p className="nerv-phosphor-muted truncate">{day.date}</p>
                          <p className="tabular-nums nerv-phosphor">
                            {day.tempMax}° / {day.tempMin}°
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void runCommand(`weather ${report.locationName}`)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--term-border)] px-2 py-0.5 text-[10px] nerv-phosphor hover:bg-[var(--term-tint)] cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={() => void runCommand('weather here')}
                        className="inline-flex items-center gap-1 rounded border border-[var(--term-border)] px-2 py-0.5 text-[10px] nerv-phosphor-muted hover:text-[var(--term-ink)] hover:bg-[var(--term-tint)] cursor-pointer"
                      >
                        <LocateFixed className="h-2.5 w-2.5" aria-hidden="true" />
                        Use my location
                      </button>
                    </div>
                  </div>
                );
              }

              if (block.kind === 'weather-error') {
                return (
                  <div
                    key={block.id}
                    className="rounded-xl border border-[var(--term-warn-border)] bg-[var(--term-warn-bg)] p-2.5 space-y-2"
                  >
                    <p className="nerv-phosphor-warn">Weather lookup failed: {block.message}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runCommand(block.query ? `weather ${block.query}` : 'weather')}
                        className="inline-flex items-center gap-1 rounded border border-[var(--term-warn-border)] px-2 py-0.5 text-[10px] nerv-phosphor-warn hover:bg-white/10 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => void runCommand('weather')}
                        className="inline-flex items-center gap-1 rounded border border-[var(--term-border)] px-2 py-0.5 text-[10px] nerv-phosphor hover:bg-[var(--term-tint)] cursor-pointer"
                      >
                        Coimbatore default
                      </button>
                    </div>
                  </div>
                );
              }

              if (block.kind === 'space') {
                const { snapshot } = block;
                return (
                  <div
                    key={block.id}
                    className="rounded-xl border border-[var(--term-border-soft)] bg-black/40 p-3 space-y-1.5"
                  >
                    <p className="nerv-phosphor-accent font-semibold flex items-center gap-1.5">
                      <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                      ORBITAL TELEMETRY · {snapshot.fetchedAt}
                    </p>
                    <p className="nerv-phosphor tabular-nums">
                      Julian Date: {snapshot.julianDate}
                    </p>
                    <p className="nerv-phosphor tabular-nums">
                      Moon: {snapshot.moonPhase} ({snapshot.moonIllumination}% lit)
                    </p>
                    {snapshot.iss ? (
                      <p className="nerv-phosphor-muted tabular-nums">
                        ISS: {snapshot.iss.latitude.toFixed(2)}°, {snapshot.iss.longitude.toFixed(2)}° · {snapshot.iss.altitudeKm} km · {snapshot.iss.velocityKmh.toLocaleString()} km/h ({snapshot.iss.visibility})
                      </p>
                    ) : (
                      <p className="nerv-phosphor-muted">
                        ISS beacon unreachable — local ephemeris active.
                      </p>
                    )}
                  </div>
                );
              }

              if (block.kind === 'repos') {
                return (
                  <div key={block.id} className="space-y-1.5">
                    <p className="nerv-phosphor-accent font-semibold">
                      GITHUB PUBLIC REPOS · @{block.username}
                    </p>
                    <div className="divide-y divide-[var(--term-border-soft)] border-y border-[var(--term-border-soft)]">
                      {block.repos.map((repo) => (
                        <div key={repo.name} className="py-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={repo.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 nerv-phosphor hover:underline truncate"
                            >
                              {repo.name}
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            </a>
                            <span className="text-[10px] nerv-phosphor-muted tabular-nums shrink-0">
                              {repo.language ?? 'Code'} · ★ {repo.stars}
                            </span>
                          </div>
                          {repo.description && (
                            <p className="text-[10px] nerv-phosphor-muted truncate">
                              {repo.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (block.kind === 'syslog') {
                const liveEntries = syslogEntries;
                return (
                  <div key={block.id} className="rounded-xl border border-[var(--term-border-soft)] bg-black/45 p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 border-b border-[var(--term-border-soft)] pb-1.5">
                      <span className="text-[10px] nerv-phosphor-muted">
                        SIMULATED NERV SYSLOG {syslogFollowing ? '(FOLLOWING)' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSyslogFollowing((v) => !v)}
                          className="rounded border border-[var(--term-border)] px-1.5 py-0.5 text-[10px] nerv-phosphor hover:bg-[var(--term-tint)] cursor-pointer"
                        >
                          {syslogFollowing ? 'Pause' : 'Follow'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSyslogEntries([]);
                            setSyslogFollowing(false);
                          }}
                          className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] nerv-phosphor-muted hover:text-[var(--term-ink-warn)] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                    {liveEntries.length === 0 ? (
                      <p className="py-1 text-[10.5px] nerv-phosphor-muted">Log buffer empty.</p>
                    ) : (
                      liveEntries.slice(-10).map((entry) => (
                        <p key={entry.id} className="text-[10.5px] leading-snug break-words">
                          <span className="nerv-phosphor-muted tabular-nums">[{entry.timestamp}]</span>{' '}
                          <span className={entry.severity === 'WARN' ? 'nerv-phosphor-warn' : 'nerv-phosphor-accent'}>
                            [{entry.category}]
                          </span>{' '}
                          <span className={entry.severity === 'WARN' ? 'nerv-phosphor-warn' : 'nerv-phosphor'}>
                            {entry.message}
                          </span>
                        </p>
                      ))
                    )}
                  </div>
                );
              }

              if (block.kind === 'audio') {
                return renderAudioDeck(block.id);
              }

              return null;
            })}

            {audioDeckOpen && blocks.every((b) => b.kind !== 'audio') && renderAudioDeck('pinned-audio')}
          </div>

          {/* Clickable Command Suggestions Strip */}
          <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto border-t border-[var(--term-border-soft)] bg-black/30 px-3 py-1.5">
            {SUGGESTED_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => void runCommand(cmd)}
                className="shrink-0 rounded-full border border-[var(--term-border-soft)] bg-[var(--term-tint)] px-2.5 py-0.5 font-mono text-[10px] nerv-phosphor hover:border-[var(--term-border-strong)] hover:bg-[var(--term-tint-hover)] transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Live Command Prompt Input */}
          <div className="relative z-10 flex items-center gap-2 border-t border-[var(--term-border-soft)] bg-black/50 px-3.5 py-2.5 font-mono text-[12px]">
            <span className="nerv-phosphor-muted shrink-0 select-none">{`unit01:${cwd}$`}</span>
            <div className="relative flex flex-1 items-center min-w-0 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none flex items-center whitespace-pre text-[12px]"
              >
                <span className="invisible">{input}</span>
                <span className="nerv-cursor-blink inline-block h-3.5 w-[7px] bg-[var(--term-cursor)] shrink-0" />
              </div>
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isBusy}
                spellCheck={false}
                autoComplete="off"
                aria-label="NERV OS terminal command input"
                placeholder="type help..."
                className="absolute inset-0 w-full bg-transparent nerv-phosphor-accent placeholder:text-[var(--term-placeholder)] outline-none caret-transparent"
              />
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
