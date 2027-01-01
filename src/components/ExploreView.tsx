import {AlertCircle, Compass, ExternalLink, Link2, Loader2, Play, Radio, TrendingUp, Upload} from 'lucide-react';
import {useState, type FormEvent} from 'react';
import type {Track} from '../types/music';
import {extractYouTubeVideoId, fetchYouTubeMetadata} from '../utils/youtube';

interface ExploreViewProps {
  offlineSessions: Track[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onSaveYoutubeTrack: (track: Track) => void;
  onOpenSearch: (query?: string) => void;
  onOpenDeviceImport: () => void;
}

const MOODS_AND_GENRES = [
  {label: 'Bells & Chimes', accent: 'bg-[#f59e0b]', query: 'Bells'},
  {label: 'Pop Hits', accent: 'bg-[#ff0033]', query: 'Pop'},
  {label: 'Sinhala Acoustic', accent: 'bg-[#d9480f]', query: 'Sinhala acoustic songs'},
  {label: 'Sri Lankan Classics', accent: 'bg-[#b02525]', query: 'Sri Lankan classic songs'},
  {label: 'Chill & Relax', accent: 'bg-[#2b6cb0]', query: 'Relax'},
  {label: 'Rain & Focus', accent: 'bg-[#0d9488]', query: 'Rain'},
  {label: 'Piano & Keys', accent: 'bg-[#4f46e5]', query: 'Focus'},
  {label: 'Late Night Drive', accent: 'bg-[#7c3aed]', query: 'Night'},
  {label: 'Tamil Melodies', accent: 'bg-[#047857]', query: 'Tamil melody songs'},
  {label: 'Hindi Unplugged', accent: 'bg-[#a16207]', query: 'Hindi unplugged songs'},
  {label: 'Deep Sleep', accent: 'bg-[#334155]', query: 'Ambient sleep music'},
  {label: 'Morning Coffee', accent: 'bg-[#9a3412]', query: 'Morning acoustic playlist'},
];

export function ExploreView({
  offlineSessions,
  onPlayTrack,
  onSaveYoutubeTrack,
  onOpenSearch,
  onOpenDeviceImport,
}: ExploreViewProps) {
  const [linkInput, setLinkInput] = useState('');
  const [loadingLink, setLoadingLink] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  const handleLoadLink = async (e: FormEvent) => {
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

  return (
    <div className="space-y-10 pb-8">
      {/* Quick Explore Action Tiles */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onPlayTrack(offlineSessions[0], offlineSessions)}
          className="flex items-center gap-3 rounded-lg bg-[#212121] px-5 py-4 text-left text-white transition hover:bg-[#2a2a2a]"
        >
          <Radio size={20} className="text-[#ff335c] shrink-0" />
          <span className="font-display text-base font-semibold">Start Ambient Radio</span>
        </button>

        <button
          type="button"
          onClick={() => onOpenSearch('Sinhala trending music')}
          className="flex items-center gap-3 rounded-lg bg-[#212121] px-5 py-4 text-left text-white transition hover:bg-[#2a2a2a]"
        >
          <TrendingUp size={20} className="text-neutral-200 shrink-0" />
          <span className="font-display text-base font-semibold">Search Charts</span>
        </button>

        <button
          type="button"
          onClick={onOpenDeviceImport}
          className="flex items-center gap-3 rounded-lg bg-[#212121] px-5 py-4 text-left text-white transition hover:bg-[#2a2a2a]"
        >
          <Upload size={20} className="text-neutral-200 shrink-0" />
          <span className="font-display text-base font-semibold">Play Device Audio</span>
        </button>
      </div>

      {/* Direct YouTube / YouTube Music Link Streamer with real oEmbed title lookup */}
      <section className="rounded-xl bg-[#141414] p-5 ring-1 ring-white/10 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Link2 size={18} className="text-[#ff335c]" />
            <h2 className="font-display text-lg font-semibold text-white">
              Stream any YouTube Music link
            </h2>
          </div>
          <a
            href="https://music.youtube.com"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-400 hover:text-white"
          >
            <span>Browse YouTube Music</span>
            <ExternalLink size={13} />
          </a>
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          Paste any YouTube or YouTube Music URL — title, artist, and album artwork are fetched automatically.
        </p>

        <form onSubmit={(e) => void handleLoadLink(e)} className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={linkInput}
            onChange={(e) => {
              setLinkInput(e.target.value);
              setLinkError(null);
            }}
            placeholder="https://music.youtube.com/watch?v=... or youtu.be/..."
            aria-label="YouTube or YouTube Music link"
            className="h-11 flex-1 rounded-full border border-white/15 bg-[#030303] px-4 text-sm text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={loadingLink || !linkInput.trim()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#ff0033] px-6 text-sm font-semibold text-white transition hover:bg-[#ff1a47] disabled:opacity-40 whitespace-nowrap"
          >
            {loadingLink ? <Loader2 size={16} className="animate-spin" /> : <Play size={15} fill="currentColor" />}
            <span>Play now</span>
          </button>
        </form>

        {linkError && (
          <p className="mt-2.5 flex items-center gap-1.5 text-xs text-red-400">
            <AlertCircle size={14} />
            <span>{linkError}</span>
          </p>
        )}
      </section>

      {/* Moods & Genres Grid (YT Music signature stripe cards) */}
      <section>
        <div className="mb-4 flex items-center gap-2.5">
          <Compass size={20} className="text-neutral-300" />
          <h2 className="font-display text-2xl font-bold tracking-tight text-white">
            Moods &amp; genres
          </h2>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {MOODS_AND_GENRES.map((genre) => (
            <button
              key={genre.label}
              type="button"
              onClick={() => onOpenSearch(genre.query)}
              className="group flex min-h-[54px] items-center justify-between gap-3 rounded-lg border border-white/[0.08] bg-[#181818] px-4 text-left text-sm font-medium text-white transition hover:border-white/25 hover:bg-[#242424]"
            >
              <span className="truncate">{genre.label}</span>
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${genre.accent}`} aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
