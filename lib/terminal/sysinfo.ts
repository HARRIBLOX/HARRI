/**
 * Client-side, privacy-first browser & hardware diagnostics for Fastfetch.
 * Uses only standard browser APIs (no backend, no network calls, no storage,
 * no fabricated hardware names).
 */

export interface DisplaySnapshot {
  screenWidth: number | null;
  screenHeight: number | null;
  availWidth: number | null;
  availHeight: number | null;
  viewportWidth: number | null;
  viewportHeight: number | null;
  dpr: number | null;
  colorDepth: number | null;
  orientation: string;
  colorGamut: string;
  hdrSupport: string;
  online: boolean;
  timezone: string;
  language: string;
  languages: string;
  touchSupport: string;
  maxTouchPoints: number;
}

export interface GpuDiagnostics {
  summary: string;
  webglSupported: boolean;
  webglVersion: string;
  webglVendor: string;
  webglRenderer: string;
  webglMasked: boolean;
  maxTextureSize: string;
  maxViewport: string;
  shadingLanguage: string;
  webgpuSupported: boolean;
  webgpuStatus: string;
  webgpuVendor: string;
  webgpuArchitecture: string;
  webgpuDevice: string;
  webgpuDescription: string;
  webgpuMaxBuffer: string;
}

export interface StaticSystemInfo {
  osName: string;
  osDetail: string;
  osSource: string;
  browserName: string;
  browserVersion: string;
  browserDisplay: string;
  engine: string;
  architecture: string;
  bitness: string;
  cpuCores: number | null;
  cpuCoresLabel: string;
  cpuModel: string;
  memoryGb: number | null;
  memoryLabel: string;
  memoryNote: string;
  clientHintsSupported: boolean;
  deviceMemorySupported: boolean;
  userAgentCompact: string;
  platformRaw: string;
  isMobile: boolean;
  gpu: GpuDiagnostics;
}

export interface DetectedSystemInfo extends StaticSystemInfo {
  display: DisplaySnapshot;
}

interface NavigatorUADataBrand {
  brand: string;
  version: string;
}

interface NavigatorUAData {
  brands?: NavigatorUADataBrand[];
  mobile?: boolean;
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    architecture?: string;
    bitness?: string;
    model?: string;
    platform?: string;
    platformVersion?: string;
    fullVersionList?: NavigatorUADataBrand[];
  }>;
}

interface NavigatorWithExtras extends Navigator {
  deviceMemory?: number;
  userAgentData?: NavigatorUAData;
}

interface GPUAdapterInfoLike {
  vendor?: string;
  architecture?: string;
  device?: string;
  description?: string;
}

interface GPUAdapterLike {
  info?: GPUAdapterInfoLike;
  requestAdapterInfo?: () => Promise<GPUAdapterInfoLike>;
  limits?: {
    maxBufferSize?: number;
  };
}

interface NavigatorWithGPU extends Navigator {
  gpu?: {
    requestAdapter: (options?: { powerPreference?: string }) => Promise<GPUAdapterLike | null>;
  };
}

let cachedStatic: StaticSystemInfo | null = null;
let pendingStatic: Promise<StaticSystemInfo> | null = null;

function isNonEmpty(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function cleanString(val: unknown): string {
  if (!isNonEmpty(val)) return '';
  return val.trim().replace(/\s+/g, ' ');
}

function isGenericGpuString(str: string): boolean {
  const s = str.toLowerCase().trim();
  if (!s) return true;
  if (s === 'webkit webgl' || s === 'mozilla' || s === 'unknown') return true;
  if (s === 'webgl' || s === 'webgl2') return true;
  return false;
}

function simplifyGpuName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return 'Restricted by browser';

  // Extract inner ANGLE renderer description if present: e.g. ANGLE (AMD, Radeon RX 6650 XT, Direct3D11...)
  const angleMatch = trimmed.match(/^ANGLE\s*\((.+)\)$/i);
  if (angleMatch) {
    const parts = angleMatch[1]
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2) {
      const cleanedModel = parts[1]
        .replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '')
        .replace(/\/PCIe\/SSE2$/i, '')
        .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
        .replace(/\s+Direct3D\d+.*$/i, '')
        .replace(/\s+OpenGL.*$/i, '')
        .replace(/\s+Vulkan.*$/i, '')
        .trim();
      if (cleanedModel && cleanedModel.length >= 3) {
        if (cleanedModel.toLowerCase().startsWith(parts[0].toLowerCase())) {
          return cleanedModel;
        }
        const vendor = parts[0].replace(/\s*\(.*?\)/g, '').trim();
        return vendor && vendor.toLowerCase() !== 'google inc.' && vendor.toLowerCase() !== 'google' && vendor.toLowerCase() !== 'apple'
          ? `${vendor} ${cleanedModel}`
          : cleanedModel;
      }
    }
  }

  return trimmed
    .replace(/^ANGLE\s+Metal\s+Renderer:\s*/i, '')
    .replace(/\/PCIe\/SSE2$/i, '')
    .replace(/\s*\(0x[0-9a-f]+\)/gi, '')
    .replace(/,\s*or similar$/i, '')
    .trim();
}

