import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_CONSTRAINTS = {
  video: {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
  },
  audio: false,
};

export function useCamera() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const trackRef = useRef(null);

  const [streamActive, setStreamActive] = useState(false);
  const [error, setError] = useState(null);
  const [orientation, setOrientation] = useState(0);
  const [zoom, setZoomState] = useState(1);
  const [zoomCaps, setZoomCaps] = useState({ min: 1, max: 1, step: 0.1, supported: false });

  const stopCamera = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    streamRef.current = null;
    trackRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStreamActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError({
        code: 'unsupported',
        message: "Your browser doesn't support camera access. Try Chrome or Safari.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia(DEFAULT_CONSTRAINTS);
      streamRef.current = stream;

      const [track] = stream.getVideoTracks();
      trackRef.current = track;

      // Try focusMode if supported (separate apply to avoid breaking the whole stream).
      try {
        const caps = track.getCapabilities?.() ?? {};
        if (caps.focusMode?.includes?.('continuous')) {
          await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] });
        }
        if (caps.zoom) {
          setZoomCaps({
            min: caps.zoom.min ?? 1,
            max: caps.zoom.max ?? 1,
            step: caps.zoom.step ?? 0.1,
            supported: true,
          });
        }
      } catch {
        // best-effort
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        await videoRef.current.play().catch(() => {});
      }

      track.addEventListener('ended', () => {
        setStreamActive(false);
        setError({
          code: 'disconnected',
          message: 'Camera disconnected. Tap to reconnect.',
        });
      });

      setStreamActive(true);
    } catch (err) {
      const name = err?.name ?? '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError({
          code: 'permission',
          message: 'Camera access required. Enable it in your browser settings.',
        });
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setError({
          code: 'no-camera',
          message: 'No rear camera detected. Connect a camera or try a different device.',
        });
      } else {
        setError({
          code: 'unknown',
          message: err?.message || 'Could not access the camera.',
        });
      }
      setStreamActive(false);
    }
  }, []);

  const restartCamera = useCallback(async () => {
    stopCamera();
    await startCamera();
  }, [startCamera, stopCamera]);

  const setZoom = useCallback(
    async (value) => {
      const track = trackRef.current;
      const next = Math.min(Math.max(value, zoomCaps.min), zoomCaps.max || value);
      setZoomState(next);
      if (track && zoomCaps.supported) {
        try {
          await track.applyConstraints({ advanced: [{ zoom: next }] });
        } catch {
          // fall through to CSS scale
        }
      }
    },
    [zoomCaps]
  );

  // Lifecycle: kick off camera once on mount.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- async start triggers state via callbacks
    startCamera();
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Orientation
  useEffect(() => {
    const handleOrientation = () => {
      const angle =
        (typeof screen !== 'undefined' && screen.orientation?.angle) ??
        window.orientation ??
        0;
      setOrientation(angle);
    };
    handleOrientation();
    window.addEventListener('orientationchange', handleOrientation);
    if (screen?.orientation?.addEventListener) {
      screen.orientation.addEventListener('change', handleOrientation);
    }
    return () => {
      window.removeEventListener('orientationchange', handleOrientation);
      if (screen?.orientation?.removeEventListener) {
        screen.orientation.removeEventListener('change', handleOrientation);
      }
    };
  }, []);

  // Recover when the page becomes visible again (auto-pause on iOS background).
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !streamRef.current) {
        startCamera();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [startCamera]);

  return {
    videoRef,
    canvasRef,
    streamActive,
    error,
    orientation,
    zoom,
    zoomCaps,
    setZoom,
    stopCamera,
    restartCamera,
  };
}
