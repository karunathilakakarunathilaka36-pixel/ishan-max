import {Check, ListMusic, Plus, X} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import type {Playlist, Track} from '../types/music';
import {Artwork} from './Artwork';

interface PlaylistPickerModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddTrack: (playlistId: string, track: Track) => void;
  onCreatePlaylist: (name: string, description?: string) => Playlist | null;
}

export function PlaylistPickerModal({
  track,
  playlists,
  onClose,
  onAddTrack,
  onCreatePlaylist,
}: PlaylistPickerModalProps) {
  const [newName, setNewName] = useState('');

  if (!track) return null;

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    const created = onCreatePlaylist(newName);
    if (created) {
      onAddTrack(created.id, track);
      setNewName('');
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Save to playlist"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl border border-white/10 bg-[#181818] p-6 pb-8 shadow-2xl sm:rounded-2xl sm:pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Artwork src={track.artwork} alt={track.title} className="h-11 w-11 rounded-sm" iconSize={16} />
            <div className="min-w-0">
              <h2 className="truncate font-display text-base font-semibold text-white">
                Save to playlist
              </h2>
              <p className="truncate text-xs text-neutral-400">{track.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-white"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleCreate} className="mt-5 flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name"
            maxLength={60}
            className="min-w-0 flex-1 rounded-full border border-white/15 bg-[#030303] px-4 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-40 whitespace-nowrap"
          >
            <Plus size={16} />
            <span>Create</span>
          </button>
        </form>

        <div className="mt-4 max-h-60 overflow-y-auto divide-y divide-white/[0.08]">
          {playlists.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-400">Create your first playlist above.</p>
          ) : (
            playlists.map((pl) => {
              const alreadyAdded = pl.tracks.some((t) => t.id === track.id);
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    onAddTrack(pl.id, track);
                    onClose();
                  }}
                  className="flex w-full min-h-[52px] items-center justify-between gap-3 px-2 py-2.5 text-left transition hover:bg-white/[0.06] rounded-md"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <ListMusic size={17} className="shrink-0 text-neutral-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{pl.name}</p>
                      <p className="text-xs text-neutral-500 tabular-nums">
                        {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                      </p>
                    </div>
                  </div>
                  {alreadyAdded && <Check size={16} className="shrink-0 text-[#ff335c]" />}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
