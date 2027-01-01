import {useCallback, useEffect, useRef, useState} from 'react';
import {SynthEngine} from '../audio/SynthEngine';
import {YouTubePlayerEngine} from '../audio/YouTubePlayerEngine';
import {EQ_PRESETS, type EqPresetId, type EqSettings, type RepeatMode, type Track} from '../types/music';

const EQ_STORAGE_KEY = 'ishan-music-eq-v1';
const PLAYBACK_PREFS_KEY = 'ishan-music-playback-prefs-v1';

interface PlaybackPrefs {
  backgroundPlay: boolean;
  keepScreenAwake: boolean;
}

function loadPlaybackPrefs(): PlaybackPrefs {
  try {
    const raw = window.localStorage.getItem(PLAYBACK_PREFS_KEY);
    if (!raw) return {backgroundPlay: true, keepScreenAwake: false};
    const parsed = JSON.parse(raw) as Partial<PlaybackPrefs>;
    return {
      backgroundPlay: typeof parsed.backgroundPlay === 'boolean' ? parsed.backgroundPlay : true,
      keepScreenAwake: typeof parsed.keepScreenAwake === 'boolean' ? parsed.keepScreenAwake : false,
    };
  } catch {
    return {backgroundPlay: true, keepScreenAwake: false};
  }
}

function loadEqSettings(): EqSettings {
  try {
    const raw = window.localStorage.getItem(EQ_STORAGE_KEY);
    if (!raw) return {preset: 'pop', ...{bass: 4, mid: 3, treble: 5}};
    const parsed = JSON.parse(raw) as Partial<EqSettings>;
    const preset: EqPresetId =
      parsed.preset && parsed.preset in EQ_PRESETS ? parsed.preset : 'flat';
    return {
      preset,
      bass: typeof parsed.bass === 'number' ? Math.max(-10, Math.min(12, parsed.bass)) : 0,
      mid: typeof parsed.mid === 'number' ? Math.max(-10, Math.min(12, parsed.mid)) : 0,
      treble: typeof parsed.treble === 'number' ? Math.max(-10, Math.min(12, parsed.treble)) : 0,
    };
  } catch {
    return {preset: 'pop', bass: 4, mid: 3, treble: 5};
  }
}

interface UseAudioPlayerOptions {
  initialQueue: Track[];
  youtubeHostId: string;
  onTrackPlay?: (track: Track) => void;
  onTrackMetadata?: (trackId: string, patch: {title?: string; artist?: string; artwork?: string}) => void;
}

