import {AlertCircle, ExternalLink, Link2, Loader2, Play, Search, X} from 'lucide-react';
import {useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {SEARCH_SUGGESTIONS} from '../data/sessions';
import type {Track} from '../types/music';
import {extractYouTubeVideoId, fetchYouTubeMetadata} from '../utils/youtube';
import {TrackRow} from './TrackRow';

interface SearchViewProps {
  initialQuery?: string;
  searchTrigger?: number;
  offlineSessions: Track[];
  savedYoutubeTracks: Track[];
  likedTracks?: Track[];
  recentlyPlayed?: Track[];
  localTracks: Track[];
  currentTrack: Track | null;
  isPlaying: boolean;
  isLiked: (id: string) => boolean;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onToggleLike: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onSaveYoutubeTrack: (track: Track) => void;
  onRenameTrack?: (track: Track, newTitle: string) => void;
}

export function SearchView({
  initialQuery = '',
  searchTrigger = 0,
  offlineSessions,
  savedYoutubeTracks,
  likedTracks = [],
  recentlyPlayed = [],
  localTracks,
  currentTrack,
  isPlaying,
  isLiked,
  onPlayTrack,
  onToggleLike,
  onAddToPlaylist,
  onSaveYoutubeTrack,
  onRenameTrack,
}: SearchViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [loadingLink, setLoadingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const [youtubeConfigured, setYoutubeConfigured] = useState<boolean | null>(null);
  const [youtubeResults, setYoutubeResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const searchSeqRef = useRef(0);
  const searchAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: {youtubeConfigured?: boolean} | null) => {
        if (active && data) setYoutubeConfigured(Boolean(data.youtubeConfigured));
      })
      .catch(() => {
        if (active) setYoutubeConfigured(true);
      });
    return () => {
      active = false;
      searchAbortRef.current?.abort();
    };
  }, []);

  const filteredLocal = useMemo(() => {
    const q = query.trim().normalize('NFC').toLowerCase();
    const seen = new Set<string>();
    const combined: Track[] = [];
    for (const track of [
      ...savedYoutubeTracks,
      ...likedTracks,
      ...recentlyPlayed,
      ...localTracks,
      ...offlineSessions,
    ]) {
      if (!seen.has(track.id)) {
        seen.add(track.id);
        combined.push(track);
      }
    }
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return combined.filter((t) => {
      const haystack = `${t.title} ${t.artist} ${t.album || ''} ${t.genre || ''}`
        .normalize('NFC')
        .toLowerCase();
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [likedTracks, localTracks, offlineSessions, query, recentlyPlayed, savedYoutubeTracks]);

  const runYoutubeSearch = async (term: string, opts?: {autoPlayLink?: boolean; updateInput?: boolean}) => {
    const clean = term.trim();
    if (!clean) return;
    const autoPlayLink = opts?.autoPlayLink ?? true;
    if (opts?.updateInput !== false) {
      setQuery(clean);
    }
    setHasSearched(true);
    setSearchError(null);

    const pastedId = extractYouTubeVideoId(clean);
    if (pastedId && autoPlayLink) {
      searchAbortRef.current?.abort();
      setSearching(true);
      try {
        const meta = await fetchYouTubeMetadata(pastedId);
        const track: Track = {
          id: `yt-${meta.videoId}`,
          videoId: meta.videoId,
          title: meta.title,
          artist: meta.artist,
          source: 'youtube',
          duration: 0,
          artwork: meta.artwork,
          addedAt: Date.now(),
        };
        onSaveYoutubeTrack(track);
        onPlayTrack(track);
      } finally {
        setSearching(false);
      }
      return;
    }

    if (pastedId) return;

    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    const seq = ++searchSeqRef.current;

    setSearching(true);
    try {
      const resp = await fetch(
        `/api/youtube/search?q=${encodeURIComponent(clean)}&maxResults=16`,
        {signal: controller.signal},
      );
      const data = (await resp.json()) as {tracks?: Track[]; error?: string; code?: string};
      if (seq !== searchSeqRef.current) return;
      if (!resp.ok) {
        if (data.code === 'MISSING_API_KEY') {
          setYoutubeConfigured(false);
          setYoutubeResults([]);
        } else {
          setSearchError(data.error || 'Could not search YouTube right now.');
        }
        return;
      }
      setYoutubeConfigured(true);
      setYoutubeResults(Array.isArray(data.tracks) ? data.tracks : []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (seq === searchSeqRef.current) {
        setSearchError('Unable to reach search service. Check your connection.');
      }
    } finally {
      if (seq === searchSeqRef.current) {
        setSearching(false);
      }
    }
  };

  // Trigger search when navigated from top bar or Explore genres
  useEffect(() => {
    if (initialQuery && searchTrigger > 0) {
      void runYoutubeSearch(initialQuery, {autoPlayLink: true, updateInput: true});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchTrigger, initialQuery]);

  // Live debounced search as the user types (Sinhala, Singlish, English, etc.)
  useEffect(() => {
    const clean = query.trim();
    if (!clean) {
      searchAbortRef.current?.abort();
      setYoutubeResults([]);
      setHasSearched(false);
      setSearchError(null);
      setSearching(false);
      return;
    }
    if (clean.length < 2 || extractYouTubeVideoId(clean)) return;

    const timer = window.setTimeout(() => {
      void runYoutubeSearch(clean, {autoPlayLink: false, updateInput: false});
    }, 450);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handlePlayLink = async (e: FormEvent) => {
    e.preventDefault();
    setLinkError(null);
    const videoId = extractYouTubeVideoId(linkInput);
    if (!videoId) {
      setLinkError('Enter a valid YouTube or YouTube Music URL.');
      return;
    }

    setLoadingLink(true);
    try {
      const meta = await fetchYouTubeMetadata(videoId);
      const track: Track = {
        id: `yt-${meta.videoId}`,
        videoId: meta.videoId,
        title: meta.title,
        artist: meta.artist,
        source: 'youtube',
        duration: 0,
        artwork: meta.artwork,
        addedAt: Date.now(),
      };
      onSaveYoutubeTrack(track);
      onPlayTrack(track);
      setLinkInput('');
    } finally {
      setLoadingLink(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runYoutubeSearch(query);
  };

  return (
    <div className="space-y-8 pb-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          Search
        </h1>
        <p className="mt-1 text-sm text-neutral-400">
          Search songs, albums, or artists — or paste any YouTube / YouTube Music link to play with full controls.
        </p>
      </div>

      {/* Main search form */}
      <form onSubmit={handleSearchSubmit} className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <button
            type="submit"
            aria-label="Run search"
            onClick={(e) => {
              if (!query.trim()) {
                e.preventDefault();
                inputRef.current?.focus();
              }
            }}
            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white"
          >
            <Search size={18} />
          </button>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search songs, artists, or paste a YouTube URL..."
            aria-label="Search music"
            className="h-12 w-full rounded-full border border-white/15 bg-[#121212] pl-12 pr-10 text-sm text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setYoutubeResults([]);
                setHasSearched(false);
                setSearchError(null);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 hover:text-white"
            >
              <X size={16} />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={searching || !query.trim()}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-40 whitespace-nowrap"
        >
          {searching ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}
          <span>Search</span>
        </button>
      </form>

      {/* Suggestion buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {SEARCH_SUGGESTIONS.map((term) => (
          <button
            key={term}
            type="button"
            onClick={() => void runYoutubeSearch(term)}
            className="min-h-[34px] rounded-lg border border-white/10 bg-[#1a1a1a] px-3.5 py-1.5 text-xs font-medium text-neutral-200 transition hover:bg-[#2a2a2a] whitespace-nowrap"
          >
            {term}
          </button>
        ))}
      </div>

      {searchError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          <AlertCircle size={18} className="shrink-0 mt-0.5" />
          <span>{searchError}</span>
        </div>
      )}

      {searching && (
        <div className="flex items-center gap-2.5 py-4 text-sm text-neutral-300">
          <Loader2 size={18} className="animate-spin text-[#ff335c]" />
          <span>Searching YouTube for &ldquo;{query.trim()}&rdquo;…</span>
        </div>
      )}

      {/* YouTube live search results right below search bar */}
      {youtubeResults.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold text-white">
            Songs ·{' '}
            <span className="font-mono text-sm font-normal text-neutral-400 tabular-nums">
              {youtubeResults.length}
            </span>
          </h2>
          <div>
            {youtubeResults.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={isLiked(track.id)}
                onPlay={() => {
                  onSaveYoutubeTrack(track);
                  onPlayTrack(track, youtubeResults);
                }}
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Offline & Library matches */}
      {filteredLocal.length > 0 && (
        <section>
          <h2 className="mb-2 font-display text-lg font-semibold text-white">
            Matching songs in your library
          </h2>
          <div>
            {filteredLocal.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                isCurrent={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked={isLiked(track.id)}
                onPlay={() => onPlayTrack(track, filteredLocal)}
                onToggleLike={() => onToggleLike(track)}
                onAddToPlaylist={() => onAddToPlaylist(track)}
                onRename={
                  onRenameTrack && track.source !== 'synth'
                    ? (newTitle) => onRenameTrack(track, newTitle)
                    : undefined
                }
              />
            ))}
          </div>
        </section>
      )}

      {hasSearched && !searching && youtubeResults.length === 0 && filteredLocal.length === 0 && !searchError && (
        <div className="rounded-xl border border-white/10 bg-[#141414] px-6 py-8 text-center text-sm text-neutral-400">
          No songs found for <span className="text-white font-medium">&ldquo;{query}&rdquo;</span>.
          <p className="mt-1.5 text-xs text-neutral-400">
            සිංහල හෝ English නම නැවත පරීක්ෂා කරන්න, නැත්නම් පහළින් YouTube link එක paste කරන්න.
          </p>
        </div>
      )}

      {youtubeConfigured === false && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] p-5 text-sm text-neutral-200 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold text-white">Live YouTube search unavailable right now</p>
            <p className="mt-1 text-xs leading-relaxed text-neutral-300">
              Link එකක් paste කළොත් API key නැතිවම play වෙනවා.
            </p>
          </div>
          <a
            href={
              query.trim()
                ? `https://music.youtube.com/search?q=${encodeURIComponent(query.trim())}`
                : 'https://music.youtube.com'
            }
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-black hover:bg-neutral-200 whitespace-nowrap"
          >
            <ExternalLink size={14} />
            <span>{query.trim() ? 'Find on YouTube Music' : 'Open YouTube Music'}</span>
          </a>
        </div>
      )}

      {/* Direct YouTube Link streamer */}
      <section className="rounded-xl bg-[#141414] p-5 ring-1 ring-white/10 sm:p-6">
        <div className="flex items-center gap-2 text-white">
          <Link2 size={18} className="text-[#ff335c]" />
          <h2 className="font-display text-base font-semibold">Play any YouTube Music link</h2>
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          Paste a YouTube / YouTube Music URL — real song title, channel, and cover art load automatically.
        </p>

        <form onSubmit={(e) => void handlePlayLink(e)} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={linkInput}
            onChange={(e) => {
              setLinkInput(e.target.value);
              setLinkError(null);
            }}
            placeholder="https://music.youtube.com/watch?v=... or youtu.be/..."
            aria-label="YouTube URL"
            className="h-11 flex-1 rounded-full border border-white/15 bg-[#030303] px-4 text-sm text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingLink || !linkInput.trim()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#ff0033] px-6 text-sm font-semibold text-white transition hover:bg-[#ff1a47] disabled:opacity-40 whitespace-nowrap"
          >
            {loadingLink ? <Loader2 size={15} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
            <span>Play link</span>
          </button>
        </form>

        {linkError && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-red-400">
            <AlertCircle size={14} />
            <span>{linkError}</span>
          </p>
        )}
      </section>
    </div>
  );
}
