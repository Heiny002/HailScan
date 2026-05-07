import { useCallback, useEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'shinglescope.filters.v1';

export const PRESETS = {
  natural: {
    label: 'Natural',
    contrast: 100,
    brightness: 100,
    saturation: 100,
    blackPoint: 0,
    sharpness: 0,
    invert: false,
  },
  hailMode: {
    label: 'Hail Mode',
    contrast: 280,
    brightness: 90,
    saturation: 30,
    blackPoint: 25,
    sharpness: 60,
    invert: false,
  },
  highContrast: {
    label: 'High Contrast',
    contrast: 350,
    brightness: 80,
    saturation: 0,
    blackPoint: 35,
    sharpness: 40,
    invert: false,
  },
  invertScan: {
    label: 'Invert Scan',
    contrast: 250,
    brightness: 95,
    saturation: 0,
    blackPoint: 20,
    sharpness: 50,
    invert: true,
  },
};

export const PRESET_ORDER = ['natural', 'hailMode', 'highContrast', 'invertScan'];

const DEFAULT_PRESET = 'hailMode';

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

export const PARAM_RANGES = {
  contrast: { min: 100, max: 400, step: 1 },
  brightness: { min: 50, max: 150, step: 1 },
  saturation: { min: 0, max: 200, step: 1 },
  blackPoint: { min: 0, max: 50, step: 1 },
  sharpness: { min: 0, max: 100, step: 1 },
};

function loadInitial() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          presetKey: parsed.presetKey || DEFAULT_PRESET,
          params: { ...PRESETS[DEFAULT_PRESET], ...parsed.params },
        };
      }
    }
  } catch {
    // ignore
  }
  return {
    presetKey: DEFAULT_PRESET,
    params: { ...PRESETS[DEFAULT_PRESET] },
  };
}

export function buildFilterCSS(params) {
  const {
    contrast = 100,
    brightness = 100,
    saturation = 100,
    blackPoint = 0,
    invert = false,
  } = params || {};

  // Black point: lower brightness slightly while pushing contrast.
  const effBrightness = brightness - blackPoint * 0.5;
  const effContrast = contrast + blackPoint * 2;

  const parts = [
    `contrast(${effContrast}%)`,
    `brightness(${effBrightness}%)`,
    `saturate(${saturation}%)`,
  ];
  if (invert) parts.push('invert(100%)');
  return parts.join(' ');
}

export function useFilters() {
  const initial = useMemo(() => loadInitial(), []);
  const [presetKey, setPresetKey] = useState(initial.presetKey);
  const [params, setParams] = useState(initial.params);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ presetKey, params })
      );
    } catch {
      // ignore quota errors
    }
  }, [presetKey, params]);

  const setParam = useCallback((name, value) => {
    setParams((prev) => {
      const range = PARAM_RANGES[name];
      const next = range ? clamp(Number(value), range.min, range.max) : value;
      return { ...prev, [name]: next };
    });
    setPresetKey('custom');
  }, []);

  const toggleInvert = useCallback(() => {
    setParams((prev) => ({ ...prev, invert: !prev.invert }));
    setPresetKey('custom');
  }, []);

  const applyPreset = useCallback((key) => {
    const preset = PRESETS[key];
    if (!preset) return;
    setPresetKey(key);
    setParams({ ...preset });
  }, []);

  const resetFilters = useCallback(() => {
    applyPreset(DEFAULT_PRESET);
  }, [applyPreset]);

  const resetParam = useCallback(
    (name) => {
      const baseKey = PRESETS[presetKey] ? presetKey : DEFAULT_PRESET;
      const value = PRESETS[baseKey][name];
      setParams((prev) => ({ ...prev, [name]: value }));
    },
    [presetKey]
  );

  const filterCSS = useMemo(() => buildFilterCSS(params), [params]);

  const presetLabel = PRESETS[presetKey]?.label ?? 'Custom';

  return {
    presetKey,
    presetLabel,
    params,
    setParam,
    toggleInvert,
    applyPreset,
    resetFilters,
    resetParam,
    filterCSS,
  };
}
