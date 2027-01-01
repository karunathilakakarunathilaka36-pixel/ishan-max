import {Headphones, Sun} from 'lucide-react';

interface PlaybackSettingsCardProps {
  backgroundPlay: boolean;
  keepScreenAwake: boolean;
  wakeLockSupported: boolean;
  showYouTubeNote?: boolean;
  compact?: boolean;
  onToggleBackgroundPlay: () => void;
  onToggleKeepScreenAwake: () => void;
}

interface SwitchButtonProps {
  checked: boolean;
  disabled?: boolean;
  label: string;
  onToggle: () => void;
}

function SwitchButton({checked, disabled = false, label, onToggle}: SwitchButtonProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff335c] disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-[#ff0033]' : 'bg-white/20'
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

export function PlaybackSettingsCard({
  backgroundPlay,
  keepScreenAwake,
  wakeLockSupported,
  showYouTubeNote = true,
  compact = false,
  onToggleBackgroundPlay,
  onToggleKeepScreenAwake,
}: PlaybackSettingsCardProps) {
  return (
    <div className={compact ? 'space-y-3' : 'space-y-3.5'}>
      <div
        className={`rounded-2xl bg-white/[0.05] ${
          compact ? 'px-4 py-3.5' : 'border border-white/10 bg-[#141414] p-4'
        } space-y-4`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#ff0033]/15 text-[#ff335c]">
              <Headphones size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Background &amp; screen-off play</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-400">
                Keep playing when switching apps or turning off the screen, with lock-screen &amp;
                notification bar controls.
              </p>
            </div>
          </div>
          <SwitchButton
            checked={backgroundPlay}
            label="Background and screen-off playback"
            onToggle={onToggleBackgroundPlay}
          />
        </div>

        <div className="h-px bg-white/[0.08]" />

        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-neutral-200">
              <Sun size={16} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-white">Keep screen awake</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-neutral-400">
                {wakeLockSupported
                  ? 'Keep your phone screen on while music is playing.'
                  : 'Not supported on this browser or device.'}
              </p>
            </div>
          </div>
          <SwitchButton
            checked={wakeLockSupported && keepScreenAwake}
            disabled={!wakeLockSupported}
            label="Keep screen awake while playing"
            onToggle={onToggleKeepScreenAwake}
          />
        </div>
      </div>

      {showYouTubeNote && (
        <p className="px-1 text-[11px] leading-relaxed text-neutral-500">
          Downloaded MP3 and built-in songs play smoothly with the screen off. On Android Chrome,
          embedded YouTube streams may occasionally pause after locking the screen — tap Play on
          the lock-screen control to continue.
        </p>
      )}
    </div>
  );
}
