import React from 'react';
import { Link } from 'react-router-dom';

export const Footer = () => {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-simple-content">
          <Link to="/" className="footer-brand">
            <img src="/HoH.jpg" alt="HoH" width="36" height="36" className="footer-logo-img" />
            <div>
              <span className="footer-title">
                HOUSE OF <span style={{ color: 'var(--orange)' }}>HUMOUR</span>
              </span>
              <span className="footer-tagline">India&apos;s Stand-Up Comedy Talent Hunt</span>
            </div>
          </Link>

          <nav className="footer-nav" aria-label="Footer Navigation">
            <Link to="/">Home</Link>
            <Link to="/participate">Participate</Link>
            <Link to="/tickets">Tickets</Link>
            <Link to="/recap">Recap</Link>
            <Link to="/sponsors">Sponsors</Link>
          </nav>

          <div className="footer-cta-actions">
            <Link to="/participate" className="btn btn-primary btn-xs">
              AUDITION NOW
            </Link>
          </div>
        </div>

        <div className="footer-bottom">
          <p>&copy; {new Date().getFullYear()} HOUSE OF HUMOUR (HoH). India&apos;s Biggest Stand-Up Comedy Talent Hunt.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