function probeWebGL(): Omit<
  GpuDiagnostics,
  | 'summary'
  | 'webgpuSupported'
  | 'webgpuStatus'
  | 'webgpuVendor'
  | 'webgpuArchitecture'
  | 'webgpuDevice'
  | 'webgpuDescription'
  | 'webgpuMaxBuffer'
> {
  const fallback = {
    webglSupported: false,
    webglVersion: 'Unsupported',
    webglVendor: 'Unsupported',
    webglRenderer: 'Unsupported',
    webglMasked: false,
    maxTextureSize: 'N/A',
    maxViewport: 'N/A',
    shadingLanguage: 'N/A',
  };

  if (typeof document === 'undefined') return fallback;

  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;

  try {
    canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;

    gl = canvas.getContext('webgl2', { powerPreference: 'default', failIfMajorPerformanceCaveat: false });
    let version = 'WebGL 2.0';
    if (!gl) {
      gl =
        canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
        (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
      version = gl ? 'WebGL 1.0' : 'Unsupported';
    }

    if (!gl) return fallback;

    const rawVendor = cleanString(gl.getParameter(gl.VENDOR));
    const rawRenderer = cleanString(gl.getParameter(gl.RENDERER));
    const slVersion = cleanString(gl.getParameter(gl.SHADING_LANGUAGE_VERSION));
    const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
    const maxVp = gl.getParameter(gl.MAX_VIEWPORT_DIMS);

    let unmaskedVendor = '';
    let unmaskedRenderer = '';
    let debugExtAvailable = false;

    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        debugExtAvailable = true;
        unmaskedVendor = cleanString(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL));
        unmaskedRenderer = cleanString(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
      }
    } catch {
      debugExtAvailable = false;
    }

    const chosenRenderer = unmaskedRenderer || rawRenderer;
    const chosenVendor = unmaskedVendor || rawVendor;
    const lowerRenderer = chosenRenderer.toLowerCase();
    const masked =
      (!debugExtAvailable && !unmaskedRenderer) ||
      isGenericGpuString(chosenRenderer) ||
      lowerRenderer === 'webkit webgl' ||
      lowerRenderer === 'apple gpu';

    const vpArr = maxVp as { length?: number; 0?: number; 1?: number } | null;
    const maxViewport =
      vpArr && typeof vpArr.length === 'number' && vpArr.length >= 2
        ? `${vpArr[0]}x${vpArr[1]} px`
        : 'N/A';

    return {
      webglSupported: true,
      webglVersion: version,
      webglVendor: chosenVendor && !isGenericGpuString(chosenVendor) ? chosenVendor : 'Restricted by browser',
      webglRenderer:
        chosenRenderer && !isGenericGpuString(chosenRenderer)
          ? chosenRenderer
          : 'Restricted by browser',
      webglMasked: masked,
      maxTextureSize: typeof maxTex === 'number' && Number.isFinite(maxTex) ? `${maxTex} px` : 'N/A',
      maxViewport,
      shadingLanguage: slVersion || 'N/A',
    };
  } catch {
    return fallback;
  } finally {
    try {
      if (gl) {
        const lose = gl.getExtension('WEBGL_lose_context');
        lose?.loseContext();
      }
    } catch {
      // ignore cleanup failures
    }
    canvas = null;
  }
}

