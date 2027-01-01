// Minimal YouTube IFrame Player API loader and typed controller

interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void; // 0-100
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  getVideoData?: () => {video_id?: string; author?: string; title?: string};
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    elementId: string | HTMLElement,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: {data: number}) => void;
        onError?: (e: {data: number}) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTGlobal> | null = null;

function loadYouTubeIframeAPI(): Promise<YTGlobal> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prevCallback) prevCallback();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize.'));
      }
    };

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      apiLoadPromise = null;
      reject(new Error('Could not load YouTube player script.'));
    };
    document.head.appendChild(script);
  });

  return apiLoadPromise;
}

export interface YouTubePlayerCallbacks {
  onPlaying?: () => void;
  onPaused?: () => void;
  onEnded?: () => void;
  onTime?: (currentTime: number, duration: number) => void;
  onVideoData?: (data: {videoId: string; title: string; artist: string}) => void;
  onError?: (message: string) => void;
}

export class YouTubePlayerEngine {
  private player: YTPlayerInstance | null = null;
  private ready = false;
  private containerId: string;
  private callbacks: YouTubePlayerCallbacks;
  private pendingVideoId: string | null = null;
  private pendingVolume = 75;
  private pollTimer: number | null = null;
  private creating = false;
  private lastEmittedVideoKey = '';

  constructor(containerId: string, callbacks: YouTubePlayerCallbacks) {
    this.containerId = containerId;
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: YouTubePlayerCallbacks) {
    this.callbacks = callbacks;
  }

  private emitVideoData() {
    if (!this.player || !this.ready || !this.player.getVideoData) return;
    try {
      const data = this.player.getVideoData();
      const videoId = data?.video_id?.trim() || '';
      const title = data?.title?.trim() || '';
      const artist = data?.author?.trim() || '';
      if (!videoId || !title) return;
      const key = `${videoId}::${title}::${artist}`;
      if (key === this.lastEmittedVideoKey) return;
      this.lastEmittedVideoKey = key;
      this.callbacks.onVideoData?.({
        videoId,
        title,
        artist: artist || 'YouTube',
      });
    } catch {
      // Ignore transient getVideoData errors
    }
  }

  private async ensurePlayer(): Promise<YTPlayerInstance | null> {
    if (this.player && this.ready) return this.player;
    if (this.creating) return null;

    this.creating = true;
    try {
      const YT = await loadYouTubeIframeAPI();
      const target = document.getElementById(this.containerId);
      if (!target) {
        this.creating = false;
        return null;
      }

      return await new Promise<YTPlayerInstance>((resolve) => {
        const instance = new YT.Player(this.containerId, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            controls: 1,
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              this.player = instance;
              this.ready = true;
              this.creating = false;
              instance.setVolume(this.pendingVolume);
              if (this.pendingVideoId) {
                const id = this.pendingVideoId;
                this.pendingVideoId = null;
                instance.loadVideoById(id, 0);
              }
              this.startPolling();
              this.emitVideoData();
              resolve(instance);
            },
            onStateChange: (event) => {
              if (!window.YT) return;
              if (
                event.data === window.YT.PlayerState.PLAYING ||
                event.data === window.YT.PlayerState.CUED ||
                event.data === window.YT.PlayerState.BUFFERING
              ) {
                this.emitVideoData();
              }
              if (event.data === window.YT.PlayerState.PLAYING) {
                this.callbacks.onPlaying?.();
                this.startPolling();
              } else if (event.data === window.YT.PlayerState.PAUSED) {
                this.callbacks.onPaused?.();
              } else if (event.data === window.YT.PlayerState.ENDED) {
                this.callbacks.onEnded?.();
              }
            },
            onError: (event) => {
              const code = event.data;
              if (code === 101 || code === 150) {
                this.callbacks.onError?.(
                  'This YouTube track does not allow embedded playback. Try another video.',
                );
              } else if (code === 100) {
                this.callbacks.onError?.('This YouTube video was removed or is private.');
              } else {
                this.callbacks.onError?.('YouTube playback failed. Try playing another track.');
              }
            },
          },
        });
      });
    } catch {
      this.creating = false;
      this.callbacks.onError?.('Could not connect to YouTube player. Check your connection.');
      return null;
    }
  }

  private startPolling() {
    if (this.pollTimer !== null) return;
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.ready) return;
      try {
        const current = this.player.getCurrentTime() || 0;
        const total = this.player.getDuration() || 0;
        this.callbacks.onTime?.(current, total);
        this.emitVideoData();
      } catch {
        // Ignore transient state errors
      }
    }, 300);
  }

  private stopPolling() {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  public async loadAndPlay(videoId: string) {
    this.pendingVideoId = videoId;
    const player = await this.ensurePlayer();
    if (player && this.ready) {
      this.pendingVideoId = null;
      player.loadVideoById(videoId, 0);
      if (this.pendingVolume > 0 && 'unMute' in player) {
        (player as unknown as {unMute: () => void}).unMute();
      }
      player.setVolume(this.pendingVolume);
      player.playVideo();
      this.startPolling();
    }
  }

  public play() {
    if (this.player && this.ready) {
      if (this.pendingVolume > 0 && 'unMute' in this.player) {
        (this.player as unknown as {unMute: () => void}).unMute();
      }
      this.player.setVolume(this.pendingVolume);
      this.player.playVideo();
      this.startPolling();
    }
  }

  public pause() {
    if (this.player && this.ready) {
      this.player.pauseVideo();
    }
  }

  public stop() {
    this.pendingVideoId = null;
    this.stopPolling();
    if (this.player && this.ready) {
      try {
        this.player.stopVideo();
      } catch {
        // Ignore
      }
    }
  }

  public seekTo(seconds: number) {
    if (this.player && this.ready) {
      this.player.seekTo(seconds, true);
    }
  }

  public setVolume(normalized: number) {
    const pct = Math.round(Math.max(0, Math.min(1, normalized)) * 100);
    this.pendingVolume = pct;
    if (this.player && this.ready) {
      if (pct > 0 && 'unMute' in this.player) {
        (this.player as unknown as {unMute: () => void}).unMute();
      }
      this.player.setVolume(pct);
    }
  }

  public dispose() {
    this.stopPolling();
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore
      }
      this.player = null;
      this.ready = false;
    }
  }
}
