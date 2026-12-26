import React, { useState, useEffect } from 'react';

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v)(\?.*)?$/i;

function isVideoMedia(url) {
  if (!url || typeof url !== 'string') return false;
  const clean = url.trim();
  return clean.startsWith('data:video/') || VIDEO_EXT_RE.test(clean);
}

function isRiggedSeason1Character(src) {
  if (!src || typeof src !== 'string') return false;
  const normalized = src.split('?')[0].toLowerCase();
  return normalized === '/season-1-character.png' || normalized.endsWith('/season-1-character.png');
}

/**
 * Renders winner character or animated artwork with smooth CSS motion and resilient fallbacks:
 * - Animated video (.mp4/.webm) -> looping muted inline video with character image poster/fallback
 * - Season 1 mascot PNG -> articulated arm-wave + "HI!" animation rig
 * - Animated WebP/GIF or uploaded static PNG -> smooth floating stage animation
 */
export const RecapMascot = ({
  src,
  characterImage,
  animatedAsset,
  alt,
  variant = 'card',
  loading = 'eager',
  onError
}) => {
  const [videoFailed, setVideoFailed] = useState(false);
  const [rigBroken, setRigBroken] = useState(false);

  const staticSrc = (characterImage || src || '').trim();
  const animSrc = (animatedAsset || '').trim();

  useEffect(() => {
    setVideoFailed(false);
    setRigBroken(false);
  }, [staticSrc, animSrc]);

  const effectiveSrc = !videoFailed && animSrc ? animSrc : staticSrc;

  if (!effectiveSrc) return null;

  if (!videoFailed && animSrc && isVideoMedia(animSrc)) {
    return (
      <div className={`recap-mascot-stage recap-mascot-${variant} is-media`}>
        <video
          src={animSrc}
          poster={staticSrc || undefined}
          autoPlay
          loop
          muted
          playsInline
          aria-label={alt}
          className="recap-mascot-layer recap-mascot-video"
          onError={() => {
            if (staticSrc) {
              setVideoFailed(true);
            } else if (onError) {
              onError();
            }
          }}
        />
      </div>
    );
  }

  const useRig = !rigBroken && isRiggedSeason1Character(effectiveSrc);
  if (!useRig) {
    return (
      <div className={`recap-mascot-stage recap-mascot-${variant} is-float`}>
        <img
          src={effectiveSrc}
          alt={alt}
          className={`recap-mascot-layer recap-mascot-static ${variant === 'banner' ? 'season-banner-character' : 'season-card-img is-character'}`}
          loading={loading}
          onError={onError}
        />
      </div>
    );
  }

  const basePath = effectiveSrc.replace(/season-1-character\.png(\?.*)?$/i, '');

  return (
    <div className={`recap-mascot-stage recap-mascot-${variant} is-rigged`}>
      <div className="recap-mascot-hi-bubble" aria-hidden="true">
        <span className="recap-mascot-hi-emoji">👋</span>
        <span className="recap-mascot-hi-text">HI!</span>
      </div>

      <div className="recap-mascot-rig">
        <img
          src={`${basePath}season-1-character-body.png`}
          alt={alt}
          className="recap-mascot-layer recap-mascot-body"
          loading={loading}
          onError={() => setRigBroken(true)}
        />

        <div className="recap-mascot-upperarm">
          <img
            src={`${basePath}season-1-character-upperarm.png`}
            alt=""
            aria-hidden="true"
            className="recap-mascot-layer"
            loading={loading}
            onError={() => setRigBroken(true)}
          />
          <div className="recap-mascot-forearm">
            <img
              src={`${basePath}season-1-character-forearm.png`}
              alt=""
              aria-hidden="true"
              className="recap-mascot-layer"
              loading={loading}
              onError={() => setRigBroken(true)}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default RecapMascot;
