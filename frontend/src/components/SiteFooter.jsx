import { Link, useNavigate } from "react-router-dom";
import { FaInstagram, FaLinkedinIn } from "react-icons/fa";
import { FaXTwitter } from "react-icons/fa6";
import { Mail } from "lucide-react";
import { SOCIAL_LINK_ITEMS } from "../constants/socials";

const PRODUCT_LINKS = [
  { label: "Private Rooms", to: "/#private-rooms" },
  { label: "Public Rooms", to: "/#features" },
  { label: "Live Events", to: "/#events" },
  { label: "Pricing", to: "/#pricing" },
  { label: "FAQ", to: "/#faq" },
];

const RESOURCE_LINKS = [
  { label: "Privacy Policy", to: "/privacy-policy" },
  { label: "Terms of Service", to: "/terms-of-service" }
];

const socialIcons = {
  instagram: FaInstagram,
  twitter: FaXTwitter,
  linkedin: FaLinkedinIn,
};

export default function SiteFooter() {
  const navigate = useNavigate();

  return (
    <footer className="lp-footer">
      <div className="lp-footer-inner">
        <div className="lp-footer-brand">
          <Link to="/" className="lp-logo lp-pixel" aria-label="TogetherUs home">
            <img src="/logo.png" alt="" className="lp-logo-mark" aria-hidden="true" />
            TogetherUs
          </Link>
          <p className="lp-footer-tagline">
            Private rooms, partner invites, and shared features in a persistent pixel world.
          </p>
          <div className="lp-footer-brand-socials">
            <a
              href="mailto:togetherus.support@gmail.com"
              aria-label="Email TogetherUs support"
              title="togetherus.support@gmail.com"
              className="lp-footer-brand-social"
            >
              <Mail size={18} />
            </a>
            {SOCIAL_LINK_ITEMS.map((item) => {
              const Icon = socialIcons[item.key];
              if (!Icon) return null;

              return (
                <a
                  key={item.key}
                  href={item.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`TogetherUs ${item.label}`}
                  title={item.label}
                  className="lp-footer-brand-social"
                >
                  <Icon />
                </a>
              );
            })}
          </div>
        </div>

        <div className="lp-footer-col">
          <h4 className="lp-footer-col-title">Product</h4>
          {PRODUCT_LINKS.map((link) => (
            <Link key={link.label} to={link.to} className="lp-footer-link">
              {link.label}
            </Link>
          ))}
        </div>

        <div className="lp-footer-col">
          <h4 className="lp-footer-col-title">Account</h4>
          <button onClick={() => navigate("/app")} className="lp-footer-link text-left">
            Get Started
          </button>
          <button onClick={() => navigate("/app")} className="lp-footer-link text-left">
            Open App
          </button>
          {RESOURCE_LINKS.map((link) => (
            <Link key={link.label} to={link.to} className="lp-footer-link">
              {link.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="lp-footer-bottom">
        <span>Copyright {new Date().getFullYear()} TogetherUs. All rights reserved.</span>
        <div className="flex gap-5 flex-wrap">
          {RESOURCE_LINKS.map((link) => (
            <Link key={link.label} to={link.to} className="lp-footer-link">
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