async function probeWebGPU(): Promise<{
  supported: boolean;
  status: string;
  vendor: string;
  architecture: string;
  device: string;
  description: string;
  maxBuffer: string;
}> {
  const unsupported = {
    supported: false,
    status: 'Unsupported',
    vendor: 'Unsupported',
    architecture: 'Unsupported',
    device: 'Unsupported',
    description: 'Unsupported',
    maxBuffer: 'N/A',
  };

  if (typeof navigator === 'undefined') return unsupported;
  const nav = navigator as NavigatorWithGPU;
  if (!nav.gpu || typeof nav.gpu.requestAdapter !== 'function') return unsupported;

  let timeoutId: number | undefined;
  try {
    const adapterPromise = nav.gpu.requestAdapter();
    const timeoutPromise = new Promise<null>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(null), 1200);
    });
    const adapter = await Promise.race([adapterPromise, timeoutPromise]);
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);

    if (!adapter) {
      return {
        ...unsupported,
        supported: true,
        status: 'API present, no adapter returned',
        vendor: 'Restricted by browser',
        architecture: 'Restricted by browser',
        device: 'Restricted by browser',
        description: 'Restricted by browser',
      };
    }

    let info: GPUAdapterInfoLike | null = adapter.info ?? null;
    if (!info && typeof adapter.requestAdapterInfo === 'function') {
      try {
        info = await adapter.requestAdapterInfo();
      } catch {
        info = null;
      }
    }

    const vendor = cleanString(info?.vendor) || 'Restricted by browser';
    const architecture = cleanString(info?.architecture) || 'Restricted by browser';
    const device = cleanString(info?.device) || 'Restricted by browser';
    const description = cleanString(info?.description) || 'Restricted by browser';
    const maxBufBytes = adapter.limits?.maxBufferSize;
    const maxBuffer =
      typeof maxBufBytes === 'number' && Number.isFinite(maxBufBytes)
        ? `${Math.round(maxBufBytes / (1024 * 1024))} MB`
        : 'N/A';

    return {
      supported: true,
      status: 'Available',
      vendor,
      architecture,
      device,
      description,
      maxBuffer,
    };
  } catch {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    return {
      ...unsupported,
      supported: true,
      status: 'Blocked or unavailable',
      vendor: 'Restricted by browser',
      architecture: 'Restricted by browser',
      device: 'Restricted by browser',
      description: 'Restricted by browser',
    };
  }
}

function buildGpuSummary(
  webgl: ReturnType<typeof probeWebGL>,
  webgpu: Awaited<ReturnType<typeof probeWebGPU>>
): string {
  if (webgl.webglRenderer !== 'Unsupported' && webgl.webglRenderer !== 'Restricted by browser') {
    return simplifyGpuName(webgl.webglRenderer);
  }
  if (webgpu.description !== 'Unsupported' && webgpu.description !== 'Restricted by browser') {
    return simplifyGpuName(webgpu.description);
  }
  if (
    webgpu.vendor !== 'Unsupported' &&
    webgpu.vendor !== 'Restricted by browser' &&
    webgpu.architecture !== 'Unsupported' &&
    webgpu.architecture !== 'Restricted by browser'
  ) {
    return `${webgpu.vendor} (${webgpu.architecture})`;
  }
  if (webgpu.vendor !== 'Unsupported' && webgpu.vendor !== 'Restricted by browser') {
    return webgpu.vendor;
  }
  if (!webgl.webglSupported && !webgpu.supported) return 'Unsupported';
  return 'Restricted by browser';
}

