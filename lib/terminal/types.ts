export type TerminalTone = 'default' | 'green' | 'muted' | 'warn' | 'accent' | 'ascii';

export interface WeatherForecastDay {
  date: string;
  tempMax: number;
  tempMin: number;
  code: number;
  label: string;
}

export interface WeatherReport {
  locationName: string;
  region?: string;
  country?: string;
  lat: number;
  lon: number;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  windSpeed: number;
  weatherCode: number;
  condition: string;
  isDay: boolean;
  updatedAt: string;
  forecast: WeatherForecastDay[];
}

export interface GithubRepoItem {
  name: string;
  description: string | null;
  url: string;
  language: string | null;
  stars: number;
  updated: string;
}

export interface SpaceSnapshot {
  julianDate: string;
  moonPhase: string;
  moonIllumination: number;
  iss?: {
    latitude: number;
    longitude: number;
    altitudeKm: number;
    velocityKmh: number;
    visibility: string;
  };
  fetchedAt: string;
}

export interface SyslogEntry {
  id: number;
  timestamp: string;
  category: 'CORE' | 'ARCHIVE' | 'DISPLAY' | 'NETWORK' | 'STORAGE' | 'SECURITY' | 'NERV';
  severity: 'INFO' | 'WARN';
  message: string;
}

export interface FastfetchRow {
  label: string;
  value: string;
  tone?: TerminalTone;
}

export interface FastfetchPayload {
  header: string;
  subtitle?: string;
  art?: string[];
  rows: FastfetchRow[];
  footer?: string;
  swatches?: boolean;
  animate?: boolean;
}

export type TerminalBlock =
  | { id: string; kind: 'command'; cwd: string; text: string }
  | { id: string; kind: 'lines'; lines: Array<{ text: string; tone?: TerminalTone }> }
  | { id: string; kind: 'fastfetch'; payload: FastfetchPayload }
  | { id: string; kind: 'weather'; report: WeatherReport }
  | { id: string; kind: 'weather-error'; query: string; message: string }
  | { id: string; kind: 'space'; snapshot: SpaceSnapshot }
  | { id: string; kind: 'repos'; username: string; repos: GithubRepoItem[] }
  | { id: string; kind: 'syslog'; entries: SyslogEntry[]; following: boolean }
  | { id: string; kind: 'audio' };

export interface CommandActions {
  openDisc: (discId: string) => void;
  setAudioOpen: (open: boolean) => void;
  toggleMute: () => void;
  togglePlay: () => void;
  closeTerminal: () => void;
  clearOutput: () => void;
  startSyslogFollow: () => void;
  stopSyslogFollow: () => void;
  clearSyslog: () => void;
  appendBlock: (block: TerminalBlock) => void;
  replaceBlock: (id: string, block: TerminalBlock) => void;
  getHistory: () => string[];
  getSyslog: () => SyslogEntry[];
  getAudioState: () => { isPlaying: boolean; isMuted: boolean; volume: number };
}
