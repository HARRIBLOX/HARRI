'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { Check, Gamepad2, Music2 } from 'lucide-react';

const DISCORD_USER_ID = '827209669276598332';
const DISCORD_USERNAME = 'harri_fire';
const LANYARD_REST = `https://api.lanyard.rest/v1/users/${DISCORD_USER_ID}`;
const LANYARD_WS = 'wss://api.lanyard.rest/socket';

interface LanyardSpotify {
  track_id: string | null;
  timestamps: { start: number; end: number };
  album: string;
  album_art_url: string | null;
  artist: string;
  song: string;
}

interface LanyardActivity {
  id: string;
  name: string;
  type: number; // 0 = Playing, 1 = Streaming, 2 = Listening, 3 = Watching, 4 = Custom
  state?: string;
  details?: string;
  application_id?: string;
  assets?: {
    large_image?: string;
    large_text?: string;
  };
  timestamps?: {
    start?: number;
    end?: number;
  };
}

interface LanyardData {
  discord_user: {
    id: string;
    username: string;
    global_name?: string | null;
    display_name?: string | null;
    avatar: string | null;
  };
  discord_status: 'online' | 'idle' | 'dnd' | 'offline';
  activities: LanyardActivity[];
  listening_to_spotify: boolean;
  spotify: LanyardSpotify | null;
}

interface DiscordLanyardProps {
  visible: boolean;
  hideOnMobile?: boolean;
}

const STATUS_META: Record<
  LanyardData['discord_status'],
  { label: string; color: string; glow: string }
> = {
  online: {
    label: 'Online',
    color: '#22c55e',
    glow: '0 0 10px rgba(34, 197, 94, 0.85)',
  },
  idle: {
    label: 'Idle',
    color: '#f59e0b',
    glow: '0 0 10px rgba(245, 158, 11, 0.85)',
  },
  dnd: {
    label: 'DND',
    color: '#ef4444',
    glow: '0 0 10px rgba(239, 68, 68, 0.85)',
  },
  offline: {
    label: 'Offline',
    color: '#64748b',
    glow: 'none',
  },
};

const ALLOWED_IMG_HOSTS = new Set([
  'cdn.discordapp.com',
  'media.discordapp.net',
  'i.scdn.co',
]);

