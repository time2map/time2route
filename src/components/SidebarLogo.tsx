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
      <a
        className="legal-link sidebar-logo-legal"
        href="https://time2map.com/privacy-policy"
        target="_blank"
        rel="noopener">
        Privacy Policy ↗︎
      </a>
    </div>
  );
}