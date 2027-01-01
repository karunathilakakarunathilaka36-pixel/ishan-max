import {ArrowLeft, FolderDown, FolderPlus, Play, Plus, Shuffle, ThumbsUp, Trash2, Upload} from 'lucide-react';
import {useRef, useState, type ChangeEvent, type FormEvent} from 'react';
import type {Playlist, Track} from '../types/music';
import {formatFileSize} from '../utils/downloadsDb';
import {TrackRow} from './TrackRow';

type LibrarySection = 'liked' | 'playlists' | 'downloads' | 'youtube' | 'recent';

interface LibraryViewProps {
  likedTracks: Track[];
  playlists: Playlist[];
  savedYoutubeTracks: Track[];
  recentlyPlayed: Track[];
  localTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  isLiked: (id: string) => boolean;
  initialSection?: LibrarySection;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onCreatePlaylist: (name: string, description?: string) => Playlist | null;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onRemoveSavedYoutube: (trackId: string) => void;
  onAddDownloadedFiles: (files: File[]) => void;
  savingDownloads?: boolean;
  onRemoveLocalTrack: (trackId: string) => void;
  onRenameTrack: (track: Track, newTitle: string) => void;
}

export function LibraryView({
  likedTracks,
  playlists,
  savedYoutubeTracks,
  recentlyPlayed,
  localTracks,
  currentTrack,
  isPlaying,
  isLiked,
  initialSection = 'liked',
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveFromPlaylist,
  onRemoveSavedYoutube,
  onAddDownloadedFiles,
  savingDownloads = false,
  onRemoveLocalTrack,
  onRenameTrack,
}: LibraryViewProps) {
  const [section, setSection] = useState<LibrarySection>(initialSection);
  const [openPlaylistId, setOpenPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePlaylist = playlists.find((p) => p.id === openPlaylistId) ?? null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    onAddDownloadedFiles(files);
    setSection('downloads');
    e.target.value = '';
  };

  const handleCreatePlaylist = (e: FormEvent) => {
    e.preventDefault();
    const created = onCreatePlaylist(newPlaylistName);
    if (created) {
      setNewPlaylistName('');
      setShowNewForm(false);
      setOpenPlaylistId(created.id);
      setSection('playlists');
    }
  };

  const sections: {id: LibrarySection; label: string; count: number}[] = [
    {id: 'liked', label: 'Liked', count: likedTracks.length},
    {id: 'playlists', label: 'Playlists', count: playlists.length},
    {id: 'downloads', label: 'Downloads', count: localTracks.length},
    {id: 'youtube', label: 'YouTube', count: savedYoutubeTracks.length},
    {id: 'recent', label: 'History', count: recentlyPlayed.length},
  ];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Library
          </h1>
          <p className="mt-0.5 text-sm text-neutral-400">
            Liked songs, playlists, saved YouTube streams, and device audio.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 text-sm font-medium text-white transition hover:bg-white/15 whitespace-nowrap"
          >
            <Upload size={15} />
            <span>Add audio files</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSection('playlists');
              setOpenPlaylistId(null);
              setShowNewForm(true);
            }}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-black transition hover:bg-neutral-200 whitespace-nowrap"
          >
            <Plus size={16} strokeWidth={2.4} />
            <span>New playlist</span>
          </button>
        </div>
      </div>

      {/* YT Music horizontal filter buttons */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {sections.map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSection(tab.id);
                setOpenPlaylistId(null);
              }}
              className={`min-h-[34px] shrink-0 rounded-lg px-3.5 py-1.5 text-sm font-medium transition whitespace-nowrap ${
                active
                  ? 'bg-white text-black'
                  : 'bg-[#1a1a1a] text-neutral-200 hover:bg-[#2a2a2a]'
              }`}
            >
              {tab.label}
              <span className={`ml-1.5 font-mono text-xs tabular-nums ${active ? 'text-neutral-700' : 'text-neutral-500'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {section === 'liked' && (
        likedTracks.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#141414] px-6 py-12 text-center">
            <ThumbsUp size={26} className="mx-auto text-neutral-600" />
            <p className="mt-3 text-sm font-medium text-white">No liked music yet</p>
            <p className="mt-1 text-xs text-neutral-400">
              Tap the thumbs-up button on any song to build your Liked Music collection.
            </p>
          </div>
        ) : (
          <div>
            {likedTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={true}
                onPlay={() => onPlayTrack(track, likedTracks)}
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
              />
            ))}
          </div>
        )
      )}

      {section === 'playlists' && (
        activePlaylist ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setOpenPlaylistId(null)}
                  aria-label="Back to playlists"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                >
                  <ArrowLeft size={18} />
                </button>
                <div>
                  <h2 className="font-display text-xl font-bold text-white">{activePlaylist.name}</h2>
                  <p className="text-xs text-neutral-400 tabular-nums">
                    {activePlaylist.tracks.length} {activePlaylist.tracks.length === 1 ? 'track' : 'tracks'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activePlaylist.tracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onPlayTrack(activePlaylist.tracks[0], activePlaylist.tracks)}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black hover:bg-neutral-200"
                  >
                    <Play size={15} fill="currentColor" />
                    <span>Play</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onDeletePlaylist(activePlaylist.id);
                    setOpenPlaylistId(null);
                  }}
                  aria-label="Delete playlist"
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 text-neutral-400 hover:border-red-500/40 hover:text-red-400"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {activePlaylist.tracks.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#141414] px-6 py-12 text-center text-sm text-neutral-400">
                No songs yet. Save tracks to this playlist from Home, Explore, or Search.
              </div>
            ) : (
              <div>
                {activePlaylist.tracks.map((track) => (
                  <TrackRow
                    key={track.id}
                    track={track}
                    isCurrent={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={isLiked(track.id)}
                    onPlay={() => onPlayTrack(track, activePlaylist.tracks)}
                    onToggleLike={() => onToggleLike(track)}
                    onRemove={() => onRemoveFromPlaylist(activePlaylist.id, track.id)}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {showNewForm && (
              <form
                onSubmit={handleCreatePlaylist}
                className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#141414] p-4 sm:flex-row"
              >
                <input
                  type="text"
                  value={newPlaylistName}
                  onChange={(e) => setNewPlaylistName(e.target.value)}
                  placeholder="Playlist title"
                  autoFocus
                  maxLength={60}
                  className="h-11 flex-1 rounded-full border border-white/15 bg-[#030303] px-4 text-sm text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!newPlaylistName.trim()}
                    className="min-h-[42px] rounded-full bg-white px-5 text-sm font-semibold text-black hover:bg-neutral-200 disabled:opacity-40"
                  >
                    Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowNewForm(false)}
                    className="min-h-[42px] rounded-full bg-white/10 px-4 text-sm text-white hover:bg-white/20"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => setOpenPlaylistId(pl.id)}
                  className="flex flex-col items-start rounded-xl border border-white/10 bg-[#141414] p-5 text-left transition hover:bg-[#1f1f1f]"
                >
                  <FolderPlus size={22} className="text-[#ff335c]" />
                  <p className="mt-4 w-full truncate font-display text-lg font-semibold text-white">
                    {pl.name}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-400 tabular-nums">
                    {pl.tracks.length} {pl.tracks.length === 1 ? 'track' : 'tracks'}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )
      )}

      {section === 'youtube' && (
        savedYoutubeTracks.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#141414] px-6 py-12 text-center text-sm text-neutral-400">
            YouTube tracks you search or paste will be saved here.
          </div>
        ) : (
          <div>
            {savedYoutubeTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={isLiked(track.id)}
                onPlay={() => onPlayTrack(track, savedYoutubeTracks)}
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
                onRename={(newTitle) => onRenameTrack(track, newTitle)}
                onRemove={() => onRemoveSavedYoutube(track.id)}
              />
            ))}
          </div>
        )
      )}

      {section === 'downloads' && (
        localTracks.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#141414] px-6 py-12 text-center">
            <FolderDown size={30} className="mx-auto text-[#ff335c]" />
            <p className="mt-3 text-sm font-semibold text-white">No downloaded songs yet</p>
            <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">
              Add MP3, M4A, WAV, or OGG files from your phone — they stay saved offline right inside your Library.
            </p>
            <button
              type="button"
              disabled={savingDownloads}
              onClick={() => fileInputRef.current?.click()}
              className="mt-5 inline-flex min-h-[40px] items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-black hover:bg-neutral-200 disabled:opacity-50"
            >
              <Upload size={15} />
              <span>{savingDownloads ? 'Saving…' : 'Add downloaded songs'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onPlayTrack(localTracks[0], localTracks)}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200"
              >
                <Play size={14} fill="currentColor" />
                <span>Play all</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const pick = localTracks[Math.floor(Math.random() * localTracks.length)];
                  onPlayTrack(pick, localTracks);
                }}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-white/10 px-4 text-xs font-medium text-white hover:bg-white/20"
              >
                <Shuffle size={14} />
                <span>Shuffle</span>
              </button>
              <button
                type="button"
                disabled={savingDownloads}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-full bg-[#ff0033] px-4 text-xs font-semibold text-white hover:bg-[#ff1a47] disabled:opacity-50"
              >
                <Upload size={14} />
                <span>{savingDownloads ? 'Saving…' : 'Add more'}</span>
              </button>
            </div>
            <div>
              {localTracks.map((track) => (
                <TrackRow
                  key={track.id}
                  track={{
                    ...track,
                    artist: track.fileSize
                      ? `Downloaded · ${formatFileSize(track.fileSize)}`
                      : 'Downloaded',
                  }}
                  isCurrent={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={isLiked(track.id)}
                  onPlay={() => onPlayTrack(track, localTracks)}
                  onToggleLike={() => onToggleLike(track)}
                  onAddToPlaylist={() => onAddToPlaylist(track)}
                  onRename={(newTitle) => onRenameTrack(track, newTitle)}
                  onRemove={() => onRemoveLocalTrack(track.id)}
                />
              ))}
            </div>
          </div>
        )
      )}

      {section === 'recent' && (
        recentlyPlayed.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#141414] px-6 py-12 text-center text-sm text-neutral-400">
            Recently played songs appear here.
          </div>
        ) : (
          <div>
            {recentlyPlayed.map((track, idx) => (
              <TrackRow
                key={`${track.id}-${idx}`}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={isLiked(track.id)}
                onPlay={() => onPlayTrack(track, recentlyPlayed)}
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
                onRename={track.source !== 'synth' ? (newTitle) => onRenameTrack(track, newTitle) : undefined}
              />
            ))}
          </div>
        )
      )}
    </div>
  );
}
