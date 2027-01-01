import {useEffect, useRef} from 'react';
import type {EqSettings} from '../types/music';

interface RhythmVisualizerProps {
  isPlaying: boolean;
  eqSettings: EqSettings;
  getSpectrumData: (target: Uint8Array<ArrayBuffer>) => boolean;
  bars?: number;
  className?: string;
}

/**
 * Live popping EQ frequency visualizer bands.
 * Uses real Web Audio API FFT spectrum data for built-in tracks and downloaded MP3s,
 * and smooth beat-reactive energy shaped by the user's EQ sliders for YouTube streams.
 */
export function RhythmVisualizer({
  isPlaying,
  eqSettings,
  getSpectrumData,
  bars = 22,
  className = '',
}: RhythmVisualizerProps) {
  const barRefs = useRef<(HTMLDivElement | null)[]>([]);
  const smoothRef = useRef<number[]>(Array.from({length: bars}, () => 0.1));
  const spectrumRef = useRef<Uint8Array<ArrayBuffer>>(
    new Uint8Array(new ArrayBuffer(32)),
  );

  useEffect(() => {
    let rafId = 0;
    const startWall = performance.now();

    const frame = (now: number) => {
      const t = (now - startWall) / 1000;
      const hasRealAudio = isPlaying && getSpectrumData(spectrumRef.current);

      const bassBoost = (eqSettings.bass + 10) / 22;
      const midBoost = (eqSettings.mid + 10) / 22;
      const trebleBoost = (eqSettings.treble + 10) / 22;

      for (let i = 0; i < bars; i++) {
        const el = barRefs.current[i];
        if (!el) continue;

        const normPos = i / Math.max(bars - 1, 1);
        const eqWeight =
          normPos < 0.33
            ? 0.72 + bassBoost * 0.55
            : normPos < 0.68
              ? 0.72 + midBoost * 0.45
              : 0.72 + trebleBoost * 0.5;

        let target = 0.08;
        if (isPlaying) {
          if (hasRealAudio) {
            const binIdx = Math.min(
              spectrumRef.current.length - 1,
              Math.floor(Math.pow(normPos, 1.35) * (spectrumRef.current.length - 1)),
            );
            const raw = spectrumRef.current[binIdx] / 255;
            target = Math.min(1, Math.max(0.12, raw * eqWeight * 1.15));
          } else {
            // Beat-reactive musical fallback envelope for cross-origin YouTube streams
            const beatPulse = Math.pow((Math.sin(t * 6.4) + 1) * 0.5, 2.2);
            const waveA = (Math.sin(t * 5.2 + i * 0.55) + 1) * 0.5;
            const waveB = (Math.sin(t * 8.9 - i * 0.85) + 1) * 0.5;
            const centerBell = 1 - Math.abs(normPos - 0.5) * 0.72;
            target = Math.min(
              1,
              Math.max(0.14, (0.2 + beatPulse * 0.38 + waveA * 0.25 + waveB * 0.17) * centerBell * eqWeight),
            );
          }
        }

        const prev = smoothRef.current[i] ?? 0.1;
        const speed = target > prev ? 0.34 : 0.16;
        const next = prev + (target - prev) * speed;
        smoothRef.current[i] = next;

        const pct = Math.round(next * 100);
        el.style.height = `${Math.max(10, pct)}%`;
        el.style.opacity = isPlaying ? `${Math.min(1, 0.55 + next * 0.45)}` : '0.32';
      }

      if (isPlaying) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [bars, eqSettings.bass, eqSettings.mid, eqSettings.treble, getSpectrumData, isPlaying]);

  return (
    <div
      className={`flex h-11 items-end justify-center gap-[3px] px-2 ${className}`}
      aria-hidden="true"
    >
      {Array.from({length: bars}).map((_, idx) => {
        const hue =
          idx < bars * 0.35
            ? 'from-[#ff0033] via-[#ff3366] to-[#ff7a99]'
            : idx < bars * 0.7
              ? 'from-[#a855f7] via-[#c084fc] to-[#ff4d8d]'
              : 'from-[#6366f1] via-[#8b5cf6] to-[#e879f9]';
        return (
          <div
            key={idx}
            ref={(el) => {
              barRefs.current[idx] = el;
            }}
            className={`w-[5px] rounded-full bg-gradient-to-t ${hue} shadow-[0_0_8px_rgba(255,0,51,0.35)] transition-[opacity] duration-150`}
            style={{height: '12%', opacity: 0.35}}
          />
        );
      })}
    </div>
  );
}
