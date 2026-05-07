// Composite a frozen frame + circle annotations into a downloadable JPEG.
// TODO: InScope upload hook — replace the download with a POST to the
// property-record endpoint when integrating with InScope.

const CONFIDENCE_COLOR = {
  high: '#44ff88',
  medium: '#ffaa00',
  low: '#ff4444',
};

export async function exportAnnotated({ source, circles, modeLabel }) {
  if (!source) throw new Error('exportAnnotated: missing source');
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  if (!w || !h) throw new Error('exportAnnotated: source has no dimensions');

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);

  // Annotations.
  ctx.lineWidth = Math.max(3, Math.round(w / 540));
  ctx.font = `${Math.max(14, Math.round(w / 60))}px DM Mono, monospace`;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'center';

  circles.forEach((c, idx) => {
    const color = CONFIDENCE_COLOR[c.confidence] || '#e8ff47';
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.stroke();

    const labelY = c.y - c.radius - 6;
    ctx.fillText(String(idx + 1), c.x, labelY);
  });

  // Bottom-left label: timestamp + mode.
  const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const padding = Math.round(w / 80);
  const fontPx = Math.max(14, Math.round(w / 70));
  ctx.font = `${fontPx}px DM Mono, monospace`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const lines = [
    `${modeLabel?.toUpperCase() || 'SHINGLESCOPE'}`,
    `${stamp}`,
    `${circles.length} impact${circles.length === 1 ? '' : 's'}`,
  ];
  const lineH = fontPx * 1.25;
  const boxH = lineH * lines.length + padding;
  const boxY = h - boxH - padding;
  const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + padding * 2;

  ctx.fillStyle = 'rgba(10, 10, 10, 0.65)';
  ctx.fillRect(padding, boxY, boxW, boxH);
  ctx.fillStyle = '#e8ff47';
  lines.forEach((line, i) => {
    ctx.fillText(line, padding * 2, boxY + lineH * (i + 1));
  });

  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92)
  );
  if (!blob) throw new Error('exportAnnotated: failed to encode JPEG');

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shinglescope-${stamp.replace(/[^0-9]/g, '')}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return blob;
}

export async function exportPlainCapture(source) {
  const w = source.videoWidth || source.naturalWidth || source.width;
  const h = source.videoHeight || source.naturalHeight || source.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0, w, h);
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92)
  );
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shinglescope-${Date.now()}.jpg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return blob;
}
