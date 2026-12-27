export interface VfsEntry {
  type: 'dir' | 'file';
  content?: string[];
  children?: string[];
}

export const VFS_ROOT = '/';

export const VFS: Record<string, VfsEntry> = {
  '/': {
    type: 'dir',
    children: ['about.txt', 'hardware.txt', 'archive', 'systems', 'projects', 'logs', 'usr'],
  },
  '/about.txt': {
    type: 'file',
    content: [
      'HARRI — PERSONAL DIGITAL ARCHIVE',
      '────────────────────────────────',
      'Developer, creator, and technology enthusiast.',
      'Driven by curiosity and a passion for engineering.',
      'Always exploring what\'s possible beyond the ordinary.',
      '',
      'Profile:',
      '  · Explores the intersection of software and hardware',
      '  · Builds AI systems and experimental applications',
      '  · Avid Linux enthusiast and open-source explorer',
      '  · Interested in robotics, automation, and futuristic interfaces',
      '  · Creates projects that challenge conventional design',
      '  · Believes in learning by building and experimenting',
      '  · Transforms ambitious ideas into tangible experiences',
    ],
  },
  '/hardware.txt': {
    type: 'file',
    content: [
      'CONFIRMED HARDWARE RECORDS',
      '──────────────────────────',
      '[PRIMARY DESKTOP — DISC 01: THE MACHINE]',
      '  CPU         AMD Ryzen 5 8500G',
      '  GPU         PowerColor Radeon RX 6650 XT 12GB',
      '  Motherboard Gigabyte B650 series',
      '  Memory      32GB DDR5 6000MHz (2 x 16GB)',
      '  Storage     1TB + 1TB Gen 4 NVMe SSD',
      '  PSU         MSI MAG A750BN',
      '',
      '[DEDICATED SERVER — DISC 02: UNIT 01]',
      '  CPU         Intel Core i5-6500TE',
      '  Memory      8GB RAM',
      '  GPU         AMD Radeon RX 550',
      '  Storage     500GB SSD',
      '  Motherboard Gigabyte H110M-H',
    ],
  },
  '/archive': {
    type: 'dir',
    children: ['discs.idx', 'readme.txt'],
  },
  '/archive/discs.idx': {
    type: 'file',
    content: [
      '00  The Human           Origin & Curiosity',
      '01  The Machine         Primary Desktop System',
      '02  Unit 01             NERV Environment & Server',
      '03  HarrDNS             Personal DNS Infrastructure',
      '04  Blox Watch          Local Software Platform',
      '05  Blender Lab         3D & Lighting Studies',
      '06  Roblox Development  Worlds & Lua Systems',
      '07  Experiments         EARTHWAVE & Lab Log',
      '08  The Future          O.D.I.N. AI Assistant',
    ],
  },
  '/archive/readme.txt': {
    type: 'file',
    content: [
      'Optical archive mounted in read-only mode.',
      'Use `open <disc>` (e.g. `open unit01`, `open harrdns`)',
      'or `blender` to inspect a disc directly on stage.',
    ],
  },
  '/systems': {
    type: 'dir',
    children: ['unit01.txt'],
  },
  '/systems/unit01.txt': {
    type: 'file',
    content: [
      'NERV — Personal Computing Environment (UNIT 01)',
      'Experimented with: Arch Linux, BlackArch, GNOME,',
      'KDE Plasma, i3, GRUB themes, terminal customisation,',
      'system monitoring, and purple visualisers.',
      'Host role: EARTHWAVE SDR ground station experiments.',
    ],
  },
  '/projects': {
    type: 'dir',
    children: ['projects.txt'],
  },
  '/projects/projects.txt': {
    type: 'file',
    content: [
      'HarrDNS    — Android/Termux DNS filtering & Rich/Textual TUI',
      'Blox Watch — Local React + TS + Vite software platform',
      'EARTHWAVE  — Voyager-inspired SDR ground station (UNIT 01)',
      'NERV       — Custom Arch/BlackArch Linux workstation env',
      'O.D.I.N.   — Independent cross-device AI assistant roadmap',
    ],
  },
  '/logs': {
    type: 'dir',
    children: ['note.txt'],
  },
  '/logs/note.txt': {
    type: 'file',
    content: [
      'Simulated workstation events are generated locally.',
      'Run `syslog` to inspect, or `syslog -f` to follow.',
      'Your real PC, hardware, and network are never monitored.',
    ],
  },
  '/usr': {
    type: 'dir',
    children: ['odin'],
  },
  '/usr/odin': {
    type: 'dir',
    children: ['odin.log'],
  },
  '/usr/odin/odin.log': {
    type: 'file',
    content: [
      '[O.D.I.N. // LONG-TERM ROADMAP]',
      'Architecture: distributed hardware, hybrid local/cloud',
      'intelligence, persistent memory, independent identity.',
      'Stages: Chatbot -> GUI -> Voice & Vision -> Agents.',
      'Status: conceptual design archive.',
    ],
  },
};

export function resolveVfsPath(cwd: string, target: string): string {
  if (!target || target === '.') return cwd;
  if (target === '~') return '/';
  const raw = target.startsWith('/') ? target : `${cwd === '/' ? '' : cwd}/${target}`;
  const parts = raw.split('/').filter(Boolean);
  const resolved: string[] = [];
  for (const part of parts) {
    if (part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.length === 0 ? '/' : `/${resolved.join('/')}`;
}

export function getAutocompleteMatches(cwd: string, partial: string): string[] {
  const dirEntry = VFS[cwd];
  if (!dirEntry || !dirEntry.children) return [];
  const lower = partial.toLowerCase();
  return dirEntry.children.filter((name) => name.toLowerCase().startsWith(lower));
}
