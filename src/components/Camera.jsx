import { forwardRef } from 'react';

export const Camera = forwardRef(function Camera(
  { videoRef, filterCSS, frozenFrameURL, zoomFallback = 1, onMetadata },
  rootRef
) {
  const transform = zoomFallback !== 1 ? `scale(${zoomFallback})` : undefined;
  const videoStyle = {
    filter: filterCSS,
    transform,
  };

  const handleMetadata = (e) => {
    const v = e.currentTarget;
    onMetadata?.({ width: v.videoWidth, height: v.videoHeight });
  };

  return (
    <div className="viewfinder" ref={rootRef}>
      {!frozenFrameURL && (
        <video
          ref={videoRef}
          className="viewfinder-video"
          style={videoStyle}
          autoPlay
          playsInline
          muted
          onLoadedMetadata={handleMetadata}
          onResize={handleMetadata}
        />
      )}
      {frozenFrameURL && (
        <img
          className="viewfinder-video"
          src={frozenFrameURL}
          alt="Frozen frame"
          style={{ filter: filterCSS }}
        />
      )}

      <div className="viewfinder-vignette" aria-hidden />
      <div className="viewfinder-crosshair" aria-hidden>
        <span className="line line-h" />
        <span className="line line-v" />
      </div>
    </div>
  );
});
