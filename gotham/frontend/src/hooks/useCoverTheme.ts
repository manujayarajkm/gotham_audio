import { useEffect, useState } from 'react';

export interface CoverTheme {
  dominant: string;
  accent: string;
  dominantRgb: [number, number, number];
  accentRgb: [number, number, number];
}

const DEFAULT_THEME: CoverTheme = {
  dominant: 'rgb(34, 211, 238)',
  accent: 'rgb(245, 158, 11)',
  dominantRgb: [34, 211, 238],
  accentRgb: [245, 158, 11],
};

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function sampleCoverColors(img: HTMLImageElement): CoverTheme {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return DEFAULT_THEME;

  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size);

  interface Bucket {
    count: number;
    rSum: number;
    gSum: number;
    bSum: number;
    score: number;
  }

  const buckets = new Map<string, Bucket>();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const [, s, l] = rgbToHsl(r, g, b);
    // Ignore near-black and near-white pixels
    if (l < 0.12 || l > 0.9) continue;

    // Quantize to 16-step buckets
    const qr = r >> 4;
    const qg = g >> 4;
    const qb = b >> 4;
    const key = `${qr},${qg},${qb}`;

    const vibrancy = s * (1 - Math.abs(l - 0.52) * 1.3);
    const existing = buckets.get(key);
    if (existing) {
      existing.count += 1;
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.score += 1 + vibrancy * 4;
    } else {
      buckets.set(key, {
        count: 1,
        rSum: r,
        gSum: g,
        bSum: b,
        score: 1 + vibrancy * 4,
      });
    }
  }

  if (buckets.size === 0) return DEFAULT_THEME;

  const sorted = [...buckets.values()].sort((a, b) => b.score - a.score);
  const top = sorted[0];
  const domRgb: [number, number, number] = [
    Math.round(top.rSum / top.count),
    Math.round(top.gSum / top.count),
    Math.round(top.bSum / top.count),
  ];

  // Pick a distinct vibrant accent bucket
  let accRgb: [number, number, number] = DEFAULT_THEME.accentRgb;
  for (let i = 1; i < sorted.length; i++) {
    const b = sorted[i];
    const cr = Math.round(b.rSum / b.count);
    const cg = Math.round(b.gSum / b.count);
    const cb = Math.round(b.bSum / b.count);
    const dist = Math.hypot(cr - domRgb[0], cg - domRgb[1], cb - domRgb[2]);
    if (dist > 65) {
      accRgb = [cr, cg, cb];
      break;
    }
  }

  return {
    dominant: `rgb(${domRgb[0]}, ${domRgb[1]}, ${domRgb[2]})`,
    accent: `rgb(${accRgb[0]}, ${accRgb[1]}, ${accRgb[2]})`,
    dominantRgb: domRgb,
    accentRgb: accRgb,
  };
}

/**
 * Extracts dominant and vibrant accent colors from cover art using an offscreen canvas.
 */
export function useCoverTheme(artUrl?: string): CoverTheme {
  const [theme, setTheme] = useState<CoverTheme>(DEFAULT_THEME);

  useEffect(() => {
    if (!artUrl) {
      setTheme(DEFAULT_THEME);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        try {
          setTheme(sampleCoverColors(img));
        } catch {
          setTheme(DEFAULT_THEME);
        }
      }
    };
    img.onerror = () => {
      if (!cancelled) setTheme(DEFAULT_THEME);
    };
    img.src = artUrl;

    return () => {
      cancelled = true;
    };
  }, [artUrl]);

  return theme;
}
