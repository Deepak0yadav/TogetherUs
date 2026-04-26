import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

function HeaderLink({ link, onClick }) {
  if (link.to) {
    return (
      <Link to={link.to} className="lp-nav-link" onClick={onClick}>
        {link.label}
      </Link>
    );
  }

  return (
    <a href={link.href} className="lp-nav-link" onClick={onClick}>
      {link.label}
    </a>
  );
}

export default function LandingSiteHeader({ links = [] }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <header className="lp-nav">
      <div className="lp-nav-inner">
        <Link to="/" className="lp-logo lp-pixel" aria-label="TogetherUs home">
          <img src="/logo.png" alt="" className="lp-logo-mark" aria-hidden="true" />
          TogetherUs
        </Link>

        <nav className="lp-nav-links" aria-label="Main navigation">
          {links.map((link) => (
            <HeaderLink key={link.label} link={link} />
          ))}
        </nav>

        <div className="lp-nav-actions">
          <button onClick={() => navigate("/app")} className="lp-btn-primary">
            Get Started
          </button>
        </div>

        <button
          className="lp-hamburger"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span className={`lp-ham-bar ${menuOpen ? "rotate-45 translate-y-[7px]" : ""}`} />
          <span className={`lp-ham-bar ${menuOpen ? "opacity-0" : ""}`} />
          <span className={`lp-ham-bar ${menuOpen ? "-rotate-45 -translate-y-[7px]" : ""}`} />
        </button>
      </div>

      {menuOpen ? (
        <div className="lp-mobile-menu">
          {links.map((link) => (
            <HeaderLink
              key={link.label}
              link={link}
              onClick={() => setMenuOpen(false)}
            />
          ))}
          <div className="lp-mobile-actions">
            <button
              onClick={() => {
                navigate("/app");
                setMenuOpen(false);
              }}
              className="lp-btn-primary w-full"
            >
              Get Started
            </button>
          </div>
        </div>
      ) : null}
    </header>
  );
}
