import { assetUrl } from './basePath';

export type ThemeMode = 'asuka' | 'rei';

export interface HardwareSpec {
  part: string;
  value: string;
  layerOffset: number; // for 3D exploded hardware view in Disc 01
}

export interface ExperimentEntry {
  id: string;
  title: string;
  category: 'Hardware' | 'Signal & Linux' | 'Code';
  note: string;
  state: 'Active' | 'Ongoing' | 'Planned';
}

export interface DiscChapter {
  id: string;
  index: string; // '00'..'08'
  title: string;
  subtitle: string;
  shortDesc: string;
  status: string;
  accentHexAsuka: string;
  accentHexRei: string;
  secondaryHexAsuka: string;
  secondaryHexRei: string;
  artStyle:
    | 'human'
    | 'machine'
    | 'unit01'
    | 'harrdns'
    | 'bloxwatch'
    | 'blender'
    | 'roblox'
    | 'experiments'
    | 'future';
  editorialImage?: string;
  editorialImageAlt?: string;
  editorialCaption?: string;
  paragraphs: string[];
  highlights?: string[];
  specs?: HardwareSpec[];
  softwareInterests?: string[];
  experiments?: ExperimentEntry[];
  futureItems?: { name: string; focus: string; state: string }[];
  // Asymmetrical spatial archive layout coordinates (desktop camera stage)
  stagePos: [number, number, number];
  stageRot: [number, number, number];
  stageScale: number;
}

