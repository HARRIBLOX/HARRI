import { fetchPublicGithubRepos, fetchSpaceSnapshot, fetchWeatherReport } from './apis';
import { VFS, resolveVfsPath } from './filesystem';
import type { CommandActions, TerminalBlock, TerminalTone } from './types';

export const KNOWN_COMMANDS = [
  'help',
  'fastfetch',
  'neofetch',
  'time',
  'date',
  'whoami',
  'uname',
  'ls',
  'cd',
  'pwd',
  'cat',
  'projects',
  'github',
  'weather',
  'syslog',
  'music',
  'space',
  'blender',
  'open',
  'history',
  'clear',
  'exit',
];

export const SUGGESTED_COMMANDS = [
  'help',
  'fastfetch',
  'weather',
  'syslog -f',
  'projects',
  'space',
  'music',
  'blender',
];

const DISC_ALIASES: Record<string, string> = {
  '00': 'human',
  human: 'human',
  '01': 'machine',
  machine: 'machine',
  '02': 'unit01',
  unit01: 'unit01',
  nerv: 'unit01',
  '03': 'harrdns',
  harrdns: 'harrdns',
  '04': 'bloxwatch',
  bloxwatch: 'bloxwatch',
  '05': 'blender',
  blender: 'blender',
  '06': 'roblox',
  roblox: 'roblox',
  '07': 'experiments',
  experiments: 'experiments',
  earthwave: 'experiments',
  '08': 'future',
  future: 'future',
  odin: 'future',
};

let uidCounter = 1;
export function nextBlockId(): string {
  uidCounter += 1;
  return `blk-${uidCounter}-${Date.now()}`;
}

function linesBlock(lines: Array<{ text: string; tone?: TerminalTone }>): TerminalBlock {
  return { id: nextBlockId(), kind: 'lines', lines };
}

export interface ExecutionContext {
  cwd: string;
  setCwd: (next: string) => void;
  actions: CommandActions;
}

