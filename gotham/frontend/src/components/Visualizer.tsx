import React, { useEffect, useRef } from 'react';
import { sharedAudioEngine } from '../audio/AudioEngine';
import type { CoverTheme } from '../hooks/useCoverTheme';
import { GothamLogo } from './GothamLogo';

interface VisualizerProps {
  isPlaying: boolean;
  artUrl?: string;
  title?: string;
  theme: CoverTheme;
}

export const Visualizer: React.FC<VisualizerProps> = ({
  isPlaying,
  artUrl,
  title = 'Gotham Audio',
  theme,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const smoothedBinsRef = useRef<Float32Array>(new Float32Array(48));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const freqData = new Uint8Array(128);
    const barCount = 48;

    const render = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));

      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const analyser = sharedAudioEngine.getAnalyser();
      if (analyser && isPlaying) {
        analyser.getByteFrequencyData(freqData);
      } else {
        freqData.fill(0);
      }

      // Compute bass energy for pulsing vinyl ring
      let bassSum = 0;
      for (let i = 0; i < 6; i++) {
        bassSum += freqData[i];
      }
      const bassNorm = isPlaying ? bassSum / (6 * 255) : 0;
      if (ringRef.current) {
        const scale = 1 + bassNorm * 0.14;
        const glowPx = 14 + bassNorm * 28;
        ringRef.current.style.transform = `scale(${scale.toFixed(3)})`;
        ringRef.current.style.boxShadow = `0 0 ${glowPx.toFixed(1)}px rgba(${theme.dominantRgb.join(',')}, ${(0.25 + bassNorm * 0.45).toFixed(2)})`;
      }

      const grad = ctx.createLinearGradient(0, height, width, 0);
      grad.addColorStop(0, `rgba(${theme.dominantRgb.join(',')}, 0.9)`);
      grad.addColorStop(1, `rgba(${theme.accentRgb.join(',')}, 0.9)`);

      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
      const smoothed = smoothedBinsRef.current;

      for (let i = 0; i < barCount; i++) {
        const binIdx = Math.min(freqData.length - 1, Math.floor((i / barCount) * 72));
        const target = freqData[binIdx] / 255;
        smoothed[i] = smoothed[i] * 0.78 + target * 0.22;

        const barH = Math.max(3, smoothed[i] * (height - 6));
        const x = i * (barWidth + gap);
        const y = height - barH;
        const radius = Math.min(barWidth / 2, 4);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, [radius, radius, 1, 1]);
        ctx.fill();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, theme]);

  return (
    <div className="flex flex-col items-center gap-5 w-full">
      {/* Rotating Vinyl / Album Art with Audio-Reactive Ring */}
      <div className="relative flex items-center justify-center w-44 h-44">
        <div
          ref={ringRef}
          className="absolute inset-0 rounded-full border border-white/15 transition-transform duration-75"
          style={{
            background: `radial-gradient(circle, rgba(${theme.dominantRgb.join(',')}, 0.16) 0%, transparent 70%)`,
          }}
        />
        <div
          className="relative w-36 h-36 rounded-full overflow-hidden border border-white/15 bg-slate-950/90 flex items-center justify-center shadow-2xl animate-[spin_14s_linear_infinite]"
          style={{ animationPlayState: isPlaying ? 'running' : 'paused' }}
        >
          {artUrl ? (
            <img
              src={artUrl}
              alt={title}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <GothamLogo size={56} showBadge />
          )}
          {/* Vinyl center spindle */}
          <div className="absolute w-4 h-4 rounded-full bg-slate-950 border border-white/25 shadow-inner" />
        </div>
      </div>

      {/* 60 FPS Frequency Bars */}
      <canvas
        ref={canvasRef}
        className="w-full max-w-md h-20 rounded-xl bg-white/[0.02] border border-white/[0.06] px-2 py-1"
      />
    </div>
  );
};