export const DISC_CATALOGUE: DiscChapter[] = [
  {
    id: 'human',
    index: '00',
    title: 'The Human',
    subtitle: 'Origin & Curiosity',
    shortDesc: 'Developer, creator, and technology enthusiast exploring software, hardware, AI, Linux, and robotics.',
    status: 'Personal Archive',
    accentHexAsuka: '#e11d2e',
    accentHexRei: '#7dd3fc',
    secondaryHexAsuka: '#f5f2f2',
    secondaryHexRei: '#e0f2fe',
    artStyle: 'human',
    paragraphs: [
      'Harri is a developer, creator, and technology enthusiast driven by curiosity and a passion for engineering. Always exploring what is possible beyond the ordinary, he transforms ambitious ideas into tangible experiences.',
      'Working at the intersection of software and hardware, he builds AI systems, experimental applications, and projects that challenge conventional design — learning by building and experimenting along the way.',
      'An avid Linux enthusiast and open-source explorer, his interests stretch across robotics, automation, and futuristic interfaces.',
    ],
    highlights: [
      'Explores the intersection of software and hardware',
      'Builds AI systems and experimental applications',
      'Avid Linux enthusiast and open-source explorer',
      'Interested in robotics, automation, and futuristic interfaces',
      'Creates projects that challenge conventional design',
      'Believes in learning by building and experimenting',
    ],
    stagePos: [-4.1, 1.35, -0.5],
    stageRot: [0.12, 0.34, -0.05],
    stageScale: 0.96,
  },
  {
    id: 'machine',
    index: '01',
    title: 'The Machine',
    subtitle: 'Primary Desktop System',
    shortDesc: 'My main workstation for development, 3D rendering, hardware study, and daily computing.',
    status: 'Active Workstation',
    accentHexAsuka: '#ff2a3a',
    accentHexRei: '#38bdf8',
    secondaryHexAsuka: '#f7f4f4',
    secondaryHexRei: '#bae6fd',
    artStyle: 'machine',
    paragraphs: [
      'This is the desktop machine that powers my everyday programming, Blender lighting studies, and experimentation across operating systems and software projects.',
      'Only confirmed hardware components currently installed inside the build are recorded below.',
    ],
    specs: [
      { part: 'CPU', value: 'AMD Ryzen 5 8500G', layerOffset: 2.2 },
      { part: 'GPU', value: 'PowerColor Radeon RX 6650 XT 12GB', layerOffset: 1.35 },
      { part: 'Motherboard', value: 'Gigabyte B650 series', layerOffset: 0.45 },
      { part: 'Memory', value: '32GB DDR5 6000MHz (2 × 16GB)', layerOffset: -0.45 },
      { part: 'Storage', value: '1TB + 1TB Gen 4 NVMe SSD', layerOffset: -1.35 },
      { part: 'Power Supply', value: 'MSI MAG A750BN', layerOffset: -2.2 },
    ],
    stagePos: [-1.4, -0.45, 0.95],
    stageRot: [0.06, 0.14, 0.02],
    stageScale: 1.12,
  },
  {
    id: 'unit01',
    index: '02',
    title: 'Unit 01',
    subtitle: 'NERV Environment & Server',
    shortDesc: 'Dedicated server running NERV — my Evangelion-inspired Linux computing environment and SDR platform.',
    status: 'Active Server',
    accentHexAsuka: '#dc2626',
    accentHexRei: '#0ea5e9',
    secondaryHexAsuka: '#fee2e2',
    secondaryHexRei: '#e0f2fe',
    artStyle: 'unit01',
    editorialImage: assetUrl('/images/unit01-server.jpg'),
    editorialImageAlt: 'Dark industrial matte black server chassis with subtle rim reflections',
    editorialCaption: 'Industrial server study — dark steel enclosure aesthetic for Unit 01 & NERV.',
    paragraphs: [
      'NERV is my customised Linux computing environment, built around my UNIT 01 machine.',
      'I have experimented with Arch Linux, BlackArch, GNOME, KDE Plasma, i3, terminal customisation, GRUB themes, and system monitoring.',
      'Its visual identity takes inspiration from Evangelion’s NERV organisation, with custom wallpapers, terminal themes, purple visualisers, and system aesthetics.',
    ],
    specs: [
      { part: 'CPU', value: 'Intel Core i5-6500TE', layerOffset: 1.8 },
      { part: 'Memory', value: '8GB RAM', layerOffset: 0.9 },
      { part: 'GPU', value: 'AMD Radeon RX 550', layerOffset: 0 },
      { part: 'Storage', value: '500GB SSD', layerOffset: -0.9 },
      { part: 'Motherboard', value: 'Gigabyte H110M-H', layerOffset: -1.8 },
    ],
    softwareInterests: [
      'Arch Linux & BlackArch',
      'GNOME, KDE Plasma & i3',
      'Terminal customisation & themes',
      'GRUB themes & system monitoring',
      'Purple visualisers & NERV aesthetics',
      'EARTHWAVE SDR ground station host',
    ],
    stagePos: [1.55, 0.95, 0.1],
    stageRot: [-0.08, -0.22, 0.04],
    stageScale: 1.04,
  },
  {
    id: 'harrdns',
    index: '03',
    title: 'HarrDNS',
    subtitle: 'Personal DNS Infrastructure',
    shortDesc: 'Custom DNS filtering and network-monitoring project designed primarily to run on Android through Termux.',
    status: 'Active Project',
    accentHexAsuka: '#f43f5e',
    accentHexRei: '#a5f3fc',
    secondaryHexAsuka: '#fff1f2',
    secondaryHexRei: '#f0f9ff',
    artStyle: 'harrdns',
    paragraphs: [
      'HarrDNS is my custom DNS filtering and network-monitoring project, designed primarily to run on Android through Termux.',
      'Its main purpose is to create a lightweight DNS resolution layer capable of intercepting and analysing DNS requests.',
      'Its terminal interface uses Python with a Rich/Textual-style dashboard, turning it into a miniature network operations centre.',
    ],
    highlights: [
      'Planned blocklists, allowlists, upstream DNS forwarding, caching, and request logging',
      'Planned network monitoring: connected-device info, ping statistics, packet metrics, and CPU/RAM monitoring',
      'Python terminal dashboard with a Rich/Textual-style layout',
      'Designed primarily for Android via Termux',
    ],
    stagePos: [3.95, -0.95, -0.6],
    stageRot: [0.1, -0.36, -0.04],
    stageScale: 0.94,
  },
  {
    id: 'bloxwatch',
    index: '04',
    title: 'Blox Watch',
    subtitle: 'Local Software Platform',
    shortDesc: 'A locally operated software project built with React, TypeScript, and Vite — no cloud or Python backend.',
    status: 'In Development',
    accentHexAsuka: '#b91c1c',
    accentHexRei: '#60a5fa',
    secondaryHexAsuka: '#ffe4e6',
    secondaryHexRei: '#dbeafe',
    artStyle: 'bloxwatch',
    editorialImage: assetUrl('/images/blox-watch.jpg'),
    editorialImageAlt: 'Abstract precision optical aperture rings over dark layered glass planes',
    editorialCaption: 'Visual study representing Blox Watch.',
    paragraphs: [
      'Blox Watch is my locally operated software project built with React, TypeScript, and Vite — avoiding the need for a cloud or Python backend.',
      'Its roadmap focuses on clean client-side tooling, camera integration, real-time overlays, and structured reporting.',
    ],
    highlights: [
      'Client-side stack: React, TypeScript, and Vite',
      'Runs locally with no cloud or Python backend',
      'Planned camera integration and face-detection overlays',
      'Planned PDF reports, mode switching, and voice commands',
    ],
    stagePos: [-3.15, -2.1, -1.6],
    stageRot: [-0.08, 0.28, 0.06],
    stageScale: 0.88,
  },
  {
    id: 'blender',
    index: '05',
    title: 'Blender Lab',
    subtitle: '3D & Lighting Studies',
    shortDesc: 'Hard-surface modeling, glass shader experiments, dramatic studio lighting, and renders.',
    status: 'Active Gallery',
    accentHexAsuka: '#ef4444',
    accentHexRei: '#7dd3fc',
    secondaryHexAsuka: '#fee2e2',
    secondaryHexRei: '#f8fafc',
    artStyle: 'blender',
    editorialImage: assetUrl('/images/blender-study.jpg'),
    editorialImageAlt: 'Studio 3D render of smoked optical glass monoliths and brushed titanium rings',
    editorialCaption: 'Refraction and brushed metal study — smoked glass, caustics, and sharp rim lighting.',
    paragraphs: [
      'Blender Lab collects experiments with hard-surface geometry, translucent refractive materials, procedural textures, and studio light staging.',
      'Many of the optical and metallic aesthetics inside this web archive come straight from exploring glass, chrome, and high-contrast studio lighting in 3D viewports.',
    ],
    highlights: [
      'Refractive optical glass and caustic shadow studies',
      'Brushed anodized metals and studio three-point lighting',
      'Minimalist architectural and mechanical composition',
    ],
    stagePos: [-0.2, 2.25, -1.9],
    stageRot: [0.14, 0.08, -0.02],
    stageScale: 0.9,
  },
  {
    id: 'roblox',
    index: '06',
    title: 'Roblox Development',
    subtitle: 'Worlds & Lua Systems',
    shortDesc: 'Interactive environments, Lua scripting, and gameplay prototyping inside Roblox.',
    status: 'Ongoing Experiments',
    accentHexAsuka: '#fb7185',
    accentHexRei: '#38bdf8',
    secondaryHexAsuka: '#fff1f2',
    secondaryHexRei: '#e0f2fe',
    artStyle: 'roblox',
    editorialImage: assetUrl('/images/roblox-world.jpg'),
    editorialImageAlt: 'Minimalist brutalist floating architectural concrete arches in blue-white mist',
    editorialCaption: 'Atmospheric spatial mood study for brutalist game-world architecture.',
    paragraphs: [
      'Roblox serves as a rapid sandbox for testing game feel, spatial level design, and Lua scripting without waiting on heavy engine pipelines.',
      'Experiments here lean toward clean lighting, atmospheric architecture, and deliberate interaction mechanics rather than generic templates.',
    ],
    highlights: [
      'Lua scripting for responsive gameplay and UI logic',
      'Stylized brutalist and atmospheric environment blocking',
      'Iterative prototyping and mechanics experimentation',
    ],
    stagePos: [2.75, -2.15, -1.45],
    stageRot: [-0.06, -0.26, 0.04],
    stageScale: 0.9,
  },
  {
    id: 'experiments',
    index: '07',
    title: 'Experiments',
    subtitle: 'EARTHWAVE & Lab Log',
    shortDesc: 'EARTHWAVE SDR ground station experiments alongside Arduino, ESP32, Linux, and shader builds.',
    status: 'Living Index',
    accentHexAsuka: '#e11d48',
    accentHexRei: '#0284c7',
    secondaryHexAsuka: '#fecdd3',
    secondaryHexRei: '#bae6fd',
    artStyle: 'experiments',
    paragraphs: [
      'EARTHWAVE is my experimental satellite and radio-monitoring project, inspired by the Voyager ground stations.',
      'Its objective is to learn software-defined radio, receive radio signals, and investigate satellite transmissions — exploring three different SDR approaches using UNIT 01 as the computing platform.',
    ],
    experiments: [
      {
        id: 'exp-earthwave',
        title: 'EARTHWAVE — SDR Ground Station',
        category: 'Signal & Linux',
        note: 'Voyager-inspired satellite & radio monitoring: exploring three SDR approaches on UNIT 01.',
        state: 'Active',
      },
      {
        id: 'exp-arduino',
        title: 'Arduino Prototyping',
        category: 'Hardware',
        note: 'Pin control, sensors, breadboard wiring, and embedded basics.',
        state: 'Ongoing',
      },
      {
        id: 'exp-esp32',
        title: 'ESP32 Modules',
        category: 'Hardware',
        note: 'Wireless microcontroller experiments and compact networked builds.',
        state: 'Ongoing',
      },
      {
        id: 'exp-linux',
        title: 'NERV · Arch / BlackArch',
        category: 'Signal & Linux',
        note: 'Window managers (GNOME, KDE Plasma, i3), GRUB themes, terminal customisation, and purple visualisers.',
        state: 'Active',
      },
      {
        id: 'exp-electronics',
        title: 'Bench Electronics',
        category: 'Hardware',
        note: 'Circuits, power inspection, and component salvage experimentation.',
        state: 'Ongoing',
      },
      {
        id: 'exp-shaders',
        title: 'GLSL & Interactive Code',
        category: 'Code',
        note: 'Instanced geometry, diffraction shading, spring-damper motion, and optical UI.',
        state: 'Active',
      },
    ],
    stagePos: [4.85, 1.8, -2.5],
    stageRot: [0.08, -0.44, -0.03],
    stageScale: 0.82,
  },
  {
    id: 'future',
    index: '08',
    title: 'The Future',
    subtitle: 'O.D.I.N. — Independent AI Assistant',
    shortDesc: 'Long-term independent AI assistant inspired by Marvel intelligence, built to operate across my devices.',
    status: 'Living Roadmap',
    accentHexAsuka: '#ff1f33',
    accentHexRei: '#e0f2fe',
    secondaryHexAsuka: '#fecaca',
    secondaryHexRei: '#38bdf8',
    artStyle: 'future',
    editorialImage: assetUrl('/images/future-odin.jpg'),
    editorialImageAlt: 'Curved optical glass lens monolith illuminated in icy blue inside dark fog',
    editorialCaption: 'Atmospheric glass monolith concept representing O.D.I.N. and upcoming work.',
    paragraphs: [
      'O.D.I.N. is my long-term AI assistant project, inspired by the intelligence and technology of the Marvel universe.',
      'My architecture decisions include distributed hardware, hybrid local/cloud intelligence, persistent memory, and an independent identity.',
      'The ultimate objective is an assistant that operates across my devices rather than being restricted to one computer.',
    ],
    futureItems: [
      {
        name: 'O.D.I.N. Architecture',
        focus: 'Distributed hardware, hybrid local/cloud intelligence, persistent memory, and an independent identity.',
        state: 'Planned',
      },
      {
        name: 'Phase 01 — Chatbot & GUI',
        focus: 'Starting with a chatbot core, followed by a dedicated graphical interface.',
        state: 'Roadmap',
      },
      {
        name: 'Phase 02 — Voice & Vision',
        focus: 'Voice integration, speech recognition, and basic image detection.',
        state: 'Roadmap',
      },
      {
        name: 'Phase 03 — Autonomous Agents',
        focus: 'Cross-device autonomous agents extending beyond any single computer.',
        state: 'Long-Term',
      },
    ],
    stagePos: [-5.1, -0.45, -2.6],
    stageRot: [-0.04, 0.44, 0.04],
    stageScale: 0.82,
  },
];