export async function executeTerminalCommand(rawInput: string, ctx: ExecutionContext): Promise<void> {
  const input = rawInput.trim();
  const { cwd, setCwd, actions } = ctx;

  actions.appendBlock({ id: nextBlockId(), kind: 'command', cwd, text: rawInput });
  if (!input) return;

  const tokens = input.split(/\s+/);
  const cmd = tokens[0].toLowerCase();
  const args = tokens.slice(1);
  const argStr = args.join(' ');

  switch (cmd) {
    case 'help': {
      actions.appendBlock(
        linesBlock([
          { text: 'NERV OS // FIELD TERMINAL MANUAL', tone: 'accent' },
          { text: '──────────────────────────────────────────', tone: 'muted' },
          { text: '  fastfetch      UNIT 01 Arch Linux & specs', tone: 'green' },
          { text: '  neofetch       Compact identity card', tone: 'green' },
          { text: '  time / date    Local clock & calendar', tone: 'green' },
          { text: '  whoami / uname Session & NERV OS info', tone: 'green' },
          { text: '  ls / cd / pwd  Browse virtual archive dirs', tone: 'green' },
          { text: '  cat <file>     Read about.txt, hardware.txt...', tone: 'green' },
          { text: '  projects       Portfolio project directory', tone: 'green' },
          { text: '  github [user]  Project index or live lookup', tone: 'green' },
          { text: '  weather [city] Live Open-Meteo (or `here`)', tone: 'green' },
          { text: '  syslog [-f]    Simulated NERV event log', tone: 'green' },
          { text: '  music          Open embedded audio deck', tone: 'green' },
          { text: '  space          Moon phase & live ISS coords', tone: 'green' },
          { text: '  blender        Open 3D artwork gallery', tone: 'green' },
          { text: '  open <disc>    Jump straight to an archive disc', tone: 'green' },
          { text: '  history        Show session command history', tone: 'green' },
          { text: '  clear / exit   Clear buffer / minimise', tone: 'green' },
          { text: 'Tip: Tab autocompletes · ↑/↓ cycles history', tone: 'muted' },
        ])
      );
      return;
    }

    case 'fastfetch': {
      actions.appendBlock(
        linesBlock([
          { text: '         /\\          operator@unit01', tone: 'accent' },
          { text: '        /  \\         ───────────────────────', tone: 'muted' },
          { text: '       /\\   \\        OS:      Arch Linux (NERV env)', tone: 'ascii' },
          { text: '      /      \\       Host:    UNIT 01 (Gigabyte H110M-H)', tone: 'ascii' },
          { text: '     /   ,,   \\      CPU:     Intel Core i5-6500TE', tone: 'ascii' },
          { text: '    /   |  |  -\\     GPU:     AMD Radeon RX 550', tone: 'ascii' },
          { text: '   /_-\'\'    \'\'-_\\    Memory:  8GB RAM', tone: 'ascii' },
          { text: '                     Storage: 500GB SSD', tone: 'ascii' },
          { text: '  [ NERV // 01 ]     Shell:   field-term (1999)', tone: 'warn' },
        ])
      );
      return;
    }

    case 'neofetch': {
      actions.appendBlock(
        linesBlock([
          { text: ' ┌─ NERV OS ──────────┐', tone: 'warn' },
          { text: ' │  UNIT 01 · ARCH    │  HARRI — Digital Archive', tone: 'accent' },
          { text: ' │  i5-6500TE · RX550 │  Env: Arch / BlackArch / i3', tone: 'green' },
          { text: ' │  8GB · 500GB SSD   │  Board: Gigabyte H110M-H', tone: 'muted' },
          { text: ' └────────────────────┘', tone: 'warn' },
        ])
      );
      return;
    }

    case 'time': {
      const now = new Date();
      actions.appendBlock(
        linesBlock([
          {
            text: `LOCAL TIME  ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`,
            tone: 'green',
          },
          { text: `TIMEZONE    ${Intl.DateTimeFormat().resolvedOptions().timeZone}`, tone: 'muted' },
        ])
      );
      return;
    }

    case 'date': {
      const now = new Date();
      actions.appendBlock(
        linesBlock([
          {
            text: now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
            tone: 'green',
          },
        ])
      );
      return;
    }

    case 'whoami': {
      actions.appendBlock(
        linesBlock([
          { text: 'guest@harri-archive (read-only visitor session)', tone: 'green' },
          { text: 'Mounted deck: HARRI — Personal Digital Archive', tone: 'muted' },
        ])
      );
      return;
    }

    case 'uname': {
      actions.appendBlock(
        linesBlock([
          {
            text: 'NERV-OS unit01 1999.04-field-workstation x86_64 arch-inspired (simulated)',
            tone: 'green',
          },
        ])
      );
      return;
    }

    case 'pwd': {
      actions.appendBlock(linesBlock([{ text: cwd, tone: 'green' }]));
      return;
    }

    case 'ls': {
      const showHidden = args.includes('-a') || args.includes('-la') || args.includes('-al');
      const pathArg = args.find((a) => !a.startsWith('-')) ?? '';
      const target = resolveVfsPath(cwd, pathArg);
      const entry = VFS[target];
      if (!entry) {
        actions.appendBlock(linesBlock([{ text: `ls: cannot access '${pathArg}': No such path`, tone: 'warn' }]));
        return;
      }
      if (entry.type === 'file') {
        actions.appendBlock(linesBlock([{ text: target.split('/').pop() ?? target, tone: 'green' }]));
        return;
      }
      const items = [...(entry.children ?? [])];
      if (showHidden && target === '/') {
        items.push('.nerv_rc', '.odin_seed');
      }
      const formatted = items.map((name) => {
        const childPath = target === '/' ? `/${name}` : `${target}/${name}`;
        return VFS[childPath]?.type === 'dir' ? `${name}/` : name;
      });
      actions.appendBlock(
        linesBlock([{ text: formatted.join('   '), tone: 'green' }])
      );
      return;
    }

    case 'cd': {
      const target = resolveVfsPath(cwd, args[0] ?? '/');
      const entry = VFS[target];
      if (!entry) {
        actions.appendBlock(linesBlock([{ text: `cd: no such directory: ${args[0]}`, tone: 'warn' }]));
        return;
      }
      if (entry.type !== 'dir') {
        actions.appendBlock(linesBlock([{ text: `cd: not a directory: ${args[0]}`, tone: 'warn' }]));
        return;
      }
      setCwd(target);
      actions.appendBlock(linesBlock([{ text: target, tone: 'muted' }]));
      return;
    }

    case 'cat': {
      if (!args[0]) {
        actions.appendBlock(linesBlock([{ text: 'Usage: cat <filename>  (e.g. cat about.txt)', tone: 'warn' }]));
        return;
      }
      if (args[0] === '.nerv_rc') {
        actions.appendBlock(
          linesBlock([
            { text: '# Old workstation profile', tone: 'muted' },
            { text: 'CRT_PHOSPHOR=green', tone: 'green' },
            { text: 'TAPE_DECK=conzept_7', tone: 'green' },
            { text: 'MOTTO="God is in his heaven, all is right with the world."', tone: 'accent' },
          ])
        );
        return;
      }
      if (args[0] === '.odin_seed') {
        actions.appendBlock(
          linesBlock([
            { text: 'O.D.I.N. // Not awake yet.', tone: 'accent' },
            { text: 'First build the interface. Then teach it to listen.', tone: 'muted' },
          ])
        );
        return;
      }
      const target = resolveVfsPath(cwd, args[0]);
      const entry = VFS[target];
      if (!entry) {
        actions.appendBlock(linesBlock([{ text: `cat: ${args[0]}: No such file`, tone: 'warn' }]));
        return;
      }
      if (entry.type === 'dir') {
        actions.appendBlock(linesBlock([{ text: `cat: ${args[0]}: Is a directory`, tone: 'warn' }]));
        return;
      }
      actions.appendBlock(
        linesBlock((entry.content ?? []).map((text, idx) => ({ text, tone: idx === 0 ? 'accent' : 'default' })))
      );
      return;
    }

    case 'projects': {
      actions.appendBlock(
        linesBlock([
          { text: 'ARCHIVE PROJECT INDEX', tone: 'accent' },
          { text: '──────────────────────────────────────────', tone: 'muted' },
          { text: '  [03] HarrDNS     Android/Termux DNS + Rich TUI', tone: 'green' },
          { text: '  [04] Blox Watch  Local React + TS + Vite platform', tone: 'green' },
          { text: '  [07] EARTHWAVE   Voyager-inspired SDR on UNIT 01', tone: 'green' },
          { text: '  [02] NERV        Arch/BlackArch Linux environment', tone: 'green' },
          { text: '  [08] O.D.I.N.    Cross-device AI assistant roadmap', tone: 'green' },
          { text: '  [05] Blender Lab Glass & lighting 3D studies', tone: 'green' },
          { text: '  [06] Roblox Dev  Lua systems & world prototyping', tone: 'green' },
          { text: 'Run `open <name>` to open a disc on stage.', tone: 'muted' },
        ])
      );
      return;
    }

    case 'github': {
      if (!argStr) {
        actions.appendBlock(
          linesBlock([
            { text: 'PUBLIC REPOSITORY INDEX', tone: 'accent' },
            { text: 'No GitHub username is linked inside this archive yet.', tone: 'muted' },
            { text: 'Tracked archive builds:', tone: 'default' },
            { text: '  · HarrDNS     (Python · Termux DNS layer)', tone: 'green' },
            { text: '  · Blox Watch  (React · TypeScript · Vite)', tone: 'green' },
            { text: '  · EARTHWAVE   (SDR ground station notes)', tone: 'green' },
            { text: '  · NERV        (Arch Linux dotfiles & themes)', tone: 'green' },
            { text: 'Tip: Run `github <username>` to query GitHub live.', tone: 'muted' },
          ])
        );
        return;
      }

      const loadId = nextBlockId();
      actions.appendBlock({
        id: loadId,
        kind: 'lines',
        lines: [{ text: `Querying public GitHub repositories for "${argStr}"...`, tone: 'muted' }],
      });
      try {
        const repos = await fetchPublicGithubRepos(argStr);
        if (repos.length === 0) {
          actions.replaceBlock(
            loadId,
            linesBlock([{ text: `No public repositories found for "${argStr}".`, tone: 'muted' }])
          );
          return;
        }
        actions.replaceBlock(loadId, { id: loadId, kind: 'repos', username: argStr, repos });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error';
        actions.replaceBlock(
          loadId,
          linesBlock([{ text: `GitHub lookup failed (${msg}). Check username or connection.`, tone: 'warn' }])
        );
      }
      return;
    }

    case 'weather': {
      const loadId = nextBlockId();
      const useBrowserLocation = argStr.toLowerCase() === 'here';

      actions.appendBlock({
        id: loadId,
        kind: 'lines',
        lines: [
          {
            text: useBrowserLocation
              ? 'Requesting browser location permission...'
              : `Fetching live Open-Meteo telemetry (${argStr || 'Coimbatore, Tamil Nadu'})...`,
            tone: 'muted',
          },
        ],
      });

      try {
        if (useBrowserLocation) {
          if (typeof navigator === 'undefined' || !navigator.geolocation) {
            throw new Error('Geolocation is unavailable in this browser.');
          }
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, () =>
              reject(new Error('Location permission denied.'))
            );
          });
          const report = await fetchWeatherReport({
            coords: { lat: pos.coords.latitude, lon: pos.coords.longitude, label: 'Your Location' },
          });
          actions.replaceBlock(loadId, { id: loadId, kind: 'weather', report });
        } else {
          const report = await fetchWeatherReport({ city: argStr || undefined });
          actions.replaceBlock(loadId, { id: loadId, kind: 'weather', report });
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach Open-Meteo API.';
        actions.replaceBlock(loadId, {
          id: loadId,
          kind: 'weather-error',
          query: argStr,
          message: msg,
        });
      }
      return;
    }

    case 'syslog': {
      if (args.includes('--clear')) {
        actions.clearSyslog();
        actions.appendBlock(linesBlock([{ text: 'Simulated syslog buffer cleared.', tone: 'muted' }]));
        return;
      }
      if (args.includes('-f')) {
        actions.startSyslogFollow();
        actions.appendBlock({
          id: nextBlockId(),
          kind: 'syslog',
          entries: actions.getSyslog(),
          following: true,
        });
        return;
      }
      actions.stopSyslogFollow();
      actions.appendBlock({
        id: nextBlockId(),
        kind: 'syslog',
        entries: actions.getSyslog(),
        following: false,
      });
      return;
    }

    case 'music': {
      actions.setAudioOpen(true);
      actions.appendBlock({ id: nextBlockId(), kind: 'audio' });
      return;
    }

    case 'space': {
      const loadId = nextBlockId();
      actions.appendBlock({
        id: loadId,
        kind: 'lines',
        lines: [{ text: 'Calculating orbital ephemeris & querying ISS beacon...', tone: 'muted' }],
      });
      const snapshot = await fetchSpaceSnapshot();
      actions.replaceBlock(loadId, { id: loadId, kind: 'space', snapshot });
      return;
    }

    case 'blender': {
      actions.openDisc('blender');
      actions.appendBlock(
        linesBlock([{ text: 'Opening Disc 05 — Blender Lab gallery...', tone: 'accent' }])
      );
      return;
    }

    case 'open': {
      const key = (args[0] ?? '').toLowerCase();
      const targetId = DISC_ALIASES[key];
      if (!targetId) {
        actions.appendBlock(
          linesBlock([
            { text: 'Usage: open <disc>', tone: 'warn' },
            { text: 'Valid: human, machine, unit01, harrdns, bloxwatch, blender, roblox, experiments, future', tone: 'muted' },
          ])
        );
        return;
      }
      actions.openDisc(targetId);
      actions.appendBlock(linesBlock([{ text: `Mounting disc "${targetId}" on stage...`, tone: 'accent' }]));
      return;
    }

    case 'history': {
      const hist = actions.getHistory();
      if (hist.length === 0) {
        actions.appendBlock(linesBlock([{ text: 'No commands recorded yet.', tone: 'muted' }]));
        return;
      }
      actions.appendBlock(
        linesBlock(
          hist.slice(-20).map((item, idx) => ({
            text: `  ${String(idx + 1).padStart(2, ' ')}  ${item}`,
            tone: 'green',
          }))
        )
      );
      return;
    }

    case 'clear': {
      actions.stopSyslogFollow();
      actions.clearOutput();
      return;
    }

    case 'exit': {
      actions.stopSyslogFollow();
      actions.closeTerminal();
      return;
    }

    // Tasteful hidden Easter eggs
    case 'eva':
    case 'unit01': {
      actions.appendBlock(
        linesBlock([
          { text: 'UNIT 01 // PRIMARY TEST TYPE', tone: 'warn' },
          { text: 'Hardware record: i5-6500TE · RX 550 · 8GB RAM · 500GB SSD', tone: 'green' },
          { text: 'Running quiet inside the archive.', tone: 'muted' },
        ])
      );
      return;
    }

    case 'odin': {
      actions.appendBlock(
        linesBlock([
          { text: 'O.D.I.N. // ARCHITECTURE NOTE', tone: 'accent' },
          { text: 'Not online in this era. One device is never enough.', tone: 'muted' },
          { text: 'Read `/usr/odin/odin.log` or run `open future`.', tone: 'green' },
        ])
      );
      return;
    }

    case 'sync': {
      actions.appendBlock(
        linesBlock([
          { text: '[SIM] Checking archive synchronization...', tone: 'muted' },
          { text: '[SIM] Optical deck locked. Signal clear.', tone: 'green' },
        ])
      );
      return;
    }

    case 'earthwave': {
      actions.appendBlock(
        linesBlock([
          { text: 'EARTHWAVE // SDR GROUND STATION', tone: 'accent' },
          { text: 'Listening for Voyager ghosts on UNIT 01.', tone: 'muted' },
          { text: 'Run `open experiments` for full notes.', tone: 'green' },
        ])
      );
      return;
    }

    case 'sudo': {
      actions.appendBlock(
        linesBlock([
          { text: 'guest is not in the sudoers file. Nice try, operator.', tone: 'warn' },
        ])
      );
      return;
    }

    case 'hello':
    case 'hi': {
      actions.appendBlock(
        linesBlock([
          { text: 'Field terminal online. Type `help` to inspect the archive.', tone: 'green' },
        ])
      );
      return;
    }

    default: {
      actions.appendBlock(
        linesBlock([
          { text: `command not found: ${cmd}`, tone: 'warn' },
          { text: 'Type `help` for available commands.', tone: 'muted' },
        ])
      );
    }
  }
}
