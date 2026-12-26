import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useEscapeKey } from '../hooks/useEscapeKey.js';

function countSocialLinks(sponsor) {
  const s = sponsor?.socialLinks || {};
  const primary = ['instagram', 'facebook', 'linkedin', 'youtube', 'twitter']
    .filter((k) => Boolean(String(s[k] || '').trim())).length;
  const extra = Array.isArray(s.other) ? s.other.filter((u) => Boolean(String(u || '').trim())).length : 0;
  return primary + extra;
}

export const Sponsors = () => {
  const [sponsors, setSponsors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingSponsor, setEditingSponsor] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [logoInputMode, setLogoInputMode] = useState('upload');

  useEscapeKey(Boolean(editingSponsor), () => setEditingSponsor(null));

  useEffect(() => {
    loadSponsors();
  }, []);

  async function loadSponsors() {
    try {
      setLoading(true);
      const data = await api.getAdminSponsors();
      setSponsors(data || []);
    } catch (err) {
      console.error('Failed to load sponsors:', err);
    } finally {
      setLoading(false);
    }
  }

  const handleCreateNew = () => {
    const nextSortOrder = sponsors.length > 0
      ? Math.max(...sponsors.map((s) => Number(s.sortOrder) || 0)) + 1
      : 0;

    setEditingSponsor({
      id: '',
      name: '',
      logo: '',
      website: '',
      shortDescription: '',
      fullDescription: '',
      socialLinks: {
        instagram: '',
        facebook: '',
        linkedin: '',
        youtube: '',
        twitter: '',
        other: []
      },
      isActive: true,
      sortOrder: nextSortOrder
    });
    setLogoInputMode('upload');
    setSaveMsg(null);
  };

  const handleEdit = (sponsor) => {
    const shortDesc = sponsor.shortDescription || sponsor.description || '';
    const fullDesc = sponsor.fullDescription || sponsor.description || '';
    setEditingSponsor({
      id: sponsor.id || sponsor._id,
      name: sponsor.name || '',
      logo: sponsor.logo || '',
      website: sponsor.website || '',
      shortDescription: shortDesc,
      fullDescription: fullDesc === shortDesc ? (sponsor.fullDescription || '') : fullDesc,
      socialLinks: {
        instagram: sponsor.socialLinks?.instagram || '',
        facebook: sponsor.socialLinks?.facebook || '',
        linkedin: sponsor.socialLinks?.linkedin || '',
        youtube: sponsor.socialLinks?.youtube || '',
        twitter: sponsor.socialLinks?.twitter || '',
        other: Array.isArray(sponsor.socialLinks?.other) ? [...sponsor.socialLinks.other] : []
      },
      isActive: sponsor.isActive !== false,
      sortOrder: sponsor.sortOrder ?? 0
    });
    setLogoInputMode(sponsor.logo && sponsor.logo.startsWith('http') ? 'url' : 'upload');
    setSaveMsg(null);
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}" from the master sponsor directory? This will also remove them from all seasons.`)) return;
    try {
      await api.deleteSponsor(id);
      setSponsors((prev) => prev.filter((s) => (s.id || s._id) !== id));
      if (editingSponsor && editingSponsor.id === id) setEditingSponsor(null);
      setSaveMsg(`Sponsor "${name}" deleted successfully.`);
      setTimeout(() => setSaveMsg(null), 3000);
    } catch (err) {
      alert('Failed to delete sponsor: ' + err.message);
    }
  };

  const handleToggleActive = async (sponsor) => {
    const id = sponsor.id || sponsor._id;
    const nextActive = !sponsor.isActive;
    try {
      const updated = await api.updateSponsor(id, { isActive: nextActive });
      setSponsors((prev) =>
        prev.map((s) => ((s.id || s._id) === id ? updated : s))
      );
      setSaveMsg(`Sponsor "${sponsor.name}" ${nextActive ? 'published' : 'set to draft/hidden'}.`);
      setTimeout(() => setSaveMsg(null), 3000);
    } catch (err) {
      alert('Failed to update status: ' + err.message);
    }
  };

  const handleLogoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file (PNG, JPG, SVG, WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Image file size exceeds 5MB. Please choose a smaller image.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      setEditingSponsor((prev) => ({
        ...prev,
        logo: uploadEvent.target.result
      }));
    };
    reader.readAsDataURL(file);
  };

  const updateSocialField = (field, value) => {
    setEditingSponsor((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        [field]: value
      }
    }));
  };

  const addOtherSocialUrl = () => {
    setEditingSponsor((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        other: [...(prev.socialLinks.other || []), '']
      }
    }));
  };

  const updateOtherSocialUrl = (index, value) => {
    setEditingSponsor((prev) => {
      const next = [...(prev.socialLinks.other || [])];
      next[index] = value;
      return {
        ...prev,
        socialLinks: {
          ...prev.socialLinks,
          other: next
        }
      };
    });
  };

  const removeOtherSocialUrl = (index) => {
    setEditingSponsor((prev) => ({
      ...prev,
      socialLinks: {
        ...prev.socialLinks,
        other: (prev.socialLinks.other || []).filter((_, i) => i !== index)
      }
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editingSponsor.name.trim()) {
      alert('Please enter a sponsor name.');
      return;
    }

    try {
      setSaving(true);
      const shortDesc = editingSponsor.shortDescription.trim();
      const fullDesc = editingSponsor.fullDescription.trim();
      const sLinks = editingSponsor.socialLinks || {};

      const payload = {
        name: editingSponsor.name.trim(),
        logo: editingSponsor.logo.trim(),
        website: editingSponsor.website.trim(),
        shortDescription: shortDesc,
        description: shortDesc,
        fullDescription: fullDesc,
        socialLinks: {
          instagram: (sLinks.instagram || '').trim(),
          facebook: (sLinks.facebook || '').trim(),
          linkedin: (sLinks.linkedin || '').trim(),
          youtube: (sLinks.youtube || '').trim(),
          twitter: (sLinks.twitter || '').trim(),
          other: (sLinks.other || []).map((u) => u.trim()).filter(Boolean)
        },
        isActive: Boolean(editingSponsor.isActive),
        status: editingSponsor.isActive ? 'published' : 'draft',
        sortOrder: Number(editingSponsor.sortOrder) || 0
      };

      if (editingSponsor.id) {
        const updated = await api.updateSponsor(editingSponsor.id, payload);
        setSponsors((prev) =>
          prev.map((s) => ((s.id || s._id) === editingSponsor.id ? updated : s))
        );
        setSaveMsg(`Sponsor "${payload.name}" updated successfully!`);
      } else {
        const created = await api.createSponsor(payload);
        setSponsors((prev) => [...prev, created]);
        setSaveMsg(`Sponsor "${payload.name}" created successfully!`);
      }

      setEditingSponsor(null);
      setTimeout(() => setSaveMsg(null), 4000);
    } catch (err) {
      alert('Failed to save sponsor: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredSponsors = sponsors
    .filter((s) => {
      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;
      return (
        s.name?.toLowerCase().includes(q) ||
        s.shortDescription?.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q) ||
        s.website?.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0));

  const activeCount = sponsors.filter((s) => s.isActive !== false).length;

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Sponsor Management</h1>
          <p className="admin-page-desc">
            Manage master brand profiles, logos, descriptions, official websites, and social media links used across /sponsors and individual Recap seasons.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={handleCreateNew}>
          <span className="material-symbols-outlined">add</span>
          <span>ADD NEW SPONSOR</span>
        </button>
      </div>

      {saveMsg && (
        <div className="admin-success-box">
          <span className="material-symbols-outlined">check_circle</span>
          <span>{saveMsg}</span>
        </div>
      )}

      {/* Quick Stats Grid */}
      <div className="admin-stats-grid" style={{ marginBottom: '20px' }}>
        <div className="stat-card">
          <span className="stat-label">TOTAL SPONSORS</span>
          <span className="stat-val">{sponsors.length}</span>
          <span className="stat-sub">Configured in database</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">PUBLISHED / ACTIVE</span>
          <span className="stat-val stat-success">{activeCount}</span>
          <span className="stat-sub">Visible on public pages</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">DRAFT / HIDDEN</span>
          <span className="stat-val stat-warning">{sponsors.length - activeCount}</span>
          <span className="stat-sub">Hidden from public</span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="admin-search-bar">
        <div className="search-input-wrap">
          <span className="material-symbols-outlined">search</span>
          <input
            type="text"
            placeholder="Search sponsors by brand name, tagline, or website..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        {searchQuery && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSearchQuery('')}
          >
            Clear
          </button>
        )}
      </div>

      {/* Sponsors Table */}
      <div className="admin-card">
        {loading ? (
          <div className="text-center" style={{ padding: '32px 0' }}>
            <p>Loading sponsors...</p>
          </div>
        ) : filteredSponsors.length === 0 ? (
          <div className="text-center" style={{ padding: '40px 16px' }}>
            <span
              className="material-symbols-outlined"
              style={{ fontSize: '48px', color: 'var(--gray)', marginBottom: '12px' }}
            >
              handshake
            </span>
            <h3 style={{ marginBottom: '8px', color: '#FFF' }}>
              {searchQuery ? 'No sponsors match your search' : 'No sponsors added yet'}
            </h3>
            <p style={{ color: 'var(--gray)', marginBottom: '20px', fontSize: '14px' }}>
              {searchQuery
                ? 'Try a different search keyword.'
                : 'Add brand partners and assign them to any House of Humour season.'}
            </p>
            {!searchQuery && (
              <button type="button" className="btn btn-primary btn-sm" onClick={handleCreateNew}>
                + Add First Sponsor
              </button>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: '70px' }}>Order</th>
                  <th style={{ width: '80px' }}>Logo</th>
                  <th>Brand Name</th>
                  <th>Links</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredSponsors.map((sponsor) => {
                  const id = sponsor.id || sponsor._id;
                  const socialCount = countSocialLinks(sponsor);
                  const desc = sponsor.shortDescription || sponsor.description || '';

                  return (
                    <tr key={id}>
                      <td>
                        <span className="sort-order-pill">#{sponsor.sortOrder ?? 0}</span>
                      </td>
                      <td>
                        <div className="admin-logo-thumb-box">
                          {sponsor.logo ? (
                            <img
                              src={sponsor.logo}
                              alt={sponsor.name}
                              className="admin-logo-thumb"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                                const fb = e.currentTarget.parentElement.querySelector('.admin-logo-fb');
                                if (fb) fb.style.display = 'flex';
                              }}
                            />
                          ) : null}
                          <div
                            className="admin-logo-fb"
                            style={{ display: sponsor.logo ? 'none' : 'flex' }}
                          >
                            <span>{sponsor.name.slice(0, 2).toUpperCase()}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#FFF' }}>{sponsor.name}</div>
                        {desc && (
                          <div
                            style={{
                              fontSize: '12px',
                              color: 'var(--gray)',
                              maxWidth: '340px',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {desc}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {sponsor.website ? (
                            <a
                              href={sponsor.website.startsWith('http') ? sponsor.website : `https://${sponsor.website}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="video-link-tag"
                            >
                              <span>{sponsor.website.replace(/^https?:\/\//, '')}</span>
                              <span className="material-symbols-outlined" style={{ fontSize: '14px' }}>
                                open_in_new
                              </span>
                            </a>
                          ) : (
                            <span style={{ color: 'var(--gray)', fontSize: '12px' }}>No website</span>
                          )}
                          <span style={{ fontSize: '11px', color: 'var(--gray)' }}>
                            {socialCount} social {socialCount === 1 ? 'link' : 'links'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={`status-pill ${sponsor.isActive ? 'pill-approved' : 'pill-completed'}`}
                          style={{ cursor: 'pointer', border: 'none' }}
                          onClick={() => handleToggleActive(sponsor)}
                          title="Click to publish/unpublish"
                        >
                          {sponsor.isActive ? 'PUBLISHED' : 'DRAFT'}
                        </button>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => handleToggleActive(sponsor)}
                            title={sponsor.isActive ? 'Set to Draft' : 'Publish sponsor'}
                            aria-label="Toggle status"
                          >
                            <span className="material-symbols-outlined">
                              {sponsor.isActive ? 'visibility_off' : 'visibility'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="btn-icon"
                            onClick={() => handleEdit(sponsor)}
                            title="Edit sponsor"
                            aria-label="Edit"
                          >
                            <span className="material-symbols-outlined">edit</span>
                          </button>
                          <button
                            type="button"
                            className="btn-icon text-danger"
                            onClick={() => handleDelete(id, sponsor.name)}
                            title="Delete sponsor"
                            aria-label="Delete"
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

      {/* Sponsor Add/Edit Modal */}
      {editingSponsor && (
        <div className="admin-modal-backdrop" onClick={() => setEditingSponsor(null)}>
          <div className="admin-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h2>{editingSponsor.id ? 'Edit Sponsor Profile' : 'Add New Sponsor'}</h2>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setEditingSponsor(null)}
                aria-label="Close dialog"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSave} className="admin-form">
              <div className="form-group">
                <label>
                  Sponsor / Brand Name <span className="req">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Red Bull, Spotify, OnePlus"
                  value={editingSponsor.name}
                  onChange={(e) => setEditingSponsor({ ...editingSponsor, name: e.target.value })}
                />
              </div>

              {/* Sponsor Logo Section */}
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ margin: 0 }}>Sponsor Logo</label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className={`btn btn-xs ${logoInputMode === 'upload' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setLogoInputMode('upload')}
                    >
                      File Upload
                    </button>
                    <button
                      type="button"
                      className={`btn btn-xs ${logoInputMode === 'url' ? 'btn-primary' : 'btn-secondary'}`}
                      onClick={() => setLogoInputMode('url')}
                    >
                      Image URL
                    </button>
                  </div>
                </div>

                {logoInputMode === 'upload' ? (
                  <div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload}
                      className="admin-file-input"
                    />
                    <small style={{ color: 'var(--gray)', fontSize: '11px', display: 'block', marginTop: '4px' }}>
                      PNG, JPG, SVG, WebP up to 5MB. Transparent PNG recommended.
                    </small>
                  </div>
                ) : (
                  <input
                    type="url"
                    placeholder="https://example.com/logo.png"
                    value={editingSponsor.logo}
                    onChange={(e) => setEditingSponsor({ ...editingSponsor, logo: e.target.value })}
                  />
                )}

                {editingSponsor.logo && (
                  <div className="admin-logo-preview-box">
                    <img
                      src={editingSponsor.logo}
                      alt="Logo preview"
                      className="admin-logo-preview-img"
                    />
                    <button
                      type="button"
                      className="btn btn-outline-danger btn-xs"
                      onClick={() => setEditingSponsor({ ...editingSponsor, logo: '' })}
                    >
                      Remove Logo
                    </button>
                  </div>
                )}
              </div>

              {/* Website & Sort Order */}
              <div className="form-row">
                <div className="form-group">
                  <label>Official Website URL</label>
                  <input
                    type="text"
                    placeholder="https://brand.com"
                    value={editingSponsor.website}
                    onChange={(e) => setEditingSponsor({ ...editingSponsor, website: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Global Sort Order</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={editingSponsor.sortOrder}
                    onChange={(e) => setEditingSponsor({ ...editingSponsor, sortOrder: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Short Description (Shown on Sponsor Cards)</label>
                <input
                  type="text"
                  placeholder="e.g. Official Beverage Partner for House of Humour"
                  value={editingSponsor.shortDescription}
                  onChange={(e) => setEditingSponsor({ ...editingSponsor, shortDescription: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Full Description (Shown in Sponsor Profile Modal)</label>
                <textarea
                  rows="3"
                  placeholder="Complete brand story, partnership highlights, and audience engagement..."
                  value={editingSponsor.fullDescription}
                  onChange={(e) => setEditingSponsor({ ...editingSponsor, fullDescription: e.target.value })}
                />
              </div>

              {/* Social Links Section */}
              <div className="admin-form-section">
                <h3 className="admin-form-section-title">Social Media Profiles (Optional)</h3>
                <p className="field-hint" style={{ marginBottom: '12px' }}>
                  Only filled links will appear on the public sponsor profile modal.
                </p>

                <div className="form-row">
                  <div className="form-group">
                    <label>Instagram URL</label>
                    <input
                      type="url"
                      placeholder="https://instagram.com/brand"
                      value={editingSponsor.socialLinks.instagram}
                      onChange={(e) => updateSocialField('instagram', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label>Facebook URL</label>
                    <input
                      type="url"
                      placeholder="https://facebook.com/brand"
                      value={editingSponsor.socialLinks.facebook}
                      onChange={(e) => updateSocialField('facebook', e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>LinkedIn URL</label>
                    <input
                      type="url"
                      placeholder="https://linkedin.com/company/brand"
                      value={editingSponsor.socialLinks.linkedin}
                      onChange={(e) => updateSocialField('linkedin', e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label>YouTube URL</label>
                    <input
                      type="url"
                      placeholder="https://youtube.com/@brand"
                      value={editingSponsor.socialLinks.youtube}
                      onChange={(e) => updateSocialField('youtube', e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label>Twitter / X URL</label>
                  <input
                    type="url"
                    placeholder="https://x.com/brand"
                    value={editingSponsor.socialLinks.twitter}
                    onChange={(e) => updateSocialField('twitter', e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ margin: 0 }}>Other Social Media URLs</label>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={addOtherSocialUrl}
                    >
                      + Add URL
                    </button>
                  </div>
                  {(editingSponsor.socialLinks.other || []).map((otherUrl, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                      <input
                        type="url"
                        placeholder="https://threads.net/@brand"
                        value={otherUrl}
                        onChange={(e) => updateOtherSocialUrl(idx, e.target.value)}
                        style={{ flex: 1 }}
                      />
                      <button
                        type="button"
                        className="btn-icon text-danger"
                        onClick={() => removeOtherSocialUrl(idx)}
                        title="Remove link"
                      >
                        <span className="material-symbols-outlined">delete</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={editingSponsor.isActive}
                    onChange={(e) =>
                      setEditingSponsor({ ...editingSponsor, isActive: e.target.checked })
                    }
                    style={{ width: '18px', height: '18px', accentColor: 'var(--orange)' }}
                  />
                  <span style={{ fontSize: '14px', color: '#FFF' }}>
                    Published (visible on /sponsors and assigned Recap seasons)
                  </span>
                </label>
              </div>

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingSponsor(null)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingSponsor.id ? 'Save Changes' : 'Create Sponsor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Sponsors;
