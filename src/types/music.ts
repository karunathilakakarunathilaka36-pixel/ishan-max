export type TrackSource = 'synth' | 'youtube' | 'local';

export type RepeatMode = 'off' | 'all' | 'one';

export type NavTab = 'home' | 'explore' | 'search' | 'library' | 'account';

export type NowPlayingMediaMode = 'song' | 'video';

export type NowPlayingPanelTab = 'upnext' | 'sound' | 'info' | 'related';

export type EqPresetId = 'flat' | 'pop' | 'bass' | 'bells' | 'vocal' | 'rock';

export interface EqSettings {
  preset: EqPresetId;
  bass: number; // -10 to +12 dB
  mid: number; // -10 to +12 dB
  treble: number; // -10 to +12 dB
}

export const EQ_PRESETS: Record<EqPresetId, {label: string; bass: number; mid: number; treble: number}> = {
  flat: {label: 'Flat', bass: 0, mid: 0, treble: 0},
  pop: {label: 'Pop', bass: 4, mid: 3, treble: 5},
  bass: {label: 'Bass Boost', bass: 10, mid: -1, treble: 2},
  bells: {label: 'Bells', bass: -1, mid: 2, treble: 9},
  vocal: {label: 'Vocal', bass: -2, mid: 7, treble: 4},
  rock: {label: 'Rock', bass: 6, mid: -2, treble: 6},
};

export type SynthStyle = 'ambient' | 'lofi' | 'bells' | 'pop' | 'synthwave' | 'piano';

export interface SynthConfig {
  style: SynthStyle;
  bpm: number;
  chords: number[][];
  bassline: number[];
  melodyScale: number[];
  melodyPattern: number[]; // indices into melodyScale, -1 = rest
  padGain: number;
  keysGain: number;
  bellGain: number;
  bassGain: number;
  rainGain: number;
  drumGain: number;
  filterCutoff: number;
  moodLabel: string;
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  source: TrackSource;
  duration: number; // seconds
  artwork: string;
  videoId?: string;
  localObjectUrl?: string;
  downloadId?: string; // IndexedDB key for persistent downloaded songs
  fileSize?: number;
  mimeType?: string;
  synthConfig?: SynthConfig;
  genre?: string;
  addedAt?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  tracks: Track[];
  createdAt: number;
}

export interface LibraryState {
  likedTracks: Track[];
  playlists: Playlist[];
  recentlyPlayed: Track[];
  savedYoutubeTracks: Track[];
}
