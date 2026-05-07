import { useRef, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { PARAM_RANGES, PRESETS, PRESET_ORDER } from '../hooks/useFilters.js';

const SLIDER_DEFS = [
  { key: 'contrast', label: 'Contrast' },
  { key: 'brightness', label: 'Brightness' },
  { key: 'blackPoint', label: 'Black Point' },
  { key: 'sharpness', label: 'Sharpness' },
  { key: 'saturation', label: 'Saturation' },
];

export function FilterControls({
  presetKey,
  presetLabel,
  params,
  onApplyPreset,
  onSetParam,
  onResetParam,
  onResetAll,
  onToggleInvert,
}) {
  const [expanded, setExpanded] = useState(false);
  const lastTapRef = useRef({ key: null, ts: 0 });

  const handleSliderTap = (key) => {
    // eslint-disable-next-line react-hooks/purity -- runs in pointer event, not render
    const now = Date.now();
    if (lastTapRef.current.key === key && now - lastTapRef.current.ts < 300) {
      onResetParam(key);
      lastTapRef.current = { key: null, ts: 0 };
    } else {
      lastTapRef.current = { key, ts: now };
    }
  };

  return (
    <div className={`filter-panel${expanded ? ' is-expanded' : ''}`}>
      <button
        type="button"
        className="filter-handle"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="filter-handle-label">{presetLabel}</span>
        <ChevronDown
          size={16}
          className="filter-handle-chevron"
          style={{ transform: expanded ? 'rotate(0deg)' : 'rotate(180deg)' }}
        />
      </button>

      <div className="filter-body">
        <div className="preset-row" role="tablist">
          {PRESET_ORDER.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={presetKey === key}
              className={`preset-pill${presetKey === key ? ' is-active' : ''}`}
              onClick={() => onApplyPreset(key)}
            >
              {PRESETS[key].label}
            </button>
          ))}
        </div>

        <div className="slider-list">
          {SLIDER_DEFS.map(({ key, label }) => {
            const range = PARAM_RANGES[key];
            const value = params[key] ?? range.min;
            return (
              <label
                key={key}
                className="slider-row"
                onPointerDown={() => handleSliderTap(key)}
              >
                <span className="slider-label">
                  {label}
                  <span className="slider-value">{Math.round(value)}</span>
                </span>
                <input
                  type="range"
                  min={range.min}
                  max={range.max}
                  step={range.step}
                  value={value}
                  onChange={(e) => onSetParam(key, Number(e.target.value))}
                />
              </label>
            );
          })}

          <div className="slider-actions">
            <button
              type="button"
              className={`toggle-btn${params.invert ? ' is-on' : ''}`}
              onClick={onToggleInvert}
            >
              {params.invert ? 'Invert: ON' : 'Invert: OFF'}
            </button>
            <button type="button" className="reset-btn" onClick={onResetAll}>
              <RefreshCw size={14} />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
