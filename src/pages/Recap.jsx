import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { getYouTubeThumbnail } from '../utils/youtube.js';

const DEFAULT_TITLE = "House of Humour (HoH) | India's Biggest Stand-Up Comedy Talent Hunt";
const DEFAULT_DESC = "House of Humour is India's premier stand-up comedy talent hunt. Discover upcoming tour events, watch uncensored comedy sets, and apply to take the stage under the spotlight.";

function formatTwoDigits(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return num < 10 ? `0${num}` : String(num);
}

function setMetaTag(selector, attrName, attrValue, content) {
  let el = document.querySelector(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export const Recap = () => {
  const { slug: routeSlug } = useParams();
  const navigate = useNavigate();

  const [seasons, setSeasons] = useState([]);
  const [seasonsLoading, setSeasonsLoading] = useState(true);
  const [seasonsError, setSeasonsError] = useState(null);

  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videosError, setVideosError] = useState(null);

  const [activeVideoId, setActiveVideoId] = useState(null);
  const [embedFallback, setEmbedFallback] = useState(false);
  const [brokenImages, setBrokenImages] = useState({});

  // 1. Fetch published seasons once
  useEffect(() => {
    let mounted = true;

    async function loadSeasons() {
      try {
        setSeasonsLoading(true);
        setSeasonsError(null);
        const data = await api.getRecapSeasons();
        if (!mounted) return;
        const list = (Array.isArray(data) ? data : []).filter((s) => s.status === 'published');
        setSeasons(list);
      } catch (err) {
        if (mounted) {
          console.error('Failed to load recap seasons:', err);
          setSeasonsError('Unable to load recap seasons right now.');
        }
      } finally {
        if (mounted) setSeasonsLoading(false);
      }
    }

    loadSeasons();
    return () => {
      mounted = false;
    };
  }, []);

  // Determine selected season from URL param or default to first published season
  const selectedSeason = useMemo(() => {
    if (!seasons.length) return null;
    if (routeSlug) {
      const normalized = routeSlug.trim().toLowerCase();
      return seasons.find((s) => s.slug === normalized) || null;
    }
    return seasons[0];
  }, [seasons, routeSlug]);

  const invalidSlugRequested = Boolean(!seasonsLoading && routeSlug && seasons.length > 0 && !selectedSeason);

  // Sync URL cleanly when /recap loads with seasons and no explicit slug yet
  useEffect(() => {
    if (!seasonsLoading && !routeSlug && seasons.length > 0) {
      navigate(`/recap/${seasons[0].slug}`, { replace: true });
    }
  }, [seasonsLoading, routeSlug, seasons, navigate]);

  // 2. Fetch published videos ONLY for the currently selected season
  useEffect(() => {
    let mounted = true;

    async function loadSeasonVideos() {
      if (!selectedSeason) {
        setVideos([]);
        setActiveVideoId(null);
        return;
      }

      try {
        setVideosLoading(true);
        setVideosError(null);
        setEmbedFallback(false);
        const data = await api.getRecapSeasonVideos(selectedSeason.slug);
        if (!mounted) return;
        const list = (Array.isArray(data) ? data : []).filter((v) => v.status === 'published');
        setVideos(list);
        setActiveVideoId(list[0]?.id || list[0]?._id || null);
      } catch (err) {
        if (mounted) {
          console.error('Failed to load season videos:', err);
          setVideos([]);
          setActiveVideoId(null);
          setVideosError('Unable to load this season playlist right now.');
        }
      } finally {
        if (mounted) setVideosLoading(false);
      }
    }

    loadSeasonVideos();
    return () => {
      mounted = false;
    };
  }, [selectedSeason?.slug]);

  const activeIndex = useMemo(() => {
    if (!videos.length) return -1;
    const idx = videos.findIndex((v) => (v.id || v._id) === activeVideoId);
    return idx >= 0 ? idx : 0;
  }, [videos, activeVideoId]);

  const activeVideo = activeIndex >= 0 ? videos[activeIndex] : null;

  // 3. SEO Metadata + JSON-LD structured data for active video
  useEffect(() => {
    const pageTitle = selectedSeason
      ? `${selectedSeason.title} | Relive the Laughter | House of Humour`
      : 'Relive the Laughter | Recap | House of Humour';
    const pageDesc = selectedSeason?.description
      || 'Explore the unforgettable performances, moments and memories from every season of House of Humour.';
    const ogImg = activeVideo?.thumbnail
      || (activeVideo?.youtubeVideoId ? getYouTubeThumbnail(activeVideo.youtubeVideoId) : '')
      || selectedSeason?.bannerImage
      || selectedSeason?.coverImage
      || '/HoH.jpg';

    document.title = pageTitle;
    setMetaTag('meta[name="description"]', 'name', 'description', pageDesc);
    setMetaTag('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    setMetaTag('meta[property="og:description"]', 'property', 'og:description', pageDesc);
    setMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImg);

    const existingScript = document.getElementById('hoh-recap-jsonld');
    if (existingScript) existingScript.remove();

    if (activeVideo?.title && activeVideo?.youtubeVideoId) {
      const thumb = activeVideo.thumbnail || getYouTubeThumbnail(activeVideo.youtubeVideoId);
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: activeVideo.title,
        description: activeVideo.description || selectedSeason?.description || pageDesc,
        thumbnailUrl: thumb ? [thumb] : undefined,
        uploadDate: activeVideo.publishedAt || activeVideo.createdAt || undefined,
        embedUrl: `https://www.youtube.com/embed/${activeVideo.youtubeVideoId}`
      };

      const script = document.createElement('script');
      script.id = 'hoh-recap-jsonld';
      script.type = 'application/ld+json';
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
    }

    return () => {
      document.title = DEFAULT_TITLE;
      setMetaTag('meta[name="description"]', 'name', 'description', DEFAULT_DESC);
      setMetaTag('meta[property="og:title"]', 'property', 'og:title', DEFAULT_TITLE);
      setMetaTag('meta[property="og:description"]', 'property', 'og:description', DEFAULT_DESC);
      setMetaTag('meta[property="og:image"]', 'property', 'og:image', '/HoH.jpg');
      const cleanupScript = document.getElementById('hoh-recap-jsonld');
      if (cleanupScript) cleanupScript.remove();
    };
  }, [selectedSeason, activeVideo]);

  const handleSelectSeason = (season) => {
    if (!season) return;
    if (selectedSeason?.slug === season.slug) return;
    navigate(`/recap/${season.slug}`);
  };

  const handleSelectVideo = (video) => {
    const id = video.id || video._id;
    setActiveVideoId(id);
    setEmbedFallback(false);
  };

  const handleStepEpisode = (delta) => {
    if (videos.length < 2 || activeIndex < 0) return;
    const nextIdx = activeIndex + delta;
    if (nextIdx >= 0 && nextIdx < videos.length) {
      handleSelectVideo(videos[nextIdx]);
    }
  };

  const markBrokenImage = (key) => {
    setBrokenImages((prev) => ({ ...prev, [key]: true }));
  };

  const activeVideoWatchUrl = activeVideo?.youtubeVideoId
    ? `https://www.youtube.com/watch?v=${activeVideo.youtubeVideoId}${selectedSeason?.youtubePlaylistId ? `&list=${selectedSeason.youtubePlaylistId}` : ''}`
    : selectedSeason?.youtubePlaylistId
      ? `https://www.youtube.com/playlist?list=${selectedSeason.youtubePlaylistId}`
      : '';

  const embedSrc = activeVideo?.youtubeVideoId
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.youtubeVideoId)}?rel=0&modestbranding=1`
    : (!videosLoading && videos.length === 0 && selectedSeason?.youtubePlaylistId)
      ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(selectedSeason.youtubePlaylistId)}&rel=0`
      : '';

  return (
    <div className="page-wrapper recap-page">
      <div className="container">
        {/* Hero Header */}
        <header className="page-header text-center">
          <span className="section-eyebrow">SEASON-WISE ARCHIVE</span>
          <h1 className="page-title">RELIVE THE LAUGHTER</h1>
          <p className="page-subtitle">
            Explore the unforgettable performances, moments and memories from every season of House of Humour.
          </p>
        </header>

        {/* Loading Seasons Skeleton */}
        {seasonsLoading ? (
          <section className="recap-skeleton-section" aria-label="Loading seasons">
            <div className="recap-seasons-strip">
              {[1, 2, 3].map((n) => (
                <div key={n} className="season-card skeleton-card">
                  <div className="skeleton-media" />
                  <div className="skeleton-line skeleton-line-sm" />
                  <div className="skeleton-line skeleton-line-lg" />
                  <div className="skeleton-line skeleton-line-md" />
                </div>
              ))}
            </div>
          </section>
        ) : seasonsError ? (
          <div className="empty-event-card text-center">
            <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--red)' }}>
              cloud_off
            </span>
            <h3>Recaps temporarily unavailable.</h3>
            <p>{seasonsError}</p>
          </div>
        ) : seasons.length === 0 ? (
          <div className="empty-event-card text-center">
            <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--orange)' }}>
              movie_filter
            </span>
            <h3>Recap seasons coming soon.</h3>
            <p>
              Season highlights, full stand-up sets, and comic memories will appear here once published.
            </p>
            <div className="notfound-actions" style={{ marginTop: '22px' }}>
              <Link to="/participate" className="btn btn-primary btn-sm">
                PARTICIPATE
              </Link>
              <Link to="/tickets" className="btn btn-secondary btn-sm">
                GET TICKETS
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Season Selection Cards */}
            <section className="recap-seasons-section" aria-label="Select Season">
              <div className="recap-seasons-strip">
                {seasons.map((season) => {
                  const sid = season.id || season._id;
                  const isActive = selectedSeason && (selectedSeason.id || selectedSeason._id) === sid;
                  const coverKey = `season-${sid}`;
                  const showCover = Boolean(season.coverImage && !brokenImages[coverKey]);

                  return (
                    <article
                      key={sid}
                      className={`season-card ${isActive ? 'active' : ''}`}
                      onClick={() => handleSelectSeason(season)}
                    >
                      <div className="season-card-media">
                        {showCover ? (
                          <img
                            src={season.coverImage}
                            alt={season.title}
                            className="season-card-img"
                            loading="lazy"
                            onError={() => markBrokenImage(coverKey)}
                          />
                        ) : (
                          <div className="season-card-fallback">
                            <span className="season-fallback-num">
                              S{formatTwoDigits(season.seasonNumber)}
                            </span>
                          </div>
                        )}
                        <div className="season-card-badges">
                          <span className="season-num-pill">
                            SEASON {formatTwoDigits(season.seasonNumber)}
                          </span>
                          {season.year && (
                            <span className="season-year-pill">{season.year}</span>
                          )}
                        </div>
                      </div>

                      <div className="season-card-body">
                        <h2 className="season-card-title">{season.title}</h2>
                        {season.description && (
                          <p className="season-card-desc">{season.description}</p>
                        )}
                        <div className="season-card-footer">
                          <span className="season-video-count">
                            <span className="material-symbols-outlined">smart_display</span>
                            <span>
                              {season.videoCount || 0} {season.videoCount === 1 ? 'Video' : 'Videos'}
                            </span>
                          </span>

                          <button
                            type="button"
                            className={`btn btn-sm ${isActive ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSelectSeason(season);
                            }}
                          >
                            {isActive ? 'WATCHING' : 'WATCH SEASON'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Invalid Season Slug Fallback */}
            {invalidSlugRequested ? (
              <div className="empty-event-card text-center" style={{ marginTop: '24px' }}>
                <span className="material-symbols-outlined" style={{ fontSize: '44px', color: 'var(--yellow)' }}>
                  search_off
                </span>
                <h3>Season not found.</h3>
                <p>This season either does not exist or is not published yet.</p>
                <div className="notfound-actions" style={{ marginTop: '18px' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => handleSelectSeason(seasons[0])}
                  >
                    GO TO {seasons[0].title}
                  </button>
                </div>
              </div>
            ) : selectedSeason && (
              <section className="recap-workspace" aria-label={selectedSeason.title}>
                {/* Selected Season Banner / Info */}
                <div className="season-banner-card">
                  {(selectedSeason.bannerImage || selectedSeason.coverImage) && !brokenImages[`banner-${selectedSeason.id || selectedSeason._id}`] && (
                    <img
                      src={selectedSeason.bannerImage || selectedSeason.coverImage}
                      alt={`${selectedSeason.title} banner`}
                      className="season-banner-bg"
                      loading="lazy"
                      onError={() => markBrokenImage(`banner-${selectedSeason.id || selectedSeason._id}`)}
                    />
                  )}
                  <div className="season-banner-overlay" />
                  <div className="season-banner-content">
                    <div className="season-banner-meta">
                      <span className="season-num-pill">
                        SEASON {formatTwoDigits(selectedSeason.seasonNumber)}
                      </span>
                      {selectedSeason.year && (
                        <span className="season-year-pill">{selectedSeason.year}</span>
                      )}
                      <span className="season-year-pill">
                        {videos.length} {videos.length === 1 ? 'Episode' : 'Episodes'}
                      </span>
                    </div>
                    <h2 className="season-banner-title">{selectedSeason.title}</h2>
                    {selectedSeason.description && (
                      <p className="season-banner-desc">{selectedSeason.description}</p>
                    )}
                    {selectedSeason.youtubePlaylistId && (
                      <a
                        href={`https://www.youtube.com/playlist?list=${selectedSeason.youtubePlaylistId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm season-yt-link"
                      >
                        <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>playlist_play</span>
                        <span>OPEN YOUTUBE PLAYLIST</span>
                      </a>
                    )}
                  </div>
                </div>

                {/* Loading Playlist Skeleton */}
                {videosLoading ? (
                  <div className="recap-player-layout">
                    <div className="recap-player-column">
                      <div className="recap-player-frame skeleton-media" />
                      <div className="recap-active-meta">
                        <div className="skeleton-line skeleton-line-sm" />
                        <div className="skeleton-line skeleton-line-lg" />
                        <div className="skeleton-line skeleton-line-md" />
                      </div>
                    </div>
                    <div className="recap-playlist-column">
                      {[1, 2, 3, 4].map((n) => (
                        <div key={n} className="playlist-item skeleton-row">
                          <div className="playlist-thumb skeleton-media" />
                          <div style={{ flex: 1 }}>
                            <div className="skeleton-line skeleton-line-sm" />
                            <div className="skeleton-line skeleton-line-lg" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : videosError ? (
                  <div className="empty-event-card text-center">
                    <p>{videosError}</p>
                  </div>
                ) : videos.length === 0 && !selectedSeason.youtubePlaylistId ? (
                  <div className="empty-event-card text-center">
                    <span className="material-symbols-outlined" style={{ fontSize: '44px', color: 'var(--orange)' }}>
                      video_library
                    </span>
                    <h3>Playlist episodes coming soon.</h3>
                    <p>No episodes have been published for {selectedSeason.title} yet.</p>
                  </div>
                ) : (
                  <div className="recap-player-layout">
                    {/* LEFT / TOP: YouTube Video Player + Details */}
                    <div className="recap-player-column">
                      <div className="recap-player-frame">
                        {embedFallback || !embedSrc ? (
                          <div className="recap-embed-fallback">
                            {activeVideo && (
                              <img
                                src={activeVideo.thumbnail || getYouTubeThumbnail(activeVideo.youtubeVideoId)}
                                alt={activeVideo.title}
                                className="recap-fallback-bg"
                              />
                            )}
                            <div className="recap-fallback-content text-center">
                              <span className="material-symbols-outlined" style={{ fontSize: '44px', color: 'var(--orange)' }}>
                                smart_display
                              </span>
                              <h3>Playback unavailable in embedded player</h3>
                              <p>
                                The video owner may have disabled embedding or the clip is restricted.
                              </p>
                              {activeVideoWatchUrl && (
                                <a
                                  href={activeVideoWatchUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-primary btn-sm"
                                >
                                  WATCH ON YOUTUBE
                                </a>
                              )}
                            </div>
                          </div>
                        ) : (
                          <iframe
                            key={embedSrc}
                            src={embedSrc}
                            title={activeVideo?.title || selectedSeason.title}
                            loading="lazy"
                            allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                            onError={() => setEmbedFallback(true)}
                          />
                        )}
                      </div>

                      {/* Player Action Controls */}
                      <div className="recap-player-toolbar">
                        <div className="recap-step-controls">
                          {videos.length > 1 && (
                            <>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() => handleStepEpisode(-1)}
                                disabled={activeIndex <= 0}
                              >
                                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>skip_previous</span>
                                <span>PREV</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-xs"
                                onClick={() => handleStepEpisode(1)}
                                disabled={activeIndex >= videos.length - 1}
                              >
                                <span>NEXT</span>
                                <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>skip_next</span>
                              </button>
                            </>
                          )}
                        </div>

                        <div className="recap-toolbar-right">
                          {embedSrc && !embedFallback && (
                            <button
                              type="button"
                              className="btn-link-subtle"
                              onClick={() => setEmbedFallback(true)}
                            >
                              Video unavailable?
                            </button>
                          )}
                          {embedFallback && embedSrc && (
                            <button
                              type="button"
                              className="btn-link-subtle"
                              onClick={() => setEmbedFallback(false)}
                            >
                              Retry embed
                            </button>
                          )}
                          {activeVideoWatchUrl && (
                            <a
                              href={activeVideoWatchUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="video-link-tag"
                            >
                              <span>Watch on YouTube</span>
                              <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>open_in_new</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Active Episode Info */}
                      {activeVideo ? (
                        <div className="recap-active-meta">
                          <div className="recap-active-badges">
                            <span className="episode-pill">
                              EPISODE {formatTwoDigits(activeVideo.episodeNumber)}
                            </span>
                            {activeVideo.category && (
                              <span className="category-pill">{activeVideo.category}</span>
                            )}
                            {activeVideo.duration && (
                              <span className="duration-pill">{activeVideo.duration}</span>
                            )}
                          </div>
                          <h3 className="recap-active-title">{activeVideo.title}</h3>
                          {activeVideo.description && (
                            <p className="recap-active-desc">{activeVideo.description}</p>
                          )}
                        </div>
                      ) : (
                        <div className="recap-active-meta">
                          <h3 className="recap-active-title">{selectedSeason.title} Playlist</h3>
                          {selectedSeason.description && (
                            <p className="recap-active-desc">{selectedSeason.description}</p>
                          )}
                        </div>
                      )}
                    </div>

                    {/* RIGHT / BELOW: Scrollable Season Playlist */}
                    {videos.length > 0 && (
                      <aside className="recap-playlist-column" aria-label="Season Video Playlist">
                        <div className="playlist-header">
                          <h3>SEASON PLAYLIST</h3>
                          <span>{videos.length} {videos.length === 1 ? 'Video' : 'Videos'}</span>
                        </div>

                        <div className="playlist-scroll-list">
                          {videos.map((video) => {
                            const vid = video.id || video._id;
                            const isPlaying = (activeVideo?.id || activeVideo?._id) === vid;
                            const thumbKey = `vid-${vid}`;
                            const thumbSrc = !brokenImages[thumbKey]
                              ? (video.thumbnail || getYouTubeThumbnail(video.youtubeVideoId))
                              : '';

                            return (
                              <button
                                key={vid}
                                type="button"
                                className={`playlist-item ${isPlaying ? 'active' : ''}`}
                                onClick={() => handleSelectVideo(video)}
                                aria-current={isPlaying ? 'true' : undefined}
                              >
                                <div className="playlist-thumb">
                                  {thumbSrc ? (
                                    <img
                                      src={thumbSrc}
                                      alt={video.title}
                                      loading="lazy"
                                      onError={() => markBrokenImage(thumbKey)}
                                    />
                                  ) : (
                                    <div className="playlist-thumb-fallback">
                                      <span className="material-symbols-outlined">smart_display</span>
                                    </div>
                                  )}
                                  {video.duration && (
                                    <span className="playlist-duration-tag">{video.duration}</span>
                                  )}
                                </div>

                                <div className="playlist-item-info">
                                  <div className="playlist-item-top">
                                    <span className="playlist-ep-label">
                                      EP {formatTwoDigits(video.episodeNumber)}
                                    </span>
                                    {video.category && (
                                      <span className="playlist-cat-label">{video.category}</span>
                                    )}
                                  </div>
                                  <span className="playlist-item-title">{video.title}</span>
                                  {isPlaying && (
                                    <span className="playlist-playing-indicator">
                                      <span className="material-symbols-outlined">graphic_eq</span>
                                      <span>NOW PLAYING</span>
                                    </span>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </aside>
                    )}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Recap;
