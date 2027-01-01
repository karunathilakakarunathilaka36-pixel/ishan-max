import {useCallback, useEffect, useRef, useState} from 'react';
import type {LibraryState, Playlist, Track} from '../types/music';

const GUEST_STORAGE_KEY = 'ishan-music-library-v1';

function storageKeyForUser(userId?: string | null): string {
  return userId ? `${GUEST_STORAGE_KEY}-${userId}` : GUEST_STORAGE_KEY;
}

const DEFAULT_LIBRARY: LibraryState = {
  likedTracks: [],
  playlists: [
    {
      id: 'pl-evening-focus',
      name: 'Evening Focus',
      description: 'Calm instrumentals saved for late nights and reading.',
      tracks: [],
      createdAt: Date.now(),
    },
  ],
  recentlyPlayed: [],
  savedYoutubeTracks: [],
};

function sanitizeTrackForStorage(track: Track): Track {
  if (track.source === 'local') {
    const {localObjectUrl: _omit, ...rest} = track;
    return rest;
  }
  return track;
}

function serializeLibrary(library: LibraryState): LibraryState {
  return {
    likedTracks: library.likedTracks.filter((t) => t.source !== 'local').map(sanitizeTrackForStorage),
    playlists: library.playlists.map((pl) => ({
      ...pl,
      tracks: pl.tracks.filter((t) => t.source !== 'local').map(sanitizeTrackForStorage),
    })),
    recentlyPlayed: library.recentlyPlayed.filter((t) => t.source !== 'local').slice(0, 20),
    savedYoutubeTracks: library.savedYoutubeTracks.slice(0, 30),
  };
}

function loadLibraryFromKey(key: string): LibraryState | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LibraryState>;
    return {
      likedTracks: Array.isArray(parsed.likedTracks) ? parsed.likedTracks : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : DEFAULT_LIBRARY.playlists,
      recentlyPlayed: Array.isArray(parsed.recentlyPlayed) ? parsed.recentlyPlayed : [],
      savedYoutubeTracks: Array.isArray(parsed.savedYoutubeTracks) ? parsed.savedYoutubeTracks : [],
    };
  } catch {
    return null;
  }
}

