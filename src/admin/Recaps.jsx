import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { getYouTubeId, getYouTubePlaylistId, getYouTubeThumbnail } from '../utils/youtube.js';

const VIDEO_CATEGORIES = ['Performance', 'Crowd Work', 'Highlights', 'Finals', 'Backstage', 'Promo'];
const SPONSOR_TIER_PRESETS = ['Title Sponsor', 'Presented By', 'Co-Sponsor', 'Associate Partner', 'Official Partner', 'Partner'];

function slugifySeason(value) {
  return String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function isVideoAsset(url) {
  if (!url) return false;
  return url.startsWith('data:video/') || /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url.trim());
}

/**
 * Reusable media input supporting external URLs or 5MB local uploads (images, GIF/WebP, MP4/WebM).
 */
function MediaInput({
  label,
  value,
  onChange,
  placeholder,
  fallbackPreview = '',
  accept = 'image/*',
  hint = ''
}) {
  const [mode, setMode] = useState(() => (value?.startsWith('data:') ? 'upload' : 'url'));
  const acceptsVideo = accept.includes('video');

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validType = acceptsVideo
      ? (file.type.startsWith('image/') || file.type.startsWith('video/'))
      : file.type.startsWith('image/');

    if (!validType) {
      alert(acceptsVideo
        ? 'Please select an image/GIF/WebP or MP4/WebM video file.'
        : 'Please select an image file (PNG, JPG, WebP, SVG, GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      alert('File size exceeds 5MB. For larger assets, use an external URL.');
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
            Asset URL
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
          accept={accept}
          onChange={handleFileChange}
          className="admin-file-input"
        />
      ) : (
        <input
          type="text"
          placeholder={placeholder}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
        />
      )}

      {hint && <span className="field-hint">{hint}</span>}

      {previewSrc && (
        <div className="admin-logo-preview-box">
          {isVideoAsset(previewSrc) ? (
            <video
              src={previewSrc}
              autoPlay
              loop
              muted
              playsInline
              className="admin-logo-preview-img"
              style={{ borderRadius: '6px' }}
            />
          ) : (
            <img
              src={previewSrc}
              alt={`${label} preview`}
              className="admin-logo-preview-img"
              style={{ borderRadius: '6px' }}
            />
          )}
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
  const [activeTab, setActiveTab] = useState('seasons'); // 'seasons' | 'videos' | 'sponsors'
  const [seasons, setSeasons] = useState([]);
  const [seasonsLoading, setSeasonsLoading] = useState(true);

  const [selectedSeasonId, setSelectedSeasonId] = useState('');
  const [videos, setVideos] = useState([]);
  const [videosLoading, setVideosLoading] = useState(false);

  const [masterSponsors, setMasterSponsors] = useState([]);
  const [seasonSponsors, setSeasonSponsors] = useState([]);
  const [sponsorsLoading, setSponsorsLoading] = useState(false);
  const [assignSponsorId, setAssignSponsorId] = useState('');
  const [assignTier, setAssignTier] = useState('Official Partner');
  const [assignStatus, setAssignStatus] = useState('published');
  const [assigningSponsor, setAssigningSponsor] = useState(false);

  const [editingSeason, setEditingSeason] = useState(null);
  const [editingSeasonVideos, setEditingSeasonVideos] = useState([]);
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
    loadInitialData();
  }, []);

  async function loadInitialData(preferredSeasonId = null) {
    await Promise.all([
      loadSeasons(preferredSeasonId),
      loadMasterSponsors()
    ]);
  }

  async function loadMasterSponsors() {
    try {
      const data = await api.getAdminSponsors();
      setMasterSponsors(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load master sponsors:', err);
    }
  }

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
      setSeasonSponsors([]);
      return;
    }
    loadSeasonVideos(selectedSeasonId);
    loadSeasonSponsors(selectedSeasonId);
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

  async function loadSeasonSponsors(seasonId) {
    try {
      setSponsorsLoading(true);
      const data = await api.getAdminRecapSeasonSponsors(seasonId);
      setSeasonSponsors(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Failed to load season sponsors:', err);
      setSeasonSponsors([]);
    } finally {
      setSponsorsLoading(false);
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
    setEditingSeasonVideos([]);
    setEditingSeason({
      id: '',
      seasonNumber: nextNum,
      title: `House of Humour - Season ${nextNum}`,
      slug: `season-${nextNum}`,
      description: '',
      year: new Date().getFullYear(),
      winnerName: '',
      winnerCharacterImage: '',
      winnerAnimatedAsset: '',
      winnerBio: '',
      coverImage: '',
      bannerImage: '',
      youtubePlaylistId: '',
      featuredVideoId: '',
      status: 'published',
      displayOrder: nextOrder
    });
  };

  const handleEditSeason = async (season) => {
    const sid = season.id || season._id;
    setSlugTouched(true);
    setEditingSeason({
      id: sid,
      seasonNumber: season.seasonNumber ?? 1,
      title: season.title || '',
      slug: season.slug || '',
      description: season.description || '',
      year: season.year ?? '',
      winnerName: season.winner?.name || '',
      winnerCharacterImage: season.winner?.characterImage || season.characterImage || '',
      winnerAnimatedAsset: season.winner?.animatedAsset || '',
      winnerBio: season.winner?.bio || '',
      coverImage: season.coverImage || '',
      bannerImage: season.bannerImage || '',
      youtubePlaylistId: season.youtubePlaylistId || '',
      featuredVideoId: season.featuredVideoId || '',
      status: season.status || 'published',
      displayOrder: season.displayOrder ?? 0
    });

    try {
      const seasonVids = await api.getAdminRecapSeasonVideos(sid);
      setEditingSeasonVideos(Array.isArray(seasonVids) ? seasonVids : []);
    } catch {
      setEditingSeasonVideos([]);
    }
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
      const charImg = (editingSeason.winnerCharacterImage || '').trim();
      const payload = {
        seasonNumber: Number(editingSeason.seasonNumber),
        title: editingSeason.title.trim(),
        slug: editingSeason.slug.trim() || `season-${editingSeason.seasonNumber}`,
        description: editingSeason.description.trim(),
        year: editingSeason.year === '' ? null : Number(editingSeason.year),
        winner: {
          name: (editingSeason.winnerName || '').trim(),
          characterImage: charImg,
          animatedAsset: (editingSeason.winnerAnimatedAsset || '').trim(),
          bio: (editingSeason.winnerBio || '').trim()
        },
        characterImage: charImg,
        coverImage: (editingSeason.coverImage || '').trim() || charImg,
        bannerImage: (editingSeason.bannerImage || '').trim(),
        youtubePlaylistId: (editingSeason.youtubePlaylistId || '').trim(),
        featuredVideoId: editingSeason.featuredVideoId || null,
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

      const savedId = saved.id || saved._id;
      setEditingSeason(null);
      await loadSeasons(savedId);
      if (savedId === selectedSeasonId) {
        await loadSeasonVideos(savedId);
      }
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
        `"${season.title}" has ${count} video(s). Delete the season, detach its sponsors, and permanently remove all ${count} video(s)?`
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

    if (!window.confirm(`Delete season "${season.title}"? (Linked master sponsor records will remain intact.)`)) return;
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

  const openSponsorsForSeason = (season) => {
    setSelectedSeasonId(season.id || season._id);
    setActiveTab('sponsors');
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
      isFeatured: videos.length === 0,
      status: 'published'
    });
  };

  const handleEditVideo = (video) => {
    const vid = video.id || video._id;
    const currentlyFeatured = Boolean(
      video.isFeatured || (selectedSeason?.featuredVideoId && selectedSeason.featuredVideoId === vid)
    );
    setEditingVideo({
      id: vid,
      episodeNumber: video.episodeNumber ?? 1,
      title: video.title || '',
      description: video.description || '',
      youtubeInput: video.youtubeVideoId || '',
      thumbnail: video.thumbnail || '',
      duration: video.duration || '',
      category: video.category || 'Performance',
      isFeatured: currentlyFeatured,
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
        isFeatured: Boolean(editingVideo.isFeatured),
        status: editingVideo.status
      };

      if (editingVideo.id) {
        await api.updateRecapVideo(editingVideo.id, payload);
        showNotice(`Updated "${payload.title}".`);
      } else {
        const created = await api.createRecapVideo(selectedSeasonId, payload);
        showNotice(`Added Episode ${created.episodeNumber}: "${created.title}".`);
      }

      setEditingVideo(null);
      await Promise.all([loadSeasonVideos(selectedSeasonId), loadSeasons(selectedSeasonId)]);
    } catch (err) {
      alert('Failed to save video: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFeaturedVideo = async (video) => {
    const vid = video.id || video._id;
    const isCurrentlyFeatured = Boolean(
      video.isFeatured || (selectedSeason?.featuredVideoId && selectedSeason.featuredVideoId === vid)
    );
    try {
      await api.updateRecapVideo(vid, { isFeatured: !isCurrentlyFeatured });
      await Promise.all([loadSeasonVideos(selectedSeasonId), loadSeasons(selectedSeasonId)]);
      showNotice(
        !isCurrentlyFeatured
          ? `"${video.title}" is now the Main Featured Video for ${selectedSeason?.title}.`
          : `Removed "${video.title}" as Featured Video.`
      );
    } catch (err) {
      alert('Failed to update featured video: ' + err.message);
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

  /* ---------------- Season-Sponsor Assignment Handlers ---------------- */
  const assignedSponsorIds = useMemo(
    () => new Set(seasonSponsors.map((item) => item.sponsorId)),
    [seasonSponsors]
  );

  const handleAssignSponsor = async (e) => {
    e.preventDefault();
    if (!selectedSeasonId) return;
    if (!assignSponsorId) return alert('Please select a sponsor to assign.');

    try {
      setAssigningSponsor(true);
      const updated = await api.assignRecapSeasonSponsor(selectedSeasonId, {
        sponsorId: assignSponsorId,
        sponsorTier: assignTier.trim() || 'Partner',
        status: assignStatus
      });
      setSeasonSponsors(Array.isArray(updated) ? updated : []);
      setAssignSponsorId('');
      await loadSeasons(selectedSeasonId);
      showNotice(`Assigned sponsor to ${selectedSeason?.title}.`);
    } catch (err) {
      alert('Failed to assign sponsor: ' + err.message);
    } finally {
      setAssigningSponsor(false);
    }
  };

  const handleUpdateSponsorAssignment = async (assignmentId, updates, feedback) => {
    try {
      const updated = await api.updateRecapSeasonSponsor(selectedSeasonId, assignmentId, updates);
      setSeasonSponsors(Array.isArray(updated) ? updated : []);
      await loadSeasons(selectedSeasonId);
      if (feedback) showNotice(feedback);
    } catch (err) {
      alert('Failed to update sponsor assignment: ' + err.message);
    }
  };

  const handleMoveSponsor = async (index, direction) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= seasonSponsors.length) return;
    const nextList = [...seasonSponsors];
    const [moved] = nextList.splice(index, 1);
    nextList.splice(targetIdx, 0, moved);
    setSeasonSponsors(nextList);
    try {
      const orderedIds = nextList.map((s) => s.assignmentId);
      const saved = await api.reorderRecapSeasonSponsors(selectedSeasonId, orderedIds);
      setSeasonSponsors(Array.isArray(saved) ? saved : nextList);
      showNotice('Season sponsor order updated.');
    } catch (err) {
      await loadSeasonSponsors(selectedSeasonId);
      alert('Failed to reorder sponsors: ' + err.message);
    }
  };

  const handleRemoveSponsorFromSeason = async (sponsorRow) => {
    if (
      !window.confirm(
        `Remove "${sponsorRow.name}" from ${selectedSeason?.title}?\n\nThis only unlinks the sponsor from this season; their master profile and other season links remain untouched.`
      )
    ) {
      return;
    }

    try {
      await api.removeRecapSeasonSponsor(selectedSeasonId, sponsorRow.assignmentId);
      setSeasonSponsors((prev) => prev.filter((s) => s.assignmentId !== sponsorRow.assignmentId));
      await loadSeasons(selectedSeasonId);
      showNotice(`Removed "${sponsorRow.name}" from ${selectedSeason?.title}.`);
    } catch (err) {
      alert('Failed to remove sponsor from season: ' + err.message);
    }
  };

  const publishedSeasons = seasons.filter((s) => s.status === 'published').length;
  const totalEpisodes = seasons.reduce((acc, s) => acc + (s.videoCount || 0), 0);
  const extractedPlaylistId = editingSeason ? getYouTubePlaylistId(editingSeason.youtubePlaylistId) : null;
  const extractedVideoId = editingVideo ? getYouTubeId(editingVideo.youtubeInput) : null;

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Recap Archive, Winners &amp; Sponsors CMS</h1>
          <p className="admin-page-desc">
            Manage HOH seasons, winner animated artwork, featured videos, playlists, and season-specific sponsors.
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
          <button
            type="button"
            className={`btn btn-sm ${activeTab === 'sponsors' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveTab('sponsors')}
          >
            SEASON SPONSORS ({seasonSponsors.length})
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
          <span className="stat-label">TOTAL EPISODES</span>
          <span className="stat-val stat-success">{totalEpisodes}</span>
          <span className="stat-sub">Across all seasons</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">MASTER SPONSORS</span>
          <span className="stat-val">{masterSponsors.length}</span>
          <span className="stat-sub">
            <Link to="/admin/sponsors" style={{ color: 'var(--orange)' }}>Edit Master Directory &rarr;</Link>
          </span>
        </div>
      </div>

      {/* TAB 1: MANAGE SEASONS */}
      {activeTab === 'seasons' && (
        <div className="admin-card">
          <div className="admin-sub-toolbar">
            <div>
              <h2 className="card-section-title" style={{ marginBottom: '4px' }}>Seasons &amp; Winners</h2>
              <p className="text-muted" style={{ fontSize: '13px' }}>
                Configure season details, winner animated character artwork, and jump to each season&apos;s videos or partners.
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
                Start by creating Season 1, uploading winner character artwork, and adding playlist videos.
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
                    <th>Winner Art</th>
                    <th>Season &amp; Winner</th>
                    <th>Year</th>
                    <th>Videos</th>
                    <th>Sponsors</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((season) => {
                    const id = season.id || season._id;
                    const thumb = season.winner?.characterImage || season.characterImage || season.coverImage;
                    return (
                      <tr key={id}>
                        <td><span className="sort-order-pill">#{season.displayOrder ?? 0}</span></td>
                        <td>
                          <div className="admin-logo-thumb-box" style={{ width: '58px' }}>
                            {thumb ? (
                              <img
                                src={thumb}
                                alt={season.title}
                                className="admin-logo-thumb"
                                style={{ objectFit: 'contain', width: '100%', height: '100%' }}
                              />
                            ) : (
                              <span className="admin-logo-fb">S{season.seasonNumber}</span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#FFF' }}>{season.title}</div>
                          {season.winner?.name && (
                            <div style={{ fontSize: '12px', color: 'var(--orange)', fontWeight: 600 }}>
                              Winner: {season.winner.name}
                            </div>
                          )}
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
                            className="btn btn-secondary btn-xs"
                            onClick={() => openSponsorsForSeason(season)}
                          >
                            <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>handshake</span>
                            <span>{season.sponsorCount || 0} Partners</span>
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
                Add YouTube episodes or sets and choose one as the season&apos;s Main Featured Video.
              </p>
              <button type="button" className="btn btn-primary btn-sm" onClick={handleAddVideo}>
                + Add First Episode
              </button>
            </div>
          ) : (
            <div className="admin-playlist-list">
              <p className="text-muted" style={{ fontSize: '12px', marginBottom: '12px' }}>
                Drag and drop rows to reorder the playlist. Click the star icon to set one Main Featured Video for this season.
              </p>
              {videos.map((video, index) => {
                const vid = video.id || video._id;
                const thumb = video.thumbnail || getYouTubeThumbnail(video.youtubeVideoId);
                const isFeatured = Boolean(
                  video.isFeatured || (selectedSeason?.featuredVideoId && selectedSeason.featuredVideoId === vid)
                );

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
                        {isFeatured && <span className="featured-mini-badge">FEATURED</span>}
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
                        className={`btn-icon ${isFeatured ? 'featured-star-active' : ''}`}
                        onClick={() => handleToggleFeaturedVideo(video)}
                        title={isFeatured ? 'Main Featured Video (click to unset)' : 'Set as Main Featured Video'}
                      >
                        <span className="material-symbols-outlined">star</span>
                      </button>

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

      {/* TAB 3: ASSIGN SPONSORS TO SEASON */}
      {activeTab === 'sponsors' && (
        <div className="admin-card">
          <div className="admin-sub-toolbar">
            <div className="form-group" style={{ minWidth: '260px', flex: '1', maxWidth: '420px' }}>
              <label htmlFor="admin-sponsor-season-select">Select Season</label>
              <select
                id="admin-sponsor-season-select"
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

            <Link to="/admin/sponsors" className="btn btn-secondary btn-sm">
              <span className="material-symbols-outlined" style={{ fontSize: '16px' }}>add_business</span>
              <span>MANAGE MASTER SPONSORS</span>
            </Link>
          </div>

          {!selectedSeason ? (
            <div className="text-center" style={{ padding: '36px 16px' }}>
              <p className="text-muted">Create a season first in the Manage Seasons tab.</p>
            </div>
          ) : (
            <>
              {/* Assignment Form */}
              <form onSubmit={handleAssignSponsor} className="admin-assign-sponsor-box">
                <h3 className="admin-form-section-title" style={{ marginBottom: '12px' }}>
                  ASSIGN SPONSORS TO {selectedSeason.title.toUpperCase()}
                </h3>
                <div className="admin-assign-sponsor-grid">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Select Sponsor</label>
                    <select
                      value={assignSponsorId}
                      onChange={(e) => setAssignSponsorId(e.target.value)}
                    >
                      <option value="">-- Choose a brand partner --</option>
                      {masterSponsors.map((sp) => {
                        const spId = sp.id || sp._id;
                        const alreadyLinked = assignedSponsorIds.has(spId);
                        return (
                          <option key={spId} value={spId} disabled={alreadyLinked}>
                            {sp.name} {sp.isActive === false ? '(Draft)' : ''} {alreadyLinked ? '— Already assigned' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Sponsor Tier / Role</label>
                    <input
                      type="text"
                      list="hoh-tier-presets"
                      value={assignTier}
                      onChange={(e) => setAssignTier(e.target.value)}
                      placeholder="e.g. Title Sponsor"
                    />
                    <datalist id="hoh-tier-presets">
                      {SPONSOR_TIER_PRESETS.map((tier) => (
                        <option key={tier} value={tier} />
                      ))}
                    </datalist>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Visibility</label>
                    <select value={assignStatus} onChange={(e) => setAssignStatus(e.target.value)}>
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary btn-sm"
                    disabled={assigningSponsor || !assignSponsorId}
                    style={{ alignSelf: 'end', height: '42px' }}
                  >
                    {assigningSponsor ? 'Assigning...' : '+ ASSIGN TO SEASON'}
                  </button>
                </div>
              </form>

              {sponsorsLoading ? (
                <div className="text-center" style={{ padding: '32px 0' }}><p>Loading assigned sponsors...</p></div>
              ) : seasonSponsors.length === 0 ? (
                <div className="text-center" style={{ padding: '36px 16px' }}>
                  <span className="material-symbols-outlined" style={{ fontSize: '44px', color: 'var(--gray)', marginBottom: '10px' }}>
                    handshake
                  </span>
                  <h3 style={{ color: '#FFF', marginBottom: '6px' }}>No sponsors assigned to {selectedSeason.title}</h3>
                  <p className="text-muted" style={{ fontSize: '14px' }}>
                    Select a partner above to link them exclusively to this season without affecting other seasons.
                  </p>
                </div>
              ) : (
                <div className="admin-playlist-list">
                  <p className="text-muted" style={{ fontSize: '12px', marginBottom: '12px' }}>
                    Removing a sponsor here only removes it from {selectedSeason.title} — master records remain available for all other seasons.
                  </p>
                  {seasonSponsors.map((spRow, index) => (
                    <div key={spRow.assignmentId} className="admin-playlist-row">
                      <div className="admin-playlist-drag">
                        <span className="sort-order-pill">#{index + 1}</span>
                      </div>

                      <div className="admin-logo-thumb-box" style={{ width: '58px', height: '44px', flexShrink: 0 }}>
                        {spRow.logo ? (
                          <img src={spRow.logo} alt={spRow.name} className="admin-logo-thumb" />
                        ) : (
                          <span className="admin-logo-fb">{spRow.name.slice(0, 2).toUpperCase()}</span>
                        )}
                      </div>

                      <div className="admin-playlist-info">
                        <strong style={{ color: '#FFF', fontSize: '15px' }}>{spRow.name}</strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                          <input
                            type="text"
                            aria-label={`Tier for ${spRow.name}`}
                            value={spRow.sponsorTier || ''}
                            onChange={(e) => {
                              const nextTier = e.target.value;
                              setSeasonSponsors((prev) =>
                                prev.map((row) =>
                                  row.assignmentId === spRow.assignmentId ? { ...row, sponsorTier: nextTier } : row
                                )
                              );
                            }}
                            onBlur={(e) =>
                              handleUpdateSponsorAssignment(
                                spRow.assignmentId,
                                { sponsorTier: e.target.value.trim() || 'Partner' },
                                `Updated tier for "${spRow.name}".`
                              )
                            }
                            style={{
                              width: '165px',
                              padding: '4px 8px',
                              fontSize: '12px',
                              borderRadius: '6px'
                            }}
                            placeholder="Sponsor Tier"
                          />
                          {spRow.isActive === false && (
                            <span className="status-pill pill-completed">MASTER DRAFT</span>
                          )}
                        </div>
                      </div>

                      <div className="admin-playlist-actions">
                        <button
                          type="button"
                          className={`status-pill ${spRow.assignmentStatus === 'published' ? 'pill-approved' : 'pill-completed'}`}
                          style={{ cursor: 'pointer', border: 'none' }}
                          onClick={() =>
                            handleUpdateSponsorAssignment(
                              spRow.assignmentId,
                              { status: spRow.assignmentStatus === 'published' ? 'draft' : 'published' },
                              `"${spRow.name}" updated for this season.`
                            )
                          }
                          title="Toggle published/draft for this season"
                        >
                          {spRow.assignmentStatus === 'published' ? 'PUBLISHED' : 'DRAFT'}
                        </button>

                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleMoveSponsor(index, -1)}
                          disabled={index === 0}
                          title="Move up"
                        >
                          <span className="material-symbols-outlined">arrow_upward</span>
                        </button>
                        <button
                          type="button"
                          className="btn-icon"
                          onClick={() => handleMoveSponsor(index, 1)}
                          disabled={index === seasonSponsors.length - 1}
                          title="Move down"
                        >
                          <span className="material-symbols-outlined">arrow_downward</span>
                        </button>
                        <button
                          type="button"
                          className="btn-icon danger"
                          onClick={() => handleRemoveSponsorFromSeason(spRow)}
                          title="Remove sponsor from this season"
                        >
                          <span className="material-symbols-outlined">link_off</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SEASON ADD / EDIT MODAL */}
      {editingSeason && (
        <div className="admin-modal-backdrop" onClick={() => setEditingSeason(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>{editingSeason.id ? 'Edit Season & Winner' : 'Create New Season'}</h2>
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
                  <label>Season Year (Optional)</label>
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

              {/* Winner Character & Legacy */}
              <div className="admin-form-section">
                <h3 className="admin-form-section-title">Season Winner &amp; Animated Artwork</h3>

                <div className="form-group">
                  <label>Winner Name (Optional)</label>
                  <input
                    type="text"
                    placeholder="Leave blank if no winner set yet"
                    value={editingSeason.winnerName}
                    onChange={(e) => setEditingSeason({ ...editingSeason, winnerName: e.target.value })}
                  />
                </div>

                <MediaInput
                  label="Winner Character Artwork (Transparent PNG Recommended)"
                  value={editingSeason.winnerCharacterImage}
                  onChange={(val) => setEditingSeason({ ...editingSeason, winnerCharacterImage: val })}
                  placeholder="/season-1-character.png or https://..."
                  hint="Fallback static artwork when no separate animated asset is uploaded."
                />

                <MediaInput
                  label="Winner Animated Artwork (Optional — Animated WebP, GIF, MP4/WebM)"
                  value={editingSeason.winnerAnimatedAsset}
                  onChange={(val) => setEditingSeason({ ...editingSeason, winnerAnimatedAsset: val })}
                  placeholder="https://example.com/winner-wave.webp or .mp4"
                  accept="image/*,video/mp4,video/webm"
                  hint="Transparent animated WebP/GIF or muted loop video (.mp4/.webm)."
                />

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Winner Biography / Legacy Highlight (Optional)</label>
                  <textarea
                    rows="2"
                    placeholder="Champion highlights, comedic style, or milestone..."
                    value={editingSeason.winnerBio}
                    onChange={(e) => setEditingSeason({ ...editingSeason, winnerBio: e.target.value })}
                  />
                </div>
              </div>

              {editingSeason.id && (
                <div className="form-group">
                  <label>Main Featured Video (Optional Override)</label>
                  <select
                    value={editingSeason.featuredVideoId || ''}
                    onChange={(e) => setEditingSeason({ ...editingSeason, featuredVideoId: e.target.value })}
                  >
                    <option value="">-- Auto-select first episode --</option>
                    {editingSeasonVideos.map((vid) => (
                      <option key={vid.id || vid._id} value={vid.id || vid._id}>
                        EP {vid.episodeNumber}: {vid.title} ({vid.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label>Season Description</label>
                <textarea
                  rows="3"
                  placeholder="Story and highlights from this season..."
                  value={editingSeason.description}
                  onChange={(e) => setEditingSeason({ ...editingSeason, description: e.target.value })}
                />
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
                label="Season Cover Override (Optional — defaults to Winner Artwork)"
                value={editingSeason.coverImage}
                onChange={(val) => setEditingSeason({ ...editingSeason, coverImage: val })}
                placeholder="https://example.com/season-cover.jpg"
              />

              <MediaInput
                label="Season Backdrop Banner Image (Optional)"
                value={editingSeason.bannerImage}
                onChange={(val) => setEditingSeason({ ...editingSeason, bannerImage: val })}
                placeholder="https://example.com/season-banner.jpg"
              />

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
                  placeholder="e.g. Grand Finale Winning Set"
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

              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editingVideo.isFeatured)}
                    onChange={(e) => setEditingVideo({ ...editingVideo, isFeatured: e.target.checked })}
                    style={{ width: '18px', height: '18px', accentColor: 'var(--orange)' }}
                  />
                  <span style={{ fontSize: '14px', color: '#FFF' }}>
                    Mark as this Season&apos;s Main Featured Video
                  </span>
                </label>
                <span className="field-hint">
                  Automatically replaces any previously featured video in this season.
                </span>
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
