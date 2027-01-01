import {
  Check,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  ListPlus,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  ThumbsUp,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {useState} from 'react';
import {
  EQ_PRESETS,
  type EqPresetId,
  type EqSettings,
  type NowPlayingPanelTab,
  type RepeatMode,
  type Track,
} from '../types/music';
import {formatDuration} from '../utils/format';
import {Artwork} from './Artwork';
import {PlaybackSettingsCard} from './PlaybackSettingsCard';
import {RhythmVisualizer} from './RhythmVisualizer';

interface NowPlayingModalProps {
  open: boolean;
  track: Track | null;
  queue: Track[];
  relatedTracks: Track[];
  panelTab: NowPlayingPanelTab;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  eqSettings: EqSettings;
  backgroundPlay: boolean;
  keepScreenAwake: boolean;
  wakeLockSupported: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  sleepTimerEnd: number | null;
  isLiked: boolean;
  isSavedToLibrary: boolean;
  getSpectrumData: (target: Uint8Array<ArrayBuffer>) => boolean;
  onClose: () => void;
  onChangePanelTab: (tab: NowPlayingPanelTab) => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onSelectEqPreset: (preset: EqPresetId) => void;
  onChangeEqBand: (band: 'bass' | 'mid' | 'treble', value: number) => void;
  onToggleBackgroundPlay: () => void;
  onToggleKeepScreenAwake: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleLike: () => void;
  onDownloadTrack: (track: Track) => void;
  onSetSleepTimer: (minutes: number | null) => void;
  onAddToPlaylist: (track: Track) => void;
  onPlayQueueTrack: (track: Track) => void;
  onRemoveFromQueue: (trackId: string) => void;
}

const SLEEP_OPTIONS = [
  {label: 'Off', value: null},
  {label: '15m', value: 15},
  {label: '30m', value: 30},
  {label: '60m', value: 60},
] as const;

const PRESET_ORDER: EqPresetId[] = ['pop', 'bass', 'bells', 'vocal', 'rock', 'flat'];

function formatDb(val: number): string {
  return val > 0 ? `+${val} dB` : `${val} dB`;
}

export function NowPlayingModal({
  open,
  track,
  queue,
  relatedTracks,
  panelTab,
  isPlaying,
  currentTime,
  duration,
  volume,
  eqSettings,
  backgroundPlay,
  keepScreenAwake,
  wakeLockSupported,
  shuffle,
  repeatMode,
  sleepTimerEnd,
  isLiked,
  isSavedToLibrary,
  getSpectrumData,
  onClose,
  onChangePanelTab,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onSelectEqPreset,
  onChangeEqBand,
  onToggleBackgroundPlay,
  onToggleKeepScreenAwake,
  onToggleShuffle,
  onCycleRepeat,
  onToggleLike,
  onDownloadTrack,
  onSetSleepTimer,
  onAddToPlaylist,
  onPlayQueueTrack,
  onRemoveFromQueue,
}: NowPlayingModalProps) {
  const [downloadNote, setDownloadNote] = useState<string | null>(null);

  if (!open || !track) return null;

  const safeDuration = duration || track.duration || 0;
  const progressPct =
    safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0;
  const remainingMinutes = sleepTimerEnd
    ? Math.max(1, Math.ceil((sleepTimerEnd - Date.now()) / 60000))
    : null;
  const volumePct = Math.round(volume * 100);

  const handleDownloadTap = () => {
    onDownloadTrack(track);
    if (track.source === 'local') {
      setDownloadNote('Saved offline · Exporting audio file');
    } else if (track.source === 'synth') {
      setDownloadNote('Available offline in Ishan Music');
    } else {
      setDownloadNote('Saved to your Library');
    }
    window.setTimeout(() => setDownloadNote(null), 2400);
  };

  return (
    <div
      className="fixed inset-y-0 left-1/2 z-50 flex w-full max-w-[520px] -translate-x-1/2 flex-col overflow-y-auto bg-[#050505] text-white"
      role="dialog"
      aria-label="Now playing"
    >
      {/* Dynamic blurred cover background */}
      {track.artwork && (
        <div className="pointer-events-none fixed inset-y-0 left-1/2 -z-10 w-full max-w-[520px] -translate-x-1/2 overflow-hidden">
          <img
            src={track.artwork}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`h-full w-full scale-125 object-cover blur-3xl transition-opacity duration-700 ${
              isPlaying ? 'opacity-30' : 'opacity-15'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#050505]/70 via-[#050505]/80 to-[#050505]" />
        </div>
      )}

      {/* Top Android Player Header */}
      <div className="flex shrink-0 items-center justify-between px-3 pt-3 pb-2 pt-safe">
        <button
          type="button"
          onClick={onClose}
          aria-label="Collapse player"
          className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:bg-white/10 active:scale-95"
        >
          <ChevronDown size={26} />
        </button>

        <div className="text-center min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
            Now Playing
          </p>
          <p className="truncate text-xs font-medium text-neutral-200">
            {track.album || (track.source === 'youtube' ? 'YouTube Music' : 'Ishan Music')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onChangePanelTab(panelTab === 'sound' ? 'upnext' : 'sound')}
          aria-label="Sound and EQ settings"
          className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
            panelTab === 'sound' ? 'bg-white/15 text-[#ff335c]' : 'text-neutral-200 hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal size={19} />
        </button>
      </div>

      {/* Main Music-Only Artwork Stage with Ambient Rhythm Lighting Glow */}
      <div className="flex flex-col items-center px-6 pt-3 pb-2">
        <div className="relative flex w-full max-w-[300px] items-center justify-center py-3">
          {/* Outer spinning ambient rhythm light */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-5 rounded-full bg-[conic-gradient(from_0deg,#ff0033,#8b5cf6,#06b6d4,#ff0033)] blur-3xl transition-opacity duration-500 ${
              isPlaying ? 'rhythm-halo-spin opacity-55' : 'opacity-15'
            }`}
          />
          {/* Inner pulsing rhythm aura */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-tr from-[#ff0033]/50 via-[#a855f7]/40 to-[#38bdf8]/40 blur-2xl transition-opacity duration-500 ${
              isPlaying ? 'rhythm-halo-pulse opacity-80' : 'opacity-15'
            }`}
          />
          {/* Crisp square music cover (No Video toggle!) */}
          <Artwork
            src={track.artwork}
            alt={track.title}
            className={`relative z-10 aspect-square w-full rounded-2xl shadow-2xl ring-1 transition-transform duration-500 ${
              isPlaying ? 'scale-[1.02] ring-white/25' : 'scale-95 ring-white/10'
            }`}
            iconSize={58}
          />
        </div>

        {/* Live Popping EQ Frequency Visualizer Bands */}
        <div className="mt-3 w-full max-w-[310px]">
          <RhythmVisualizer
            isPlaying={isPlaying}
            eqSettings={eqSettings}
            getSpectrumData={getSpectrumData}
            bars={22}
          />
        </div>
      </div>

      {/* Title, Artist, Quick Action Bar (Like + Download + Playlist) */}
      <div className="px-6 pt-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-bold text-white leading-snug">
              {track.title}
            </h2>
            <p className="mt-0.5 truncate text-sm text-neutral-400">{track.artist}</p>
          </div>

          <button
            type="button"
            onClick={onToggleLike}
            aria-label={isLiked ? 'Remove like' : 'Like song'}
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 ${
              isLiked ? 'text-[#ff335c]' : 'text-neutral-300'
            }`}
          >
            <ThumbsUp size={20} fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Action pills right near Play button: Download, Playlist, EQ Sound */}
        <div className="mt-4 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={handleDownloadTap}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-full px-4 text-xs font-semibold transition active:scale-95 ${
              isSavedToLibrary || track.source !== 'youtube'
                ? 'bg-white/15 text-white ring-1 ring-white/20'
                : 'bg-[#ff0033] text-white hover:bg-[#ff1a47]'
            }`}
          >
            {isSavedToLibrary || track.source !== 'youtube' ? (
              <Check size={14} />
            ) : (
              <Download size={14} />
            )}
            <span>
              {track.source === 'local'
                ? 'Saved offline'
                : track.source === 'synth'
                  ? 'Offline ready'
                  : isSavedToLibrary
                    ? 'Saved'
                    : 'Download'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-4 text-xs font-medium text-white transition hover:bg-white/20"
          >
            <ListPlus size={15} />
            <span>Save</span>
          </button>

          <button
            type="button"
            onClick={() => onChangePanelTab('sound')}
            className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-medium transition ${
              panelTab === 'sound'
                ? 'bg-white text-black'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <SlidersHorizontal size={14} />
            <span>{EQ_PRESETS[eqSettings.preset].label} EQ</span>
          </button>
        </div>

        {downloadNote && (
          <p className="mt-2 text-xs font-medium text-emerald-400">{downloadNote}</p>
        )}

        {/* Progress Scrubber */}
        <div className="mt-5">
          <div className="relative flex h-5 items-center">
            <div className="pointer-events-none h-1 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-[#ff0033]" style={{width: `${progressPct}%`}} />
            </div>
            <input
              type="range"
              min={0}
              max={safeDuration || 100}
              step={1}
              value={Math.min(currentTime, safeDuration || 100)}
              onChange={(e) => onSeek(Number(e.target.value))}
              disabled={safeDuration <= 0}
              aria-label="Seek track"
              className="ytm-slider absolute inset-0 w-full"
            />
          </div>
          <div className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-neutral-400">
            <span>{formatDuration(currentTime)}</span>
            <span>{safeDuration > 0 ? formatDuration(safeDuration) : '—:—'}</span>
          </div>
        </div>

        {/* Main Android Playback Transport */}
        <div className="mt-3 flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label="Shuffle"
            className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
              shuffle ? 'text-[#ff335c]' : 'text-neutral-400 hover:text-white'
            }`}
          >
            <Shuffle size={19} />
          </button>

          <button
            type="button"
            onClick={onPrevious}
            aria-label="Previous"
            className="flex h-12 w-12 items-center justify-center rounded-full text-white transition active:scale-95"
          >
            <SkipBack size={26} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black shadow-[0_0_24px_rgba(255,255,255,0.22)] transition active:scale-95"
          >
            {isPlaying ? (
              <Pause size={28} fill="currentColor" />
            ) : (
              <Play size={28} fill="currentColor" className="ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="Next"
            className="flex h-12 w-12 items-center justify-center rounded-full text-white transition active:scale-95"
          >
            <SkipForward size={26} fill="currentColor" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label="Repeat"
            className={`flex h-11 w-11 items-center justify-center rounded-full transition ${
              repeatMode !== 'off' ? 'text-[#ff335c]' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {repeatMode === 'one' ? <Repeat1 size={19} /> : <Repeat size={19} />}
          </button>
        </div>

        {/* Inline Master Volume Control */}
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-white/[0.06] px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => onVolumeChange(volume > 0 ? 0 : 0.9)}
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
            className="text-neutral-300 hover:text-white shrink-0"
          >
            {volume === 0 ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="relative flex flex-1 h-5 items-center">
            <div className="pointer-events-none h-1 w-full overflow-hidden rounded-full bg-white/20">
              <div className="h-full bg-white" style={{width: `${volumePct}%`}} />
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Master volume"
              className="ytm-slider ytm-volume absolute inset-0 w-full"
            />
          </div>
          <span className="w-9 text-right font-mono text-[11px] tabular-nums text-neutral-300">
            {volumePct}%
          </span>
        </div>
      </div>

      {/* Bottom Sheet Tabs: UP NEXT | SOUND | INFO | RELATED */}
      <div className="mt-6 flex flex-1 flex-col bg-[#0b0b0b]/90 rounded-t-3xl border-t border-white/10 px-4 pt-2 pb-10">
        <div className="grid grid-cols-4 border-b border-white/10">
          {(
            [
              {id: 'upnext', label: 'UP NEXT'},
              {id: 'sound', label: 'SOUND'},
              {id: 'info', label: 'INFO'},
              {id: 'related', label: 'RELATED'},
            ] as const
          ).map((tab) => {
            const active = panelTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangePanelTab(tab.id)}
                className={`py-3 text-[11px] font-semibold tracking-wider transition border-b-2 ${
                  active
                    ? 'border-[#ff0033] text-white'
                    : 'border-transparent text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="pt-4">
          {panelTab === 'sound' && (
            <div className="space-y-5">
              {/* Sound EQ Presets */}
              <div>
                <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  Sound Quality Presets
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {PRESET_ORDER.map((presetId) => {
                    const active = eqSettings.preset === presetId;
                    return (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() => onSelectEqPreset(presetId)}
                        className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-[#ff0033] text-white shadow-[0_0_16px_rgba(255,0,51,0.35)]'
                            : 'bg-white/[0.08] text-neutral-200 hover:bg-white/[0.14]'
                        }`}
                      >
                        {EQ_PRESETS[presetId].label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3-Band EQ Sliders (Bass, Vocal/Mid, Treble) */}
              <div className="space-y-4 rounded-2xl bg-white/[0.05] p-4">
                {(
                  [
                    {key: 'bass', label: 'Bass Boost'},
                    {key: 'mid', label: 'Vocal / Pop Mid'},
                    {key: 'treble', label: 'Bells / Clarity'},
                  ] as const
                ).map((band) => {
                  const val = eqSettings[band.key];
                  const pct = ((val + 10) / 22) * 100;
                  return (
                    <div key={band.key}>
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-neutral-200">{band.label}</span>
                        <span className="font-mono text-neutral-400 tabular-nums">
                          {formatDb(val)}
                        </span>
                      </div>
                      <div className="relative flex h-5 items-center">
                        <div className="pointer-events-none h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                          <div
                            className="h-full bg-gradient-to-r from-[#ff0033] to-[#a855f7]"
                            style={{width: `${pct}%`}}
                          />
                        </div>
                        <input
                          type="range"
                          min={-10}
                          max={12}
                          step={1}
                          value={val}
                          onChange={(e) => onChangeEqBand(band.key, Number(e.target.value))}
                          aria-label={band.label}
                          className="ytm-slider absolute inset-0 w-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Sleep Timer */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/[0.05] px-4 py-3">
                <span className="inline-flex items-center gap-2 text-xs font-medium text-neutral-200">
                  <Clock size={14} className="text-neutral-400" />
                  {remainingMinutes ? `Sleep in ${remainingMinutes}m` : 'Sleep timer'}
                </span>
                <div className="flex items-center gap-1.5">
                  {SLEEP_OPTIONS.map((opt) => {
                    const active = opt.value === null ? !sleepTimerEnd : false;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => onSetSleepTimer(opt.value)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                          active ? 'bg-white text-black' : 'bg-white/10 text-neutral-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Background & Screen-Off Playback */}
              <PlaybackSettingsCard
                backgroundPlay={backgroundPlay}
                keepScreenAwake={keepScreenAwake}
                wakeLockSupported={wakeLockSupported}
                showYouTubeNote={track.source === 'youtube'}
                compact
                onToggleBackgroundPlay={onToggleBackgroundPlay}
                onToggleKeepScreenAwake={onToggleKeepScreenAwake}
              />

              {track.source === 'youtube' && (
                <p className="text-[11px] leading-relaxed text-neutral-500">
                  Note: Bass, Vocal/Mid, and Clarity EQ sliders directly shape downloaded MP3s and built-in tracks. For YouTube streams, Master Volume applies live.
                </p>
              )}
            </div>
          )}

          {panelTab === 'upnext' && (
            <div className="space-y-1">
              {queue.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-400">Your queue is empty.</p>
              ) : (
                queue.map((item) => {
                  const active = item.id === track.id;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-3 rounded-xl px-2 py-2 transition ${
                        active ? 'bg-white/10' : 'hover:bg-white/[0.06]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onPlayQueueTrack(item)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <Artwork
                          src={item.artwork}
                          alt={item.title}
                          className="h-11 w-11 rounded-md"
                          iconSize={16}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-sm font-medium ${
                              active ? 'text-[#ff335c]' : 'text-white'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-neutral-400">{item.artist}</p>
                        </div>
                      </button>
                      <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                        {item.duration > 0 ? formatDuration(item.duration) : 'Stream'}
                      </span>
                      {!active && (
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(item.id)}
                          aria-label={`Remove ${item.title} from queue`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-500 hover:bg-white/10 hover:text-white"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {panelTab === 'info' && (
            <div className="space-y-4 text-sm text-neutral-300">
              <div>
                <p className="text-xs text-neutral-500">Title</p>
                <p className="mt-0.5 font-medium text-white">{track.title}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">Artist / Channel</p>
                <p className="mt-0.5 text-white">{track.artist}</p>
              </div>
              <div>
                <p className="text-xs text-neutral-500">Source</p>
                <p className="mt-0.5 text-neutral-200">
                  {track.source === 'youtube'
                    ? 'YouTube Music Audio Stream'
                    : track.source === 'local'
                      ? 'Downloaded audio file (offline)'
                      : 'Built-in offline audio track'}
                </p>
              </div>
              {track.synthConfig && (
                <div>
                  <p className="text-xs text-neutral-500">Session details</p>
                  <p className="mt-0.5 font-mono text-xs tabular-nums text-neutral-200">
                    {track.synthConfig.moodLabel} · {track.synthConfig.bpm} BPM
                  </p>
                </div>
              )}
              {track.source === 'youtube' && track.videoId && (
                <a
                  href={`https://music.youtube.com/watch?v=${encodeURIComponent(track.videoId)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-white hover:bg-white/10"
                >
                  <ExternalLink size={14} />
                  <span>Open on YouTube Music</span>
                </a>
              )}
            </div>
          )}

          {panelTab === 'related' && (
            <div className="space-y-1">
              {relatedTracks.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPlayQueueTrack(item)}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-white/[0.06]"
                >
                  <Artwork
                    src={item.artwork}
                    alt={item.title}
                    className="h-11 w-11 rounded-md"
                    iconSize={16}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-white">{item.title}</p>
                    <p className="truncate text-xs text-neutral-400">
                      {item.artist} · {item.genre || (item.source === 'youtube' ? 'YouTube' : 'Audio')}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
