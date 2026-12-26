import React, { useState, useEffect } from 'react';
import { getYouTubeId } from '../utils/youtube.js';

export const VideoCard = ({ video }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [thumbQuality, setThumbQuality] = useState('maxresdefault');

  const videoId = video?.youtubeUrl ? getYouTubeId(video.youtubeUrl) : null;

  useEffect(() => {
    setIsPlaying(false);
    setThumbQuality('maxresdefault');
  }, [videoId, video?.thumbnail]);

  if (!video || !video.youtubeUrl) return null;

  if (!videoId) {
    return (
      <div className="empty-event-card text-center">
        <p>Video currently unavailable.</p>
      </div>
    );
  }

  const customThumb = video.thumbnail?.trim();
  const thumbUrl = customThumb || `https://img.youtube.com/vi/${videoId}/${thumbQuality}.jpg`;
  const youtubeWatchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0&modestbranding=1`;

  const fallbackThumbQuality = () => {
    if (customThumb) return;
    setThumbQuality((prev) => (prev === 'maxresdefault' ? 'hqdefault' : prev));
  };

  return (
    <article className="featured-video-card">
      <div className="featured-video-stage">
        {isPlaying ? (
          <iframe
            src={embedUrl}
            title={video.title || 'Featured House of Humour Video'}
            className="featured-video-iframe"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <div
            className="featured-video-thumb-wrap"
            onClick={() => setIsPlaying(true)}
            role="button"
            tabIndex="0"
            aria-label={`Play video: ${video.title || 'House of Humour Video'}`}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsPlaying(true);
              }
            }}
          >
            <img
              src={thumbUrl}
              alt={video.title || 'Featured House of Humour Video'}
              className="featured-video-img"
              loading="eager"
              onLoad={(e) => {
                if (!customThumb && thumbQuality === 'maxresdefault' && e.currentTarget.naturalWidth <= 120) {
                  setThumbQuality('hqdefault');
                }
              }}
              onError={fallbackThumbQuality}
            />

            <div className="featured-video-overlay-bar" aria-hidden="true">
              <span className="featured-pill-tag">
                <span className="material-symbols-outlined">local_fire_department</span>
                <span>FEATURED SHOW</span>
              </span>
              <span className="featured-pill-hint">
                <span className="material-symbols-outlined">play_circle</span>
                <span>TAP TO WATCH</span>
              </span>
            </div>

            <div className="video-play-badge" aria-hidden="true">
              <span className="material-symbols-outlined">play_arrow</span>
            </div>
          </div>
        )}
      </div>

      <div className="featured-video-footer">
        <div className="featured-video-meta">
          <span className="featured-video-kicker">
            {isPlaying ? 'NOW STREAMING' : 'ON THE HOH STAGE'}
          </span>
          <h2 className="featured-video-title">
            {video.title || 'FEATURED AUDITION'}
          </h2>
        </div>

        <div className="featured-video-actions">
          <button
            type="button"
            className={`btn btn-sm ${isPlaying ? 'btn-secondary' : 'btn-primary'}`}
            onClick={() => setIsPlaying((prev) => !prev)}
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>
              {isPlaying ? 'stop_circle' : 'play_arrow'}
            </span>
            <span>{isPlaying ? 'CLOSE PLAYER' : 'PLAY HERE'}</span>
          </button>

          <a
            href={youtubeWatchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary btn-sm"
          >
            <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>smart_display</span>
            <span>YOUTUBE</span>
          </a>
        </div>
      </div>
    </article>
  );
};

export default VideoCard;
