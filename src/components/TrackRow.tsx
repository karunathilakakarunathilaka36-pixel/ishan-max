import {Check, ListPlus, Pause, Pencil, Play, ThumbsUp, Trash2, X} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import type {Track} from '../types/music';
import {formatDuration} from '../utils/format';
import {Artwork} from './Artwork';

interface TrackRowProps {
  track: Track;
  index?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  isLiked: boolean;
  compact?: boolean;
  onPlay: () => void;
  onToggleLike: () => void;
  onAddToPlaylist?: () => void;
  onRename?: (newTitle: string) => void;
  onRemove?: () => void;
}

function getSourceLabel(track: Track): string {
  if (track.source === 'youtube') return 'YouTube';
  if (track.source === 'local') return 'Device file';
  return track.genre || 'Offline session';
}

export function TrackRow({
  track,
  isCurrent,
  isPlaying,
  isLiked,
  compact = false,
  onPlay,
  onToggleLike,
  onAddToPlaylist,
  onRename,
  onRemove,
}: TrackRowProps) {
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(track.title);

  const handleRenameSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = draftTitle.trim();
    if (clean && onRename) {
      onRename(clean);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        onSubmit={handleRenameSubmit}
        className={`flex items-center gap-2 rounded-md bg-white/[0.08] px-2 ${
          compact ? 'min-h-[58px] py-1.5' : 'min-h-[64px] py-2 border-b border-white/[0.08]'
        }`}
      >
        <Artwork
          src={track.artwork}
          alt={track.title}
          className={compact ? 'h-11 w-11 rounded-sm shrink-0' : 'h-12 w-12 rounded-sm shrink-0'}
          iconSize={18}
        />
        <input
          type="text"
          value={draftTitle}
          onChange={(e) => setDraftTitle(e.target.value)}
          autoFocus
          maxLength={120}
          placeholder="Song title"
          aria-label="Edit song title"
          className="h-9 min-w-0 flex-1 rounded-md border border-white/25 bg-[#121212] px-3 text-sm text-white focus:border-white focus:outline-none"
        />
        <button
          type="submit"
          aria-label="Save title"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black hover:bg-neutral-200"
        >
          <Check size={16} />
        </button>
        <button
          type="button"
          aria-label="Cancel rename"
          onClick={() => {
            setDraftTitle(track.title);
            setEditing(false);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-300 hover:bg-white/10 hover:text-white"
        >
          <X size={16} />
        </button>
      </form>
    );
  }

  return (
    <div
      className={`group flex items-center gap-3 rounded-md px-2 transition-colors ${
        compact ? 'min-h-[58px] py-1.5' : 'min-h-[64px] py-2 border-b border-white/[0.08]'
      } ${isCurrent ? 'bg-white/[0.08]' : 'hover:bg-white/[0.06]'}`}
    >
      <button
        type="button"
        onClick={onPlay}
        className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-[#ff0033] rounded-sm"
      >
        <div className="relative shrink-0">
          <Artwork
            src={track.artwork}
            alt={track.title}
            className={compact ? 'h-11 w-11 rounded-sm' : 'h-12 w-12 rounded-sm'}
            iconSize={18}
          />
          <span
            className={`absolute inset-0 flex items-center justify-center rounded-sm bg-black/60 text-white transition ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" className="ml-0.5" />
            )}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className={`truncate text-sm font-medium ${isCurrent ? 'text-[#ff335c]' : 'text-white'}`}>
            {track.title}
          </p>
          <p className="mt-0.5 truncate text-xs text-neutral-400">
            <span>{track.artist}</span>
            <span className="mx-1.5 text-neutral-600" aria-hidden="true">·</span>
            <span>{getSourceLabel(track)}</span>
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-0.5">
        {!compact && (
          <span className="hidden pr-2 font-mono text-xs tabular-nums text-neutral-500 md:inline">
            {track.duration > 0 ? formatDuration(track.duration) : 'Stream'}
          </span>
        )}

        <button
          type="button"
          onClick={onToggleLike}
          aria-label={isLiked ? `Remove like from ${track.title}` : `Like ${track.title}`}
          className={`flex min-h-[40px] min-w-[36px] items-center justify-center rounded-full transition hover:bg-white/10 ${
            isLiked ? 'text-white opacity-100' : 'text-neutral-500 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:text-white'
          }`}
        >
          <ThumbsUp size={16} fill={isLiked ? 'currentColor' : 'none'} />
        </button>

        {onAddToPlaylist && (
          <button
            type="button"
            onClick={onAddToPlaylist}
            aria-label={`Add ${track.title} to playlist`}
            className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-full text-neutral-400 transition sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/10 hover:text-white"
          >
            <ListPlus size={18} />
          </button>
        )}

        {onRename && (
          <button
            type="button"
            onClick={() => {
              setDraftTitle(track.title);
              setEditing(true);
            }}
            aria-label={`Rename ${track.title}`}
            className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-full text-neutral-400 transition sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-white/10 hover:text-white"
          >
            <Pencil size={15} />
          </button>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`Remove ${track.title}`}
            className="flex min-h-[40px] min-w-[36px] items-center justify-center rounded-full text-neutral-400 transition hover:bg-red-500/15 hover:text-red-400"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
