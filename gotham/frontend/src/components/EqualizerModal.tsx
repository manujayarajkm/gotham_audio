import React, { useEffect } from 'react';
import { RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  EQ_FREQUENCIES,
  EQ_PRESETS,
  type EQPresetName,
} from '../audio/AudioEngine';

interface EqualizerModalProps {
  open: boolean;
  bands: number[];
  activePreset: EQPresetName | 'Custom';
  onBandChange: (index: number, gainDb: number) => void;
  onSelectPreset: (preset: EQPresetName) => void;
  onClose: () => void;
}

function formatFreq(hz: number): string {
  return hz >= 1000 ? `${hz / 1000}k` : `${hz}`;
}

export const EqualizerModal: React.FC<EqualizerModalProps> = ({
  open,
  bands,
  activePreset,
  onBandChange,
  onSelectPreset,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const presetNames = Object.keys(EQ_PRESETS) as EQPresetName[];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="10-Band Equalizer"
        className="obsidian-glass w-full max-w-xl rounded-2xl p-5 shadow-2xl border border-white/[0.12] space-y-5"
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-cyan-400/15 border border-cyan-400/25 flex items-center justify-center text-cyan-300">
              <SlidersHorizontal size={15} />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                10-Band Parametric Equalizer
              </h2>
              <p className="text-[11px] text-slate-400">
                Preset: <span className="text-cyan-300">{activePreset}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onSelectPreset('Flat')}
              title="Reset to Flat"
              className="px-2.5 py-1 rounded-lg text-[11px] text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center gap-1 transition-colors cursor-pointer"
            >
              <RotateCcw size={12} />
              Flat
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Equalizer"
              className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Preset Pills */}
        <div className="flex flex-wrap gap-1.5">
          {presetNames.map((preset) => {
            const active = activePreset === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onSelectPreset(preset)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-400/20 border-cyan-400/40 text-cyan-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:bg-white/[0.07]'
                }`}
              >
                {preset}
              </button>
            );
          })}
        </div>

        {/* 10 Vertical Band Sliders */}
        <div className="grid grid-cols-10 gap-2 pt-2 pb-1">
          {EQ_FREQUENCIES.map((freq, idx) => {
            const val = bands[idx] ?? 0;
            return (
              <div key={freq} className="flex flex-col items-center gap-2">
                <span className="text-[10px] text-cyan-300/90 tabular-nums font-mono">
                  {val > 0 ? `+${val.toFixed(1)}` : val.toFixed(1)}
                </span>

                <div className="h-32 flex items-center justify-center">
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={val}
                    onChange={(e) => onBandChange(idx, parseFloat(e.target.value))}
                    aria-label={`${formatFreq(freq)} Hz`}
                    className="w-28 -rotate-90 accent-cyan-400 cursor-pointer"
                  />
                </div>

                <span className="text-[10px] text-slate-400 font-mono">
                  {formatFreq(freq)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
