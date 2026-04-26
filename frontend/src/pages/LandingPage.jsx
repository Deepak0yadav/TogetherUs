import { useState } from "react";
import { motion } from "framer-motion";
import { useNavigate, Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronRight,
  Users,
  Calendar,
  Gamepad2,
  Sparkles,
  Lock,
  Video,
  Heart,
} from "lucide-react";

const NAV_LINKS = [
  { label: "Features", href: "#private-rooms" },
  { label: "Public Rooms", href: "#features" },
  { label: "Events", href: "#events" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQ", href: "#faq" },
];

const FAQS = [
  {
    q: "What kind of virtual spaces can I explore?",
    a: "TogetherUs has immersive 2D pixel-art spaces including private apartments, cozy cafes, garden zones, and public rooms. Your world stays persistent, so it is always ready when you return.",
  },
  {
    q: "Do I need to download anything to get started?",
    a: "No downloads needed. TogetherUs runs entirely in your browser on desktop and mobile.",
  },
  {
    q: "How does privacy work in public rooms?",
    a: "Public rooms are community spaces. Your private room is separate, invite-only, and controlled exclusively by you and your partner.",
  },
  {
    q: "Can we create a private room and invite each other?",
    a: "Yes. You can create a private room, share a unique invite link, and enjoy watch parties, music, study sessions, chat, games, and more — together.",
  },
];

// Framer Motion scroll reveal wrapper
function RevealBlock({ children, className = "", delay = 0, direction = "up" }) {
  const variants = {
    up: { opacity: 0, y: 36 },
    left: { opacity: 0, x: -36 },
    right: { opacity: 0, x: 36 },
  };
  return (
    <motion.div
      className={className}
      initial={variants[direction] ?? variants.up}
      whileInView={{ opacity: 1, y: 0, x: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.62, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

// ── NavBar ────────────────────────────────────────────────────────────────────
function NavBar({ onGetStarted }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="lp-nav">
      <div className="lp-nav-inner">
        {/* Logo: ONLY element using pixel font */}
        <Link to="/" className="lp-logo lp-pixel" aria-label="TogetherUs home">
          <span className="lp-logo-dot" />
          TogetherUs
        </Link>

        <nav className="lp-nav-links" aria-label="Main navigation">
          {NAV_LINKS.map((link) => (
            <a key={link.label} href={link.href} className="lp-nav-link">
              {link.label}
            </a>
          ))}
        </nav>

        {/* Single CTA — no separate Login button */}
        <div className="lp-nav-actions">
          <button id="nav-get-started" onClick={onGetStarted} className="lp-btn-primary">
            Get Started
          </button>
        </div>

        <button
          className="lp-hamburger"
          onClick={() => setMenuOpen((v) => !v)}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
        >
          <span className={`lp-ham-bar ${menuOpen ? "rotate-45 translate-y-[7px]" : ""}`} />
          <span className={`lp-ham-bar ${menuOpen ? "opacity-0" : ""}`} />
          <span className={`lp-ham-bar ${menuOpen ? "-rotate-45 -translate-y-[7px]" : ""}`} />
        </button>
      </div>

      {menuOpen && (
        <div className="lp-mobile-menu">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="lp-mobile-link"
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <div className="lp-mobile-actions">
            <button
              id="mobile-get-started"
              onClick={() => { onGetStarted(); setMenuOpen(false); }}
              className="lp-btn-primary w-full"
            >
              Get Started
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

// ── Video Placeholder ─────────────────────────────────────────────────────────
function VideoPlaceholder({ label = "Video coming soon" }) {
  return (
    <div className="lp-video-wrap">
      <div className="lp-video-inner">
        {/* Drop your video src here when ready */}
        <video
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-cover"
          src=""
        />
        <div className="lp-video-placeholder">
          <div className="lp-video-icon">▶</div>
          <p className="lp-video-label">{label}</p>
        </div>
      </div>
    </div>
  );
}

// ── FAQ Accordion Item ────────────────────────────────────────────────────────
function FaqItem({ q, a }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`lp-faq-item ${open ? "lp-faq-item--open" : ""}`}>
      <button
        className="lp-faq-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>{q}</span>
        <ChevronDown
          size={20}
          className={`lp-faq-chevron transition-transform duration-250 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className="lp-faq-body">{a}</div>}
    </div>
  );
}

// ── Feature Bullet List ───────────────────────────────────────────────────────
function FeatureList({ items }) {
  return (
    <ul className="lp-feature-list">
      {items.map((item) => (
        <li key={item}>
          <span className="lp-check">✦</span>
          {item}
        </li>
      ))}
    </ul>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
export default function LandingPage() {
  const navigate = useNavigate();
  const handleGetStarted = () => navigate("/app");

  return (
    <div className="lp-root">
      <NavBar onGetStarted={handleGetStarted} />

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className="lp-hero" id="hero">
        <div className="lp-blob lp-blob--1" aria-hidden="true" />
        <div className="lp-blob lp-blob--2" aria-hidden="true" />
        <div className="lp-blob lp-blob--3" aria-hidden="true" />

        <motion.div
          className="lp-hero-inner"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="lp-hero-badge">
            <Sparkles size={14} className="inline mr-1.5" />
            Public Beta — Free Forever
          </div>

          <h1 className="lp-hero-headline">
            Shared Pixel World,
            <br className="hidden sm:block" />
            <span className="lp-hero-highlight">No Matter the Distance</span>
          </h1>

          <p className="lp-hero-sub">
            Create a private room for two, drop an invite link to your partner, and enjoy
            watch parties, music, study sessions, games and video calls — all in one cozy
            virtual apartment.
          </p>

          {/* Single primary CTA */}
          <div className="lp-hero-actions">
            <button
              id="hero-get-started"
              onClick={handleGetStarted}
              className="lp-btn-primary lp-btn-primary--lg"
            >
              Get Started — It&apos;s Free
              <ChevronRight size={18} className="ml-1" />
            </button>
          </div>

          <motion.div
            className="lp-hero-video-wrap"
            initial={{ opacity: 0, y: 40, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.85, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <VideoPlaceholder label="App preview — scroll scenes & features" />
          </motion.div>
        </motion.div>
      </section>

      {/* ── PRIVATE ROOMS (NEW) ───────────────────────────────────────────── */}
      <section className="lp-section lp-section--private" id="private-rooms">
        <div className="lp-section-inner">
          <div className="lp-feature-split">
            <RevealBlock className="lp-feature-text" direction="left">
              <div className="lp-eyebrow">
                <Lock size={14} className="inline mr-1.5" />
                Private Rooms
              </div>
              <h2 className="lp-section-headline">
                Your Private Virtual Sanctuary
              </h2>
              <p className="lp-section-body">
                Create a secure private room built exclusively for the two of you. Generate a
                unique invite link for your partner and unlock the full TogetherUs apartment —
                watch movies, hop on a video call, study together, or simply share the same
                space across any distance.
              </p>
              <FeatureList
                items={[
                  "One-click invite link — share & join instantly",
                  "Fully private, invite-only space",
                  "Voice & video calling built right in",
                  "Watch parties, music, study, games & chat",
                ]}
              />
              <button
                id="private-rooms-cta"
                onClick={handleGetStarted}
                className="lp-btn-primary mt-8"
              >
                Create Your Room
              </button>
            </RevealBlock>

            <RevealBlock className="lp-feature-media" delay={0.1} direction="right">
              <VideoPlaceholder label="Private room preview" />
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* ── PUBLIC ROOMS ─────────────────────────────────────────────────── */}
      <section className="lp-section lp-section--tinted" id="features">
        <div className="lp-section-inner">
          <div className="lp-feature-split">
            <RevealBlock className="lp-feature-text" direction="left">
              <div className="lp-eyebrow">
                <Users size={14} className="inline mr-1.5" />
                Public Rooms &amp; Match
              </div>
              <h2 className="lp-section-headline">Find Your Match in Public Spaces</h2>
              <p className="lp-section-body">
                Build a profile, discover people in live public rooms, and transition
                seamlessly into a private room when you are both ready to connect deeper.
              </p>
              <FeatureList
                items={[
                  "Personalized in-world profile",
                  "Open public spaces to browse and explore",
                  "Invite flow into your private room",
                  "2D pixel-art vibe from first look to play",
                ]}
              />
              <button
                id="public-rooms-cta"
                onClick={handleGetStarted}
                className="lp-btn-primary mt-8"
              >
                Get Started
              </button>
            </RevealBlock>

            <RevealBlock className="lp-feature-media" delay={0.1} direction="right">
              <VideoPlaceholder label="Public rooms preview" />
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* ── LIVE EVENTS ──────────────────────────────────────────────────── */}
      <section className="lp-section" id="events">
        <div className="lp-section-inner">
          <div className="lp-feature-split lp-feature-split--reverse">
            <RevealBlock className="lp-feature-media" delay={0.06} direction="left">
              <VideoPlaceholder label="Live events preview" />
            </RevealBlock>

            <RevealBlock className="lp-feature-text" delay={0.12} direction="right">
              <div className="lp-eyebrow">
                <Calendar size={14} className="inline mr-1.5" />
                Live Events
              </div>
              <h2 className="lp-section-headline">Join Community Events Together</h2>
              <p className="lp-section-body">
                Stay active with scheduled events, social games, and themed gatherings while
                keeping your own private room ready for quality time.
              </p>
              <FeatureList
                items={[
                  "Event announcements all in one place",
                  "Group activities and hangouts",
                  "Multiplayer fun for you and your partner",
                  "Smooth flow between public and private",
                ]}
              />
              <button
                id="events-cta"
                onClick={handleGetStarted}
                className="lp-btn-primary mt-8"
              >
                Explore Events
              </button>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* ── PRICING ──────────────────────────────────────────────────────── */}
      <section className="lp-section lp-section--tinted" id="pricing">
        <div className="lp-section-inner lp-pricing-section">
          <RevealBlock className="w-full flex flex-col items-center">
            <div className="lp-eyebrow">
              <Gamepad2 size={14} className="inline mr-1.5" />
              Pricing
            </div>
            <h2 className="lp-section-headline lp-section-headline--center">
              Free to Play Together
            </h2>
            <p className="lp-section-body lp-section-body--center">
              Core features are completely free — including private-room creation and
              invite-based partner access.
            </p>
          </RevealBlock>

          <div className="lp-pricing-cards">
            <RevealBlock className="lp-pricing-card">
              <div className="lp-pricing-tier">Free</div>
              <div className="lp-pricing-price">
                $0<span>/mo</span>
              </div>
              <ul className="lp-pricing-features">
                <li>Private room + partner invites</li>
                <li>Public room access</li>
                <li>Voice, video, and shared activities</li>
                <li>Chat, study tools, games &amp; events</li>
              </ul>
              <button
                id="pricing-free-cta"
                onClick={handleGetStarted}
                className="lp-btn-primary w-full mt-6"
              >
                Get Started Free
              </button>
            </RevealBlock>

            <RevealBlock className="lp-pricing-card lp-pricing-card--featured" delay={0.08}>
              <div className="lp-pricing-badge">Coming Soon</div>
              <div className="lp-pricing-tier">Pro</div>
              <div className="lp-pricing-price">
                $-<span>/mo</span>
              </div>
              <ul className="lp-pricing-features">
                <li>Everything in Free</li>
                <li>More customization options</li>
                <li>More room styling packs</li>
                <li>Priority community access</li>
              </ul>
              <button
                disabled
                className="lp-btn-ghost w-full mt-6 opacity-60 cursor-not-allowed"
              >
                Notify Me
              </button>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section className="lp-section" id="faq">
        <div className="lp-section-inner lp-faq-section">
          <RevealBlock className="w-full flex flex-col items-center">
            <div className="lp-eyebrow">FAQ</div>
            <h2 className="lp-section-headline lp-section-headline--center">
              Common Questions
            </h2>
            <p className="lp-section-body lp-section-body--center">
              Everything you need to know before entering your shared room.
            </p>
          </RevealBlock>

          <div className="lp-faq-list">
            {FAQS.map((faq, index) => (
              <RevealBlock key={faq.q} delay={index * 0.05}>
                <FaqItem q={faq.q} a={faq.a} />
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand">
            {/* Logo keeps pixel font */}
            <span className="lp-logo lp-pixel">
              <span className="lp-logo-dot" />
              TogetherUs
            </span>
            <p className="lp-footer-tagline">
              Private rooms, partner invites, and shared features in a persistent pixel world.
            </p>
          </div>

          <div className="lp-footer-col">
            <h4 className="lp-footer-col-title">Product</h4>
            <a href="#private-rooms" className="lp-footer-link">Private Rooms</a>
            <a href="#features" className="lp-footer-link">Public Rooms</a>
            <a href="#events" className="lp-footer-link">Live Events</a>
            <a href="#pricing" className="lp-footer-link">Pricing</a>
            <a href="#faq" className="lp-footer-link">FAQ</a>
          </div>

          <div className="lp-footer-col">
            <h4 className="lp-footer-col-title">Account</h4>
            <button onClick={handleGetStarted} className="lp-footer-link text-left">
              Get Started
            </button>
            <button onClick={handleGetStarted} className="lp-footer-link text-left">
              Open App
            </button>
          </div>
        </div>

        <div className="lp-footer-bottom">
          <span>Copyright {new Date().getFullYear()} TogetherUs. All rights reserved.</span>
          <div className="flex gap-5">
            <a href="#" className="lp-footer-link">Privacy Policy</a>
            <a href="#" className="lp-footer-link">Terms of Service</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
