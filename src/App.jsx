import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera as CameraIcon, RotateCcw, Download, X, Plus } from 'lucide-react';
import { Camera } from './components/Camera.jsx';
import { FilterControls } from './components/FilterControls.jsx';
import { StatusBar } from './components/StatusBar.jsx';
import { AnalysisOverlay } from './components/AnalysisOverlay.jsx';
import { useCamera } from './hooks/useCamera.js';
import { useFilters } from './hooks/useFilters.js';
import { useCircleDetect } from './hooks/useCircleDetect.js';
import { exportAnnotated, exportPlainCapture } from './utils/exportAnnotated.js';

const ZOOM_STEPS = [1, 1.5, 2];
const QUARTER_DIAMETER_INCHES = 0.955;

export default function App() {
  const {
    videoRef,
    streamActive,
    error,
    zoom,
    zoomCaps,
    setZoom,
    restartCamera,
  } = useCamera();
  const {
    presetKey,
    presetLabel,
    params,
    filterCSS,
    applyPreset,
    setParam,
    toggleInvert,
    resetFilters,
    resetParam,
  } = useFilters();
  const { analyze, analyzing, pxPerInch, setPxPerInch, measureAt } = useCircleDetect();

  const [analysisFrame, setAnalysisFrame] = useState(null);
  const [circles, setCircles] = useState([]);
  const [calibrating, setCalibrating] = useState(false);
  const [toast, setToast] = useState(null);
  const [videoDims, setVideoDims] = useState({ width: 0, height: 0 });

  const longPressRef = useRef(null);
  const analysisFrameRef = useRef(null);
  const toastTimerRef = useRef(null);

  // Track the frozen frame as an HTMLImageElement (used for export).
  useEffect(() => {
    if (!analysisFrame) {
      analysisFrameRef.current = null;
      return;
    }
    const img = new Image();
    img.src = analysisFrame.url;
    if (img.decode) {
      img.decode().catch(() => {});
    }
    analysisFrameRef.current = img;
  }, [analysisFrame]);

  const showToast = useCallback((text, ttl = 2200) => {
    setToast(text);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), ttl);
  }, []);

  const cycleZoom = useCallback(() => {
    const idx = ZOOM_STEPS.indexOf(Number(zoom.toFixed(1)));
    const next = ZOOM_STEPS[(idx + 1) % ZOOM_STEPS.length] ?? 1;
    setZoom(next);
  }, [zoom, setZoom]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    return canvas;
  }, [videoRef]);

  const handleQuickCapture = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      await exportPlainCapture(video);
      showToast('Captured');
    } catch {
      showToast('Capture failed');
    }
  }, [videoRef, showToast]);

  const enterAnalyze = useCallback(async () => {
    const frame = captureFrame();
    if (!frame) return;
    const url = frame.toDataURL('image/jpeg', 0.92);
    setAnalysisFrame({
      url,
      width: frame.width,
      height: frame.height,
    });
    const result = await analyze(frame);
    if (result?.circles) setCircles(result.circles);
  }, [captureFrame, analyze]);

  const exitAnalyze = useCallback(() => {
    setAnalysisFrame(null);
    setCircles([]);
  }, []);

  const handleExport = useCallback(async () => {
    const img = analysisFrameRef.current;
    if (!img) return;
    try {
      await exportAnnotated({
        source: img,
        circles,
        modeLabel: presetLabel,
      });
      showToast('Exported');
    } catch {
      showToast('Export failed');
    }
  }, [circles, presetLabel, showToast]);

  // Long-press handling for the capture button.
  const onCaptureDown = useCallback(() => {
    if (analysisFrame) return;
    if (longPressRef.current && longPressRef.current !== 'fired') {
      clearTimeout(longPressRef.current);
    }
    longPressRef.current = setTimeout(() => {
      longPressRef.current = 'fired';
      enterAnalyze();
    }, 500);
  }, [analysisFrame, enterAnalyze]);

  const onCaptureUp = useCallback(() => {
    const state = longPressRef.current;
    if (state === 'fired') {
      longPressRef.current = null;
      return;
    }
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
    if (calibrating) return;
    if (analysisFrame) return;
    handleQuickCapture();
  }, [analysisFrame, calibrating, handleQuickCapture]);

  const onCaptureCancel = useCallback(() => {
    if (longPressRef.current && longPressRef.current !== 'fired') {
      clearTimeout(longPressRef.current);
    }
    longPressRef.current = null;
  }, []);

  // Calibration: tap a coin in the viewfinder to set px/inch.
  const handleCalibrationTap = useCallback(
    (e) => {
      if (!calibrating) return;
      const video = videoRef.current;
      if (!video || !video.videoWidth) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      const scale = Math.max(
        rect.width / video.videoWidth,
        rect.height / video.videoHeight
      );
      const offsetX = (rect.width - video.videoWidth * scale) / 2;
      const offsetY = (rect.height - video.videoHeight * scale) / 2;
      const sx = (cx - offsetX) / scale;
      const sy = (cy - offsetY) / scale;

      const measurement = measureAt(video, sx, sy, 240);
      if (measurement?.diameterPx) {
        const ratio = measurement.diameterPx / QUARTER_DIAMETER_INCHES;
        setPxPerInch(ratio);
        showToast(`Calibrated: ${ratio.toFixed(0)} px/in`);
      } else {
        showToast('No coin detected — try again');
      }
      setCalibrating(false);
    },
    [calibrating, videoRef, measureAt, setPxPerInch, showToast]
  );

  const addCircle = useCallback((c) => setCircles((prev) => [...prev, c]), []);
  const removeCircle = useCallback(
    (id) => setCircles((prev) => prev.filter((c) => c.id !== id)),
    []
  );

  // Fallback CSS-zoom when hardware zoom is unsupported.
  const cssZoom = useMemo(() => (zoomCaps.supported ? 1 : zoom), [zoom, zoomCaps]);

  const sourceWidth = analysisFrame?.width || videoDims.width || 0;
  const sourceHeight = analysisFrame?.height || videoDims.height || 0;

  return (
    <div className="app">
      {error && (
        <div className="error-overlay" role="alert">
          <div className="error-card">
            <h2>Camera unavailable</h2>
            <p>{error.message}</p>
            <button type="button" className="primary-btn" onClick={restartCamera}>
              Try again
            </button>
          </div>
        </div>
      )}

      <div
        className="viewfinder-wrapper"
        onClick={calibrating ? handleCalibrationTap : undefined}
      >
        <Camera
          videoRef={videoRef}
          filterCSS={filterCSS}
          frozenFrameURL={analysisFrame?.url}
          zoomFallback={cssZoom}
          onMetadata={setVideoDims}
        />
        <AnalysisOverlay
          circles={circles}
          sourceWidth={sourceWidth}
          sourceHeight={sourceHeight}
          enabled={!!analysisFrame}
          onTapAdd={addCircle}
          onTapRemove={removeCircle}
        />
      </div>

      <StatusBar
        modeLabel={presetLabel}
        zoom={zoom}
        onCycleZoom={cycleZoom}
        calibrated={!!pxPerInch}
      />

      {!analysisFrame && (
        <FilterControls
          presetKey={presetKey}
          presetLabel={presetLabel}
          params={params}
          onApplyPreset={applyPreset}
          onSetParam={setParam}
          onResetParam={resetParam}
          onResetAll={resetFilters}
          onToggleInvert={toggleInvert}
        />
      )}

      {!analysisFrame && (
        <div className="capture-row">
          <button
            type="button"
            className={`aux-btn${calibrating ? ' is-active' : ''}`}
            onClick={() => {
              if (pxPerInch && !calibrating) {
                setPxPerInch(null);
                showToast('Calibration cleared');
                return;
              }
              setCalibrating((v) => !v);
              showToast(
                calibrating
                  ? 'Calibration cancelled'
                  : 'Tap a quarter on a shingle to calibrate'
              );
            }}
          >
            {calibrating ? 'Cancel' : pxPerInch ? 'Recal' : 'Calibrate'}
          </button>

          <button
            type="button"
            className="capture-btn"
            onPointerDown={onCaptureDown}
            onPointerUp={onCaptureUp}
            onPointerLeave={onCaptureCancel}
            onPointerCancel={onCaptureCancel}
            aria-label="Capture (long-press to analyze)"
            disabled={!streamActive || calibrating}
          >
            <CameraIcon size={26} strokeWidth={1.6} />
          </button>

          <div className="capture-hint" aria-hidden>
            <span>HOLD</span>
            <span>TO ANALYZE</span>
          </div>
        </div>
      )}

      {analysisFrame && (
        <div className="analyze-bar">
          <div className="analyze-info">
            <span className="impact-count">
              {analyzing
                ? 'Analyzing…'
                : `${circles.length} impact${circles.length === 1 ? '' : 's'}`}
            </span>
            <span className="analyze-hint">
              Tap circles to remove · Tap empty area to add
            </span>
          </div>
          <div className="analyze-actions">
            <button
              type="button"
              className="aux-btn"
              onClick={() => setCircles([])}
            >
              <X size={16} />
              <span>Clear</span>
            </button>
            <button type="button" className="aux-btn" onClick={exitAnalyze}>
              <RotateCcw size={16} />
              <span>Retake</span>
            </button>
            <button
              type="button"
              className="primary-btn"
              onClick={handleExport}
            >
              <Download size={16} />
              <span>Export</span>
            </button>
          </div>
        </div>
      )}

      {calibrating && (
        <div className="calibration-banner">
          <Plus size={16} />
          <span>Place a quarter on a shingle, then tap it.</span>
        </div>
      )}

      {!pxPerInch && !calibrating && !analysisFrame && (
        <div className="calibration-banner subtle">
          <span>Calibrate for accurate impact sizing.</span>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