export function useAudioPlayer({
  initialQueue,
  youtubeHostId,
  onTrackPlay,
  onTrackMetadata,
}: UseAudioPlayerOptions) {
  const [queue, setQueue] = useState<Track[]>(initialQueue);
  const [currentTrack, setCurrentTrack] = useState<Track | null>(initialQueue[0] ?? null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(initialQueue[0]?.duration ?? 0);
  const [volume, setVolumeState] = useState(0.9);
  const [eqSettings, setEqSettingsState] = useState<EqSettings>(() =>
    typeof window !== 'undefined' ? loadEqSettings() : {preset: 'pop', bass: 4, mid: 3, treble: 5},
  );
  const [playbackPrefs, setPlaybackPrefs] = useState<PlaybackPrefs>(() =>
    typeof window !== 'undefined'
      ? loadPlaybackPrefs()
      : {backgroundPlay: true, keepScreenAwake: false},
  );
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('all');
  const [sleepTimerEnd, setSleepTimerEnd] = useState<number | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const synthRef = useRef<SynthEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const localAudioCtxRef = useRef<AudioContext | null>(null);
  const localEqRef = useRef<{
    bass: BiquadFilterNode;
    mid: BiquadFilterNode;
    treble: BiquadFilterNode;
    analyser: AnalyserNode;
  } | null>(null);
  const keepAliveRef = useRef<{
    ctx: AudioContext;
    osc: OscillatorNode;
    gain: GainNode;
  } | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const ytRef = useRef<YouTubePlayerEngine | null>(null);
  const timerRef = useRef<number | null>(null);
  const synthStartWallRef = useRef<number>(0);
  const synthStartOffsetRef = useRef<number>(0);
  const currentTrackRef = useRef<Track | null>(currentTrack);
  const currentTimeRef = useRef<number>(currentTime);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const backgroundPlayRef = useRef<boolean>(playbackPrefs.backgroundPlay);
  const keepScreenAwakeRef = useRef<boolean>(playbackPrefs.keepScreenAwake);
  const userPausedRef = useRef<boolean>(false);
  const eqRef = useRef<EqSettings>(eqSettings);
  const onTrackMetadataRef = useRef(onTrackMetadata);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLAYBACK_PREFS_KEY, JSON.stringify(playbackPrefs));
    } catch {
      // Ignore storage errors
    }
    backgroundPlayRef.current = playbackPrefs.backgroundPlay;
    keepScreenAwakeRef.current = playbackPrefs.keepScreenAwake;
  }, [playbackPrefs]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    eqRef.current = eqSettings;
    synthRef.current?.setEq(eqSettings);
    if (localEqRef.current && localAudioCtxRef.current) {
      const now = localAudioCtxRef.current.currentTime;
      localEqRef.current.bass.gain.setTargetAtTime(eqSettings.bass, now, 0.04);
      localEqRef.current.mid.gain.setTargetAtTime(eqSettings.mid, now, 0.04);
      localEqRef.current.treble.gain.setTargetAtTime(eqSettings.treble, now, 0.04);
    }
    try {
      window.localStorage.setItem(EQ_STORAGE_KEY, JSON.stringify(eqSettings));
    } catch {
      // Ignore storage errors
    }
  }, [eqSettings]);

  const ensureLocalAudioEq = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || localEqRef.current) return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const bass = ctx.createBiquadFilter();
      bass.type = 'lowshelf';
      bass.frequency.value = 110;
      bass.gain.value = eqRef.current.bass;

      const mid = ctx.createBiquadFilter();
      mid.type = 'peaking';
      mid.frequency.value = 1200;
      mid.Q.value = 1.0;
      mid.gain.value = eqRef.current.mid;

      const treble = ctx.createBiquadFilter();
      treble.type = 'highshelf';
      treble.frequency.value = 5200;
      treble.gain.value = eqRef.current.treble;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;

      source.connect(bass);
      bass.connect(mid);
      mid.connect(treble);
      treble.connect(analyser);
      analyser.connect(ctx.destination);

      localAudioCtxRef.current = ctx;
      localEqRef.current = {bass, mid, treble, analyser};
    } catch {
      // Fallback safely to direct HTML5 audio if MediaElementSource cannot attach
    }
  }, []);

  useEffect(() => {
    currentTrackRef.current = currentTrack;
  }, [currentTrack]);

  useEffect(() => {
    onTrackMetadataRef.current = onTrackMetadata;
  }, [onTrackMetadata]);

  const applyTrackMetadata = useCallback(
    (trackId: string, patch: {title?: string; artist?: string; artwork?: string}) => {
      const cleanTitle = patch.title?.trim();
      const cleanArtist = patch.artist?.trim();
      const cleanArtwork = patch.artwork?.trim();
      if (!cleanTitle && !cleanArtist && !cleanArtwork) return;

      setCurrentTrack((prev) => {
        if (!prev || prev.id !== trackId) return prev;
        const nextTitle = cleanTitle || prev.title;
        const nextArtist = cleanArtist || prev.artist;
        const nextArtwork = cleanArtwork || prev.artwork;
        if (nextTitle === prev.title && nextArtist === prev.artist && nextArtwork === prev.artwork) {
          return prev;
        }
        return {...prev, title: nextTitle, artist: nextArtist, artwork: nextArtwork};
      });

      setQueue((prev) =>
        prev.map((t) => {
          if (t.id !== trackId) return t;
          return {
            ...t,
            title: cleanTitle || t.title,
            artist: cleanArtist || t.artist,
            artwork: cleanArtwork || t.artwork,
          };
        }),
      );
    },
    [],
  );

  // Lazy-init SynthEngine, HTML5 Audio, and YouTube IFrame Engine
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.muted = false;
    audio.volume = 0.9;
    audioRef.current = audio;

    synthRef.current = new SynthEngine();
    synthRef.current.setVolume(0.9);
    synthRef.current.setEq(eqRef.current);

    ytRef.current = new YouTubePlayerEngine(youtubeHostId, {
      onPlaying: () => {
        if (currentTrackRef.current?.source === 'youtube') {
          setIsPlaying(true);
          setPlaybackError(null);
        }
      },
      onPaused: () => {
        if (currentTrackRef.current?.source === 'youtube') {
          setIsPlaying(false);
        }
      },
      onEnded: () => {
        if (currentTrackRef.current?.source === 'youtube') {
          nextRef.current();
        }
      },
      onTime: (time, total) => {
        if (currentTrackRef.current?.source === 'youtube') {
          setCurrentTime(time);
          if (total > 0) setDuration(total);
        }
      },
      onVideoData: ({videoId, title, artist}) => {
        const trackId = `yt-${videoId}`;
        applyTrackMetadata(trackId, {title, artist});
        onTrackMetadataRef.current?.(trackId, {title, artist});
      },
      onError: (msg) => {
        if (currentTrackRef.current?.source === 'youtube') {
          setPlaybackError(msg);
          setIsPlaying(false);
        }
      },
    });
    ytRef.current.setVolume(0.9);

    const handleEnded = () => {
      nextRef.current();
    };
    const handleTimeUpdate = () => {
      if (audioRef.current) {
        setCurrentTime(audioRef.current.currentTime);
      }
    };
    const handleLoadedMetadata = () => {
      if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
        setDuration(audioRef.current.duration);
      }
    };
    const handleAudioError = () => {
      setPlaybackError('Could not play this audio file. Check the format and try again.');
      setIsPlaying(false);
    };

    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('error', handleAudioError);

    return () => {
      audio.pause();
      audio.src = '';
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('error', handleAudioError);
      synthRef.current?.dispose();
      ytRef.current?.dispose();
      if (localAudioCtxRef.current) {
        void localAudioCtxRef.current.close();
        localAudioCtxRef.current = null;
        localEqRef.current = null;
      }
      if (keepAliveRef.current) {
        try {
          keepAliveRef.current.osc.stop();
          void keepAliveRef.current.ctx.close();
        } catch {
          // Ignore close errors
        }
        keepAliveRef.current = null;
      }
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
    };
  }, [applyTrackMetadata, youtubeHostId]);

  const stopAllEngines = useCallback(() => {
    synthRef.current?.stop();
    ytRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startSynthClock = useCallback(
    (track: Track, offsetSec: number) => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      synthStartWallRef.current = Date.now();
      synthStartOffsetRef.current = offsetSec;

      timerRef.current = window.setInterval(() => {
        const elapsed = synthStartOffsetRef.current + (Date.now() - synthStartWallRef.current) / 1000;
        if (elapsed >= track.duration) {
          setCurrentTime(track.duration);
          if (repeatMode === 'one') {
            synthRef.current?.start(track.synthConfig!, 0);
            synthStartWallRef.current = Date.now();
            synthStartOffsetRef.current = 0;
            setCurrentTime(0);
          } else {
            nextRef.current();
          }
        } else {
          setCurrentTime(elapsed);
        }
      }, 250);
    },
    [repeatMode],
  );

  const playTrack = useCallback(
    (track: Track, nextQueue?: Track[]) => {
      setPlaybackError(null);
      stopAllEngines();

      if (nextQueue && nextQueue.length > 0) {
        setQueue(nextQueue);
      } else {
        setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
      }

      userPausedRef.current = false;
      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.duration || 0);
      onTrackPlay?.(track);

      if (track.source === 'synth' && track.synthConfig) {
        synthRef.current?.setVolume(volume);
        void synthRef.current?.start(track.synthConfig, 0);
        startSynthClock(track, 0);
        setIsPlaying(true);
      } else if (track.source === 'local' && track.localObjectUrl && audioRef.current) {
        ensureLocalAudioEq();
        if (localAudioCtxRef.current?.state === 'suspended') {
          void localAudioCtxRef.current.resume();
        }
        audioRef.current.src = track.localObjectUrl;
        audioRef.current.muted = false;
        audioRef.current.volume = volume;
        audioRef.current
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => {
            setPlaybackError('Tap play again to start audio playback.');
            setIsPlaying(false);
          });
      } else if (track.source === 'youtube' && track.videoId) {
        ytRef.current?.setVolume(volume);
        void ytRef.current?.loadAndPlay(track.videoId);
        setIsPlaying(true);
      }
    },
    [ensureLocalAudioEq, onTrackPlay, startSynthClock, stopAllEngines, volume],
  );

  const togglePlay = useCallback(() => {
    if (!currentTrack) return;
    setPlaybackError(null);

    if (isPlaying) {
      userPausedRef.current = true;
      if (currentTrack.source === 'synth') {
        synthRef.current?.stop();
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
      } else if (currentTrack.source === 'local' && audioRef.current) {
        audioRef.current.pause();
      } else if (currentTrack.source === 'youtube') {
        ytRef.current?.pause();
      }
      setIsPlaying(false);
      return;
    }

    userPausedRef.current = false;

    if (currentTrack.source === 'synth' && currentTrack.synthConfig) {
      const resumeOffset = currentTime >= currentTrack.duration ? 0 : currentTime;
      synthRef.current?.setVolume(volume);
      void synthRef.current?.start(currentTrack.synthConfig, resumeOffset);
      startSynthClock(currentTrack, resumeOffset);
      setIsPlaying(true);
    } else if (currentTrack.source === 'local' && audioRef.current && currentTrack.localObjectUrl) {
      ensureLocalAudioEq();
      if (localAudioCtxRef.current?.state === 'suspended') {
        void localAudioCtxRef.current.resume();
      }
      if (audioRef.current.src !== currentTrack.localObjectUrl) {
        audioRef.current.src = currentTrack.localObjectUrl;
      }
      audioRef.current.muted = false;
      audioRef.current.volume = volume;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setPlaybackError('Tap play again to resume playback.');
          setIsPlaying(false);
        });
    } else if (currentTrack.source === 'youtube' && currentTrack.videoId) {
      ytRef.current?.setVolume(volume);
      ytRef.current?.play();
      setIsPlaying(true);
    }
  }, [currentTime, currentTrack, ensureLocalAudioEq, isPlaying, startSynthClock, volume]);

  const seek = useCallback(
    (seconds: number) => {
      if (!currentTrack) return;
      const clamped = Math.max(0, Math.min(seconds, duration || currentTrack.duration || 0));
      setCurrentTime(clamped);

      if (currentTrack.source === 'local' && audioRef.current) {
        audioRef.current.currentTime = clamped;
      } else if (currentTrack.source === 'synth' && currentTrack.synthConfig) {
        synthStartOffsetRef.current = clamped;
        synthStartWallRef.current = Date.now();
        if (isPlaying) {
          synthRef.current?.start(currentTrack.synthConfig, clamped);
          startSynthClock(currentTrack, clamped);
        }
      } else if (currentTrack.source === 'youtube') {
        ytRef.current?.seekTo(clamped);
      }
    },
    [currentTrack, duration, isPlaying, startSynthClock],
  );

  const setVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolumeState(clamped);
    synthRef.current?.setVolume(clamped);
    ytRef.current?.setVolume(clamped);
    if (audioRef.current) {
      audioRef.current.volume = clamped;
    }
  }, []);

  const next = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;

    if (repeatMode === 'one') {
      playTrack(currentTrack);
      return;
    }

    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((t) => t.id !== currentTrack.id);
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      playTrack(picked);
      return;
    }

    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const nextIdx = idx + 1;
    if (nextIdx < queue.length) {
      playTrack(queue[nextIdx]);
    } else if (repeatMode === 'all') {
      playTrack(queue[0]);
    } else {
      stopAllEngines();
      setIsPlaying(false);
    }
  }, [currentTrack, playTrack, queue, repeatMode, shuffle, stopAllEngines]);

  const previous = useCallback(() => {
    if (!currentTrack || queue.length === 0) return;
    if (currentTime > 4) {
      seek(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIdx = idx <= 0 ? queue.length - 1 : idx - 1;
    playTrack(queue[prevIdx]);
  }, [currentTime, currentTrack, playTrack, queue, seek]);

  const nextRef = useRef(next);
  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const setSleepTimer = useCallback((minutes: number | null) => {
    if (!minutes) {
      setSleepTimerEnd(null);
      return;
    }
    setSleepTimerEnd(Date.now() + minutes * 60 * 1000);
  }, []);

  const removeFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((t) => t.id !== trackId));
  }, []);

  const addToQueue = useCallback((track: Track) => {
    setQueue((prev) => (prev.some((t) => t.id === track.id) ? prev : [...prev, track]));
  }, []);

  // Sleep timer watcher
  useEffect(() => {
    if (!sleepTimerEnd) return;
    const id = window.setInterval(() => {
      if (Date.now() >= sleepTimerEnd) {
        stopAllEngines();
        setIsPlaying(false);
        setSleepTimerEnd(null);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEnd, stopAllEngines]);

  // Subtle Web Audio keep-alive while YouTube plays in background so Android keeps the media session active
  useEffect(() => {
    const shouldKeepAlive =
      isPlaying && playbackPrefs.backgroundPlay && currentTrack?.source === 'youtube';

    if (shouldKeepAlive) {
      if (!keepAliveRef.current) {
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.value = 30;
          gain.gain.value = 0.0001;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          keepAliveRef.current = {ctx, osc, gain};
        } catch {
          // Ignore browsers blocking background AudioContext
        }
      } else if (keepAliveRef.current.ctx.state === 'suspended') {
        void keepAliveRef.current.ctx.resume().catch(() => {});
      }
    } else if (keepAliveRef.current) {
      try {
        keepAliveRef.current.osc.stop();
        void keepAliveRef.current.ctx.close();
      } catch {
        // Ignore cleanup errors
      }
      keepAliveRef.current = null;
    }
  }, [currentTrack?.source, isPlaying, playbackPrefs.backgroundPlay]);

  // Screen Wake Lock management + visibilitychange background resume
  useEffect(() => {
    let active = true;
    let resumeTimer: number | null = null;

    const releaseWakeLock = () => {
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };

    const requestWakeLock = async () => {
      if (
        !active ||
        !wakeLockSupported ||
        !keepScreenAwakeRef.current ||
        !isPlayingRef.current ||
        document.visibilityState !== 'visible'
      ) {
        return;
      }
      if (wakeLockRef.current) return;
      try {
        const sentinel = await navigator.wakeLock.request('screen');
        if (!active) {
          void sentinel.release().catch(() => {});
          return;
        }
        sentinel.addEventListener('release', () => {
          if (wakeLockRef.current === sentinel) {
            wakeLockRef.current = null;
          }
        });
        wakeLockRef.current = sentinel;
      } catch {
        // Ignore unsupported / battery-saver rejections
      }
    };

    if (isPlaying && playbackPrefs.keepScreenAwake) {
      void requestWakeLock();
    } else {
      releaseWakeLock();
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (keepScreenAwakeRef.current && isPlayingRef.current) {
          void requestWakeLock();
        }
        return;
      }

      if (!backgroundPlayRef.current || !isPlayingRef.current || userPausedRef.current) {
        return;
      }

      const track = currentTrackRef.current;
      if (track?.source === 'local' && audioRef.current?.paused) {
        void audioRef.current.play().catch(() => {});
      } else if (track?.source === 'youtube') {
        if (resumeTimer !== null) window.clearTimeout(resumeTimer);
        resumeTimer = window.setTimeout(() => {
          if (
            document.visibilityState === 'hidden' &&
            backgroundPlayRef.current &&
            isPlayingRef.current &&
            !userPausedRef.current &&
            currentTrackRef.current?.source === 'youtube'
          ) {
            ytRef.current?.play();
          }
        }, 450);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      active = false;
      if (resumeTimer !== null) window.clearTimeout(resumeTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      releaseWakeLock();
    };
  }, [isPlaying, playbackPrefs.keepScreenAwake, wakeLockSupported]);

  // Media Session API for Android lock-screen & notification bar controls
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;

    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const artwork = currentTrack.artwork
        ? [
            {src: currentTrack.artwork, sizes: '96x96', type: 'image/jpeg'},
            {src: currentTrack.artwork, sizes: '192x192', type: 'image/jpeg'},
            {src: currentTrack.artwork, sizes: '512x512', type: 'image/jpeg'},
          ]
        : [
            {src: `${origin}/pwa-192x192.png`, sizes: '192x192', type: 'image/png'},
            {src: `${origin}/pwa-512x512.png`, sizes: '512x512', type: 'image/png'},
          ];

      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album || 'Ishan Music',
        artwork,
      });

      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        if (!isPlayingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        userPausedRef.current = true;
        if (isPlayingRef.current) togglePlay();
      });
      navigator.mediaSession.setActionHandler('stop', () => {
        userPausedRef.current = true;
        stopAllEngines();
        setIsPlaying(false);
      });
      navigator.mediaSession.setActionHandler('nexttrack', () => next());
      navigator.mediaSession.setActionHandler('previoustrack', () => previous());
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        const offset = details.seekOffset ?? 10;
        seek(Math.max(0, currentTimeRef.current - offset));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        const offset = details.seekOffset ?? 10;
        seek(currentTimeRef.current + offset);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') seek(details.seekTime);
      });
    } catch {
      // Ignore MediaSession errors on older browsers
    }
  }, [currentTrack, isPlaying, next, previous, seek, stopAllEngines, togglePlay]);

  // Keep lock-screen progress scrubber in sync
  useEffect(() => {
    if (
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function' ||
      !currentTrack ||
      !Number.isFinite(duration) ||
      duration <= 0
    ) {
      return;
    }
    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.max(0, Math.min(currentTime, duration)),
      });
    } catch {
      // Ignore invalid position state errors
    }
  }, [currentTime, currentTrack, duration]);

  const applyEqPreset = useCallback((preset: EqPresetId) => {
    const p = EQ_PRESETS[preset];
    setEqSettingsState({preset, bass: p.bass, mid: p.mid, treble: p.treble});
  }, []);

  const updateEqBand = useCallback((band: 'bass' | 'mid' | 'treble', value: number) => {
    const clamped = Math.max(-10, Math.min(12, Math.round(value)));
    setEqSettingsState((prev) => ({...prev, [band]: clamped}));
  }, []);

  const getSpectrumData = useCallback((target: Uint8Array<ArrayBuffer>): boolean => {
    const track = currentTrackRef.current;
    if (!track) return false;
    if (track.source === 'synth' && synthRef.current) {
      return synthRef.current.getFrequencyData(target);
    }
    if (track.source === 'local' && localEqRef.current) {
      localEqRef.current.analyser.getByteFrequencyData(target);
      return true;
    }
    return false;
  }, []);

  return {
    queue,
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    eqSettings,
    backgroundPlay: playbackPrefs.backgroundPlay,
    keepScreenAwake: playbackPrefs.keepScreenAwake,
    wakeLockSupported,
    shuffle,
    repeatMode,
    sleepTimerEnd,
    playbackError,
    playTrack,
    togglePlay,
    next,
    previous,
    seek,
    setVolume,
    applyEqPreset,
    updateEqBand,
    getSpectrumData,
    toggleBackgroundPlay: () =>
      setPlaybackPrefs((prev) => ({...prev, backgroundPlay: !prev.backgroundPlay})),
    toggleKeepScreenAwake: () =>
      setPlaybackPrefs((prev) => ({...prev, keepScreenAwake: !prev.keepScreenAwake})),
    toggleShuffle: () => setShuffle((prev) => !prev),
    cycleRepeat,
    setSleepTimer,
    addToQueue,
    removeFromQueue,
    applyTrackMetadata,
    clearError: () => setPlaybackError(null),
  };
}
