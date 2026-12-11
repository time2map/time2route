import logoIcon from '../assets/time2Route.svg';

export function SidebarLogo() {
  return (
    <div className="sidebar-logo">
      <a
        href="https://time2map.com/lab/time-2-route"
        aria-label="Open Time2Route"
        target="_blank"
      >
        <img
          src={logoIcon}
          alt="Time2Route logo"
          className="sidebar-logo-icon"
        />
      </a>
      <span className="legal-links sidebar-logo-legal">
        <a
          className="legal-link"
          href="https://time2map.com/privacy-policy"
          target="_blank"
          rel="noopener">
          Privacy Policy ↗︎
        </a>
        {/* reopens the cookie banner of time2map.com/embed/consent.js (see index.html) */}
        <button type="button" className="legal-link" data-consent-open>
          Cookie settings
        </button>
      </span>
    </div>
  );
}