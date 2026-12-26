'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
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
  SyslogEntry,
  TerminalBlock,
  TerminalTone,
} from '@/lib/terminal/types';

interface NervTerminalProps {
  open: boolean;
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
  const cls = 'h-5 w-5 text-[#86efac] shrink-0';
  if (code === 0) return <Sun className={cls} aria-hidden="true" />;
  if (code === 1 || code === 2) return isDay ? <CloudSun className={cls} aria-hidden="true" /> : <Cloud className={cls} aria-hidden="true" />;
  if (code >= 95) return <CloudLightning className="h-5 w-5 text-[#fb7185] shrink-0" aria-hidden="true" />;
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

export default function NervTerminal({
  open,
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

  // Focus input when opened
  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  // Auto-scroll terminal buffer on new output
  useEffect(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [blocks, syslogEntries]);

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
      const parts = input.split(' ');
      if (parts.length <= 1) {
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
        const last = parts[parts.length - 1];
        const matches = getAutocompleteMatches(cwd, last);
        if (matches.length === 1) {
          parts[parts.length - 1] = matches[0];
          setInput(parts.join(' '));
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
    const maxX = Math.max(12, window.innerWidth - 480);
    const maxY = Math.max(56, window.innerHeight - 160);
    const x = Math.max(12, Math.min(maxX, e.clientX - dragStateRef.current.ox));
    const y = Math.max(58, Math.min(maxY, e.clientY - dragStateRef.current.oy));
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
      className="my-1.5 rounded-xl border border-[#86efac]/25 bg-black/45 p-3 font-mono text-[11px]"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="nerv-phosphor-accent tracking-wider">TAPE DECK · CONZEPT 7</span>
        <span className="nerv-phosphor-muted">{isMuted ? 'MUTED' : isPlaying ? 'PLAY' : 'PAUSED'}</span>
      </div>
      <div className="mt-2.5 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onTogglePlay}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#86efac]/30 bg-[#86efac]/10 px-2.5 nerv-phosphor hover:bg-[#86efac]/20 cursor-pointer"
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#86efac]/25 bg-white/5 nerv-phosphor hover:bg-[#86efac]/15 cursor-pointer"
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
          className="h-1 flex-1 accent-[#4ade80] cursor-pointer"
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
          initial={{ opacity: 0, y: -14, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          aria-label="NERV OS Field Terminal"
          onWheel={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="fixed z-45 w-[min(476px,calc(100vw-1.5rem))] max-h-[min(520px,calc(100svh-7rem))] flex flex-col nerv-terminal-shell"
          style={
            pos
              ? { left: pos.x, top: pos.y }
              : { right: '1.25rem', top: '4.4rem' }
          }
        >
          {/* Subtle CRT Scanlines & Slow VHS Tracking Shimmer */}
          <div aria-hidden="true" className="nerv-crt-scanlines" />
          <div aria-hidden="true" className="nerv-vhs-tracking" />

          {/* Draggable Old-School Workstation Header */}
          <div
            onPointerDown={handleHeaderPointerDown}
            onPointerMove={handleHeaderPointerMove}
            onPointerUp={handleHeaderPointerUp}
            className="relative z-10 flex items-center justify-between gap-2 border-b border-[#86efac]/18 bg-black/35 px-3.5 py-2.5 select-none md:cursor-move"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Terminal className="h-3.5 w-3.5 text-[#86efac] shrink-0" aria-hidden="true" />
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
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[#8ca1ad] hover:border-[#86efac]/45 hover:text-[#d1fae5] cursor-pointer"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close terminal"
                className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/15 bg-white/5 text-[#8ca1ad] hover:border-[#fb7185]/60 hover:text-[#fb7185] cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable Phosphor Output Buffer */}
          <div
            ref={scrollRef}
            onClick={() => inputRef.current?.focus()}
            className="nerv-scroll relative z-10 flex-1 min-h-[240px] max-h-[340px] overflow-y-auto overscroll-contain px-3.5 py-3 font-mono text-[11.5px] leading-[1.55] space-y-2"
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

              if (block.kind === 'weather') {
                const { report } = block;
                return (
                  <div
                    key={block.id}
                    className="rounded-xl border border-[#86efac]/22 bg-black/40 p-3 space-y-2.5"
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

                    <div className="grid grid-cols-2 gap-1.5 border-t border-[#86efac]/15 pt-2 sm:grid-cols-4">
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
                        className="inline-flex items-center gap-1 rounded border border-[#86efac]/25 px-2 py-0.5 text-[10px] nerv-phosphor hover:bg-[#86efac]/15 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={() => void runCommand('weather here')}
                        className="inline-flex items-center gap-1 rounded border border-[#86efac]/25 px-2 py-0.5 text-[10px] nerv-phosphor-muted hover:text-[#86efac] hover:bg-[#86efac]/10 cursor-pointer"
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
                    className="rounded-xl border border-[#fb7185]/35 bg-[#2a060a]/45 p-2.5 space-y-2"
                  >
                    <p className="nerv-phosphor-warn">Weather lookup failed: {block.message}</p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runCommand(block.query ? `weather ${block.query}` : 'weather')}
                        className="inline-flex items-center gap-1 rounded border border-[#fb7185]/40 px-2 py-0.5 text-[10px] nerv-phosphor-warn hover:bg-[#fb7185]/15 cursor-pointer"
                      >
                        <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                        Retry
                      </button>
                      <button
                        type="button"
                        onClick={() => void runCommand('weather')}
                        className="inline-flex items-center gap-1 rounded border border-[#86efac]/25 px-2 py-0.5 text-[10px] nerv-phosphor hover:bg-[#86efac]/10 cursor-pointer"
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
                    className="rounded-xl border border-[#86efac]/22 bg-black/40 p-3 space-y-1.5"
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
                    <div className="divide-y divide-[#86efac]/12 border-y border-[#86efac]/18">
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
                  <div key={block.id} className="rounded-xl border border-[#86efac]/20 bg-black/45 p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 border-b border-[#86efac]/15 pb-1.5">
                      <span className="text-[10px] nerv-phosphor-muted">
                        SIMULATED NERV SYSLOG {syslogFollowing ? '(FOLLOWING)' : ''}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSyslogFollowing((v) => !v)}
                          className="rounded border border-[#86efac]/25 px-1.5 py-0.5 text-[10px] nerv-phosphor hover:bg-[#86efac]/15 cursor-pointer"
                        >
                          {syslogFollowing ? 'Pause' : 'Follow'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSyslogEntries([]);
                            setSyslogFollowing(false);
                          }}
                          className="rounded border border-white/15 px-1.5 py-0.5 text-[10px] nerv-phosphor-muted hover:text-[#fb7185] cursor-pointer"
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
          <div className="relative z-10 flex items-center gap-1.5 overflow-x-auto border-t border-[#86efac]/15 bg-black/30 px-3 py-1.5">
            {SUGGESTED_COMMANDS.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => void runCommand(cmd)}
                className="shrink-0 rounded-full border border-[#86efac]/22 bg-[#86efac]/8 px-2.5 py-0.5 font-mono text-[10px] nerv-phosphor hover:border-[#86efac]/55 hover:bg-[#86efac]/18 transition-colors cursor-pointer"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Live Command Prompt Input */}
          <div className="relative z-10 flex items-center gap-2 border-t border-[#86efac]/20 bg-black/50 px-3.5 py-2.5 font-mono text-[12px]">
            <span className="nerv-phosphor-muted shrink-0 select-none">{`unit01:${cwd}$`}</span>
            <div className="relative flex flex-1 items-center min-w-0 overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none flex items-center whitespace-pre text-[12px]"
              >
                <span className="invisible">{input}</span>
                <span className="nerv-cursor-blink inline-block h-3.5 w-[7px] bg-[#86efac]/85 shrink-0" />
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
                className="absolute inset-0 w-full bg-transparent nerv-phosphor-accent placeholder:text-[#647b74] outline-none caret-transparent"
              />
            </div>
          </div>
        </motion.section>
      )}
    </AnimatePresence>
  );
}
