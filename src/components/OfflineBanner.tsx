import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs font-medium text-amber-200"
    >
      <WifiOff size={14} className="shrink-0" />
      <span>Offline mode — Offline Ambient Sessions and your saved library remain available.</span>
    </div>
  );
}