function detectOsFromUa(ua: string, platform: string, maxTouchPoints: number): { name: string; detail: string } {
  const lowerUa = ua.toLowerCase();
  const lowerPlat = platform.toLowerCase();

  // iOS / iPadOS (including iPad desktop mode UA reporting Macintosh)
  if (/iphone|ipod/.test(lowerUa)) {
    const m = ua.match(/OS (\d+[_.]\d+(?:[_.]\d+)?)/i);
    const ver = m ? m[1].replace(/_/g, '.') : '';
    return { name: 'iOS', detail: ver ? `iOS ${ver}` : 'iOS' };
  }
  if (/ipad/.test(lowerUa) || (/macintosh/.test(lowerUa) && maxTouchPoints > 1)) {
    const m = ua.match(/OS (\d+[_.]\d+(?:[_.]\d+)?)/i);
    const ver = m ? m[1].replace(/_/g, '.') : '';
    return { name: 'iPadOS', detail: ver ? `iPadOS ${ver}` : 'iPadOS' };
  }

  // Android (check before Linux because Android UA includes Linux)
  if (/android/.test(lowerUa)) {
    const m = ua.match(/Android\s+(\d+(?:\.\d+)?)/i);
    const ver = m ? m[1] : '';
    return { name: 'Android', detail: ver ? `Android ${ver}` : 'Android' };
  }

  // ChromeOS
  if (/cros/.test(lowerUa)) {
    return { name: 'ChromeOS', detail: 'ChromeOS' };
  }

  // Windows
  if (/windows nt/.test(lowerUa) || lowerPlat.startsWith('win')) {
    const m = ua.match(/Windows NT (\d+\.\d+)/i);
    if (m) {
      const nt = m[1];
      const map: Record<string, string> = {
        '10.0': 'Windows 10/11',
        '6.3': 'Windows 8.1',
        '6.2': 'Windows 8',
        '6.1': 'Windows 7',
      };
      return { name: 'Windows', detail: map[nt] ?? `Windows (NT ${nt})` };
    }
    return { name: 'Windows', detail: 'Windows' };
  }

  // macOS (browsers freeze UA string at 10.15.7 for privacy — avoid showing a misleading frozen version)
  if (/mac os x|macintosh/.test(lowerUa) || lowerPlat.startsWith('mac')) {
    const m = ua.match(/Mac OS X (\d+[._]\d+(?:[._]\d+)?)/i);
    const ver = m ? m[1].replace(/_/g, '.') : '';
    const isFrozen = ver === '10.15.7' || ver === '10.15';
    return { name: 'macOS', detail: ver && !isFrozen ? `macOS ${ver}` : 'macOS' };
  }

  // Linux & explicit distro tokens only if present in UA
  if (/linux|x11/.test(lowerUa) || lowerPlat.includes('linux')) {
    if (/ubuntu/i.test(ua)) return { name: 'Linux', detail: 'Linux (Ubuntu)' };
    if (/fedora/i.test(ua)) return { name: 'Linux', detail: 'Linux (Fedora)' };
    if (/arch/i.test(ua)) return { name: 'Linux', detail: 'Linux (Arch)' };
    if (/debian/i.test(ua)) return { name: 'Linux', detail: 'Linux (Debian)' };
    return { name: 'Linux', detail: 'Linux' };
  }

  if (platform) return { name: platform, detail: platform };
  return { name: 'Unknown', detail: 'Restricted by browser' };
}

