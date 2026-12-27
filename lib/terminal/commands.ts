import { fetchPublicGithubRepos, fetchSpaceSnapshot, fetchWeatherReport } from './apis';
import { VFS, resolveVfsPath } from './filesystem';
import { detectSystemInfo, type DetectedSystemInfo } from './sysinfo';
import type { CommandActions, FastfetchPayload, TerminalBlock, TerminalTone } from './types';

export const KNOWN_COMMANDS = [
  'help',
  'fastfetch',
  'neofetch',
  'sysinfo',
  'gpuinfo',
  'cpuinfo',
  'meminfo',
  'screenfetch',
  'browser',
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

function fastfetchBlock(payload: FastfetchPayload, id?: string): TerminalBlock {
  return { id: id ?? nextBlockId(), kind: 'fastfetch', payload };
}

const COMPACT_EMBLEM = [
  '    /\\    ',
  '   /  \\   ',
  '  /\\   \\  ',
  ' /  ,,  \\ ',
  '/  |  |  \\',
  '/_-\'  \'-_\\',
];

function formatDisplayRes(info: DetectedSystemInfo): string {
  const { screenWidth, screenHeight } = info.display;
  if (screenWidth === null || screenHeight === null) return 'Unsupported';
  return `${screenWidth}x${screenHeight}`;
}

function formatDpr(info: DetectedSystemInfo): string {
  return info.display.dpr !== null ? info.display.dpr.toFixed(1) : 'Unsupported';
}

function formatCapsSummary(info: DetectedSystemInfo): string {
  const gl = info.gpu.webglSupported ? info.gpu.webglVersion : 'No WebGL';
  const gpu = info.gpu.webgpuSupported ? 'WebGPU' : 'No WebGPU';
  return `${gl} · ${gpu}`;
}

function valueTone(value: string): TerminalTone {
  if (value === 'Restricted by browser' || value === 'Unsupported' || value === 'Offline') {
    return 'muted';
  }
  return 'default';
}

async function runDiagnosticCommand(
  actions: CommandActions,
  builder: (info: DetectedSystemInfo) => FastfetchPayload
): Promise<void> {
  const loadId = nextBlockId();
  actions.appendBlock({
    id: loadId,
    kind: 'lines',
    lines: [{ text: 'Probing browser-accessible hardware...', tone: 'muted' }],
  });
  try {
    const info = await detectSystemInfo();
    actions.replaceBlock(loadId, fastfetchBlock(builder(info), loadId));
  } catch {
    actions.replaceBlock(
      loadId,
      linesBlock([{ text: 'Diagnostic probe failed safely. Try again.', tone: 'warn' }])
    );
  }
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
          { text: '  System Diagnostics (local browser only)', tone: 'muted' },
          { text: '  fastfetch      Full system information', tone: 'green' },
          { text: '  neofetch       Compact system summary', tone: 'green' },
          { text: '  sysinfo        Detailed browser & device info', tone: 'green' },
          { text: '  gpuinfo        WebGL & WebGPU capabilities', tone: 'green' },
          { text: '  cpuinfo        CPU concurrency & hints', tone: 'green' },
          { text: '  meminfo        Approximate device memory', tone: 'green' },
          { text: '  screenfetch    Display, DPR, gamut & touch', tone: 'green' },
          { text: '  browser        Browser, engine & API flags', tone: 'green' },
          { text: '──────────────────────────────────────────', tone: 'muted' },
          { text: '  time / date    Local clock & calendar', tone: 'green' },
          { text: '  whoami / uname Session & environment info', tone: 'green' },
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
      await runDiagnosticCommand(actions, (info) => ({
        header: 'harri@portfolio',
        art: COMPACT_EMBLEM,
        swatches: true,
        animate: true,
        rows: [
          { label: 'OS', value: info.osDetail, tone: 'green' },
          { label: 'Browser', value: info.browserDisplay, tone: 'green' },
          { label: 'Engine', value: info.engine, tone: valueTone(info.engine) },
          { label: 'CPU', value: info.cpuCoresLabel, tone: valueTone(info.cpuCoresLabel) },
          { label: 'GPU', value: info.gpu.summary, tone: valueTone(info.gpu.summary) },
          { label: 'Memory', value: info.memoryLabel, tone: valueTone(info.memoryLabel) },
          { label: 'Display', value: formatDisplayRes(info), tone: valueTone(formatDisplayRes(info)) },
          { label: 'DPR', value: formatDpr(info), tone: valueTone(formatDpr(info)) },
          { label: 'Timezone', value: info.display.timezone, tone: 'default' },
          { label: 'Locale', value: info.display.language, tone: 'default' },
          { label: 'Network', value: info.display.online ? 'Online' : 'Offline', tone: info.display.online ? 'green' : 'warn' },
          { label: 'Touch', value: info.display.touchSupport, tone: 'default' },
          { label: 'Graphics', value: formatCapsSummary(info), tone: 'default' },
        ],
        footer: '[ SYSTEM INFORMATION COLLECTED ]',
      }));
      return;
    }

    case 'neofetch': {
      await runDiagnosticCommand(actions, (info) => ({
        header: 'harri@portfolio',
        subtitle: 'compact system summary',
        swatches: true,
        animate: true,
        rows: [
          { label: 'OS', value: info.osName, tone: 'green' },
          { label: 'Browser', value: info.browserDisplay, tone: 'green' },
          { label: 'Engine', value: info.engine, tone: valueTone(info.engine) },
          { label: 'CPU', value: info.cpuCoresLabel, tone: valueTone(info.cpuCoresLabel) },
          { label: 'GPU', value: info.gpu.summary, tone: valueTone(info.gpu.summary) },
          { label: 'Memory', value: info.memoryLabel, tone: valueTone(info.memoryLabel) },
          { label: 'Display', value: `${formatDisplayRes(info)} @ ${formatDpr(info)}x`, tone: 'default' },
        ],
      }));
      return;
    }

    case 'sysinfo': {
      await runDiagnosticCommand(actions, (info) => {
        const d = info.display;
        const avail =
          d.availWidth !== null && d.availHeight !== null ? `${d.availWidth}x${d.availHeight}` : 'Unsupported';
        const viewport =
          d.viewportWidth !== null && d.viewportHeight !== null
            ? `${d.viewportWidth}x${d.viewportHeight}`
            : 'Unsupported';
        return {
          header: 'sysinfo // detailed browser & device report',
          subtitle: 'Client-side only · Nothing transmitted',
          animate: true,
          rows: [
            { label: 'OS', value: info.osDetail, tone: 'green' },
            { label: 'OS Source', value: info.osSource, tone: 'muted' },
            { label: 'Platform', value: info.platformRaw, tone: valueTone(info.platformRaw) },
            { label: 'Arch', value: info.architecture, tone: valueTone(info.architecture) },
            { label: 'Bitness', value: info.bitness, tone: valueTone(info.bitness) },
            { label: 'Device', value: info.isMobile ? 'Mobile / Tablet' : 'Desktop / Laptop', tone: 'default' },
            { label: 'Browser', value: info.browserDisplay, tone: 'green' },
            { label: 'Engine', value: info.engine, tone: valueTone(info.engine) },
            { label: 'CPU Cores', value: info.cpuCoresLabel, tone: valueTone(info.cpuCoresLabel) },
            { label: 'CPU Model', value: info.cpuModel, tone: 'muted' },
            { label: 'GPU', value: info.gpu.summary, tone: valueTone(info.gpu.summary) },
            { label: 'Memory', value: info.memoryLabel, tone: valueTone(info.memoryLabel) },
            { label: 'Screen', value: formatDisplayRes(info), tone: 'default' },
            { label: 'Available', value: avail, tone: 'default' },
            { label: 'Viewport', value: viewport, tone: 'default' },
            { label: 'DPR', value: formatDpr(info), tone: 'default' },
            { label: 'Color', value: d.colorDepth !== null ? `${d.colorDepth}-bit · ${d.colorGamut}` : 'Unsupported', tone: 'default' },
            { label: 'Orient', value: d.orientation, tone: 'default' },
            { label: 'Touch', value: d.touchSupport, tone: 'default' },
            { label: 'Languages', value: d.languages, tone: 'default' },
            { label: 'Timezone', value: d.timezone, tone: 'default' },
            { label: 'Network', value: d.online ? 'Online' : 'Offline', tone: d.online ? 'green' : 'warn' },
            { label: 'Graphics', value: formatCapsSummary(info), tone: 'default' },
          ],
          footer: '[ PRIVACY: LOCAL DIAGNOSTIC ONLY — NO DATA SENT ]',
        };
      });
      return;
    }

    case 'gpuinfo': {
      await runDiagnosticCommand(actions, (info) => {
        const g = info.gpu;
        return {
          header: 'gpuinfo // graphics capabilities',
          subtitle: 'WebGL & async WebGPU adapter probe',
          animate: true,
          rows: [
            { label: 'Summary', value: g.summary, tone: valueTone(g.summary) },
            { label: 'WebGL', value: g.webglVersion, tone: g.webglSupported ? 'green' : 'muted' },
            { label: 'Vendor', value: g.webglVendor, tone: valueTone(g.webglVendor) },
            { label: 'Renderer', value: g.webglRenderer, tone: valueTone(g.webglRenderer) },
            { label: 'Masked', value: g.webglMasked ? 'Yes (privacy restriction)' : g.webglSupported ? 'No' : 'N/A', tone: 'muted' },
            { label: 'Max Tex', value: g.maxTextureSize, tone: 'default' },
            { label: 'Viewport', value: g.maxViewport, tone: 'default' },
            { label: 'GLSL', value: g.shadingLanguage, tone: 'muted' },
            { label: 'WebGPU', value: g.webgpuStatus, tone: g.webgpuSupported ? 'green' : 'muted' },
            { label: 'WGPU Vnd', value: g.webgpuVendor, tone: valueTone(g.webgpuVendor) },
            { label: 'WGPU Arch', value: g.webgpuArchitecture, tone: valueTone(g.webgpuArchitecture) },
            { label: 'WGPU Desc', value: g.webgpuDescription, tone: valueTone(g.webgpuDescription) },
            { label: 'Max Buf', value: g.webgpuMaxBuffer, tone: 'default' },
          ],
          footer: g.webglMasked ? '[ GPU DETAILS PARTIALLY RESTRICTED BY BROWSER ]' : '[ GPU PROBE COMPLETE ]',
        };
      });
      return;
    }

    case 'cpuinfo': {
      await runDiagnosticCommand(actions, (info) => ({
        header: 'cpuinfo // processor diagnostics',
        subtitle: 'Browser-exposed concurrency & architecture hints',
        animate: true,
        rows: [
          { label: 'Logical', value: info.cpuCoresLabel, tone: info.cpuCores ? 'green' : 'muted' },
          { label: 'Model', value: info.cpuModel, tone: 'muted' },
          { label: 'Arch', value: info.architecture, tone: valueTone(info.architecture) },
          { label: 'Bitness', value: info.bitness, tone: valueTone(info.bitness) },
          { label: 'Source', value: info.clientHintsSupported ? 'hardwareConcurrency + UA-CH' : 'hardwareConcurrency', tone: 'muted' },
        ],
        footer: '[ EXACT CPU MODEL NAMES ARE RESTRICTED BY BROWSERS ]',
      }));
      return;
    }

    case 'meminfo': {
      await runDiagnosticCommand(actions, (info) => ({
        header: 'meminfo // approximate device memory',
        subtitle: 'Reported via navigator.deviceMemory',
        animate: true,
        rows: [
          { label: 'Estimate', value: info.memoryLabel, tone: info.memoryGb !== null ? 'green' : 'muted' },
          { label: 'API', value: info.deviceMemorySupported ? 'Supported' : 'Unsupported', tone: info.deviceMemorySupported ? 'green' : 'muted' },
          { label: 'Note', value: info.memoryNote, tone: 'muted' },
        ],
        footer: '[ NEVER EXACT INSTALLED RAM — PRIVACY BUCKET ONLY ]',
      }));
      return;
    }

    case 'screenfetch': {
      await runDiagnosticCommand(actions, (info) => {
        const d = info.display;
        const avail =
          d.availWidth !== null && d.availHeight !== null ? `${d.availWidth}x${d.availHeight} px` : 'Unsupported';
        const viewport =
          d.viewportWidth !== null && d.viewportHeight !== null
            ? `${d.viewportWidth}x${d.viewportHeight} px`
            : 'Unsupported';
        const physEst =
          d.screenWidth !== null && d.screenHeight !== null && d.dpr !== null
            ? `~${Math.round(d.screenWidth * d.dpr)}x${Math.round(d.screenHeight * d.dpr)} px`
            : 'Unsupported';
        return {
          header: 'screenfetch // display diagnostics',
          subtitle: 'Live viewport, scale & color capabilities',
          animate: true,
          rows: [
            { label: 'Screen', value: `${formatDisplayRes(info)} px (CSS)`, tone: 'green' },
            { label: 'Physical', value: `${physEst} (scaled est.)`, tone: 'default' },
            { label: 'Available', value: avail, tone: 'default' },
            { label: 'Viewport', value: viewport, tone: 'default' },
            { label: 'DPR', value: formatDpr(info), tone: 'green' },
            { label: 'Depth', value: d.colorDepth !== null ? `${d.colorDepth}-bit` : 'Unsupported', tone: 'default' },
            { label: 'Gamut', value: `${d.colorGamut} · ${d.hdrSupport}`, tone: 'default' },
            { label: 'Orient', value: d.orientation, tone: 'default' },
            { label: 'Touch', value: d.touchSupport, tone: 'default' },
          ],
        };
      });
      return;
    }

    case 'browser': {
      await runDiagnosticCommand(actions, (info) => ({
        header: 'browser // runtime & api flags',
        subtitle: 'Detected without external calls',
        animate: true,
        rows: [
          { label: 'Browser', value: info.browserDisplay, tone: 'green' },
          { label: 'Engine', value: info.engine, tone: valueTone(info.engine) },
          { label: 'OS', value: info.osDetail, tone: 'default' },
          { label: 'UA-CH', value: info.clientHintsSupported ? 'Supported' : 'Unsupported (UA fallback)', tone: info.clientHintsSupported ? 'green' : 'muted' },
          { label: 'WebGL', value: info.gpu.webglVersion, tone: info.gpu.webglSupported ? 'green' : 'muted' },
          { label: 'WebGPU', value: info.gpu.webgpuSupported ? info.gpu.webgpuStatus : 'Unsupported', tone: info.gpu.webgpuSupported ? 'green' : 'muted' },
          { label: 'DevMem', value: info.deviceMemorySupported ? 'Supported' : 'Unsupported', tone: info.deviceMemorySupported ? 'green' : 'muted' },
          { label: 'Locale', value: info.display.languages, tone: 'default' },
          { label: 'Timezone', value: info.display.timezone, tone: 'default' },
          { label: 'Status', value: info.display.online ? 'Online' : 'Offline', tone: info.display.online ? 'green' : 'warn' },
          { label: 'UA', value: info.userAgentCompact, tone: 'muted' },
        ],
      }));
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
      const target = resolveVfsPath(cwd, args[0]);
      if (target === '/.nerv_rc') {
        actions.appendBlock(
          linesBlock([
            { text: '# Old workstation profile', tone: 'muted' },
            { text: 'CRT_PHOSPHOR=theme', tone: 'green' },
            { text: 'TAPE_DECK=conzept_7', tone: 'green' },
            { text: 'MOTTO="God is in his heaven, all is right with the world."', tone: 'accent' },
          ])
        );
        return;
      }
      if (target === '/.odin_seed') {
        actions.appendBlock(
          linesBlock([
            { text: 'O.D.I.N. // Not awake yet.', tone: 'accent' },
            { text: 'First build the interface. Then teach it to listen.', tone: 'muted' },
          ])
        );
        return;
      }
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
      const offset = Math.max(0, hist.length - 20);
      actions.appendBlock(
        linesBlock(
          hist.slice(-20).map((item, idx) => ({
            text: `  ${String(offset + idx + 1).padStart(2, ' ')}  ${item}`,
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
