# ShingleScope

A mobile-first PWA that opens the device camera in a live viewfinder and applies real-time image processing to make hail impacts on asphalt shingles visually obvious. A long-press freezes the frame and runs an automatic impact-detection pass that annotates candidate craters with confidence-coded circles.

## Setup

```bash
npm install
npm run dev      # local dev — open https://<your-lan-ip>:<port> on a phone
npm run build    # production build to /dist
npm run preview  # preview the production build locally
```

> **HTTPS is required for camera access** on iOS Safari and Android Chrome. Vite's `npm run dev` works on `http://localhost`, but to test on a real device over LAN you'll need an HTTPS tunnel (e.g. `ngrok`, `cloudflared`) — or simply deploy and test against the Cloudflare Pages URL.

## Filter modes

Open the bottom panel to switch presets or fine-tune sliders.

| Preset         | Use case                                                |
| -------------- | ------------------------------------------------------- |
| Natural        | Reference baseline — undamaged shingle as the eye sees it |
| Hail Mode      | **Default**. Pushes contrast, drops saturation, cools brightness |
| High Contrast  | Maximum crater visibility for distant inspection        |
| Invert Scan    | Flips luminance — sometimes makes craters pop on dark granules |

Sliders apply live and persist across reloads. Double-tap any slider to reset it to the active preset's default.

## Tap-to-Analyze

1. **Long-press** the capture button (500 ms) to freeze the frame.
2. The detector scales the frame down to ≤ 960 px on the longest edge, runs a grayscale + contrast-stretch + Sobel + dark-blob clustering pipeline, and draws a circle at each candidate.
3. Tap an existing circle to remove it; tap empty space to add a manual annotation.
4. **Export** to download an annotated JPEG with timestamp + mode label. **Retake** returns to live mode.

A short tap (no long-press) captures a plain JPEG.

### Confidence colors

- 🟢 **Green** — high score: dark, round, strong edge ring
- 🟡 **Yellow** — medium: round but weaker edge contrast
- 🔴 **Red** — low: dark blob, irregular shape (manual review)

## Calibration

The detector cannot tell pixel sizes from real-world inches without a reference. The `Calibrate` button starts a one-time procedure:

1. Place a US **quarter** flat on a shingle.
2. Tap `Calibrate`, then tap the coin in the viewfinder.
3. The app measures the coin's diameter in pixels, divides by 0.955″ (a quarter's true diameter), and stores the resulting `pxPerInch` in `localStorage`.

Until calibrated, the detector skips the size filter (a banner reminds you). Tap `Recal` at any time to start over.

## PWA install

After deployment:

- **iOS Safari** — Share → Add to Home Screen. Launches in standalone mode (no browser chrome).
- **Android Chrome** — A native "Install app" prompt appears after a return visit, or trigger it from the browser menu.

The service worker (`/public/sw.js`) caches the app shell so the app launches offline after the first visit.

## InScope integration hook

`src/utils/exportAnnotated.js` currently downloads the annotated JPEG via `<a download>`. To attach captures to a property record in InScope instead, replace the download block at the bottom of `exportAnnotated()` with a `fetch(...)` `POST` that uploads the blob — there's a `// TODO: InScope upload hook` comment marking the spot.

## Deploying to Cloudflare Pages

This is a static build — no server, no backend.

1. Push the repo to GitHub.
2. In [pages.cloudflare.com](https://pages.cloudflare.com) → **Create a project → Connect to Git** → select this repo.
3. Build settings:

   | Setting                | Value             |
   | ---------------------- | ----------------- |
   | Framework preset       | Vite              |
   | Build command          | `npm run build`   |
   | Build output directory | `dist`            |
   | Node.js version        | 18 or 20          |

4. **Save and Deploy** — every push to `main` triggers a fresh deploy (~30–60 s).

Optional custom domain: Cloudflare Pages → your project → **Custom domains**.

## Project layout

```
src/
  components/
    Camera.jsx            # WebRTC viewfinder
    FilterControls.jsx    # Bottom-sheet slider/preset panel
    StatusBar.jsx         # Top mode/zoom HUD
    AnalysisOverlay.jsx   # Circle annotations on a canvas
  hooks/
    useCamera.js          # getUserMedia + zoom + orientation lifecycle
    useFilters.js         # Filter params, presets, CSS string, persistence
    useCircleDetect.js    # Detection wrapper + calibration
  utils/
    imageProcessing.js    # Grayscale, Sobel, blob detection (pure functions)
    exportAnnotated.js    # Annotated-JPEG compositing & download
  App.jsx                 # Top-level state machine (live ↔ analyze)
  main.jsx                # React mount + service-worker registration
public/
  manifest.json
  sw.js
  icon.svg
```

## Performance targets

Mid-tier mobile (iPhone 12 / similar Android) should meet:

| Metric                               | Target            |
| ------------------------------------ | ----------------- |
| CSS filter update latency            | < 16 ms           |
| Circle detection (frozen frame)      | < 800 ms          |
| Initial load over LTE                | < 2 s             |
| Memory                               | < 150 MB          |

The detector downscales any frame to a max of 960 × 540 before running, so detection cost is bounded regardless of camera resolution.
