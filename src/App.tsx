import {
  AlertCircle,
  Compass,
  Home,
  Library,
  Pause,
  Play,
  Search,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import {AccountView} from './components/AccountView';
import {Artwork} from './components/Artwork';
import {ExploreView} from './components/ExploreView';
import {LibraryView} from './components/LibraryView';
import {NowPlayingModal} from './components/NowPlayingModal';
import {OfflineBanner} from './components/OfflineBanner';
import {PlayerBar} from './components/PlayerBar';
import {PlaylistPickerModal} from './components/PlaylistPickerModal';
import {SearchView} from './components/SearchView';
import {TrackRow} from './components/TrackRow';
import {OFFLINE_SESSIONS} from './data/sessions';
import {useAudioPlayer} from './hooks/useAudioPlayer';
import {useAuth} from './hooks/useAuth';
import {useLibrary} from './hooks/useLibrary';
import type {NavTab, NowPlayingPanelTab, Track} from './types/music';
import {
  deleteDownloadedTrack,
  loadDownloadedTracks,
  renameDownloadedTrack,
  saveDownloadedFiles,
} from './utils/downloadsDb';
import {fetchYouTubeMetadata, isPlaceholderYouTubeTitle} from './utils/youtube';

const YT_HOST_ID = 'ytm-global-iframe-target';

const MOOD_FILTERS = [
  'All',
  'Bells',
  'Pop',
  'Rain',
  'Focus',
  'Night',
  'Relax',
  'YouTube',
] as const;

const BOTTOM_NAV_ITEMS: {id: NavTab; label: string; icon: typeof Home}[] = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'explore', label: 'Explore', icon: Compass},
  {id: 'library', label: 'Library', icon: Library},
  {id: 'account', label: 'Account', icon: UserCircle2},
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedMood, setSelectedMood] = useState<(typeof MOOD_FILTERS)[number]>('All');
  const [searchSeed, setSearchSeed] = useState('');
  const [searchTrigger, setSearchTrigger] = useState(0);

  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<NowPlayingPanelTab>('upnext');
  const [playlistTarget, setPlaylistTarget] = useState<Track | null>(null);
  const [downloadedTracks, setDownloadedTracks] = useState<Track[]>([]);
  const [savingDownloads, setSavingDownloads] = useState(false);

  const quickImportRef = useRef<HTMLInputElement | null>(null);
  const authState = useAuth();
  const library = useLibrary(authState.user?.uid);

  // Restore persistently saved downloaded songs from IndexedDB on app launch
  useEffect(() => {
    let active = true;
    loadDownloadedTracks()
      .then((tracks) => {
        if (active) setDownloadedTracks(tracks);
      })
      .catch(() => {
        // Ignore IndexedDB unavailable in strict private mode
      });
    return () => {
      active = false;
    };
  }, []);

  const player = useAudioPlayer({
    initialQueue: OFFLINE_SESSIONS,
    youtubeHostId: YT_HOST_ID,
    onTrackPlay: (track) => {
      library.recordRecent(track);
      if (track.source === 'youtube') {
        setNowPlayingOpen(true);
        if (track.videoId && isPlaceholderYouTubeTitle(track.title, track.videoId)) {
          void fetchYouTubeMetadata(track.videoId).then((meta) => {
            if (meta.resolved) {
              library.updateTrackMetadata(track.id, {
                title: meta.title,
                artist: meta.artist,
                artwork: meta.artwork,
              });
              player.applyTrackMetadata(track.id, {
                title: meta.title,
                artist: meta.artist,
                artwork: meta.artwork,
              });
            }
          });
        }
      }
    },
    onTrackMetadata: (trackId, patch) => {
      library.updateTrackMetadata(trackId, patch);
    },
  });

  // Automatically repair any previously saved YouTube tracks with placeholder/ID titles
  const repairedIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const candidates = [
      ...library.savedYoutubeTracks,
      ...library.recentlyPlayed,
      ...library.likedTracks,
      ...library.playlists.flatMap((p) => p.tracks),
    ];

    const toRepair = candidates.filter(
      (t) =>
        t.source === 'youtube' &&
        t.videoId &&
        isPlaceholderYouTubeTitle(t.title, t.videoId) &&
        !repairedIdsRef.current.has(t.videoId),
    );

    if (toRepair.length === 0) return;

    const uniqueIds = Array.from(new Set(toRepair.map((t) => t.videoId!)));
    for (const videoId of uniqueIds) {
      repairedIdsRef.current.add(videoId);
      void fetchYouTubeMetadata(videoId).then((meta) => {
        if (!meta.resolved) return;
        const trackId = `yt-${videoId}`;
        library.updateTrackMetadata(trackId, {
          title: meta.title,
          artist: meta.artist,
          artwork: meta.artwork,
        });
        player.applyTrackMetadata(trackId, {
          title: meta.title,
          artist: meta.artist,
          artwork: meta.artwork,
        });
      });
    }
  }, [
    library.likedTracks,
    library.playlists,
    library.recentlyPlayed,
    library.savedYoutubeTracks,
    library.updateTrackMetadata,
    player.applyTrackMetadata,
  ]);

  const openSearchWithQuery = (query?: string) => {
    setNowPlayingOpen(false);
    setActiveTab('search');
    if (query) {
      setSearchSeed(query);
      setSearchTrigger((n) => n + 1);
    }
  };

  const handleAddDownloadedFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setSavingDownloads(true);
    try {
      const saved = await saveDownloadedFiles(files);
      setDownloadedTracks((prev) => {
        const next = [...saved, ...prev];
        if (saved.length > 0 && !player.isPlaying) {
          player.playTrack(saved[0], next);
        }
        return next;
      });
    } finally {
      setSavingDownloads(false);
    }
  };

  const handleQuickFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length > 0) {
      void handleAddDownloadedFiles(files);
      setNowPlayingOpen(false);
      setActiveTab('library');
    }
    e.target.value = '';
  };

  const handleDeleteDownloadedTrack = (trackId: string) => {
    setDownloadedTracks((prev) => {
      const target = prev.find((t) => t.id === trackId);
      if (target?.localObjectUrl) {
        URL.revokeObjectURL(target.localObjectUrl);
      }
      return prev.filter((t) => t.id !== trackId);
    });
    void deleteDownloadedTrack(trackId).catch(() => {
      // Ignore deletion errors
    });
  };

  const handleRenameDownload = (trackId: string, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    setDownloadedTracks((prev) =>
      prev.map((t) => (t.id === trackId ? {...t, title: clean} : t)),
    );
    player.applyTrackMetadata(trackId, {title: clean});
    library.updateTrackMetadata(trackId, {title: clean});
    void renameDownloadedTrack(trackId, clean).catch(() => {
      // Ignore IndexedDB errors
    });
  };

  const handleRenameTrack = (track: Track, newTitle: string) => {
    const clean = newTitle.trim();
    if (!clean) return;
    if (track.source === 'local') {
      handleRenameDownload(track.id, clean);
      return;
    }
    library.updateTrackMetadata(track.id, {title: clean});
    player.applyTrackMetadata(track.id, {title: clean});
  };

  const handleDownloadAction = (track: Track) => {
    if (track.source === 'local' && track.localObjectUrl) {
      // Allow saving a copy of local downloaded audio directly on device
      const link = document.createElement('a');
      link.href = track.localObjectUrl;
      link.download = `${track.title.replace(/[\\/:*?"<>|]/g, '_')}.mp3`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }
    if (track.source === 'youtube') {
      library.saveYoutubeTrack(track);
      return;
    }
    library.recordRecent(track);
  };

  const homeTracks = useMemo(() => {
    const combined = [...downloadedTracks, ...library.savedYoutubeTracks, ...OFFLINE_SESSIONS];
    if (selectedMood === 'All') return combined;
    if (selectedMood === 'YouTube') return library.savedYoutubeTracks;
    const key = selectedMood.toLowerCase();
    return combined.filter(
      (t) =>
        t.title.toLowerCase().includes(key) ||
        (t.genre && t.genre.toLowerCase().includes(key)) ||
        (t.synthConfig?.moodLabel && t.synthConfig.moodLabel.toLowerCase().includes(key)),
    );
  }, [downloadedTracks, library.savedYoutubeTracks, selectedMood]);

  const relatedTracks = useMemo(() => {
    const pool = [...OFFLINE_SESSIONS, ...downloadedTracks, ...library.savedYoutubeTracks];
    return pool.filter((t) => t.id !== player.currentTrack?.id).slice(0, 12);
  }, [downloadedTracks, library.savedYoutubeTracks, player.currentTrack?.id]);

  const isCurrentSaved = useMemo(() => {
    const current = player.currentTrack;
    if (!current) return false;
    if (current.source !== 'youtube') return true;
    return library.savedYoutubeTracks.some((t) => t.id === current.id);
  }, [library.savedYoutubeTracks, player.currentTrack]);

  const selectTab = (tab: NavTab) => {
    setNowPlayingOpen(false);
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen bg-[#030303] text-white">
      {/* Centered mobile/Android-first app frame (full width on phones) */}
      <div className="relative mx-auto min-h-screen w-full max-w-[520px] bg-[#030303] sm:border-x sm:border-white/[0.08]">
        <input
          ref={quickImportRef}
          type="file"
          accept="audio/*"
          multiple
          onChange={handleQuickFileChange}
          className="hidden"
        />

        {/* Persistent hidden YouTube IFrame container — Music-only seamless streaming */}
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            top: -9999,
            left: -9999,
            width: 1,
            height: 1,
            opacity: 0.01,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <div id={YT_HOST_ID} className="h-full w-full" />
        </div>

        {/* Android Top App Bar */}
        <header className="fixed left-1/2 top-0 z-40 flex h-14 w-full max-w-[520px] -translate-x-1/2 items-center justify-between border-b border-white/[0.08] bg-[#030303]/95 px-4 backdrop-blur-md pt-safe">
          <button
            type="button"
            onClick={() => selectTab('home')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-md"
          >
            <img
              src="/pwa-192x192.png"
              alt="Ishan Music"
              className="h-8 w-8 rounded-lg object-cover shadow-sm"
            />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              Ishan Music
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => selectTab('search')}
              aria-label="Search songs"
              className={`flex h-10 w-10 items-center justify-center rounded-full transition ${
                activeTab === 'search' ? 'bg-white/15 text-white' : 'text-neutral-200 hover:bg-white/10'
              }`}
            >
              <Search size={20} />
            </button>
            <button
              type="button"
              onClick={() => selectTab('account')}
              aria-label="Account"
              className={`flex h-10 w-10 items-center justify-center rounded-full transition overflow-hidden ${
                activeTab === 'account' ? 'ring-2 ring-white' : 'text-neutral-200 hover:bg-white/10'
              }`}
            >
              {authState.user?.photoURL ? (
                <img
                  src={authState.user.photoURL}
                  alt={authState.user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 rounded-full object-cover"
                />
              ) : (
                <UserCircle2 size={22} />
              )}
            </button>
          </div>
        </header>

        {/* Scrollable Android Content Feed */}
        <div className="pt-14">
          <OfflineBanner />

          {player.playbackError && (
            <div className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/15 px-3.5 py-2.5 text-xs text-red-200">
              <div className="flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0" />
                <span>{player.playbackError}</span>
              </div>
              <button
                type="button"
                onClick={player.clearError}
                aria-label="Dismiss error"
                className="text-red-300 hover:text-white"
              >
                <X size={15} />
              </button>
            </div>
          )}

          <main className="w-full px-4 pb-36 pt-4">
            {activeTab === 'home' && (
              <div className="space-y-8 pb-4">
                {/* Mood Filter Chips */}
                <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  {MOOD_FILTERS.map((mood) => {
                    const active = selectedMood === mood;
                    return (
                      <button
                        key={mood}
                        type="button"
                        onClick={() => setSelectedMood(mood)}
                        className={`min-h-[34px] shrink-0 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                          active
                            ? 'bg-white text-black'
                            : 'bg-[#1f1f1f] text-neutral-100 hover:bg-[#2c2c2c]'
                        }`}
                      >
                        {mood}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Picks */}
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                        Start listening
                      </p>
                      <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                        Quick picks
                      </h1>
                    </div>
                    {homeTracks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => player.playTrack(homeTracks[0], homeTracks)}
                        className="min-h-[34px] rounded-full border border-white/20 px-4 text-xs font-medium text-white transition active:scale-95 hover:bg-white/10"
                      >
                        Play all
                      </button>
                    )}
                  </div>

                  {homeTracks.length === 0 ? (
                    <div className="rounded-2xl border border-white/10 bg-[#141414] px-5 py-9 text-center">
                      <p className="text-sm text-neutral-300">
                        No matching tracks in this mood right now.
                      </p>
                      <button
                        type="button"
                        onClick={() => openSearchWithQuery()}
                        className="mt-4 inline-flex min-h-[38px] items-center gap-2 rounded-full bg-white px-5 text-xs font-semibold text-black"
                      >
                        Search songs
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-0.5">
                      {homeTracks.slice(0, 8).map((track) => (
                        <TrackRow
                          key={track.id}
                          track={track}
                          compact
                          isCurrent={player.currentTrack?.id === track.id}
                          isPlaying={player.isPlaying}
                          isLiked={library.isLiked(track.id)}
                          onPlay={() => player.playTrack(track, homeTracks)}
                          onToggleLike={() => library.toggleLike(track)}
                          onAddToPlaylist={() => setPlaylistTarget(track)}
                          onRename={
                            track.source !== 'synth'
                              ? (newTitle) => handleRenameTrack(track, newTitle)
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  )}
                </section>

                {/* Listen Again Shelf */}
                {library.recentlyPlayed.length > 0 && (
                  <section>
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <h2 className="font-display text-xl font-bold tracking-tight text-white">
                        Listen again
                      </h2>
                      <button
                        type="button"
                        onClick={() => selectTab('library')}
                        className="text-xs font-medium text-neutral-400 hover:text-white"
                      >
                        More
                      </button>
                    </div>

                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {library.recentlyPlayed.slice(0, 10).map((track, idx) => {
                        const active = player.currentTrack?.id === track.id;
                        const playingThis = active && player.isPlaying;
                        return (
                          <button
                            key={`${track.id}-${idx}`}
                            type="button"
                            onClick={() => (active ? player.togglePlay() : player.playTrack(track))}
                            className="group w-[132px] shrink-0 text-left"
                          >
                            <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-[#181818]">
                              <Artwork
                                src={track.artwork}
                                alt={track.title}
                                className="h-full w-full"
                                iconSize={26}
                              />
                              <span
                                className={`absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/75 text-white ${
                                  playingThis ? 'opacity-100' : 'opacity-90'
                                }`}
                              >
                                {playingThis ? (
                                  <Pause size={14} fill="currentColor" />
                                ) : (
                                  <Play size={14} fill="currentColor" className="ml-0.5" />
                                )}
                              </span>
                            </div>
                            <p className="mt-2 truncate text-xs font-medium text-white">
                              {track.title}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-neutral-400">
                              {track.artist}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Featured Bells, Pop & Studio Mixes */}
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-bold tracking-tight text-white">
                      Bells, Pop &amp; Studio mixes
                    </h2>
                    <button
                      type="button"
                      onClick={() => selectTab('explore')}
                      className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-white"
                    >
                      Explore
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    {OFFLINE_SESSIONS.map((session) => {
                      const active = player.currentTrack?.id === session.id;
                      const playingThis = active && player.isPlaying;
                      return (
                        <button
                          key={session.id}
                          type="button"
                          onClick={() =>
                            active ? player.togglePlay() : player.playTrack(session, OFFLINE_SESSIONS)
                          }
                          className="group text-left"
                        >
                          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#181818]">
                            <Artwork
                              src={session.artwork}
                              alt={session.title}
                              className="h-full w-full"
                              iconSize={26}
                            />
                            <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white">
                              {playingThis ? (
                                <Pause size={16} fill="currentColor" />
                              ) : (
                                <Play size={16} fill="currentColor" className="ml-0.5" />
                              )}
                            </span>
                          </div>
                          <p
                            className={`mt-2 truncate text-sm font-semibold ${
                              active ? 'text-[#ff335c]' : 'text-white'
                            }`}
                          >
                            {session.title}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-neutral-400">
                            {session.genre} · {session.synthConfig?.bpm} BPM
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}

            {activeTab === 'explore' && (
              <ExploreView
                offlineSessions={OFFLINE_SESSIONS}
                onPlayTrack={player.playTrack}
                onSaveYoutubeTrack={library.saveYoutubeTrack}
                onOpenSearch={(q) => openSearchWithQuery(q)}
                onOpenDeviceImport={() => quickImportRef.current?.click()}
              />
            )}

            {activeTab === 'search' && (
              <SearchView
                initialQuery={searchSeed}
                searchTrigger={searchTrigger}
                offlineSessions={OFFLINE_SESSIONS}
                savedYoutubeTracks={library.savedYoutubeTracks}
                likedTracks={library.likedTracks}
                recentlyPlayed={library.recentlyPlayed}
                localTracks={downloadedTracks}
                currentTrack={player.currentTrack}
                isPlaying={player.isPlaying}
                isLiked={library.isLiked}
                onPlayTrack={player.playTrack}
                onToggleLike={library.toggleLike}
                onAddToPlaylist={(t) => setPlaylistTarget(t)}
                onSaveYoutubeTrack={library.saveYoutubeTrack}
                onRenameTrack={handleRenameTrack}
              />
            )}

            {activeTab === 'library' && (
              <LibraryView
                likedTracks={library.likedTracks}
                playlists={library.playlists}
                savedYoutubeTracks={library.savedYoutubeTracks}
                recentlyPlayed={library.recentlyPlayed}
                localTracks={downloadedTracks}
                currentTrack={player.currentTrack}
                isPlaying={player.isPlaying}
                isLiked={library.isLiked}
                onPlayTrack={player.playTrack}
                onToggleLike={library.toggleLike}
                onAddToPlaylist={(t) => setPlaylistTarget(t)}
                onCreatePlaylist={library.createPlaylist}
                onDeletePlaylist={library.deletePlaylist}
                onRemoveFromPlaylist={library.removeTrackFromPlaylist}
                onRemoveSavedYoutube={library.removeSavedYoutubeTrack}
                onAddDownloadedFiles={(files) => void handleAddDownloadedFiles(files)}
                savingDownloads={savingDownloads}
                onRemoveLocalTrack={handleDeleteDownloadedTrack}
                onRenameTrack={handleRenameTrack}
              />
            )}

            {activeTab === 'account' && (
              <AccountView
                user={authState.user}
                authReady={authState.authReady}
                signingIn={authState.signingIn}
                authError={authState.authError}
                likedCount={library.likedTracks.length}
                playlistsCount={library.playlists.length}
                downloadsCount={downloadedTracks.length}
                savedYoutubeCount={library.savedYoutubeTracks.length}
                historyCount={library.recentlyPlayed.length}
                backgroundPlay={player.backgroundPlay}
                keepScreenAwake={player.keepScreenAwake}
                wakeLockSupported={player.wakeLockSupported}
                onToggleBackgroundPlay={player.toggleBackgroundPlay}
                onToggleKeepScreenAwake={player.toggleKeepScreenAwake}
                onSignIn={() => void authState.signInWithGoogle()}
                onSignOut={() => void authState.signOut()}
                onClearError={authState.clearError}
                onOpenLibrary={() => selectTab('library')}
              />
            )}
          </main>
        </div>

        {/* Full-Screen Android Music Player with Rhythm Glow, Popping EQ Bands & Sound Settings */}
        <NowPlayingModal
          open={nowPlayingOpen}
          track={player.currentTrack}
          queue={player.queue}
          relatedTracks={relatedTracks}
          panelTab={panelTab}
          isPlaying={player.isPlaying}
          currentTime={player.currentTime}
          duration={player.duration}
          volume={player.volume}
          eqSettings={player.eqSettings}
          backgroundPlay={player.backgroundPlay}
          keepScreenAwake={player.keepScreenAwake}
          wakeLockSupported={player.wakeLockSupported}
          shuffle={player.shuffle}
          repeatMode={player.repeatMode}
          sleepTimerEnd={player.sleepTimerEnd}
          isLiked={player.currentTrack ? library.isLiked(player.currentTrack.id) : false}
          isSavedToLibrary={isCurrentSaved}
          getSpectrumData={player.getSpectrumData}
          onClose={() => setNowPlayingOpen(false)}
          onChangePanelTab={setPanelTab}
          onTogglePlay={player.togglePlay}
          onNext={player.next}
          onPrevious={player.previous}
          onSeek={player.seek}
          onVolumeChange={player.setVolume}
          onSelectEqPreset={player.applyEqPreset}
          onChangeEqBand={player.updateEqBand}
          onToggleBackgroundPlay={player.toggleBackgroundPlay}
          onToggleKeepScreenAwake={player.toggleKeepScreenAwake}
          onToggleShuffle={player.toggleShuffle}
          onCycleRepeat={player.cycleRepeat}
          onToggleLike={() => player.currentTrack && library.toggleLike(player.currentTrack)}
          onDownloadTrack={handleDownloadAction}
          onSetSleepTimer={player.setSleepTimer}
          onAddToPlaylist={(t) => setPlaylistTarget(t)}
          onPlayQueueTrack={(t) => player.playTrack(t)}
          onRemoveFromQueue={player.removeFromQueue}
        />

        {/* Android Mini Player Bar */}
        <PlayerBar
          track={player.currentTrack}
          isPlaying={player.isPlaying}
          currentTime={player.currentTime}
          duration={player.duration}
          isLiked={player.currentTrack ? library.isLiked(player.currentTrack.id) : false}
          isSavedToLibrary={isCurrentSaved}
          onTogglePlay={player.togglePlay}
          onSeek={player.seek}
          onToggleLike={() => player.currentTrack && library.toggleLike(player.currentTrack)}
          onDownloadTrack={handleDownloadAction}
          onToggleExpand={() => setNowPlayingOpen((prev) => !prev)}
        />

        {/* Android 4-Tab Bottom Navigation Bar: Home | Explore | Library | Account */}
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-1/2 z-40 grid h-14 w-full max-w-[520px] -translate-x-1/2 grid-cols-4 items-center border-t border-white/[0.08] bg-[#161618] pb-safe"
        >
          {BOTTOM_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = !nowPlayingOpen && activeTab === item.id;
            const showAvatar = item.id === 'account' && authState.user?.photoURL;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 transition ${
                  active ? 'text-white' : 'text-neutral-400 active:text-white'
                }`}
              >
                {showAvatar ? (
                  <img
                    src={authState.user!.photoURL!}
                    alt="Account"
                    referrerPolicy="no-referrer"
                    className={`h-5 w-5 rounded-full object-cover ${active ? 'ring-1 ring-white' : ''}`}
                  />
                ) : (
                  <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
                )}
                <span className="text-[10px] font-medium tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Playlist Picker Modal */}
        <PlaylistPickerModal
          track={playlistTarget}
          playlists={library.playlists}
          onClose={() => setPlaylistTarget(null)}
          onAddTrack={library.addTrackToPlaylist}
          onCreatePlaylist={library.createPlaylist}
        />
      </div>
    </div>
  );
}