function detectBrowserAndEngine(
  ua: string,
  brands: NavigatorUADataBrand[] | undefined,
  osName: string
): { name: string; version: string; engine: string } {
  const isIos = osName === 'iOS' || osName === 'iPadOS';

  // On iOS/iPadOS all browsers use WebKit under the hood
  if (isIos) {
    const edgiOS = ua.match(/EdgiOS\/([\d.]+)/);
    if (edgiOS) return { name: 'Edge', version: edgiOS[1], engine: 'WebKit' };
    const criOS = ua.match(/CriOS\/([\d.]+)/);
    if (criOS) return { name: 'Chrome', version: criOS[1], engine: 'WebKit' };
    const fxiOS = ua.match(/FxiOS\/([\d.]+)/);
    if (fxiOS) return { name: 'Firefox', version: fxiOS[1], engine: 'WebKit' };
    const safari = ua.match(/Version\/([\d.]+)/);
    return { name: 'Safari', version: safari ? safari[1] : '', engine: 'WebKit' };
  }

  // Prefer User-Agent Client Hints brands when present
  if (Array.isArray(brands) && brands.length > 0) {
    const realBrands = brands.filter((b) => b.brand && !/not.?a.?brand/i.test(b.brand));
    const preferred =
      realBrands.find((b) => /edge|opera|brave|vivaldi|samsung/i.test(b.brand)) ??
      realBrands.find((b) => /chrome/i.test(b.brand)) ??
      realBrands.find((b) => /chromium/i.test(b.brand)) ??
      realBrands[0];
    if (preferred) {
      const name = preferred.brand.replace(/^Google\s+/i, '').replace(/^Microsoft\s+/i, '');
      return { name, version: preferred.version || '', engine: 'Blink' };
    }
  }

  // Fallback to UA string parsing (order matters)
  const edge = ua.match(/Edg(?:A)?\/([\d.]+)/);
  if (edge) return { name: 'Edge', version: edge[1], engine: 'Blink' };

  const opera = ua.match(/(?:OPR|Opera)\/([\d.]+)/);
  if (opera) return { name: 'Opera', version: opera[1], engine: 'Blink' };

  const samsung = ua.match(/SamsungBrowser\/([\d.]+)/);
  if (samsung) return { name: 'Samsung Internet', version: samsung[1], engine: 'Blink' };

  const vivaldi = ua.match(/Vivaldi\/([\d.]+)/);
  if (vivaldi) return { name: 'Vivaldi', version: vivaldi[1], engine: 'Blink' };

  const firefox = ua.match(/Firefox\/([\d.]+)/);
  if (firefox) return { name: 'Firefox', version: firefox[1], engine: 'Gecko' };

  const chrome = ua.match(/Chrome\/([\d.]+)/);
  if (chrome) return { name: 'Chrome', version: chrome[1], engine: 'Blink' };

  const chromium = ua.match(/Chromium\/([\d.]+)/);
  if (chromium) return { name: 'Chromium', version: chromium[1], engine: 'Blink' };

  const safari = ua.match(/Version\/([\d.]+).*Safari/i);
  if (safari) return { name: 'Safari', version: safari[1], engine: 'WebKit' };

  if (/Safari/i.test(ua)) return { name: 'Safari', version: '', engine: 'WebKit' };

  return { name: 'Unknown Browser', version: '', engine: 'Unknown' };
}

function readLiveDisplay(): DisplaySnapshot {
  const safeMatchMedia = (q: string): boolean => {
    try {
      return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia(q).matches
        : false;
    } catch {
      return false;
    }
  };

  let orientation = 'Unknown';
  try {
    const type = typeof screen !== 'undefined' ? screen.orientation?.type : undefined;
    if (type) {
      orientation = type.replace('-primary', '').replace('-secondary', '');
    } else if (typeof window !== 'undefined') {
      orientation = window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
    }
  } catch {
    orientation = 'Unknown';
  }

  let colorGamut = 'sRGB';
  if (safeMatchMedia('(color-gamut: rec2020)')) colorGamut = 'Rec. 2020';
  else if (safeMatchMedia('(color-gamut: p3)')) colorGamut = 'Display P3';

  const hdrSupport = safeMatchMedia('(dynamic-range: high)') ? 'HDR' : 'SDR';

  let timezone = 'Unavailable';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unavailable';
  } catch {
    timezone = 'Unavailable';
  }

  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const maxTouchPoints = typeof nav?.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;
  const coarsePointer = safeMatchMedia('(pointer: coarse)');
  const touchSupport =
    maxTouchPoints > 0
      ? `Yes (${maxTouchPoints} touch point${maxTouchPoints === 1 ? '' : 's'})`
      : coarsePointer
        ? 'Likely (coarse pointer)'
        : 'No';

  const scr = typeof screen !== 'undefined' ? screen : null;
  const win = typeof window !== 'undefined' ? window : null;

  return {
    screenWidth: typeof scr?.width === 'number' ? scr.width : null,
    screenHeight: typeof scr?.height === 'number' ? scr.height : null,
    availWidth: typeof scr?.availWidth === 'number' ? scr.availWidth : null,
    availHeight: typeof scr?.availHeight === 'number' ? scr.availHeight : null,
    viewportWidth: typeof win?.innerWidth === 'number' ? win.innerWidth : null,
    viewportHeight: typeof win?.innerHeight === 'number' ? win.innerHeight : null,
    dpr: typeof win?.devicePixelRatio === 'number' ? win.devicePixelRatio : null,
    colorDepth: typeof scr?.colorDepth === 'number' ? scr.colorDepth : null,
    orientation,
    colorGamut,
    hdrSupport,
    online: typeof nav?.onLine === 'boolean' ? nav.onLine : true,
    timezone,
    language: nav?.language || 'Unavailable',
    languages:
      Array.isArray(nav?.languages) && nav.languages.length > 0
        ? nav.languages.slice(0, 4).join(', ')
        : nav?.language || 'Unavailable',
    touchSupport,
    maxTouchPoints,
  };
}

