const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const YT_PLAYLIST_RE = /^[a-zA-Z0-9_-]{10,}$/;

/**
 * Extracts and validates an 11-character YouTube video ID from a raw ID or watch/share/embed/live/shorts URL.
 */
export function extractYouTubeId(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (YT_ID_RE.test(trimmed)) return trimmed;

  try {
    const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|shorts\/|live\/|watch\?v=|&v=)([^#&?/]*).*/;
    const match = trimmed.match(regExp);
    const id = match?.[2];
    return id && YT_ID_RE.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * Extracts and validates a YouTube playlist ID from a raw ID or URL containing ?list= / &list=.
 */
export function extractYouTubePlaylistId(input) {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (!trimmed.includes('/') && !trimmed.includes('?') && YT_PLAYLIST_RE.test(trimmed)) {
    return trimmed;
  }

  try {
    const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const listParam = url.searchParams.get('list')?.trim();
    return listParam && YT_PLAYLIST_RE.test(listParam) ? listParam : null;
  } catch {
    return null;
  }
}

export function getYouTubeThumbnail(videoIdOrUrl) {
  const id = extractYouTubeId(videoIdOrUrl);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : '';
}