export function useLibrary(userId?: string | null) {
  const activeKeyRef = useRef<string>(storageKeyForUser(userId));

  const [library, setLibrary] = useState<LibraryState>(() => {
    if (typeof window === 'undefined') return DEFAULT_LIBRARY;
    return loadLibraryFromKey(storageKeyForUser(userId)) ?? DEFAULT_LIBRARY;
  });

  // Switch library slot seamlessly when the user signs in / switches Gmail accounts
  useEffect(() => {
    const nextKey = storageKeyForUser(userId);
    if (activeKeyRef.current === nextKey) return;
    activeKeyRef.current = nextKey;

    const existing = loadLibraryFromKey(nextKey);
    if (existing) {
      setLibrary(existing);
      return;
    }

    // First sign-in into a fresh Gmail account slot: preserve existing guest library items
    if (userId) {
      const guest = loadLibraryFromKey(GUEST_STORAGE_KEY);
      if (guest) {
        setLibrary(guest);
        return;
      }
    }

    setLibrary(DEFAULT_LIBRARY);
  }, [userId]);

  useEffect(() => {
    try {
      const serializable = serializeLibrary(library);
      window.localStorage.setItem(activeKeyRef.current, JSON.stringify(serializable));
    } catch {
      // Storage quota or privacy mode; keep working in memory
    }
  }, [library]);

  const isLiked = useCallback(
    (trackId: string) => library.likedTracks.some((t) => t.id === trackId),
    [library.likedTracks],
  );

  const toggleLike = useCallback((track: Track) => {
    setLibrary((prev) => {
      const exists = prev.likedTracks.some((t) => t.id === track.id);
      return {
        ...prev,
        likedTracks: exists
          ? prev.likedTracks.filter((t) => t.id !== track.id)
          : [{...track, addedAt: Date.now()}, ...prev.likedTracks],
      };
    });
  }, []);

  const recordRecent = useCallback((track: Track) => {
    setLibrary((prev) => {
      const filtered = prev.recentlyPlayed.filter((t) => t.id !== track.id);
      return {
        ...prev,
        recentlyPlayed: [{...track, addedAt: Date.now()}, ...filtered].slice(0, 20),
      };
    });
  }, []);

  const saveYoutubeTrack = useCallback((track: Track) => {
    setLibrary((prev) => {
      const filtered = prev.savedYoutubeTracks.filter((t) => t.id !== track.id);
      return {
        ...prev,
        savedYoutubeTracks: [{...track, addedAt: Date.now()}, ...filtered].slice(0, 30),
      };
    });
  }, []);

  const removeSavedYoutubeTrack = useCallback((trackId: string) => {
    setLibrary((prev) => ({
      ...prev,
      savedYoutubeTracks: prev.savedYoutubeTracks.filter((t) => t.id !== trackId),
    }));
  }, []);

  const createPlaylist = useCallback((name: string, description = ''): Playlist | null => {
    const cleanName = name.trim();
    if (!cleanName) return null;
    const newPlaylist: Playlist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      description: description.trim(),
      tracks: [],
      createdAt: Date.now(),
    };
    setLibrary((prev) => ({
      ...prev,
      playlists: [newPlaylist, ...prev.playlists],
    }));
    return newPlaylist;
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.filter((p) => p.id !== playlistId),
    }));
  }, []);

  const addTrackToPlaylist = useCallback((playlistId: string, track: Track) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) => {
        if (p.id !== playlistId) return p;
        if (p.tracks.some((t) => t.id === track.id)) return p;
        return {
          ...p,
          tracks: [...p.tracks, {...track, addedAt: Date.now()}],
        };
      }),
    }));
  }, []);

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setLibrary((prev) => ({
      ...prev,
      playlists: prev.playlists.map((p) =>
        p.id === playlistId ? {...p, tracks: p.tracks.filter((t) => t.id !== trackId)} : p,
      ),
    }));
  }, []);

  const updateTrackMetadata = useCallback(
    (trackId: string, patch: {title?: string; artist?: string; artwork?: string}) => {
      const cleanTitle = patch.title?.trim();
      const cleanArtist = patch.artist?.trim();
      const cleanArtwork = patch.artwork?.trim();
      if (!cleanTitle && !cleanArtist && !cleanArtwork) return;

      const applyPatch = (t: Track): Track => {
        if (t.id !== trackId) return t;
        const nextTitle = cleanTitle || t.title;
        const nextArtist = cleanArtist || t.artist;
        const nextArtwork = cleanArtwork || t.artwork;
        if (nextTitle === t.title && nextArtist === t.artist && nextArtwork === t.artwork) {
          return t;
        }
        return {...t, title: nextTitle, artist: nextArtist, artwork: nextArtwork};
      };

      setLibrary((prev) => {
        let changed = false;
        const mapList = (list: Track[]) =>
          list.map((t) => {
            const updated = applyPatch(t);
            if (updated !== t) changed = true;
            return updated;
          });

        const nextLiked = mapList(prev.likedTracks);
        const nextRecent = mapList(prev.recentlyPlayed);
        const nextSaved = mapList(prev.savedYoutubeTracks);
        const nextPlaylists = prev.playlists.map((p) => ({
          ...p,
          tracks: mapList(p.tracks),
        }));

        if (!changed) return prev;
        return {
          likedTracks: nextLiked,
          recentlyPlayed: nextRecent,
          savedYoutubeTracks: nextSaved,
          playlists: nextPlaylists,
        };
      });
    },
    [],
  );

  return {
    likedTracks: library.likedTracks,
    playlists: library.playlists,
    recentlyPlayed: library.recentlyPlayed,
    savedYoutubeTracks: library.savedYoutubeTracks,
    isLiked,
    toggleLike,
    recordRecent,
    saveYoutubeTrack,
    removeSavedYoutubeTrack,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    updateTrackMetadata,
  };
}
