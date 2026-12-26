/**
 * Validation and sanitization utilities for HoH API
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DANGEROUS_PROTOCOL_RE = /^\s*(javascript|vbscript|file):/i;

export function isValidEmail(email) {
  if (!email || typeof email !== 'string') return false;
  return EMAIL_REGEX.test(email.trim().toLowerCase());
}

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function normalizePhone(phone) {
  return typeof phone === 'string' ? phone.trim() : '';
}

export function isValidPhone(phone) {
  if (!phone || typeof phone !== 'string') return false;
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidUrl(urlStr) {
  if (!urlStr || typeof urlStr !== 'string') return false;
  try {
    const parsed = new URL(urlStr.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function slugifyText(value, fallback = '') {
  const base = String(value || '').trim() || String(fallback || '').trim();
  return base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Validates external URLs or local asset/media paths.
 * Rejects unsafe scripting protocols; returns { value, error }.
 */
export function sanitizeMediaOrUrl(rawValue, { allowRelative = true, allowData = true, label = 'URL' } = {}) {
  const trimmed = String(rawValue ?? '').trim();
  if (!trimmed) return { value: '', error: null };

  if (DANGEROUS_PROTOCOL_RE.test(trimmed)) {
    return { value: '', error: `${label} uses an unsupported protocol.` };
  }

  if (trimmed.startsWith('data:')) {
    if (!allowData || !/^data:(image|video)\//i.test(trimmed)) {
      return { value: '', error: `${label} must be an image or video data URL.` };
    }
    return { value: trimmed, error: null };
  }

  if (allowRelative && trimmed.startsWith('/')) {
    return { value: trimmed, error: null };
  }

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname) {
      return { value: '', error: `${label} is not a valid web URL.` };
    }
    return { value: /^https?:\/\//i.test(trimmed) ? trimmed : candidate, error: null };
  } catch {
    return { value: '', error: `${label} is not a valid web URL.` };
  }
}

/**
 * Validates application submission payload according to Section 10
 */
export function validateApplicationInput(body = {}) {
  const name = (body.name || '').trim();
  const phone = normalizePhone(body.phone || '');
  const email = normalizeEmail(body.email || '');
  const city = (body.city || '').trim();
  const performanceVideo = (body.performanceVideo || body.tape || '').trim();
  const shortIntroduction = (body.shortIntroduction || body.bio || '').trim();
  const instagram = (body.instagram || '').trim();
  const youtube = (body.youtube || '').trim();
  const experience = (body.experience || body.exp || '').trim();

  const errors = [];

  if (!name) {
    errors.push('Full name is required');
  }

  if (!phone || !isValidPhone(phone)) {
    errors.push('A valid phone number with at least 10 digits is required');
  }

  if (!email || !isValidEmail(email)) {
    errors.push('A valid email address is required');
  }

  if (!city) {
    errors.push('City is required');
  }

  if (!performanceVideo || !isValidUrl(performanceVideo)) {
    errors.push('A valid performance video URL (YouTube, Drive, or Reel) is required');
  }

  if (!shortIntroduction) {
    errors.push('Short introduction is required');
  }

  if (instagram && !isValidUrl(instagram) && !instagram.startsWith('@')) {
    if (instagram.length < 2) {
      errors.push('Please provide a valid Instagram handle or URL');
    }
  }

  if (youtube && !isValidUrl(youtube) && !youtube.startsWith('@')) {
    if (youtube.length < 2) {
      errors.push('Please provide a valid YouTube channel or URL');
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      name,
      phone,
      email,
      city,
      performanceVideo,
      shortIntroduction,
      instagram,
      youtube,
      experience
    }
  };
}

/**
 * Escapes characters for safe regular expression querying (Section 26)
 */
export function escapeRegex(text = '') {
  if (typeof text !== 'string') return '';
  return text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export const VALID_APPLICATION_STATUSES = ['PENDING', 'SHORTLISTED', 'APPROVED', 'REJECTED'];
export const VALID_EVENT_STATUSES = ['UPCOMING', 'LIVE', 'COMPLETED'];
export const VALID_TICKET_AVAILABILITIES = ['OPEN', 'FAST_FILLING', 'SOLD_OUT', 'COMING_SOON'];
