export const DEFAULT_SITE_TITLE = "House of Humour (HoH) | India's Biggest Stand-Up Comedy Talent Hunt";
export const DEFAULT_SITE_DESC = "House of Humour is India's premier stand-up comedy talent hunt. Discover upcoming tour events, watch uncensored comedy sets, and apply to take the stage under the spotlight.";

export function formatTwoDigits(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  return num < 10 ? `0${num}` : String(num);
}

export function normalizeExternalHref(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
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

export function applyPageMetadata({ title = DEFAULT_SITE_TITLE, description = DEFAULT_SITE_DESC, ogImage = '/HoH.jpg' } = {}) {
  document.title = title;
  setMetaTag('meta[name="description"]', 'name', 'description', description);
  setMetaTag('meta[property="og:title"]', 'property', 'og:title', title);
  setMetaTag('meta[property="og:description"]', 'property', 'og:description', description);
  setMetaTag('meta[property="og:image"]', 'property', 'og:image', ogImage);
}

export function resetPageMetadata() {
  applyPageMetadata({
    title: DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESC,
    ogImage: '/HoH.jpg'
  });
}
