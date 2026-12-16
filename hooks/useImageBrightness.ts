'use client';

import { useEffect, useState } from 'react';

export type SurfaceTone = 'dark' | 'light';

/**
 * Samples the region of an image where overlay text sits (left/bottom 60%)
 * and computes WCAG relative luminance to classify the image as 'dark' or 'light'.
 * Defaults safely to 'dark' (paired with a protective scrim) if CORS blocks pixel reads.
 */
export function useImageBrightness(
  imageUrl?: string | null,
  fallback: SurfaceTone = 'dark'
): SurfaceTone {
  const [tone, setTone] = useState<SurfaceTone>(fallback);

  useEffect(() => {
    if (!imageUrl) {
      setTone(fallback);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        const width = 48;
        const height = 32;
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(img, 0, 0, width, height);

        // Sample the left 60% of the image where hero/banner typography sits
        const sampleWidth = Math.floor(width * 0.6);
        const { data } = ctx.getImageData(0, 0, sampleWidth, height);

        let totalLuminance = 0;
        const pixelCount = data.length / 4;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255;
          const g = data[i + 1] / 255;
          const b = data[i + 2] / 255;
          // WCAG relative luminance
          totalLuminance += 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }

        const avgLuminance = totalLuminance / Math.max(1, pixelCount);
        setTone(avgLuminance > 0.52 ? 'light' : 'dark');
      } catch {
        // Cross-origin image without CORS headers: keep safe dark scrim + white text
        setTone(fallback);
      }
    };

    img.onerror = () => {
      if (!cancelled) setTone(fallback);
    };

    img.src = imageUrl;

    return () => {
      cancelled = true;
    };
  }, [imageUrl, fallback]);

  return tone;
}