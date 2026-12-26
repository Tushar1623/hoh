// Centralized API Base URL configuration (always ensures /api suffix)
const RAW_API_BASE = (
  import.meta.env.VITE_API_URL?.trim() ||
  (import.meta.env.PROD ? 'https://hoh-backend.onrender.com/api' : 'http://localhost:5000/api')
).replace(/\/+$/, '');

const API_BASE = (RAW_API_BASE === '/api' || RAW_API_BASE.endsWith('/api'))
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api`;

async function request(endpoint, options = {}) {
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE}${cleanPath}`;
  const token = sessionStorage.getItem('hoh_admin_token');

  const headers = {
    ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch (networkErr) {
    const err = new Error('Unable to connect to the server. Please try again.');
    err.status = 0;
    err.code = 'NETWORK_ERROR';
    err.originalError = networkErr;
    throw err;
  }

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    if (response.status === 401 && cleanPath !== '/auth/login') {
      sessionStorage.removeItem('hoh_admin_token');
    }
    const errorMsg = data?.error || data?.message || `Request failed with status ${response.status}`;
    const err = new Error(errorMsg);
    err.status = response.status;
    err.code = data?.code;
    throw err;
  }

  if (response.status !== 204 && !isJson) {
    const err = new Error('Unexpected non-JSON response from API server.');
    err.status = response.status;
    err.code = 'INVALID_RESPONSE';
    throw err;
  }

  return data;
}

export const api = {
  // Health Status
  getHealth() {
    return request('/health');
  },

  // Public Events
  getNextEvent() {
    return request('/events/next');
  },

  getEvents() {
    return request('/events');
  },

  // Public Featured Video
  getFeaturedVideo() {
    return request('/video');
  },

  // Public Ticket Settings
  getTicketSettings() {
    return request('/tickets');
  },
  getTickets() {
    return request('/tickets');
  },

  // Public Site Settings
  getSettings() {
    return request('/settings');
  },

  // Public Sponsors
  getSponsors() {
    return request('/sponsors');
  },

  // Public Recaps (Season-wise Playlist)
  getRecapSeasons() {
    return request('/recap/seasons');
  },

  getRecapSeason(slug) {
    return request(`/recap/seasons/${encodeURIComponent(slug)}`);
  },

  getRecapSeasonVideos(slug) {
    return request(`/recap/seasons/${encodeURIComponent(slug)}/videos`);
  },

  getRecapSeasonSponsors(slug) {
    return request(`/recap/seasons/${encodeURIComponent(slug)}/sponsors`);
  },

  getRecapSponsor(idOrSlug) {
    return request(`/recap/sponsors/${encodeURIComponent(idOrSlug)}`);
  },

  getRecapVideo(id) {
    return request(`/recap/videos/${encodeURIComponent(id)}`);
  },

  // Legacy alias
  getRecaps() {
    return request('/recap/seasons');
  },

  // Public Contestant Application
  submitApplication(formData) {
    return request('/applications', {
      method: 'POST',
      body: JSON.stringify(formData)
    });
  },

  // Admin Events
  createEvent(eventData) {
    return request('/events', {
      method: 'POST',
      body: JSON.stringify(eventData)
    });
  },

  updateEvent(id, eventData) {
    return request(`/events/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(eventData)
    });
  },

  deleteEvent(id) {
    return request(`/events/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // Admin Applications
  getApplications(search = '') {
    const query = search ? `?search=${encodeURIComponent(search)}` : '';
    return request(`/applications${query}`);
  },

  updateApplication(id, appData) {
    return request(`/applications/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(appData)
    });
  },

  deleteApplication(id) {
    return request(`/applications/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // Admin Featured Video
  updateFeaturedVideo(videoData) {
    return request('/video', {
      method: 'PUT',
      body: JSON.stringify(videoData)
    });
  },

  // Admin Tickets
  updateTicketSettings(ticketData) {
    return request('/tickets', {
      method: 'PUT',
      body: JSON.stringify(ticketData)
    });
  },
  updateTickets(ticketData) {
    return request('/tickets', {
      method: 'PUT',
      body: JSON.stringify(ticketData)
    });
  },

  // Admin Sponsors
  getAdminSponsors() {
    return request('/sponsors/admin');
  },

  createSponsor(sponsorData) {
    return request('/sponsors', {
      method: 'POST',
      body: JSON.stringify(sponsorData)
    });
  },

  updateSponsor(id, sponsorData) {
    return request(`/sponsors/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(sponsorData)
    });
  },

  deleteSponsor(id) {
    return request(`/sponsors/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // Admin Recap Seasons & Playlist Videos
  getAdminRecapSeasons() {
    return request('/admin/recap/seasons');
  },

  createRecapSeason(seasonData) {
    return request('/admin/recap/seasons', {
      method: 'POST',
      body: JSON.stringify(seasonData)
    });
  },

  updateRecapSeason(id, seasonData) {
    return request(`/admin/recap/seasons/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(seasonData)
    });
  },

  deleteRecapSeason(id, { cascade = false } = {}) {
    const query = cascade ? '?cascade=true' : '';
    return request(`/admin/recap/seasons/${encodeURIComponent(id)}${query}`, {
      method: 'DELETE'
    });
  },

  getAdminRecapSeasonVideos(seasonId) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/videos`);
  },

  createRecapVideo(seasonId, videoData) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/videos`, {
      method: 'POST',
      body: JSON.stringify(videoData)
    });
  },

  updateRecapVideo(id, videoData) {
    return request(`/admin/recap/videos/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(videoData)
    });
  },

  reorderRecapVideos(seasonId, orderedIds) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/videos/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds })
    });
  },

  deleteRecapVideo(id) {
    return request(`/admin/recap/videos/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // Admin Season-Specific Sponsors
  getAdminRecapSeasonSponsors(seasonId) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/sponsors`);
  },

  assignRecapSeasonSponsor(seasonId, payload) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/sponsors`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  },

  updateRecapSeasonSponsor(seasonId, assignmentId, payload) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/sponsors/${encodeURIComponent(assignmentId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  },

  reorderRecapSeasonSponsors(seasonId, orderedIds) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/sponsors/reorder`, {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds })
    });
  },

  removeRecapSeasonSponsor(seasonId, assignmentId) {
    return request(`/admin/recap/seasons/${encodeURIComponent(seasonId)}/sponsors/${encodeURIComponent(assignmentId)}`, {
      method: 'DELETE'
    });
  },

  // Admin Settings
  updateSettings(settingsData) {
    return request('/settings', {
      method: 'PUT',
      body: JSON.stringify(settingsData)
    });
  },

  // Authentication
  async login(password) {
    const result = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password })
    });
    if (result?.token) {
      sessionStorage.setItem('hoh_admin_token', result.token);
      return true;
    }
    return false;
  },

  async logout() {
    try {
      await request('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    } finally {
      sessionStorage.removeItem('hoh_admin_token');
    }
  },

  async verifyAuth({ strict = false } = {}) {
    try {
      const res = await request('/auth/verify');
      return Boolean(res?.authenticated);
    } catch (err) {
      if (strict && err?.status !== 401) {
        throw err;
      }
      return false;
    }
  },

  isAuthenticated() {
    return Boolean(sessionStorage.getItem('hoh_admin_token'));
  }
};

export default api;
