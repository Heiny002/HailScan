import { Crosshair } from 'lucide-react';

export function StatusBar({ modeLabel, zoom, onCycleZoom, calibrated }) {
  const zoomDisplay = `${zoom.toFixed(1)}×`;
  return (
    <div className="status-bar" role="banner">
      <div className="status-mode">
        <span className="status-dot" />
        <span>{modeLabel?.toUpperCase()}</span>
      </div>
      <div className="status-center" aria-hidden>
        <Crosshair size={18} strokeWidth={1.5} />
      </div>
      <div className="status-right">
        {!calibrated && <span className="status-calib">UNCAL</span>}
        <button
          type="button"
          className="status-zoom"
          onClick={onCycleZoom}
          aria-label="Cycle zoom"
        >
          {zoomDisplay}
        </button>
      </div>
    </div>
  );
}
