import type { GithubRepoItem, SpaceSnapshot, WeatherReport } from './types';

const DEFAULT_CITY = {
  name: 'Coimbatore',
  region: 'Tamil Nadu',
  country: 'India',
  lat: 11.0168,
  lon: 76.9558,
};

const WMO_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Rime fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Dense drizzle',
  61: 'Light rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Light snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Rain showers',
  81: 'Moderate showers',
  82: 'Violent showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm + hail',
  99: 'Heavy thunderstorm',
};

export function describeWmoCode(code: number): string {
  return WMO_LABELS[code] ?? 'Variable conditions';
}

function formatUpdatedTime(date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    window.clearTimeout(id);
  }
}

export async function fetchWeatherReport(options?: {
  city?: string;
  coords?: { lat: number; lon: number; label?: string };
}): Promise<WeatherReport> {
  let loc = DEFAULT_CITY;

  if (options?.coords) {
    loc = {
      name: options.coords.label ?? 'Current Location',
      region: '',
      country: '',
      lat: options.coords.lat,
      lon: options.coords.lon,
    };
  } else if (options?.city && options.city.trim()) {
    const query = encodeURIComponent(options.city.trim());
    const geo = await fetchJsonWithTimeout<{
      results?: Array<{
        name: string;
        admin1?: string;
        country?: string;
        latitude: number;
        longitude: number;
      }>;
    }>(`https://geocoding-api.open-meteo.com/v1/search?name=${query}&count=1&language=en&format=json`);

    if (!geo.results || geo.results.length === 0) {
      throw new Error(`Location "${options.city.trim()}" not found.`);
    }
    const hit = geo.results[0];
    loc = {
      name: hit.name,
      region: hit.admin1 ?? '',
      country: hit.country ?? '',
      lat: hit.latitude,
      lon: hit.longitude,
    };
  }

  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min&forecast_days=4&timezone=auto';

  const data = await fetchJsonWithTimeout<{
    current: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      weather_code: number;
      wind_speed_10m: number;
      is_day: number;
    };
    daily: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
    };
  }>(forecastUrl);

  const forecast = data.daily.time.slice(0, 4).map((iso, i) => ({
    date: new Date(`${iso}T12:00:00`).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }),
    tempMax: Math.round(data.daily.temperature_2m_max[i]),
    tempMin: Math.round(data.daily.temperature_2m_min[i]),
    code: data.daily.weather_code[i],
    label: describeWmoCode(data.daily.weather_code[i]),
  }));

  return {
    locationName: loc.name,
    region: loc.region || undefined,
    country: loc.country || undefined,
    lat: loc.lat,
    lon: loc.lon,
    temperature: Math.round(data.current.temperature_2m),
    apparentTemperature: Math.round(data.current.apparent_temperature),
    humidity: Math.round(data.current.relative_humidity_2m),
    windSpeed: Math.round(data.current.wind_speed_10m),
    weatherCode: data.current.weather_code,
    condition: describeWmoCode(data.current.weather_code),
    isDay: data.current.is_day === 1,
    updatedAt: formatUpdatedTime(),
    forecast,
  };
}

export async function fetchPublicGithubRepos(username: string): Promise<GithubRepoItem[]> {
  const clean = encodeURIComponent(username.trim());
  const raw = await fetchJsonWithTimeout<
    Array<{
      name: string;
      description: string | null;
      html_url: string;
      language: string | null;
      stargazers_count: number;
      updated_at: string;
    }>
  >(`https://api.github.com/users/${clean}/repos?sort=updated&per_page=8`);

  return raw.map((r) => ({
    name: r.name,
    description: r.description,
    url: r.html_url,
    language: r.language,
    stars: r.stargazers_count,
    updated: new Date(r.updated_at).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }),
  }));
}

function computeMoonPhase(date: Date): { phase: string; illumination: number } {
  const synodic = 29.53058867;
  const knownNewMoon = Date.UTC(2000, 0, 6, 18, 14, 0);
  const daysSince = (date.getTime() - knownNewMoon) / 86400000;
  const age = ((daysSince % synodic) + synodic) % synodic;
  const illum = Math.round(((1 - Math.cos((age / synodic) * Math.PI * 2)) / 2) * 100);

  let phase = 'New Moon';
  if (age < 1.85) phase = 'New Moon';
  else if (age < 5.54) phase = 'Waxing Crescent';
  else if (age < 9.22) phase = 'First Quarter';
  else if (age < 12.91) phase = 'Waxing Gibbous';
  else if (age < 16.61) phase = 'Full Moon';
  else if (age < 20.30) phase = 'Waning Gibbous';
  else if (age < 23.99) phase = 'Last Quarter';
  else if (age < 27.68) phase = 'Waning Crescent';

  return { phase, illumination: illum };
}

export async function fetchSpaceSnapshot(): Promise<SpaceSnapshot> {
  const now = new Date();
  const julianDate = (now.getTime() / 86400000 + 2440587.5).toFixed(4);
  const moon = computeMoonPhase(now);

  let iss: SpaceSnapshot['iss'];
  try {
    const res = await fetchJsonWithTimeout<{
      latitude: number;
      longitude: number;
      altitude: number;
      velocity: number;
      visibility: string;
    }>('https://api.wheretheiss.at/v1/satellites/25544', 5000);
    iss = {
      latitude: res.latitude,
      longitude: res.longitude,
      altitudeKm: Math.round(res.altitude),
      velocityKmh: Math.round(res.velocity),
      visibility: res.visibility,
    };
  } catch {
    // Graceful fallback: live astronomical calculations remain intact
  }

  return {
    julianDate,
    moonPhase: moon.phase,
    moonIllumination: moon.illumination,
    iss,
    fetchedAt: formatUpdatedTime(now),
  };
}