function resolveActivityIcon(act: LanyardActivity): string | null {
  const img = act.assets?.large_image;
  if (!img) return null;
  if (img.startsWith('mp:external/')) {
    const raw = img.replace(/^mp:external\/[^/]+\//, '');
    const candidate = raw.startsWith('https/')
      ? `https://${raw.slice(6)}`
      : null;
    if (!candidate) return null;
    try {
      const url = new URL(candidate);
      return ALLOWED_IMG_HOSTS.has(url.hostname) ? candidate : null;
    } catch {
      return null;
    }
  }
  if (act.application_id) {
    return `https://cdn.discordapp.com/app-assets/${act.application_id}/${img}.png`;
  }
  return null;
}

export default function DiscordLanyard({ visible, hideOnMobile = false }: DiscordLanyardProps) {
  const [data, setData] = useState<LanyardData | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const copiedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;
    let heartbeatTimer: number | null = null;
    let reconnectTimer: number | null = null;

    // 1. Instant REST snapshot fetch
    fetch(LANYARD_REST)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { success?: boolean; data?: LanyardData } | null) => {
        if (!active || !json?.success || !json.data) return;
        setAvatarFailed(false);
        setThumbFailed(false);
        setData(json.data);
      })
      .catch(() => {
        // Offline / unreachable; gracefully show handle with Offline state
      });

    // 2. Live WebSocket subscription to Lanyard presence updates
    const connect = () => {
      if (!active) return;
      try {
        ws = new WebSocket(LANYARD_WS);
      } catch {
        return;
      }

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data as string) as {
            op: number;
            t?: string;
            d?: { heartbeat_interval?: number } & Partial<LanyardData>;
          };

          if (msg.op === 1 && msg.d?.heartbeat_interval) {
            if (heartbeatTimer) window.clearInterval(heartbeatTimer);
            heartbeatTimer = window.setInterval(() => {
              if (ws?.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ op: 3 }));
              }
            }, msg.d.heartbeat_interval);

            ws?.send(
              JSON.stringify({
                op: 2,
                d: { subscribe_to_id: DISCORD_USER_ID },
              })
            );
          } else if (
            msg.op === 0 &&
            (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE') &&
            msg.d?.discord_user
          ) {
            setAvatarFailed(false);
            setThumbFailed(false);
            setData(msg.d as LanyardData);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (heartbeatTimer) {
          window.clearInterval(heartbeatTimer);
          heartbeatTimer = null;
        }
        if (active) {
          reconnectTimer = window.setTimeout(connect, 10000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, []);

  // Tick every second only while Spotify is playing so progress bar updates live
  const isSpotifyActive = Boolean(data?.listening_to_spotify && data?.spotify);
  useEffect(() => {
    if (!isSpotifyActive) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isSpotifyActive]);

  const statusKey = data?.discord_status ?? 'offline';
  const status = STATUS_META[statusKey];

  const user = data?.discord_user;
  const displayName = user?.global_name || user?.display_name || user?.username || DISCORD_USERNAME;
  const handle = user?.username || DISCORD_USERNAME;
  const avatarUrl =
    user?.avatar && !avatarFailed
      ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=96`
      : null;

  const spotify = data?.listening_to_spotify ? data.spotify : null;
  const richActivity =
    !spotify && data?.activities
      ? data.activities.find((a) => a.type !== 4) ?? null
      : null;
  const customStatus =
    !spotify && !richActivity && data?.activities
      ? data.activities.find((a) => a.type === 4 && a.state)?.state ?? null
      : null;

  const thumbUrl = !thumbFailed
    ? spotify?.album_art_url ?? (richActivity ? resolveActivityIcon(richActivity) : null)
    : null;

  const spotifyProgress =
    spotify?.timestamps?.start != null && spotify?.timestamps?.end != null
      ? Math.max(
          0,
          Math.min(
            1,
            (nowMs - spotify.timestamps.start) /
              Math.max(1, spotify.timestamps.end - spotify.timestamps.start)
          )
        )
      : 0;

  const handleCopyUsername = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(handle).catch(() => {});
    }
    setCopied(true);
    if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      className={`fixed bottom-5 right-4 z-30 transition-all duration-500 md:bottom-7 md:left-1/2 md:right-auto md:-translate-x-1/2 ${
        hideOnMobile ? 'hidden md:block' : 'block'
      } ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}`}
    >
      <button
        type="button"
        onClick={handleCopyUsername}
        aria-label={`Discord status for ${handle}: ${status.label}. Click to copy username.`}
        className="liquid-glass flex items-center gap-3 rounded-full px-3 py-2 text-left max-w-[calc(100vw-9.5rem)] md:max-w-[390px] md:px-3.5 md:py-2 cursor-pointer hover:border-[var(--accent-bright)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-bright)]"
      >
        {/* Avatar with Live Discord Presence Dot */}
        <div className="relative h-9 w-9 shrink-0">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={`${displayName} Discord avatar`}
              width={36}
              height={36}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-9 w-9 rounded-full object-cover border border-white/20"
            />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-[var(--accent-soft)] font-display text-lg font-bold text-[var(--ink)] text-glow-strong">
              H
            </div>
          )}
          <span
            aria-hidden="true"
            className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0a0406]"
            style={{ backgroundColor: status.color, boxShadow: status.glow }}
          />
        </div>

        {/* Name + Live Activity */}
        <div className="min-w-0 flex-1 pr-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="font-display text-base font-semibold leading-none tracking-wide text-[var(--ink)] text-glow-strong truncate">
              {displayName}
            </span>
            <span className="font-mono text-[10px] text-[var(--ink-subtle)] shrink-0 hidden sm:inline">
              {copied ? (
                <span className="inline-flex items-center gap-1 text-[var(--accent-bright)] text-glow-accent">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Copied
                </span>
              ) : (
                `@${handle}`
              )}
            </span>
          </div>

          {spotify ? (
            <div className="mt-1">
              <p className="flex items-center gap-1 text-[11px] leading-none text-[var(--ink-muted)] text-glow truncate">
                <Music2 className="h-3 w-3 shrink-0 text-[var(--accent-bright)]" aria-hidden="true" />
                <span className="truncate">
                  {spotify.song} · {spotify.artist}
                </span>
              </p>
              <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full transition-[width] duration-1000 linear"
                  style={{
                    width: `${(spotifyProgress * 100).toFixed(1)}%`,
                    backgroundColor: 'var(--accent-bright)',
                  }}
                />
              </div>
            </div>
          ) : richActivity ? (
            <p className="mt-1 flex items-center gap-1 text-[11px] leading-none text-[var(--ink-muted)] text-glow truncate">
              <Gamepad2 className="h-3 w-3 shrink-0 text-[var(--accent-bright)]" aria-hidden="true" />
              <span className="truncate">
                {richActivity.name}
                {richActivity.details ? ` · ${richActivity.details}` : richActivity.state ? ` · ${richActivity.state}` : ''}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-[11px] leading-none text-[var(--ink-muted)] text-glow truncate">
              {copied
                ? `Copied @${handle}`
                : customStatus
                  ? customStatus
                  : `Discord · ${status.label}`}
            </p>
          )}
        </div>

        {/* Album Art / Rich Presence Thumbnail */}
        {thumbUrl && (
          <Image
            src={thumbUrl}
            alt={spotify ? `${spotify.album} cover` : richActivity?.name ?? 'Activity'}
            width={34}
            height={34}
            referrerPolicy="no-referrer"
            onError={() => setThumbFailed(true)}
            className="hidden sm:block h-[34px] w-[34px] shrink-0 rounded-lg object-cover border border-white/20"
          />
        )}
      </button>
    </div>
  );
}