async function gatherStaticInfo(): Promise<StaticSystemInfo> {
  if (typeof navigator === 'undefined') {
    const emptyGpu = probeWebGL();
    return {
      osName: 'Unavailable',
      osDetail: 'Unavailable',
      osSource: 'Unavailable',
      browserName: 'Unavailable',
      browserVersion: '',
      browserDisplay: 'Unavailable',
      engine: 'Unavailable',
      architecture: 'Unavailable',
      bitness: 'Unavailable',
      cpuCores: null,
      cpuCoresLabel: 'Unsupported',
      cpuModel: 'Restricted by browser',
      memoryGb: null,
      memoryLabel: 'Unsupported',
      memoryNote: 'Browser API unavailable',
      clientHintsSupported: false,
      deviceMemorySupported: false,
      userAgentCompact: 'Unavailable',
      platformRaw: 'Unavailable',
      isMobile: false,
      gpu: {
        ...emptyGpu,
        summary: 'Unsupported',
        webgpuSupported: false,
        webgpuStatus: 'Unsupported',
        webgpuVendor: 'Unsupported',
        webgpuArchitecture: 'Unsupported',
        webgpuDevice: 'Unsupported',
        webgpuDescription: 'Unsupported',
        webgpuMaxBuffer: 'N/A',
      },
    };
  }

  const nav = navigator as NavigatorWithExtras;
  const ua = typeof nav.userAgent === 'string' ? nav.userAgent : '';
  const platformRaw = typeof nav.platform === 'string' ? nav.platform : '';
  const maxTouchPoints = typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0;

  let chPlatform = '';
  let chPlatformVersion = '';
  let chArch = '';
  let chBitness = '';
  let chBrands: NavigatorUADataBrand[] | undefined;
  let isMobile = false;
  const clientHintsSupported = Boolean(nav.userAgentData);

  if (nav.userAgentData) {
    isMobile = Boolean(nav.userAgentData.mobile);
    chBrands = nav.userAgentData.brands;
    chPlatform = cleanString(nav.userAgentData.platform);
    if (typeof nav.userAgentData.getHighEntropyValues === 'function') {
      try {
        const hi = await nav.userAgentData.getHighEntropyValues([
          'platform',
          'platformVersion',
          'architecture',
          'bitness',
          'fullVersionList',
        ]);
        chPlatform = cleanString(hi.platform) || chPlatform;
        chPlatformVersion = cleanString(hi.platformVersion);
        chArch = cleanString(hi.architecture);
        chBitness = cleanString(hi.bitness);
        if (Array.isArray(hi.fullVersionList) && hi.fullVersionList.length > 0) {
          chBrands = hi.fullVersionList;
        }
      } catch {
        // Permission or privacy policy denied high-entropy values — keep low-entropy fallback
      }
    }
  } else {
    isMobile = /android|iphone|ipod|ipad|mobile/i.test(ua);
  }

  // OS resolution: Client Hints first, then UA/platform fallback
  let osName = '';
  let osDetail = '';
  let osSource = 'User-Agent fallback';

  if (chPlatform) {
    osSource = 'User-Agent Client Hints';
    const lp = chPlatform.toLowerCase();
    if (lp.includes('win')) {
      osName = 'Windows';
      const major = parseInt(chPlatformVersion.split('.')[0] || '', 10);
      if (!Number.isNaN(major)) {
        osDetail = major >= 13 ? 'Windows 11' : major >= 1 ? 'Windows 10' : 'Windows';
      } else {
        osDetail = 'Windows';
      }
    } else if (lp.includes('mac')) {
      osName = 'macOS';
      osDetail = chPlatformVersion ? `macOS ${chPlatformVersion}` : 'macOS';
    } else if (lp.includes('android')) {
      osName = 'Android';
      osDetail = chPlatformVersion ? `Android ${chPlatformVersion}` : 'Android';
    } else if (lp.includes('chrome')) {
      osName = 'ChromeOS';
      osDetail = chPlatformVersion ? `ChromeOS ${chPlatformVersion}` : 'ChromeOS';
    } else if (lp.includes('linux')) {
      osName = 'Linux';
      osDetail = 'Linux';
    } else if (lp.includes('ios')) {
      osName = 'iOS';
      osDetail = chPlatformVersion ? `iOS ${chPlatformVersion}` : 'iOS';
    } else {
      osName = chPlatform;
      osDetail = chPlatformVersion ? `${chPlatform} ${chPlatformVersion}` : chPlatform;
    }
  } else {
    const fallbackOs = detectOsFromUa(ua, platformRaw, maxTouchPoints);
    osName = fallbackOs.name;
    osDetail = fallbackOs.detail;
  }

  const browser = detectBrowserAndEngine(ua, chBrands, osName);
  const browserDisplay = browser.version ? `${browser.name} ${browser.version}` : browser.name;

  // CPU
  const cpuCores =
    typeof nav.hardwareConcurrency === 'number' &&
    Number.isFinite(nav.hardwareConcurrency) &&
    nav.hardwareConcurrency > 0
      ? nav.hardwareConcurrency
      : null;
  const cpuCoresLabel = cpuCores ? `${cpuCores} logical cores` : 'Unsupported';

  // RAM (approximate only — never exact installed RAM)
  const deviceMemorySupported = typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory);
  const memoryGb = deviceMemorySupported ? (nav.deviceMemory as number) : null;
  const memoryLabel =
    memoryGb !== null
      ? `~${memoryGb} GB (approximate)`
      : 'Unsupported';
  const memoryNote =
    memoryGb === null
      ? 'Not exposed by this browser (e.g. Firefox & Safari restrict deviceMemory).'
      : memoryGb >= 8
        ? 'Approximate bucket reported by browser; Chromium typically caps this at 8 GB.'
        : 'Coarse approximate bucket reported by browser for privacy.';

  // Architecture hint (only if exposed via Client Hints or explicit UA token)
  let architecture = chArch || '';
  if (!architecture) {
    if (/arm64|aarch64/i.test(ua) || /arm64/i.test(platformRaw)) architecture = 'ARM64';
    else if (/x86_64|win64|wow64|amd64/i.test(ua) || /x86_64/i.test(platformRaw)) architecture = 'x86_64';
    else architecture = 'Restricted by browser';
  }
  const bitness = chBitness ? `${chBitness}-bit` : 'Restricted by browser';

  // GPU (WebGL sync + WebGPU async)
  const webgl = probeWebGL();
  const webgpu = await probeWebGPU();
  const gpuSummary = buildGpuSummary(webgl, webgpu);

  return {
    osName,
    osDetail,
    osSource,
    browserName: browser.name,
    browserVersion: browser.version,
    browserDisplay,
    engine: browser.engine,
    architecture,
    bitness,
    cpuCores,
    cpuCoresLabel,
    cpuModel: 'Restricted by browser',
    memoryGb,
    memoryLabel,
    memoryNote,
    clientHintsSupported,
    deviceMemorySupported,
    userAgentCompact: ua ? (ua.length > 88 ? `${ua.slice(0, 88)}...` : ua) : 'Unavailable',
    platformRaw: platformRaw || 'Restricted by browser',
    isMobile,
    gpu: {
      ...webgl,
      summary: gpuSummary,
      webgpuSupported: webgpu.supported,
      webgpuStatus: webgpu.status,
      webgpuVendor: webgpu.vendor,
      webgpuArchitecture: webgpu.architecture,
      webgpuDevice: webgpu.device,
      webgpuDescription: webgpu.description,
      webgpuMaxBuffer: webgpu.maxBuffer,
    },
  };
}

/**
 * Returns real client-side device information cached for the current page session.
 * Live display/viewport/online metrics are refreshed on every call.
 */
export async function detectSystemInfo(): Promise<DetectedSystemInfo> {
  if (!cachedStatic) {
    if (!pendingStatic) {
      pendingStatic = gatherStaticInfo()
        .then((res) => {
          cachedStatic = res;
          return res;
        })
        .finally(() => {
          pendingStatic = null;
        });
    }
    await pendingStatic;
  }

  return {
    ...(cachedStatic as StaticSystemInfo),
    display: readLiveDisplay(),
  };
}
