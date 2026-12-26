import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api.js';
import RecapMascot from '../components/RecapMascot.jsx';
import { applyPageMetadata, formatTwoDigits, resetPageMetadata } from '../utils/seo.js';

export const Recap = () => {
  const navigate = useNavigate();
  const [seasons, setSeasons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [brokenImages, setBrokenImages] = useState({});

  useEffect(() => {
    let mounted = true;

    async function loadSeasons() {
      try {
        setLoading(true);
        setError(null);
        const data = await api.getRecapSeasons();
        if (!mounted) return;
        const list = (Array.isArray(data) ? data : []).filter((s) => s.status === 'published');
        setSeasons(list);
      } catch (err) {
        if (mounted) {
          console.error('Failed to load recap seasons:', err);
          setError('Unable to load recap seasons right now.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSeasons();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    applyPageMetadata({
      title: 'Relive the Journey | Season Archive & Winners | House of Humour',
      description: 'Every season has a story. Every winner has a legacy. Revisit the unforgettable moments of House of Humour.',
      ogImage: seasons[0]?.winner?.characterImage || seasons[0]?.characterImage || seasons[0]?.coverImage || '/HoH.jpg'
    });

    return () => resetPageMetadata();
  }, [seasons]);

  const markBrokenImage = (key) => {
    setBrokenImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div className="page-wrapper recap-page">
      <div className="container">
        <header className="page-header text-center">
          <span className="section-eyebrow">DIGITAL SEASON ARCHIVE</span>
          <h1 className="page-title">RELIVE THE JOURNEY</h1>
          <p className="page-subtitle">
            Every season has a story. Every winner has a legacy. Revisit the unforgettable moments of House of Humour.
          </p>
        </header>

        {loading ? (
          <section className="recap-skeleton-section" aria-label="Loading seasons">
            <div className="recap-landing-grid">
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
        ) : error ? (
          <div className="empty-event-card text-center">
            <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--red)' }}>
              cloud_off
            </span>
            <h3>Recap archive temporarily unavailable.</h3>
            <p>{error}</p>
          </div>
        ) : seasons.length === 0 ? (
          <div className="empty-event-card text-center">
            <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--orange)' }}>
              movie_filter
            </span>
            <h3>Season archives coming soon.</h3>
            <p>
              Winners, full stand-up sets, and season memories will appear here once published.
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
          <section className="recap-seasons-section" aria-label="House of Humour Seasons">
            <div className="recap-landing-grid">
              {seasons.map((season, index) => {
                const sid = season.id || season._id;
                const coverKey = `season-${sid}`;
                const winnerCharImg = season.winner?.characterImage || season.characterImage || '';
                const winnerAnimAsset = season.winner?.animatedAsset || '';
                const hasWinnerArt = Boolean(winnerAnimAsset || winnerCharImg);
                const visualSrc = winnerAnimAsset || winnerCharImg || season.coverImage;
                const showVisual = Boolean(visualSrc && !brokenImages[coverKey]);
                const useCharacterStage = Boolean(
                  showVisual && (hasWinnerArt || !season.coverImage)
                );

                return (
                  <article
                    key={sid}
                    className="season-card season-winner-card"
                    style={{ animationDelay: `${index * 90}ms` }}
                    onClick={() => navigate(`/recap/${season.slug}`)}
                  >
                    <div
                      className={`season-card-media ${useCharacterStage ? 'has-character' : ''}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Enter ${season.title}`}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/recap/${season.slug}`);
                        }
                      }}
                    >
                      {showVisual ? (
                        useCharacterStage ? (
                          <RecapMascot
                            src={winnerCharImg || season.coverImage}
                            characterImage={winnerCharImg}
                            animatedAsset={winnerAnimAsset}
                            alt={season.winner?.name ? `${season.winner.name} — ${season.title}` : season.title}
                            variant="card"
                            loading="eager"
                            onError={() => markBrokenImage(coverKey)}
                          />
                        ) : (
                          <img
                            src={visualSrc}
                            alt={season.title}
                            className="season-card-img"
                            loading="lazy"
                            onError={() => markBrokenImage(coverKey)}
                          />
                        )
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
                      {season.winner?.name && (
                        <div className="season-winner-tag">
                          <span className="material-symbols-outlined">emoji_events</span>
                          <span>WINNER: {season.winner.name}</span>
                        </div>
                      )}
                      <h2 className="season-card-title">{season.title}</h2>
                      {season.description && (
                        <p className="season-card-desc">{season.description}</p>
                      )}

                      <div className="season-card-footer">
                        <div className="season-card-metrics">
                          <span className="season-video-count">
                            <span className="material-symbols-outlined">smart_display</span>
                            <span>
                              {season.videoCount || 0} {season.videoCount === 1 ? 'Video' : 'Videos'}
                            </span>
                          </span>
                        </div>

                        <Link
                          to={`/recap/${season.slug}`}
                          className="btn btn-primary btn-sm"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <span>VIEW SEASON</span>
                          <span className="material-symbols-outlined" style={{ fontSize: '15px' }}>arrow_forward</span>
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default Recap;
