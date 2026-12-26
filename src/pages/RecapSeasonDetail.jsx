import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../services/api.js';
import { getYouTubeThumbnail } from '../utils/youtube.js';
import RecapMascot from '../components/RecapMascot.jsx';
import SponsorProfileModal from '../components/SponsorProfileModal.jsx';
import { applyPageMetadata, formatTwoDigits, resetPageMetadata } from '../utils/seo.js';

export const RecapSeasonDetail = () => {
  const { slug } = useParams();
  const playerSectionRef = useRef(null);

  const [season, setSeason] = useState(null);
  const [videos, setVideos] = useState([]);
  const [sponsors, setSponsors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);

  const [activeVideoId, setActiveVideoId] = useState(null);
  const [embedFallback, setEmbedFallback] = useState(false);
  const [brokenImages, setBrokenImages] = useState({});
  const [selectedSponsor, setSelectedSponsor] = useState(null);

  useEffect(() => {
    let mounted = true;

    async function loadSeasonExperience() {
      if (!slug) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setNotFound(false);
        setError(null);
        setEmbedFallback(false);
        setSelectedSponsor(null);

        const seasonData = await api.getRecapSeason(slug);
        if (!mounted) return;
        setSeason(seasonData);

        const [videosRes, sponsorsRes] = await Promise.allSettled([
          api.getRecapSeasonVideos(slug),
          api.getRecapSeasonSponsors(slug)
        ]);

        if (!mounted) return;

        const loadedVideos = videosRes.status === 'fulfilled' && Array.isArray(videosRes.value)
          ? videosRes.value.filter((v) => v.status === 'published')
          : [];
        const loadedSponsors = sponsorsRes.status === 'fulfilled' && Array.isArray(sponsorsRes.value)
          ? sponsorsRes.value
          : [];

        setVideos(loadedVideos);
        setSponsors(loadedSponsors);

        // Prioritize admin-designated featured video, else first published episode
        const preferredFeaturedId = seasonData?.featuredVideoId || seasonData?.featuredVideo?.id;
        const featuredMatch = loadedVideos.find((v) => (v.id || v._id) === preferredFeaturedId)
          || loadedVideos.find((v) => v.isFeatured)
          || loadedVideos[0];

        setActiveVideoId(featuredMatch?.id || featuredMatch?._id || null);
      } catch (err) {
        if (!mounted) return;
        if (err?.status === 404) {
          setNotFound(true);
        } else {
          console.error('Failed to load season page:', err);
          setError('Unable to load this season right now.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSeasonExperience();
    return () => {
      mounted = false;
    };
  }, [slug]);

  const featuredVideo = useMemo(() => {
    if (!videos.length) return null;
    const targetId = season?.featuredVideoId || season?.featuredVideo?.id;
    return videos.find((v) => (v.id || v._id) === targetId)
      || videos.find((v) => v.isFeatured)
      || videos[0]
      || null;
  }, [videos, season]);

  const activeIndex = useMemo(() => {
    if (!videos.length) return -1;
    const idx = videos.findIndex((v) => (v.id || v._id) === activeVideoId);
    return idx >= 0 ? idx : 0;
  }, [videos, activeVideoId]);

  const activeVideo = activeIndex >= 0 ? videos[activeIndex] : null;
  const isPlayingFeatured = Boolean(
    activeVideo && featuredVideo && (activeVideo.id || activeVideo._id) === (featuredVideo.id || featuredVideo._id)
  );

  // SEO + Video JSON-LD
  useEffect(() => {
    if (!season) {
      resetPageMetadata();
      return;
    }

    const winnerPart = season.winner?.name ? ` • Winner: ${season.winner.name}` : '';
    const pageTitle = `${season.title}${winnerPart} | Recap | House of Humour`;
    const pageDesc = season.description
      || season.winner?.bio
      || `Watch Season ${season.seasonNumber} performances, featured highlights, and sponsors of House of Humour.`;
    const ogImg = activeVideo?.thumbnail
      || (activeVideo?.youtubeVideoId ? getYouTubeThumbnail(activeVideo.youtubeVideoId) : '')
      || season.winner?.characterImage
      || season.bannerImage
      || season.coverImage
      || '/HoH.jpg';

    applyPageMetadata({ title: pageTitle, description: pageDesc, ogImage: ogImg });

    const existingScript = document.getElementById('hoh-recap-jsonld');
    if (existingScript) existingScript.remove();

    if (activeVideo?.title && activeVideo?.youtubeVideoId) {
      const thumb = activeVideo.thumbnail || getYouTubeThumbnail(activeVideo.youtubeVideoId);
      const schema = {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        name: activeVideo.title,
        description: activeVideo.description || pageDesc,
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
      resetPageMetadata();
      const cleanup = document.getElementById('hoh-recap-jsonld');
      if (cleanup) cleanup.remove();
    };
  }, [season, activeVideo]);

  const handleSelectVideo = (video, { scroll = true } = {}) => {
    const id = video.id || video._id;
    setActiveVideoId(id);
    setEmbedFallback(false);
    if (scroll && playerSectionRef.current) {
      playerSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleStepEpisode = (delta) => {
    if (videos.length < 2 || activeIndex < 0) return;
    const nextIdx = activeIndex + delta;
    if (nextIdx >= 0 && nextIdx < videos.length) {
      handleSelectVideo(videos[nextIdx], { scroll: false });
    }
  };

  const markBrokenImage = (key) => {
    setBrokenImages((prev) => ({ ...prev, [key]: true }));
  };

  const activeVideoWatchUrl = activeVideo?.youtubeVideoId
    ? `https://www.youtube.com/watch?v=${activeVideo.youtubeVideoId}${season?.youtubePlaylistId ? `&list=${season.youtubePlaylistId}` : ''}`
    : season?.youtubePlaylistId
      ? `https://www.youtube.com/playlist?list=${season.youtubePlaylistId}`
      : '';

  const embedSrc = activeVideo?.youtubeVideoId
    ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(activeVideo.youtubeVideoId)}?rel=0&modestbranding=1`
    : (!loading && videos.length === 0 && season?.youtubePlaylistId)
      ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(season.youtubePlaylistId)}&rel=0`
      : '';

  if (loading) {
    return (
      <div className="page-wrapper recap-page">
        <div className="container">
          <div className="loading-card text-center">
            <div className="spinner-border" />
            <p>Loading season archive...</p>
          </div>
        </div>
      </div>
    );
  }

  if (notFound || error || !season) {
    return (
      <div className="page-wrapper recap-page">
        <div className="container">
          <div className="empty-event-card text-center" style={{ marginTop: '24px' }}>
            <span className="material-symbols-outlined" style={{ fontSize: '48px', color: error ? 'var(--red)' : 'var(--orange)' }}>
              {error ? 'cloud_off' : 'search_off'}
            </span>
            <h3>{error ? 'Unable to load season' : 'Season not found'}</h3>
            <p>{error || 'This recap season is either not published yet or does not exist.'}</p>
            <div className="notfound-actions" style={{ marginTop: '20px' }}>
              <Link to="/recap" className="btn btn-primary btn-sm">
                BACK TO ALL SEASONS
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const seasonId = season.id || season._id;
  const winnerCharImg = season.winner?.characterImage || season.characterImage || '';
  const winnerAnimAsset = season.winner?.animatedAsset || '';
  const winnerName = season.winner?.name || '';
  const winnerBio = season.winner?.bio || '';
  const hasWinnerArtwork = Boolean((winnerAnimAsset || winnerCharImg) && !brokenImages[`character-${seasonId}`]);
  const bannerBgSrc =
    season.bannerImage ||
    (season.coverImage && season.coverImage !== winnerCharImg ? season.coverImage : '');
  const showBannerBg = Boolean(bannerBgSrc && !brokenImages[`banner-${seasonId}`]);

  return (
    <div className="page-wrapper recap-page season-detail-page">
      <div className="container">
        {/* Back Breadcrumb */}
        <div className="season-back-bar">
          <Link to="/recap" className="season-back-link">
            <span className="material-symbols-outlined">arrow_back</span>
            <span>ALL SEASONS</span>
          </Link>
        </div>

        {/* SECTION A – WINNER INTRODUCTION HERO */}
        <section
          className={`season-banner-card season-hero-intro ${hasWinnerArtwork ? 'has-character' : ''}`}
          aria-label="Season Winner Introduction"
        >
          {showBannerBg && (
            <img
              src={bannerBgSrc}
              alt={`${season.title} backdrop`}
              className="season-banner-bg"
              loading="lazy"
              onError={() => markBrokenImage(`banner-${seasonId}`)}
            />
          )}
          <div className="season-banner-overlay" />

          <div className="season-banner-inner">
            <div className="season-banner-content">
              <div className="season-banner-meta">
                <span className="season-num-pill">
                  SEASON {formatTwoDigits(season.seasonNumber)}
                </span>
                {season.year && (
                  <span className="season-year-pill">{season.year}</span>
                )}
                <span className="season-year-pill">
                  {videos.length} {videos.length === 1 ? 'Episode' : 'Episodes'}
                </span>
                {sponsors.length > 0 && (
                  <span className="season-year-pill">
                    {sponsors.length} {sponsors.length === 1 ? 'Partner' : 'Partners'}
                  </span>
                )}
              </div>

              <h1 className="season-banner-title">{season.title}</h1>

              {winnerName && (
                <div className="season-hero-winner-box">
                  <span className="season-winner-label">
                    <span className="material-symbols-outlined">emoji_events</span>
                    <span>SEASON CHAMPION</span>
                  </span>
                  <h2 className="season-hero-winner-name">{winnerName}</h2>
                </div>
              )}

              {season.description && (
                <p className="season-banner-desc">{season.description}</p>
              )}

              {winnerBio && (
                <p className="season-winner-bio">{winnerBio}</p>
              )}

              {season.youtubePlaylistId && (
                <a
                  href={`https://www.youtube.com/playlist?list=${season.youtubePlaylistId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary btn-sm season-yt-link"
                >
                  <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>playlist_play</span>
                  <span>OPEN YOUTUBE PLAYLIST</span>
                </a>
              )}
            </div>

            {hasWinnerArtwork && (
              <div className="season-banner-character-wrap">
                <RecapMascot
                  src={winnerCharImg || winnerAnimAsset}
                  characterImage={winnerCharImg}
                  animatedAsset={winnerAnimAsset}
                  alt={winnerName ? `${winnerName} — ${season.title}` : `${season.title} winner character`}
                  variant="banner"
                  loading="eager"
                  onError={() => markBrokenImage(`character-${seasonId}`)}
                />
              </div>
            )}
          </div>
        </section>

        {/* SECTION B – MAIN FEATURED VIDEO PLAYER */}
        <section
          ref={playerSectionRef}
          className="season-featured-section"
          aria-label="Featured Season Player"
        >
          {videos.length === 0 && !season.youtubePlaylistId ? (
            <div className="empty-event-card text-center">
              <span className="material-symbols-outlined" style={{ fontSize: '44px', color: 'var(--orange)' }}>
                video_library
              </span>
              <h3>Episodes coming soon.</h3>
              <p>No videos have been published for {season.title} yet.</p>
            </div>
          ) : (
            <div className="recap-player-column season-featured-player-card">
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
                      <p>The video owner may have disabled embedding or the clip is restricted.</p>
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
                    title={activeVideo?.title || season.title}
                    loading="lazy"
                    allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                    onError={() => setEmbedFallback(true)}
                  />
                )}
              </div>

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
                  {featuredVideo && !isPlayingFeatured && (
                    <button
                      type="button"
                      className="btn btn-outline btn-xs"
                      onClick={() => handleSelectVideo(featuredVideo, { scroll: false })}
                    >
                      <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>star</span>
                      <span>BACK TO FEATURED</span>
                    </button>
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

              {activeVideo ? (
                <div className="recap-active-meta">
                  <div className="recap-active-badges">
                    {isPlayingFeatured && (
                      <span className="featured-video-badge">
                        <span className="material-symbols-outlined">star</span>
                        <span>FEATURED VIDEO</span>
                      </span>
                    )}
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
                  <h2 className="recap-active-title">{activeVideo.title}</h2>
                  {activeVideo.description && (
                    <p className="recap-active-desc">{activeVideo.description}</p>
                  )}
                </div>
              ) : (
                <div className="recap-active-meta">
                  <h2 className="recap-active-title">{season.title} Playlist</h2>
                  {season.description && (
                    <p className="recap-active-desc">{season.description}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* SECTION C – COMPLETE SEASON PLAYLIST */}
        {videos.length > 0 && (
          <section className="season-moments-section" aria-label="Season Video Playlist">
            <div className="season-section-header">
              <div>
                <span className="section-eyebrow">COMPLETE SEASON PLAYLIST</span>
                <h2 className="season-section-title">RELIVE THE MOMENTS</h2>
              </div>
              <span className="season-section-count">
                {videos.length} {videos.length === 1 ? 'Episode' : 'Episodes'}
              </span>
            </div>

            <div className="season-moments-grid">
              {videos.map((video) => {
                const vid = video.id || video._id;
                const isPlaying = (activeVideo?.id || activeVideo?._id) === vid;
                const isSeasonFeatured = featuredVideo && (featuredVideo.id || featuredVideo._id) === vid;
                const thumbKey = `vid-${vid}`;
                const thumbSrc = !brokenImages[thumbKey]
                  ? (video.thumbnail || getYouTubeThumbnail(video.youtubeVideoId))
                  : '';

                return (
                  <article
                    key={vid}
                    className={`moment-card ${isPlaying ? 'active' : ''}`}
                    onClick={() => handleSelectVideo(video)}
                  >
                    <div className="moment-card-thumb">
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

                      <div className="moment-thumb-badges">
                        <span className="episode-pill">EP {formatTwoDigits(video.episodeNumber)}</span>
                        {isSeasonFeatured && (
                          <span className="featured-mini-badge">
                            <span className="material-symbols-outlined">star</span>
                            <span>FEATURED</span>
                          </span>
                        )}
                      </div>

                      {video.duration && (
                        <span className="playlist-duration-tag">{video.duration}</span>
                      )}
                    </div>

                    <div className="moment-card-body">
                      <div className="moment-card-meta">
                        {video.category && (
                          <span className="category-pill">{video.category}</span>
                        )}
                        {isPlaying && (
                          <span className="playlist-playing-indicator">
                            <span className="material-symbols-outlined">graphic_eq</span>
                            <span>NOW PLAYING</span>
                          </span>
                        )}
                      </div>
                      <h3 className="moment-card-title">{video.title}</h3>
                      {video.description && (
                        <p className="moment-card-desc">{video.description}</p>
                      )}
                      <div className="moment-card-footer">
                        <button
                          type="button"
                          className={`btn btn-sm ${isPlaying ? 'btn-primary' : 'btn-secondary'}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectVideo(video);
                          }}
                        >
                          <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>
                            {isPlaying ? 'pause_circle' : 'play_arrow'}
                          </span>
                          <span>{isPlaying ? 'PLAYING NOW' : 'PLAY VIDEO'}</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* SECTION D – SEASON-SPECIFIC SPONSORS */}
        <section className="season-sponsors-section" aria-label="Season Partners and Sponsors">
          <div className="season-section-header">
            <div>
              <span className="section-eyebrow">SEASON PARTNERS</span>
              <h2 className="season-section-title">POWERED BY OUR PARTNERS</h2>
            </div>
            {sponsors.length > 0 && (
              <span className="season-section-count">
                {sponsors.length} {sponsors.length === 1 ? 'Partner' : 'Partners'}
              </span>
            )}
          </div>

          {sponsors.length === 0 ? (
            <div className="empty-event-card text-center">
              <span className="material-symbols-outlined" style={{ fontSize: '40px', color: 'var(--gray)' }}>
                handshake
              </span>
              <h3>No season partners assigned yet</h3>
              <p>Partners and sponsors supporting {season.title} will appear here once linked in the admin dashboard.</p>
            </div>
          ) : (
            <div className="sponsors-grid season-sponsors-grid">
              {sponsors.map((sponsor) => (
                <article
                  key={sponsor.assignmentId || sponsor.id}
                  className="sponsor-card season-sponsor-card"
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedSponsor(sponsor)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedSponsor(sponsor);
                    }
                  }}
                >
                  <div className="sponsor-logo-box">
                    {sponsor.logo ? (
                      <img
                        src={sponsor.logo}
                        alt={`${sponsor.name} logo`}
                        className="sponsor-logo-img"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                          const fb = e.currentTarget.parentElement.querySelector('.sponsor-logo-fallback');
                          if (fb) fb.style.display = 'flex';
                        }}
                      />
                    ) : null}
                    <div
                      className="sponsor-logo-fallback"
                      style={{ display: sponsor.logo ? 'none' : 'flex' }}
                    >
                      <span>{sponsor.name.slice(0, 2).toUpperCase()}</span>
                    </div>
                  </div>

                  <div className="sponsor-info">
                    {sponsor.sponsorTier && (
                      <span className="season-sponsor-tier-pill">{sponsor.sponsorTier}</span>
                    )}
                    <h3 className="sponsor-name">{sponsor.name}</h3>
                    {sponsor.shortDescription && (
                      <p className="sponsor-description">{sponsor.shortDescription}</p>
                    )}

                    <button
                      type="button"
                      className="sponsor-website-link sponsor-explore-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSponsor(sponsor);
                      }}
                    >
                      <span>Explore Brand</span>
                      <span className="material-symbols-outlined">arrow_outward</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Individual Sponsor Profile Modal */}
      <SponsorProfileModal
        sponsor={selectedSponsor}
        seasonTitle={season.title}
        onClose={() => setSelectedSponsor(null)}
      />
    </div>
  );
};

export default RecapSeasonDetail;
