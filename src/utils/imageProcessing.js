// Pure image-processing helpers used by the analyze pipeline.
// Operates on ImageData and plain typed arrays — no DOM dependencies.

const DETECT_MAX_DIM = 960;

export function computeDetectScale(srcW, srcH) {
  const longest = Math.max(srcW, srcH);
  if (longest <= DETECT_MAX_DIM) return 1;
  return DETECT_MAX_DIM / longest;
}

export function toGrayscale(imageData) {
  const { data, width, height } = imageData;
  const gray = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    gray[j] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
  }
  return { data: gray, width, height };
}

export function contrastStretch(gray) {
  const { data, width, height } = gray;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const range = Math.max(1, max - min);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < data.length; i++) {
    out[i] = ((data[i] - min) * 255) / range;
  }
  return { data: out, width, height };
}

export function sobelEdges(gray) {
  const { data, width, height } = gray;
  const out = new Uint8ClampedArray(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;
      const tl = data[idx - width - 1];
      const t = data[idx - width];
      const tr = data[idx - width + 1];
      const l = data[idx - 1];
      const r = data[idx + 1];
      const bl = data[idx + width - 1];
      const b = data[idx + width];
      const br = data[idx + width + 1];

      const gx = -tl - 2 * l - bl + tr + 2 * r + br;
      const gy = -tl - 2 * t - tr + bl + 2 * b + br;
      const mag = Math.min(255, Math.hypot(gx, gy) | 0);
      out[idx] = mag;
    }
  }
  return { data: out, width, height };
}

// Detect dark, roughly-circular regions ("impact craters") in a grayscale image.
// pxPerInch: optional calibration; when provided, results are filtered by size.
export function detectDarkBlobs(gray, edges, options = {}) {
  const { width, height, data } = gray;
  const cellSize = options.cellSize ?? 20;
  const cols = Math.floor(width / cellSize);
  const rows = Math.floor(height / cellSize);
  if (cols < 3 || rows < 3) return [];

  const cellMean = new Float32Array(cols * rows);
  const edgeMean = new Float32Array(cols * rows);

  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      let sum = 0;
      let edgeSum = 0;
      const x0 = cx * cellSize;
      const y0 = cy * cellSize;
      for (let yy = 0; yy < cellSize; yy++) {
        const row = (y0 + yy) * width;
        for (let xx = 0; xx < cellSize; xx++) {
          sum += data[row + x0 + xx];
          edgeSum += edges.data[row + x0 + xx];
        }
      }
      const count = cellSize * cellSize;
      cellMean[cy * cols + cx] = sum / count;
      edgeMean[cy * cols + cx] = edgeSum / count;
    }
  }

  // Flag cells significantly darker than their 8-neighbour mean.
  const flagged = new Uint8Array(cols * rows);
  for (let cy = 1; cy < rows - 1; cy++) {
    for (let cx = 1; cx < cols - 1; cx++) {
      const idx = cy * cols + cx;
      let neighbourSum = 0;
      let n = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          neighbourSum += cellMean[(cy + oy) * cols + (cx + ox)];
          n++;
        }
      }
      const neighbourMean = neighbourSum / n;
      // 15% darker than neighbours.
      if (cellMean[idx] < neighbourMean * 0.85) {
        flagged[idx] = 1;
      }
    }
  }

  // Cluster adjacent flagged cells (4-connected flood fill).
  const visited = new Uint8Array(cols * rows);
  const clusters = [];
  const stack = [];
  for (let cy = 0; cy < rows; cy++) {
    for (let cx = 0; cx < cols; cx++) {
      const idx = cy * cols + cx;
      if (!flagged[idx] || visited[idx]) continue;
      const cells = [];
      stack.push([cx, cy]);
      visited[idx] = 1;
      while (stack.length) {
        const [x, y] = stack.pop();
        cells.push([x, y]);
        const neighbours = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ];
        for (const [nx, ny] of neighbours) {
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const nIdx = ny * cols + nx;
          if (flagged[nIdx] && !visited[nIdx]) {
            visited[nIdx] = 1;
            stack.push([nx, ny]);
          }
        }
      }
      if (cells.length > 0) clusters.push(cells);
    }
  }

  const candidates = [];
  for (const cells of clusters) {
    if (cells.length < 1) continue;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let edgeAcc = 0;
    let darkAcc = 0;
    for (const [x, y] of cells) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      edgeAcc += edgeMean[y * cols + x];
      darkAcc += cellMean[y * cols + x];
    }
    const cellW = (maxX - minX + 1) * cellSize;
    const cellH = (maxY - minY + 1) * cellSize;
    const aspect = Math.max(cellW, cellH) / Math.max(1, Math.min(cellW, cellH));
    if (aspect > 1.6) continue;

    const cx = ((minX + maxX + 1) / 2) * cellSize;
    const cy = ((minY + maxY + 1) / 2) * cellSize;
    const radius = Math.max(cellW, cellH) / 2;
    const meanEdge = edgeAcc / cells.length;
    const meanDark = darkAcc / cells.length;

    // Reject vanishingly small noise blobs.
    if (radius < cellSize * 0.6) continue;

    if (options.pxPerInch) {
      const diameterIn = (radius * 2) / options.pxPerInch;
      if (diameterIn < 0.4 || diameterIn > 3.0) continue;
    }

    // Confidence: edge ring strength + relative darkness.
    const darknessScore = Math.max(0, 1 - meanDark / 180);
    const edgeScore = Math.min(1, meanEdge / 80);
    const score = darknessScore * 0.55 + edgeScore * 0.45;

    let confidence = 'low';
    if (score >= 0.55) confidence = 'high';
    else if (score >= 0.35) confidence = 'medium';

    candidates.push({
      x: cx,
      y: cy,
      radius,
      score,
      confidence,
    });
  }

  // Suppress duplicates: if two centroids are very close, keep the higher score.
  candidates.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const cand of candidates) {
    let dupe = false;
    for (const k of kept) {
      const dx = cand.x - k.x;
      const dy = cand.y - k.y;
      if (Math.hypot(dx, dy) < (cand.radius + k.radius) * 0.6) {
        dupe = true;
        break;
      }
    }
    if (!dupe) kept.push(cand);
  }

  return kept;
}
