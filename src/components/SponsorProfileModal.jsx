import React from 'react';
import { useEscapeKey } from '../hooks/useEscapeKey.js';
import { normalizeExternalHref } from '../utils/seo.js';

function formatOtherLabel(rawUrl) {
  try {
    const u = new URL(normalizeExternalHref(rawUrl));
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return 'Social Link';
  }
}

function PlatformIcon({ platform }) {
  switch (platform) {
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
          <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
          <path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002zM7 8.48H3V21h4V8.48zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.52 3.55 12 3.55 12 3.55s-7.52 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.86.5 9.38.5 9.38.5s7.52 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81zM9.6 15.57V8.43L15.82 12 9.6 15.57z" />
        </svg>
      );
    case 'twitter':
      return (
        <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    default:
      return (
        <span className="material-symbols-outlined" style={{ fontSize: '18px' }} aria-hidden="true">
          language
        </span>
      );
  }
}

export const SponsorProfileModal = ({ sponsor, seasonTitle, onClose }) => {
  useEscapeKey(Boolean(sponsor), onClose);

  if (!sponsor) return null;

  const websiteUrl = normalizeExternalHref(sponsor.website);
  const fullDesc = sponsor.fullDescription || sponsor.shortDescription || sponsor.description || '';

  const socialItems = [
    { key: 'instagram', label: 'Instagram', url: normalizeExternalHref(sponsor.socialLinks?.instagram) },
    { key: 'facebook', label: 'Facebook', url: normalizeExternalHref(sponsor.socialLinks?.facebook) },
    { key: 'linkedin', label: 'LinkedIn', url: normalizeExternalHref(sponsor.socialLinks?.linkedin) },
    { key: 'youtube', label: 'YouTube', url: normalizeExternalHref(sponsor.socialLinks?.youtube) },
    { key: 'twitter', label: 'X / Twitter', url: normalizeExternalHref(sponsor.socialLinks?.twitter) }
  ].filter((item) => Boolean(item.url));

  const otherItems = (Array.isArray(sponsor.socialLinks?.other) ? sponsor.socialLinks.other : [])
    .map((raw, idx) => ({
      key: `other-${idx}`,
      label: formatOtherLabel(raw),
      url: normalizeExternalHref(raw)
    }))
    .filter((item) => Boolean(item.url));

  const allSocialLinks = [...socialItems, ...otherItems];

  return (
    <div
      className="admin-modal-backdrop sponsor-profile-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sponsor-modal-title"
    >
      <div className="sponsor-profile-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="sponsor-modal-close"
          onClick={onClose}
          aria-label="Close sponsor details"
        >
          <span className="material-symbols-outlined">close</span>
        </button>

        <div className="sponsor-modal-top">
          <div className="sponsor-modal-logo-box">
            {sponsor.logo ? (
              <img
                src={sponsor.logo}
                alt={`${sponsor.name} logo`}
                className="sponsor-logo-img"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                  const fb = e.currentTarget.parentElement.querySelector('.sponsor-logo-fallback');
                  if (fb) fb.style.display = 'flex';
                }}
              />
            ) : null}
            <div className="sponsor-logo-fallback" style={{ display: sponsor.logo ? 'none' : 'flex' }}>
              <span>{sponsor.name.slice(0, 2).toUpperCase()}</span>
            </div>
          </div>

          <div className="sponsor-modal-heading">
            <div className="sponsor-modal-pills">
              {sponsor.sponsorTier && (
                <span className="season-num-pill">{sponsor.sponsorTier}</span>
              )}
              {seasonTitle && (
                <span className="season-year-pill">{seasonTitle}</span>
              )}
            </div>
            <h2 id="sponsor-modal-title" className="sponsor-modal-name">{sponsor.name}</h2>
          </div>
        </div>

        {fullDesc && (
          <div className="sponsor-modal-body">
            <p className="sponsor-modal-desc">{fullDesc}</p>
          </div>
        )}

        <div className="sponsor-modal-actions">
          {websiteUrl && (
            <a
              href={websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary"
            >
              <span>VISIT OFFICIAL WEBSITE</span>
              <span className="material-symbols-outlined" style={{ fontSize: '18px' }}>open_in_new</span>
            </a>
          )}
        </div>

        {allSocialLinks.length > 0 && (
          <div className="sponsor-modal-socials">
            <span className="sponsor-socials-label">CONNECT ON SOCIAL MEDIA</span>
            <div className="sponsor-socials-list">
              {allSocialLinks.map((social) => (
                <a
                  key={social.key}
                  href={social.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sponsor-social-pill"
                >
                  <PlatformIcon platform={social.key} />
                  <span>{social.label}</span>
                  <span className="material-symbols-outlined" style={{ fontSize: '14px', opacity: 0.7 }}>
                    arrow_outward
                  </span>
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SponsorProfileModal;
