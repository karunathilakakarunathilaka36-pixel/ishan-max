import {Check, Download, Pause, Play, ThumbsUp} from 'lucide-react';
import type {Track} from '../types/music';
import {Artwork} from './Artwork';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isLiked: boolean;
  isSavedToLibrary: boolean;
  onTogglePlay: () => void;
  onSeek: (seconds: number) => void;
  onToggleLike: () => void;
  onDownloadTrack: (track: Track) => void;
  onToggleExpand: () => void;
}

export function PlayerBar({
  track,
  isPlaying,
  currentTime,
  duration,
  isLiked,
  isSavedToLibrary,
  onTogglePlay,
  onSeek,
  onToggleLike,
  onDownloadTrack,
  onToggleExpand,
}: PlayerBarProps) {
  if (!track) return null;

  const safeDuration = duration || track.duration || 0;
  const progressPct =
    safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0;
  const saved = isSavedToLibrary || track.source !== 'youtube';

  return (
    <div className="fixed bottom-14 left-1/2 z-40 w-full max-w-[520px] -translate-x-1/2 bg-[#1c1c1e]/95 backdrop-blur-md border-t border-white/[0.08]">
      {/* Crimson top-edge progress scrubber */}
      <div className="relative h-[3px] w-full bg-white/15">
        <div
          className="pointer-events-none h-full bg-[#ff0033] transition-[width] duration-150"
          style={{width: `${progressPct}%`}}
        />
        <input
          type="range"
          min={0}
          max={safeDuration || 100}
          step={1}
          value={Math.min(currentTime, safeDuration || 100)}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={safeDuration <= 0}
          aria-label="Seek track position"
          className="ytm-slider absolute -top-2 left-0 h-5 w-full opacity-0 active:opacity-100 focus-visible:opacity-100 disabled:cursor-default"
        />
      </div>

      {/* Android compact mini-player */}
      <div className="flex h-[58px] items-center gap-1.5 px-3">
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
          aria-label="Open now playing"
        >
          <Artwork
            src={track.artwork}
            alt={track.title}
            className="h-10 w-10 rounded-md"
            iconSize={16}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white leading-tight">{track.title}</p>
            <p className="mt-0.5 truncate text-xs text-neutral-400 leading-tight">{track.artist}</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onDownloadTrack(track)}
          aria-label={saved ? 'Saved in library' : 'Save song'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
            saved ? 'text-emerald-400' : 'text-neutral-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          {saved ? <Check size={17} /> : <Download size={17} />}
        </button>

        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? 'Remove like' : 'Like track'}
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
            isLiked ? 'text-[#ff335c]' : 'text-neutral-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          <ThumbsUp size={17} fill={isLiked ? 'currentColor' : 'none'} />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-black shadow transition active:scale-95"
        >
          {isPlaying ? (
            <Pause size={19} fill="currentColor" />
          ) : (
            <Play size={19} fill="currentColor" className="ml-0.5" />
          )}
        </button>
      </div>
    </div>
  );
}
