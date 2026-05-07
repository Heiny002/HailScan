import { useCallback, useState } from 'react';
import {
  computeDetectScale,
  contrastStretch,
  detectDarkBlobs,
  sobelEdges,
  toGrayscale,
} from '../utils/imageProcessing.js';

const CALIBRATION_KEY = 'shinglescope.calibration.v1';

function loadCalibration() {
  try {
    const raw = localStorage.getItem(CALIBRATION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.pxPerInch === 'number') return parsed.pxPerInch;
    }
  } catch {
    // ignore
  }
  return null;
}

export function useCircleDetect() {
  const [analyzing, setAnalyzing] = useState(false);
  const [pxPerInch, setPxPerInchState] = useState(loadCalibration);

  const setPxPerInch = useCallback((value) => {
    setPxPerInchState(value);
    try {
      if (value == null) localStorage.removeItem(CALIBRATION_KEY);
      else localStorage.setItem(CALIBRATION_KEY, JSON.stringify({ pxPerInch: value }));
    } catch {
      // ignore
    }
  }, []);

  // Run detection on a source <video> or <canvas>/HTMLImageElement-like element.
  // Returns { circles, sourceWidth, sourceHeight, detectScale }.
  const analyze = useCallback(
    async (source) => {
      if (!source) return null;
      setAnalyzing(true);
      try {
        const srcW = source.videoWidth || source.naturalWidth || source.width;
        const srcH = source.videoHeight || source.naturalHeight || source.height;
        if (!srcW || !srcH) return null;

        const scale = computeDetectScale(srcW, srcH);
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);

        const gray = toGrayscale(imageData);
        const stretched = contrastStretch(gray);
        const edges = sobelEdges(stretched);
        const detected = detectDarkBlobs(stretched, edges, {
          cellSize: 20,
          pxPerInch: pxPerInch ? pxPerInch * scale : undefined,
        });

        // Scale back to source coordinates so callers can render against full-res.
        const inv = 1 / scale;
        const circles = detected.map((c, i) => ({
          id: `c-${Date.now()}-${i}`,
          x: c.x * inv,
          y: c.y * inv,
          radius: c.radius * inv,
          confidence: c.confidence,
          score: c.score,
          source: 'auto',
        }));

        return {
          circles,
          sourceWidth: srcW,
          sourceHeight: srcH,
          detectScale: scale,
        };
      } finally {
        setAnalyzing(false);
      }
    },
    [pxPerInch]
  );

  // Convenience for calibration: detect the largest dark blob within a
  // small region around a tap and return its pixel diameter.
  const measureAt = useCallback((source, tapX, tapY, regionPx = 220) => {
    if (!source) return null;
    const srcW = source.videoWidth || source.naturalWidth || source.width;
    const srcH = source.videoHeight || source.naturalHeight || source.height;
    if (!srcW || !srcH) return null;

    const scale = computeDetectScale(srcW, srcH);
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(source, 0, 0, w, h);
    const imageData = ctx.getImageData(0, 0, w, h);

    const gray = toGrayscale(imageData);
    const stretched = contrastStretch(gray);
    const edges = sobelEdges(stretched);
    const blobs = detectDarkBlobs(stretched, edges, { cellSize: 16 });

    const tapXScaled = tapX * scale;
    const tapYScaled = tapY * scale;
    const region = regionPx * scale;
    let best = null;
    for (const b of blobs) {
      const dx = b.x - tapXScaled;
      const dy = b.y - tapYScaled;
      if (Math.hypot(dx, dy) > region) continue;
      if (!best || b.radius > best.radius) best = b;
    }
    if (!best) return null;
    return { diameterPx: (best.radius * 2) / scale };
  }, []);

  return {
    analyze,
    analyzing,
    pxPerInch,
    setPxPerInch,
    measureAt,
  };
}
