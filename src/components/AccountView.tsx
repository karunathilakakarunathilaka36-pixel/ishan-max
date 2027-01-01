import type {User} from 'firebase/auth';
import {
  AlertCircle,
  FolderDown,
  History,
  Library,
  ListMusic,
  Loader2,
  LogOut,
  RefreshCw,
  ThumbsUp,
  X,
  Youtube,
} from 'lucide-react';
import {PlaybackSettingsCard} from './PlaybackSettingsCard';

interface AccountViewProps {
  user: User | null;
  authReady: boolean;
  signingIn: boolean;
  authError: string | null;
  likedCount: number;
  playlistsCount: number;
  downloadsCount: number;
  savedYoutubeCount: number;
  historyCount: number;
  backgroundPlay: boolean;
  keepScreenAwake: boolean;
  wakeLockSupported: boolean;
  onToggleBackgroundPlay: () => void;
  onToggleKeepScreenAwake: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onClearError: () => void;
  onOpenLibrary: () => void;
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AccountView({
  user,
  authReady,
  signingIn,
  authError,
  likedCount,
  playlistsCount,
  downloadsCount,
  savedYoutubeCount,
  historyCount,
  backgroundPlay,
  keepScreenAwake,
  wakeLockSupported,
  onToggleBackgroundPlay,
  onToggleKeepScreenAwake,
  onSignIn,
  onSignOut,
  onClearError,
  onOpenLibrary,
}: AccountViewProps) {
  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          Account
        </h1>
        <p className="mt-1 text-xs text-neutral-400">
          {user
            ? 'Your library is linked to your Google account.'
            : 'Choose a Gmail account from your phone to save your library.'}
        </p>
      </div>

      {authError && (
        <div className="flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-200">
          <div className="flex items-start gap-2">
            <AlertCircle size={15} className="mt-0.5 shrink-0" />
            <span>{authError}</span>
          </div>
          <button
            type="button"
            onClick={onClearError}
            aria-label="Dismiss error"
            className="text-red-300 hover:text-white shrink-0"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Real Google / Gmail Account Picker Card */}
      <section className="rounded-2xl border border-white/10 bg-[#141414] p-5">
        {!authReady ? (
          <div className="flex items-center gap-3 py-4 text-sm text-neutral-400">
            <Loader2 size={18} className="animate-spin text-[#ff335c]" />
            <span>Checking Google account…</span>
          </div>
        ) : user ? (
          <>
            <div className="flex items-center gap-4">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Google Account'}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-[#ff0033]/50"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#ff0033] to-[#8b5cf6] font-display text-xl font-bold text-white">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-bold text-white">
                  {user.displayName || 'Google Listener'}
                </p>
                <p className="truncate text-xs text-neutral-400">{user.email}</p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-50"
              >
                {signingIn ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
                <span>Switch account</span>
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-white/15 px-4 text-xs font-semibold text-neutral-200 transition hover:bg-red-500/15 hover:text-red-300"
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <img
                src="/pwa-192x192.png"
                alt="Ishan Music"
                className="h-14 w-14 shrink-0 rounded-2xl object-cover shadow-lg"
              />
              <div className="min-w-0">
                <p className="font-display text-lg font-bold text-white">Sign in to Ishan Music</p>
                <p className="mt-0.5 text-xs text-neutral-400">
                  Add your Gmail account from this device
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={signingIn}
              onClick={onSignIn}
              className="mt-5 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-full bg-white px-5 text-sm font-semibold text-black shadow-lg transition hover:bg-neutral-200 active:scale-[0.98] disabled:opacity-60"
            >
              {signingIn ? (
                <Loader2 size={18} className="animate-spin text-neutral-700" />
              ) : (
                <GoogleLogo />
              )}
              <span>{signingIn ? 'Opening Google accounts…' : 'Continue with Google'}</span>
            </button>

            <p className="mt-3 text-center text-[11px] text-neutral-400">
              Tap above to pick a Gmail account on your phone. You can also keep listening without signing in.
            </p>
          </>
        )}
      </section>

      {/* Current Saved Library Summary */}
      <section className="rounded-2xl border border-white/10 bg-[#141414] p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Library size={17} className="text-neutral-300" />
            <h2 className="font-display text-base font-semibold text-white">
              {user ? 'Saved to your account' : 'Your library'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenLibrary}
            className="text-xs font-medium text-[#ff335c] hover:text-[#ff6685]"
          >
            Open Library
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-3.5">
            <ThumbsUp size={17} className="shrink-0 text-white" />
            <div className="min-w-0">
              <p className="font-mono text-base font-semibold text-white tabular-nums">{likedCount}</p>
              <p className="truncate text-[11px] text-neutral-400">Liked songs</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-3.5">
            <ListMusic size={17} className="shrink-0 text-white" />
            <div className="min-w-0">
              <p className="font-mono text-base font-semibold text-white tabular-nums">{playlistsCount}</p>
              <p className="truncate text-[11px] text-neutral-400">Playlists</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-3.5">
            <FolderDown size={17} className="shrink-0 text-white" />
            <div className="min-w-0">
              <p className="font-mono text-base font-semibold text-white tabular-nums">{downloadsCount}</p>
              <p className="truncate text-[11px] text-neutral-400">Downloads</p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl bg-white/[0.05] p-3.5">
            <Youtube size={17} className="shrink-0 text-[#ff335c]" />
            <div className="min-w-0">
              <p className="font-mono text-base font-semibold text-white tabular-nums">{savedYoutubeCount}</p>
              <p className="truncate text-[11px] text-neutral-400">Saved YouTube</p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl bg-white/[0.04] px-3.5 py-2.5 text-xs text-neutral-400">
          <span className="inline-flex items-center gap-2">
            <History size={14} />
            Listening history
          </span>
          <span className="font-mono text-white tabular-nums">{historyCount}</span>
        </div>
      </section>

      {/* Background / Screen-Off Playback Settings */}
      <section className="space-y-2.5">
        <h2 className="px-1 font-display text-base font-semibold text-white">
          Playback settings
        </h2>
        <PlaybackSettingsCard
          backgroundPlay={backgroundPlay}
          keepScreenAwake={keepScreenAwake}
          wakeLockSupported={wakeLockSupported}
          onToggleBackgroundPlay={onToggleBackgroundPlay}
          onToggleKeepScreenAwake={onToggleKeepScreenAwake}
        />
      </section>
    </div>
  );
}
