import { useEffect, useRef } from 'react';

const CONFIDENCE_COLOR = {
  high: 'rgba(68, 255, 136, 0.95)',
  medium: 'rgba(255, 170, 0, 0.95)',
  low: 'rgba(255, 68, 68, 0.95)',
};

// Renders annotation circles over the viewfinder. Coordinates are in source
// (camera/frame) pixels; we scale into the canvas DOM size on draw.
export function AnalysisOverlay({
  circles,
  sourceWidth,
  sourceHeight,
  onTapAdd,
  onTapRemove,
  enabled,
}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !sourceWidth || !sourceHeight) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    // Fit-cover mapping: the video is rendered with object-fit: cover.
    const scale = Math.max(rect.width / sourceWidth, rect.height / sourceHeight);
    const offsetX = (rect.width - sourceWidth * scale) / 2;
    const offsetY = (rect.height - sourceHeight * scale) / 2;

    ctx.lineWidth = 2.5;
    ctx.font = '12px DM Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    circles.forEach((c, i) => {
      const x = c.x * scale + offsetX;
      const y = c.y * scale + offsetY;
      const r = c.radius * scale;
      const color = CONFIDENCE_COLOR[c.confidence] || 'rgba(232, 255, 71, 0.95)';
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(String(i + 1), x, y - r - 4);
    });
  }, [circles, sourceWidth, sourceHeight]);

  const handleClick = (e) => {
    if (!enabled || !sourceWidth || !sourceHeight) return;
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const scale = Math.max(rect.width / sourceWidth, rect.height / sourceHeight);
    const offsetX = (rect.width - sourceWidth * scale) / 2;
    const offsetY = (rect.height - sourceHeight * scale) / 2;
    const sx = (cx - offsetX) / scale;
    const sy = (cy - offsetY) / scale;

    // Hit test against existing circles first.
    for (let i = circles.length - 1; i >= 0; i--) {
      const c = circles[i];
      if (Math.hypot(c.x - sx, c.y - sy) <= c.radius) {
        onTapRemove?.(c.id);
        return;
      }
    }
    // Add a new manual annotation roughly the size of an average impact.
    const radius = Math.min(sourceWidth, sourceHeight) * 0.04;
    onTapAdd?.({
      id: `m-${Date.now()}`,
      x: sx,
      y: sy,
      radius,
      confidence: 'medium',
      score: 0,
      source: 'manual',
    });
  };

  return (
    <div
      ref={containerRef}
      className={`analysis-overlay${enabled ? ' is-interactive' : ''}`}
      onClick={handleClick}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}
