"use client";

import { useEffect, useId, useRef } from "react";

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  mute: () => void;
  unMute: () => void;
  setVolume: (vol: number) => void;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
      };
    }
  ) => YTPlayerInstance;
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
    __clipforgeYtQueue?: Array<() => void>;
  }
}

function loadYouTubeApi(cb: () => void) {
  if (typeof window === "undefined") return;
  if (window.YT?.Player) {
    cb();
    return;
  }
  window.__clipforgeYtQueue = window.__clipforgeYtQueue || [];
  window.__clipforgeYtQueue.push(cb);

  if (!document.getElementById("yt-iframe-api-script")) {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      const q = window.__clipforgeYtQueue || [];
      window.__clipforgeYtQueue = [];
      q.forEach((fn) => fn());
    };
    const tag = document.createElement("script");
    tag.id = "yt-iframe-api-script";
    tag.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(tag);
  }
}

export function YouTubeClipPlayer({
  videoId,
  startTime,
  endTime,
  currentTime,
  isPlaying,
  muted = false,
  volume = 100,
  loop = true,
  controls = false,
  onTimeUpdate,
  onPlayingChange,
  onDurationDetected,
  className = "",
}: {
  videoId: string;
  startTime: number;
  endTime: number;
  currentTime: number;
  isPlaying: boolean;
  muted?: boolean;
  volume?: number;
  loop?: boolean;
  controls?: boolean;
  onTimeUpdate?: (t: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onDurationDetected?: (duration: number) => void;
  className?: string;
}) {
  const reactId = useId().replace(/:/g, "");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const lastReportedTimeRef = useRef(currentTime);

  const latestProps = useRef({
    startTime,
    endTime,
    isPlaying,
    muted,
    volume,
    loop,
    onTimeUpdate,
    onPlayingChange,
    onDurationDetected,
  });
  latestProps.current = {
    startTime,
    endTime,
    isPlaying,
    muted,
    volume,
    loop,
    onTimeUpdate,
    onPlayingChange,
    onDurationDetected,
  };

  useEffect(() => {
    let destroyed = false;
    readyRef.current = false;

    loadYouTubeApi(() => {
      if (destroyed || !containerRef.current || !window.YT?.Player) return;
      containerRef.current.innerHTML = "";
      const mount = document.createElement("div");
      mount.id = `yt-player-${reactId}`;
      mount.style.width = "100%";
      mount.style.height = "100%";
      containerRef.current.appendChild(mount);

      const player = new window.YT.Player(mount, {
        videoId,
        playerVars: {
          autoplay: latestProps.current.isPlaying ? 1 : 0,
          controls: controls ? 1 : 0,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          start: Math.floor(latestProps.current.startTime),
          enablejsapi: 1,
          origin: typeof window !== "undefined" ? window.location.origin : "",
        },
        events: {
          onReady: (ev) => {
            if (destroyed) return;
            readyRef.current = true;
            playerRef.current = ev.target;
            const dur = ev.target.getDuration?.();
            if (dur && dur > 0) {
              latestProps.current.onDurationDetected?.(dur);
            }
            if (latestProps.current.muted) ev.target.mute();
            else {
              ev.target.unMute();
              ev.target.setVolume(Math.min(100, Math.max(0, latestProps.current.volume)));
            }
            ev.target.seekTo(latestProps.current.startTime, true);
            if (latestProps.current.isPlaying) {
              ev.target.playVideo();
            }
          },
          onStateChange: (ev) => {
            if (destroyed) return;
            // 1 = playing, 2 = paused, 0 = ended
            if (ev.data === 1) {
              latestProps.current.onPlayingChange?.(true);
            } else if (ev.data === 2) {
              latestProps.current.onPlayingChange?.(false);
            } else if (ev.data === 0) {
              if (latestProps.current.loop) {
                ev.target.seekTo(latestProps.current.startTime, true);
                ev.target.playVideo();
              } else {
                latestProps.current.onPlayingChange?.(false);
              }
            }
          },
        },
      });

      playerRef.current = player;
    });

    return () => {
      destroyed = true;
      readyRef.current = false;
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
    };
  }, [videoId, reactId, controls]);

  // Sync play/pause & volume
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (muted) p.mute();
    else {
      p.unMute();
      p.setVolume(Math.min(100, Math.max(0, volume)));
    }
    if (isPlaying) p.playVideo();
    else p.pauseVideo();
  }, [isPlaying, muted, volume]);

  // Sync external seek (when user drags timeline or jumps)
  useEffect(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (Math.abs(currentTime - lastReportedTimeRef.current) > 0.65) {
      lastReportedTimeRef.current = currentTime;
      p.seekTo(currentTime, true);
    }
  }, [currentTime]);

  // Poll YouTube player clock smoothly while playing
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      const t = p.getCurrentTime?.();
      if (typeof t === "number" && Number.isFinite(t)) {
        lastReportedTimeRef.current = t;
        latestProps.current.onTimeUpdate?.(t);
        if (t >= latestProps.current.endTime) {
          if (latestProps.current.loop) {
            lastReportedTimeRef.current = latestProps.current.startTime;
            p.seekTo(latestProps.current.startTime, true);
          } else {
            p.pauseVideo();
            latestProps.current.onPlayingChange?.(false);
          }
        }
      }
    }, 80);

    return () => clearInterval(timer);
  }, [isPlaying]);

  return (
    <div
      ref={containerRef}
      className={`h-full w-full overflow-hidden bg-black ${className}`}
    />
  );
}
