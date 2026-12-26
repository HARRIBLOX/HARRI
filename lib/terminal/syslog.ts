import type { SyslogEntry } from './types';

type SyslogCategory = SyslogEntry['category'];

const EVENT_POOL: Array<{ category: SyslogCategory; severity: 'INFO' | 'WARN'; message: string }> = [
  { category: 'CORE', severity: 'INFO', message: 'UNIT 01 environment initialised (simulated)' },
  { category: 'ARCHIVE', severity: 'INFO', message: 'Optical media index mounted: 9 discs available' },
  { category: 'DISPLAY', severity: 'INFO', message: 'Liquid glass rendering active' },
  { category: 'NETWORK', severity: 'INFO', message: 'External data interface ready' },
  { category: 'NERV', severity: 'INFO', message: 'All systems nominal' },
  { category: 'STORAGE', severity: 'INFO', message: 'Read-only archive snapshot verified' },
  { category: 'SECURITY', severity: 'INFO', message: 'Sandbox boundary enforced — local session isolated' },
  { category: 'CORE', severity: 'INFO', message: 'Terminal phosphor buffer refreshed' },
  { category: 'ARCHIVE', severity: 'INFO', message: 'Disc 05 shader reference table cached' },
  { category: 'DISPLAY', severity: 'WARN', message: 'Minor CRT tracking drift corrected (simulated)' },
  { category: 'NETWORK', severity: 'WARN', message: 'Atmospheric telemetry poll awaiting manual request' },
  { category: 'NERV', severity: 'INFO', message: 'Field workstation standing by for command input' },
  { category: 'STORAGE', severity: 'INFO', message: 'Spindle telemetry idle — optical deck quiet' },
  { category: 'SECURITY', severity: 'WARN', message: 'Unrecognized edge proximity event logged (simulated)' },
  { category: 'CORE', severity: 'INFO', message: 'O.D.I.N. architecture notes indexed locally' },
  { category: 'ARCHIVE', severity: 'INFO', message: 'EARTHWAVE SDR log cross-referenced' },
];

function formatClock(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function createInitialSyslog(): SyslogEntry[] {
  const now = Date.now();
  const seed = EVENT_POOL.slice(0, 6);
  return seed.map((item, idx) => ({
    id: idx + 1,
    timestamp: formatClock(new Date(now - (seed.length - idx) * 4200)),
    category: item.category,
    severity: item.severity,
    message: item.message,
  }));
}

export function generateNextSyslogEntry(nextId: number): SyslogEntry {
  const pool = EVENT_POOL.slice(5);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return {
    id: nextId,
    timestamp: formatClock(),
    category: pick.category,
    severity: pick.severity,
    message: pick.message,
  };
}
