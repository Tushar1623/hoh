import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../services/api.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { getYouTubeId, getYouTubePlaylistId, getYouTubeThumbnail } from '../utils/youtube.js';

const VIDEO_CATEGORIES = ['Performance', 'Crowd Work', 'Highlights', 'Finals', 'Backstage', 'Promo'];

function slugifySeason(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Reusable image input supporting either external URL or 5MB local file upload.
 */
function MediaInput({ label, value, onChange, placeholder, fallbackPreview = '' }) {
  const [mode, setMode] = useState(() => (value?.startsWith('data:') ? 'upload' : 'url'));

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, WebP, SVG).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('Image file size exceeds 5MB. Please choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => onChange(ev.target.result);
    reader.readAsDataURL(file);
  };

  const previewSrc = value?.trim() || fallbackPreview;

  return (
    <div className="form-group">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <label style={{ margin: 0 }}>{label}</label>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className={`btn btn-xs ${mode === 'url' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('url')}
          >
            Image URL
          </button>
          <button
            type="button"
            className={`btn btn-xs ${mode === 'upload' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setMode('upload')}
          >
            File Upload
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <input
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="admin-file-input"
        />
      ) : (
        <input
          type="url"
          placeholder={placeholder}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {previewSrc && (
        <div className="admin-logo-preview-box">
          <img
            src={previewSrc}
            alt={`${label} preview`}
            className="admin-logo-preview-img"
            style={{ borderRadius: '6px' }}
          />
          {value && (
            <button
              type="button"
              className="btn btn-outline-danger btn-xs"
              onClick={() => onChange('')}
            >
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export const Recaps = () => {
  const [activeTab, setActiveTab] = useState('seasons'); // 'seasons' | 'videos'
  const [seasons, setSeasons] = useState([]);
  const [seasonsLoading, setSeasonsLoading] = useState(true);

  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);

  const [editingSeason, setEditingSeason] = useState(null);
  const [slugTouched, setSlugTouched] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [draggedVideoId, setDraggedVideoId] = useState(null);

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  useEscapeKey(Boolean(editingSeason || editingVideo), () => {
    setEditingSeason(null);
    setEditingVideo(null);
  });

  function showNotice(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  }

  useEffect(() => {
    loadSeasons();
  }, []);

  async function loadSeasons(preferredId = null) {
    try {
      setSeasonsLoading(true);
      const data = await api.getAdminRecapSeasons();
      const list = Array.isArray(data) ? data : [];
      setSeasons(list);
      setSelectedSeasonId((prev) => {
        if (preferredId && list.some((s) => (s.id || s._id) === preferredId)) return preferredId;
        if (prev && list.some((s) => (s.id || s._id) === prev)) return prev;
        return list[0]?.id || list[0]?._id || '';
      });
    } catch (err) {
      console.error('Failed to load recap seasons:', err);
    } finally {
      setSeasonsLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedSeasonId) {
      setVideos([]);
      return;
    }
    loadSeasonVideos(selectedSeasonId);
  }, [selectedSeasonId]);

  async function loadSeasonVideos(seasonId) {
    try {
      setVideosLoading(true);
      const data = await api.getAdminRecapSeasonVideos(seasonId);
      setVideos(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load season videos:', err);
      setVideos([]);
    } finally {
      setVideosLoading(false);
    }
  }

  const selectedSeason = useMemo(
    () => seasons.find((s) => (s.id || s._id) === selectedSeasonId) || null,
    [seasons, selectedSeasonId]
  );

  /* ---------------- Season Handlers ---------------- */
  const handleAddSeason = () => {
    const nextNum = seasons.length > 0
      ? Math.max(...seasons.map((s) => Number(s.seasonNumber) || 0)) + 1
      : 1;
    const nextOrder = seasons.length > 0
      ? Math.max(...seasons.map((s) => Number(s.displayOrder) || 0)) + 1
      : 1;

    setSlugTouched(false);
    setEditingSeason({
      id: '',
      seasonNumber: nextNum,
      title: `House of Humour - Season ${nextNum}`,
      slug: `season-${nextNum}`,
      description: '',
      year: new Date().getFullYear(),
      coverImage: '',
      bannerImage: '',
      youtubePlaylistId: '',
      status: 'published',
      displayOrder: nextOrder
    });
  };

  const handleEditSeason = (season) => {
    setSlugTouched(true);
    setEditingSeason({
      id: season.id || season._id,
      seasonNumber: season.seasonNumber ?? 1,
      title: season.title || '',
      slug: season.slug || '',
      description: season.description || '',
      year: season.year ?? '',
      coverImage: season.coverImage || '',
      bannerImage: season.bannerImage || '',
      youtubePlaylistId: season.youtubePlaylistId || '',
      status: season.status || 'published',
      displayOrder: season.displayOrder ?? 0
    });
  };

  const handleSaveSeason = async (e) => {
    e.preventDefault();
    if (!editingSeason.title.trim()) {
      return alert('Please enter a season title.');
    }
    if (editingSeason.youtubePlaylistId.trim() && !getYouTubePlaylistId(editingSeason.youtubePlaylistId)) {
      return alert('Please enter a valid YouTube playlist URL or playlist ID.');
    }

    try {
      setSaving(true);
      const payload = {
        seasonNumber: Number(editingSeason.seasonNumber),
        title: editingSeason.title.trim(),
        slug: editingSeason.slug.trim() || `season-${editingSeason.seasonNumber}`,
        description: editingSeason.description.trim(),
        year: editingSeason.year === '' ? null : Number(editingSeason.year),
        coverImage: editingSeason.coverImage.trim(),
        bannerImage: editingSeason.bannerImage.trim(),
        youtubePlaylistId: editingSeason.youtubePlaylistId.trim(),
        status: editingSeason.status,
        displayOrder: Number(editingSeason.displayOrder) || 0
      };

      let saved;
      if (editingSeason.id) {
        saved = await api.updateRecapSeason(editingSeason.id, payload);
        showNotice(`Season "${saved.title}" updated.`);
      } else {
        saved = await api.createRecapSeason(payload);
        showNotice(`Season "${saved.title}" created.`);
      }

      setEditingSeason(null);
      await loadSeasons(saved.id || saved._id);
    } catch (err) {
      alert('Failed to save season: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSeasonStatus = async (season) => {
    const id = season.id || season._id;
    const nextStatus = season.status === 'published' ? 'draft' : 'published';
    try {
      const updated = await api.updateRecapSeason(id, { status: nextStatus });
      setSeasons((prev) => prev.map((s) => ((s.id || s._id) === id ? updated : s)));
      showNotice(`Season "${season.title}" is now ${nextStatus}.`);
    } catch (err) {
      alert('Failed to update season status: ' + err.message);
    }
  };

  const handleDeleteSeason = async (season) => {
    const id = season.id || season._id;
    const count = season.videoCount || 0;

    if (count > 0) {
      const confirmed = window.confirm(
        `"${season.title}" has ${count} video(s). Delete the season AND all ${count} video(s) inside it?`
      );
      if (!confirmed) return;
      try {
        await api.deleteRecapSeason(id, { cascade: true });
        showNotice(`Deleted "${season.title}" and its ${count} video(s).`);
        await loadSeasons();
      } catch (err) {
        alert('Failed to delete season: ' + err.message);
      }
      return;
    }

    if (!window.confirm(`Delete season "${season.title}"?`)) return;
    try {
      await api.deleteRecapSeason(id);
      showNotice(`Deleted season "${season.title}".`);
      await loadSeasons();
    } catch (err) {
      alert('Failed to delete season: ' + err.message);
    }
  };

  const openPlaylistForSeason = (season) => {
    setSelectedSeasonId(season.id || season._id);
    setActiveTab('videos');
  };

  /* ---------------- Video Handlers ---------------- */
  const handleAddVideo = () => {
    if (!selectedSeasonId) return alert('Please create or select a season first.');
    const nextEpisode = videos.length > 0
      ? Math.max(...videos.map((v) => Number(v.episodeNumber) || 0)) + 1
      : 1;

    setEditingVideo({
      id: '',
      episodeNumber: nextEpisode,
      title: '',
      description: '',
      youtubeInput: '',
      thumbnail: '',
      duration: '',
      category: 'Performance',
      status: 'published'
    });
  };

  const handleEditVideo = (video) => {
    setEditingVideo({
      id: video.id || video._id,
      episodeNumber: video.episodeNumber ?? 1,
      title: video.title || '',
      description: video.description || '',
      youtubeInput: video.youtubeVideoId || '',
      thumbnail: video.thumbnail || '',
      duration: video.duration || '',
      category: video.category || 'Performance',
      status: video.status || 'published'
    });
  };

  const handleSaveVideo = async (e) => {
    e.preventDefault();
    const extractedId = getYouTubeId(editingVideo.youtubeInput);
    if (!extractedId) {
      return alert('Please enter a valid YouTube video URL or 11-character video ID.');
    }
    if (!editingVideo.title.trim()) {
      return alert('Please enter a video title.');
    }

    try {
      setSaving(true);
      const payload = {
        episodeNumber: Number(editingVideo.episodeNumber),
        title: editingVideo.title.trim(),
        description: editingVideo.description.trim(),
        youtubeVideoId: extractedId,
        thumbnail: editingVideo.thumbnail.trim(),
        duration: editingVideo.duration.trim(),
        category: editingVideo.category.trim() || 'Performance',
        status: editingVideo.status
      };

      if (editingVideo.id) {
        const updated = await api.updateRecapVideo(editingVideo.id, payload);
        setVideos((prev) => prev.map((v) => ((v.id || v._id) === editingVideo.id ? updated : v)));
        showNotice(`Updated "${updated.title}".`);
      } else {
        const created = await api.createRecapVideo(selectedSeasonId, payload);
        setVideos((prev) => [...prev, created]);
        showNotice(`Added Episode ${created.episodeNumber}: "${created.title}".`);
      }

      setEditingVideo(null);
      await loadSeasons(selectedSeasonId);
    } catch (err) {
      alert('Failed to save video: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVideoStatus = async (video) => {
    const id = video.id || video._id;
    const nextStatus = video.status === 'published' ? 'draft' : 'published';
    try {
      const updated = await api.updateRecapVideo(id, { status: nextStatus });
      setVideos((prev) => prev.map((v) => ((v.id || v._id) === id ? updated : v)));
      await loadSeasons(selectedSeasonId);
      showNotice(`"${video.title}" marked as ${nextStatus}.`);
    } catch (err) {
      alert('Failed to update video status: ' + err.message);
    }
  };

  const handleDeleteVideo = async (video) => {
    const id = video.id || video._id;
    if (!window.confirm(`Delete "${video.title}" from this season?`)) return;
    try {
      await api.deleteRecapVideo(id);
      setVideos((prev) => prev.filter((v) => (v.id || v._id) !== id));
      await loadSeasons(selectedSeasonId);
      showNotice(`Deleted "${video.title}".`);
    } catch (err) {
      alert('Failed to delete video: ' + err.message);
    }
  };

  const commitReorder = async (nextOrderedList) => {
    const prevList = videos;
    setVideos(nextOrderedList);
    try {
      const orderedIds = nextOrderedList.map((v) => v.id || v._id);
      const saved = await api.reorderRecapVideos(selectedSeasonId, orderedIds);
      setVideos(Array.isArray(saved) ? saved : nextOrderedList);
      showNotice('Playlist order updated.');
    } catch (err) {
      setVideos(prevList);
      alert('Failed to save playlist order: ' + err.message);
    }
  };

  const handleMoveVideo = (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= videos.length) return;
    const nextList = [...videos];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    commitReorder(nextList);
  };

  const handleDropVideo = (targetId) => {
    if (!draggedVideoId || draggedVideoId === targetId) {
      setDraggedVideoId(null);
      return;
    }
    const fromIdx = videos.findIndex((v) => (v.id || v._id) === draggedVideoId);
    const toIdx = videos.findIndex((v) => (v.id || v._id) === targetId);
    setDraggedVideoId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const nextList = [...videos];
    const [moved] = nextList.splice(fromIdx, 1);
    nextList.splice(toIdx, 0, moved);
    commitReorder(nextList);
  };

  const publishedSeasons = seasons.filter((s) => s.status === 'published').length;
  const totalEpisodes = seasons.reduce((acc, s) => acc + (s.videoCount || 0), 0);
  const extractedPlaylistId = editingSeason ? getYouTubePlaylistId(editingSeason.youtubePlaylistId) : null;
  const extractedVideoId = editingVideo ? getYouTubeId(editingVideo.youtubeInput) : null;

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Recap &amp; Season Playlist CMS</h1>
          <p className="admin-page-desc">
            Manage House of Humour seasons and YouTube video playlists displayed on /recap.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'seasons' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('seasons')}
          >
            MANAGE SEASONS ({seasons.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'videos' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('videos')}
          >
            MANAGE VIDEOS ({totalEpisodes})
          </button>
        </div>
      </div>

      {notice && (
        <div className="admin-success-box">
          <span className="material-symbols-outlined">check_circle</span>
          <span>{notice}</span>
        </div>
      )}

      {/* Quick Stats */}
      <div className="admin-stats-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card">
          <span className="stat-label">TOTAL SEASONS</span>
          <span className="stat-val">{seasons.length}</span>
          <span className="stat-sub">{publishedSeasons} Published</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">DRAFT SEASONS</span>
          <span className="stat-val stat-warning">{seasons.length - publishedSeasons}</span>
          <span className="stat-sub">Hidden from public</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">TOTAL EPISODES</span>
          <span className="stat-val stat-success">{totalEpisodes}</span>
          <span className="stat-sub">Across all seasons</span>
        </div>
      </div>

      {/* TAB 1: MANAGE SEASONS */}
      {activeTab === 'seasons' && (
        <div className="admin-card">
          <div className="admin-sub-toolbar">
            <div>
              <h2 className="card-section-title" style={{ marginBottom: '4px' }}>Seasons</h2>
              <p className="text-muted" style={{ fontSize: '13px' }}>
                Create seasons and click "Playlist" on any season to add and order episodes.
              </p>
            </div>
            <button type="button" className="btn btn-primary btn-sm" onClick={handleAddSeason}>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>add</span>
              <span>ADD SEASON</span>
            </button>
          </div>

          {seasonsLoading ? (
            <div className="text-center" style={{ padding: '32px 0' }}><p>Loading seasons...</p></div>
          ) : seasons.length === 0 ? (
            <div className="text-center" style={{ padding: '36px 16px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--gray)', marginBottom: '12px' }}>
                movie_filter
              </span>
              <h3 style={{ color: '#FFF', marginBottom: '6px' }}>No seasons created yet</h3>
              <p className="text-muted" style={{ fontSize: '14px', marginBottom: '18px' }}>
                Start by creating Season 1, then add YouTube videos to its playlist.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleAddSeason}>
                + Create First Season
              </button>
            </div>
          ) : (
            <div className="table-responsive">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Cover</th>
                    <th>Season &amp; Slug</th>
                    <th>Year</th>
                    <th>Playlist</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((season) => {
                    const id = season.id || season._id;
                    return (
                      <tr key={id}>
                        <td><span className="sort-order-pill">#{season.displayOrder ?? 0}</span></td>
                        <td>
                          <div className="admin-logo-thumb-box" style={{ width: '58px' }}>
                            {season.coverImage ? (
                              <img src={season.coverImage} alt={season.title} className="admin-logo-thumb" style={{ objectFit: 'cover', width: '100%', height: '100%' }} />
                            ) : (
                              <span className="admin-logo-fb">S{season.seasonNumber}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#FFF' }}>{season.title}</div>
                          <div style={{ fontSize: '12px', color: 'var(--gray)', fontFamily: 'var(--font-mono)' }}>
                            Season {season.seasonNumber} • /recap/{season.slug}
                          </div>
                        </td>
                        <td style={{ fontSize: '13px' }}>{season.year || '—'}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-xs"
                            onClick={() => openPlaylistForSeason(season)}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>playlist_play</span>
                            <span>{season.videoCount || 0} Videos</span>
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            className={`status-pill ${season.status === 'published' ? 'pill-approved' : 'pill-completed'}`}
                            style={{ cursor: 'pointer', border: 'none' }}
                            onClick={() => handleToggleSeasonStatus(season)}
                            title="Click to toggle published/draft"
                          >
                            {season.status === 'published' ? 'PUBLISHED' : 'DRAFT'}
                          </button>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => handleToggleSeasonStatus(season)}
                              title={season.status === 'published' ? 'Unpublish season' : 'Publish season'}
                            >
                              <span className="material-symbols-outlined">
                                {season.status === 'published' ? 'visibility_off' : 'visibility'}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="btn-icon"
                              onClick={() => handleEditSeason(season)}
                              title="Edit season"
                            >
                              <span className="material-symbols-outlined">edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn-icon danger"
                              onClick={() => handleDeleteSeason(season)}
                              title="Delete season"
                            >
                              <span className="material-symbols-outlined">delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MANAGE VIDEOS */}
      {activeTab === 'videos' && (
        <div className="admin-card">
          <div className="admin-sub-toolbar">
            <div className="form-group" style={{ minWidth: '260px', flex: '1', maxWidth: '420px' }}>
              <label htmlFor="admin-season-select">Select Season Playlist</label>
              <select
                id="admin-season-select"
                value={selectedSeasonId}
                onChange={(e) => setSelectedSeasonId(e.target.value)}
              >
                {seasons.length === 0 ? (
                  <option value="">No seasons available</option>
                ) : (
                  seasons.map((s) => (
                    <option key={s.id || s._id} value={s.id || s._id}>
                      Season {s.seasonNumber}: {s.title} ({s.status})
                    </option>
                  ))
                )}
              </select>
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={handleAddVideo}
              disabled={!selectedSeasonId}
            >
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>add</span>
              <span>ADD VIDEO TO SEASON</span>
            </button>
          </div>

          {!selectedSeason ? (
            <div className="text-center" style={{ padding: '36px 16px' }}>
              <p className="text-muted">Create a season first in the Manage Seasons tab.</p>
            </div>
          ) : videosLoading ? (
            <div className="text-center" style={{ padding: '32px 0' }}><p>Loading playlist videos...</p></div>
          ) : videos.length === 0 ? (
            <div className="text-center" style={{ padding: '36px 16px' }}>
              <span className="material-symbols-outlined" style={{ fontSize: '48px', color: 'var(--gray)', marginBottom: '12px' }}>
                video_library
              </span>
              <h3 style={{ color: '#FFF', marginBottom: '6px' }}>No videos in {selectedSeason.title}</h3>
              <p className="text-muted" style={{ fontSize: '14px', marginBottom: '18px' }}>
                Add individual YouTube episodes or performances to build this season's playlist.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleAddVideo}>
                + Add First Episode
              </button>
            </div>
          ) : (
            <div className="admin-playlist-list">
              <p className="text-muted" style={{ fontSize: '12px', marginBottom: '12px' }}>
                Drag and drop rows or use the arrow buttons to reorder the playlist.
              </p>
              {videos.map((video, index) => {
                const vid = video.id || video._id;
                const thumb = video.thumbnail || getYouTubeThumbnail(video.youtubeVideoId);

                return (
                  <div
                    key={vid}
                    className={`admin-playlist-row ${draggedVideoId === vid ? 'is-dragging' : ''}`}
                    draggable
                    onDragStart={() => setDraggedVideoId(vid)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropVideo(vid)}
                    onDragEnd={() => setDraggedVideoId(null)}
                  >
                    <div className="admin-playlist-drag" title="Drag to reorder">
                      <span className="material-symbols-outlined">drag_indicator</span>
                      <span className="sort-order-pill">#{index + 1}</span>
                    </div>

                    <div className="admin-playlist-thumb">
                      {thumb && <img src={thumb} alt={video.title} />}
                    </div>

                    <div className="admin-playlist-info">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span className="episode-pill">EP {video.episodeNumber}</span>
                        {video.category && <span className="category-pill">{video.category}</span>}
                        {video.duration && <span className="duration-pill">{video.duration}</span>}
                      </div>
                      <strong style={{ color: '#FFF', fontSize: '15px' }}>{video.title}</strong>
                      <a
                        href={`https://www.youtube.com/watch?v=${video.youtubeVideoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="video-link-tag"
                      >
                        <span>ID: {video.youtubeVideoId}</span>
                        <span className="material-symbols-outlined" style={{ fontSize: '13px' }}>open_in_new</span>
                      </a>
                    </div>

                    <div className="admin-playlist-actions">
                      <button
                        type="button"
                        className={`status-pill ${video.status === 'published' ? 'pill-approved' : 'pill-completed'}`}
                        style={{ cursor: 'pointer', border: 'none' }}
                        onClick={() => handleToggleVideoStatus(video)}
                        title="Click to publish/unpublish"
                      >
                        {video.status === 'published' ? 'PUBLISHED' : 'DRAFT'}
                      </button>

                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => handleMoveVideo(index, -1)}
                        disabled={index === 0}
                        title="Move up"
                      >
                        <span className="material-symbols-outlined">arrow_upward</span>
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => handleMoveVideo(index, 1)}
                        disabled={index === videos.length - 1}
                        title="Move down"
                      >
                        <span className="material-symbols-outlined">arrow_downward</span>
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => handleEditVideo(video)}
                        title="Edit video"
                      >
                        <span className="material-symbols-outlined">edit</span>
                      </button>
                      <button
                        type="button"
                        className="btn-icon danger"
                        onClick={() => handleDeleteVideo(video)}
                        title="Delete video"
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SEASON ADD / EDIT MODAL */}
      {editingSeason && (
        <div className="admin-modal-backdrop" onClick={() => setEditingSeason(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>{editingSeason.id ? 'Edit Season' : 'Create New Season'}</h2>
              <button type="button" className="btn-icon" onClick={() => setEditingSeason(null)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveSeason} className="admin-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Season Number <span className="req">*</span></label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingSeason.seasonNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditingSeason((prev) => ({
                        ...prev,
                        seasonNumber: val,
                        slug: !slugTouched && val ? `season-${val}` : prev.slug
                      }));
                    }}
                  />
                </div>
                <div className="form-group">
                  <label>Year (Optional)</label>
                  <input
                    type="number"
                    min="1900"
                    max="2100"
                    placeholder="2026"
                    value={editingSeason.year}
                    onChange={(e) => setEditingSeason({ ...editingSeason, year: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Season Title <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. House of Humour - Season 1"
                  value={editingSeason.title}
                  onChange={(e) => setEditingSeason({ ...editingSeason, title: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>URL Slug <span className="req">*</span></label>
                  <input
                    type="text"
                    required
                    placeholder="season-1"
                    value={editingSeason.slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setEditingSeason({ ...editingSeason, slug: slugifySeason(e.target.value) });
                    }}
                  />
                  <span className="field-hint">URL: /recap/{editingSeason.slug || 'season-1'}</span>
                </div>
                <div className="form-group">
                  <label>Display Order</label>
                  <input
                    type="number"
                    min="0"
                    value={editingSeason.displayOrder}
                    onChange={(e) => setEditingSeason({ ...editingSeason, displayOrder: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>YouTube Playlist URL or ID (Optional)</label>
                <input
                  type="text"
                  placeholder="https://www.youtube.com/playlist?list=PL... or raw playlist ID"
                  value={editingSeason.youtubePlaylistId}
                  onChange={(e) => setEditingSeason({ ...editingSeason, youtubePlaylistId: e.target.value })}
                />
                {editingSeason.youtubePlaylistId && (
                  <span className="field-hint" style={{ color: extractedPlaylistId ? 'var(--green)' : 'var(--red)' }}>
                    {extractedPlaylistId
                      ? `Extracted Playlist ID: ${extractedPlaylistId}`
                      : 'Invalid YouTube playlist URL or ID'}
                  </span>
                )}
              </div>

              <MediaInput
                label="Season Cover Image (Optional)"
                value={editingSeason.coverImage}
                onChange={(val) => setEditingSeason({ ...editingSeason, coverImage: val })}
                placeholder="https://example.com/season-cover.jpg"
              />

              <MediaInput
                label="Season Banner Image (Optional)"
                value={editingSeason.bannerImage}
                onChange={(val) => setEditingSeason({ ...editingSeason, bannerImage: val })}
                placeholder="https://example.com/season-banner.jpg"
              />

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="3"
                  placeholder="Highlights from this season..."
                  value={editingSeason.description}
                  onChange={(e) => setEditingSeason({ ...editingSeason, description: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Status</label>
                <select
                  value={editingSeason.status}
                  onChange={(e) => setEditingSeason({ ...editingSeason, status: e.target.value })}
                >
                  <option value="published">Published (Visible on /recap)</option>
                  <option value="draft">Draft (Hidden from public)</option>
                </select>
              </div>

              <div className="admin-modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingSeason(null)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingSeason.id ? 'Save Season' : 'Create Season'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIDEO ADD / EDIT MODAL */}
      {editingVideo && (
        <div className="admin-modal-backdrop" onClick={() => setEditingVideo(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>{editingVideo.id ? 'Edit Episode Video' : 'Add Episode Video'}</h2>
              <button type="button" className="btn-icon" onClick={() => setEditingVideo(null)} aria-label="Close">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveVideo} className="admin-form">
              <div className="form-group">
                <label>YouTube Video URL or ID <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="https://www.youtube.com/watch?v=... or 11-char video ID"
                  value={editingVideo.youtubeInput}
                  onChange={(e) => setEditingVideo({ ...editingVideo, youtubeInput: e.target.value })}
                />
                {editingVideo.youtubeInput && (
                  <span className="field-hint" style={{ color: extractedVideoId ? 'var(--green)' : 'var(--red)' }}>
                    {extractedVideoId
                      ? `Extracted Video ID: ${extractedVideoId}`
                      : 'Enter a valid YouTube link or 11-character video ID'}
                  </span>
                )}
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Episode Number <span className="req">*</span></label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={editingVideo.episodeNumber}
                    onChange={(e) => setEditingVideo({ ...editingVideo, episodeNumber: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Duration (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. 08:42"
                    value={editingVideo.duration}
                    onChange={(e) => setEditingVideo({ ...editingVideo, duration: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Episode Title <span className="req">*</span></label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Rahul Verma - Crowd Work Special"
                  value={editingVideo.title}
                  onChange={(e) => setEditingVideo({ ...editingVideo, title: e.target.value })}
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Category</label>
                  <select
                    value={VIDEO_CATEGORIES.includes(editingVideo.category) ? editingVideo.category : 'Performance'}
                    onChange={(e) => setEditingVideo({ ...editingVideo, category: e.target.value })}
                  >
                    {VIDEO_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select
                    value={editingVideo.status}
                    onChange={(e) => setEditingVideo({ ...editingVideo, status: e.target.value })}
                  >
                    <option value="published">Published (Visible in playlist)</option>
                    <option value="draft">Draft (Hidden from public)</option>
                  </select>
                </div>
              </div>

              <MediaInput
                label="Custom Thumbnail (Optional — defaults to YouTube)"
                value={editingVideo.thumbnail}
                onChange={(val) => setEditingVideo({ ...editingVideo, thumbnail: val })}
                placeholder="https://example.com/custom-thumb.jpg"
                fallbackPreview={extractedVideoId ? getYouTubeThumbnail(extractedVideoId) : ''}
              />

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows="3"
                  placeholder="About this set, comic, or round..."
                  value={editingVideo.description}
                  onChange={(e) => setEditingVideo({ ...editingVideo, description: e.target.value })}
                />
              </div>

              <div className="admin-modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingVideo(null)} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingVideo.id ? 'Save Episode' : 'Add Episode'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Recaps;
