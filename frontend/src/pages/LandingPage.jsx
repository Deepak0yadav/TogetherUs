import { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Users,
  Calendar,
  Gamepad2,
  Lock,
} from "lucide-react";
import SiteFooter from "../components/SiteFooter";

const NAV_LINKS = [
  { label: "Features", href: "#private-rooms" },
  { label: "Public Rooms", href: "#features" },
  { label: "Events", href: "#events" },
  { label: "Pricing", href: "#pricing" },
  { label: "About Us", href: "/aboutUs" },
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

const HERO_VIDEOS = [
  { id: "movie", label: "Movie room", src: "/moviefinal.mp4" },
  { id: "music", label: "Music room", src: "/musicfinal.mp4" },
  { id: "study", label: "Study room", src: "/studyfinal.mp4" },
  { id: "gaming", label: "Gaming room", src: "/gamingfinal.mp4" },
  { id: "garden", label: "Garden call", src: "/gardenfinal.mp4" },
];

const PAGE_TURN_VARIANTS = {
  enter: (direction) => ({
    opacity: 0,
    rotateY: direction > 0 ? -70 : 70,
    x: direction > 0 ? 76 : -76,
    scale: 0.96,
    filter: "brightness(0.86)",
    transformOrigin: direction > 0 ? "right center" : "left center",
  }),
  center: {
    opacity: 1,
    rotateY: 0,
    x: 0,
    scale: 1,
    filter: "brightness(1)",
  },
  exit: (direction) => ({
    opacity: 0,
    rotateY: direction > 0 ? 72 : -72,
    x: direction > 0 ? -76 : 76,
    scale: 0.97,
    filter: "brightness(0.9)",
    transformOrigin: direction > 0 ? "left center" : "right center",
  }),
};

// ═══════════════════════════════════════════════════════════════════════════════
// SCROLL ANIMATION HOOK — IntersectionObserver-driven reveals, parallax,
// navbar transitions, and scroll progress bar.
// ═══════════════════════════════════════════════════════════════════════════════
function useScrollAnimations(rootRef, progressRef) {
  useEffect(() => {
    if (!rootRef.current) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // ── IntersectionObserver for reveal animations ──
    const revealElements = rootRef.current.querySelectorAll("[data-reveal]");

    if (prefersReducedMotion) {
      // Immediately reveal everything — no animation
      revealElements.forEach((el) => {
        el.classList.add("lp-revealed", "lp-reveal-done");
      });
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const el = entry.target;
          el.classList.add("lp-revealed");
          observer.unobserve(el);

          // Remove will-change after transition completes
          const delay = parseInt(
            getComputedStyle(el).getPropertyValue("--reveal-delay") || "0",
            10
          );
          setTimeout(() => {
            el.classList.add("lp-reveal-done");
          }, 600 + delay + 50); // transition duration + delay + buffer
        });
      },
      { threshold: 0.12 }
    );

    revealElements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [rootRef]);

  // ── Parallax + Navbar + Progress bar — scroll handler ──
  useEffect(() => {
    if (!rootRef.current) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const nav = rootRef.current.querySelector(".lp-nav");
    const blobs = rootRef.current.querySelectorAll(".lp-hero-parallax");
    const progressBar = progressRef.current;
    let rafId = null;

    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        const scrollY = window.scrollY;
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const scrollFraction = docHeight > 0 ? scrollY / docHeight : 0;

        // ── Progress bar ──
        if (progressBar) {
          progressBar.style.width = `${scrollFraction * 100}%`;
        }

        // ── Navbar scroll state ──
        if (nav) {
          if (scrollY > 80) {
            nav.classList.add("lp-nav--scrolled");
          } else {
            nav.classList.remove("lp-nav--scrolled");
          }
        }

        // ── Parallax (only if motion is OK) ──
        if (!prefersReducedMotion && blobs.length > 0) {
          const parallaxY = scrollY * 0.3;
          blobs.forEach((blob) => {
            blob.style.setProperty("--parallax-y", `${parallaxY}px`);
          });
        }
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll(); // init

    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [rootRef, progressRef]);
}

// ── NavBar ────────────────────────────────────────────────────────────────────
function NavBar({ onGetStarted }) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="lp-nav">
      <div className="lp-nav-inner">
        {/* Logo: ONLY element using pixel font */}
        <Link to="/" className="lp-logo lp-pixel" aria-label="TogetherUs home">
          <img src="/logo.png" alt="" className="lp-logo-mark" aria-hidden="true" />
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
function VideoPlaceholder({ label = "Video coming soon", src = "" }) {
  return (
    <div className="lp-video-wrap">
      <div className="lp-video-inner">
        <video
          autoPlay
          loop
          muted
          playsInline
          className="w-full h-full object-contain"
          preload="metadata"
          src={src}
          aria-label={src ? label : undefined}
        />
        {!src && (
          <div className="lp-video-placeholder">
          <div className="lp-video-icon">▶</div>
          <p className="lp-video-label">{label}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Hero Video Carousel ───────────────────────────────────────────────────────
function HeroVideoStack() {
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [transitionDirection, setTransitionDirection] = useState(1);
  const activeVideo = HERO_VIDEOS[activeVideoIndex];

  const showNextVideo = () => {
    setTransitionDirection(1);
    setActiveVideoIndex((current) => (current + 1) % HERO_VIDEOS.length);
  };

  const showPreviousVideo = () => {
    setTransitionDirection(-1);
    setActiveVideoIndex((current) => (current - 1 + HERO_VIDEOS.length) % HERO_VIDEOS.length);
  };

  return (
    <div className="lp-video-carousel-wrap">
      <div className="lp-video-carousel" aria-live="polite">
        <AnimatePresence initial={false} mode="sync" custom={transitionDirection}>
          <motion.video
            key={activeVideo.id}
            custom={transitionDirection}
            variants={PAGE_TURN_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
            autoPlay
            muted
            playsInline
            preload="metadata"
            className="lp-video-carousel-media"
            src={activeVideo.src}
            aria-label={activeVideo.label}
            onEnded={showNextVideo}
          />
        </AnimatePresence>
      </div>
      <div className="lp-video-carousel-preload" aria-hidden="true">
        {HERO_VIDEOS.map((video) => (
          <video key={video.id} muted playsInline preload="auto" src={video.src} />
        ))}
      </div>

      <button
        type="button"
        className="lp-video-carousel-arrow lp-video-carousel-prev"
        onClick={showPreviousVideo}
        aria-label="Show previous video"
      >
        <ChevronLeft size={28} strokeWidth={3} aria-hidden="true" />
      </button>

      <button
        type="button"
        className="lp-video-carousel-arrow lp-video-carousel-next"
        onClick={showNextVideo}
        aria-label="Show next video"
      >
        <ChevronRight size={28} strokeWidth={3} aria-hidden="true" />
      </button>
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

function PosterPreview({ src, alt }) {
  return (
    <div className="lp-video-wrap lp-poster-wrap">
      <img src={src} alt={alt} className="lp-poster-img pixelated" />
    </div>
  );
}

const PRIVATE_ROOM_PREVIEWS = [
  {
    id: "room",
    label: "Virtual Room",
    src: "/private-room-preview.png",
    alt: "TogetherUs virtual private room preview",
  },
  {
    id: "video",
    label: "Video Call",
    src: "/private-room-video-call.png",
    alt: "TogetherUs video call inside a private room",
  },
  {
    id: "chat",
    label: "Chat Together",
    src: "/private-room-chat.png",
    alt: "TogetherUs encrypted chat and reactions preview",
  },
  {
    id: "character",
    label: "Change Character",
    src: "/private-room-character.png",
    alt: "TogetherUs character customization preview",
  },
];

function PrivateRoomShowcase() {
  const [activePreviewId, setActivePreviewId] = useState(PRIVATE_ROOM_PREVIEWS[0].id);
  const activePreview =
    PRIVATE_ROOM_PREVIEWS.find((preview) => preview.id === activePreviewId) ||
    PRIVATE_ROOM_PREVIEWS[0];

  return (
    <div className="lp-private-preview">
      <div className="lp-private-preview-frame">
        <img
          key={activePreview.id}
          src={activePreview.src}
          alt={activePreview.alt}
          className="lp-private-preview-img pixelated"
        />
        <div className="lp-private-preview-options" aria-label="Private room preview options">
          {PRIVATE_ROOM_PREVIEWS.map((preview) => (
            <button
              key={preview.id}
              type="button"
              className={`lp-private-preview-option ${
                activePreview.id === preview.id ? "lp-private-preview-option--active" : ""
              }`}
              onClick={() => setActivePreviewId(preview.id)}
            >
              {preview.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════════
export default function LandingPage() {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const progressRef = useRef(null);
  const handleGetStarted = () => navigate("/app");
  const handleExploreEvents = () => navigate("/public-space/list");

  // Initialize scroll animation system
  useScrollAnimations(rootRef, progressRef);

  return (
    <div className="lp-root" ref={rootRef}>
      {/* ── SCROLL PROGRESS BAR ─────────────────────────────────────── */}
      <div className="lp-scroll-progress" ref={progressRef} />

      <NavBar onGetStarted={handleGetStarted} />

      {/* ── HERO ─────────────────────────────────────────────────────────── */}
      <section className="lp-hero" id="hero">
        <div className="lp-blob lp-blob--1 lp-hero-parallax" aria-hidden="true" />
        <div className="lp-blob lp-blob--2 lp-hero-parallax" aria-hidden="true" />
        <div className="lp-blob lp-blob--3 lp-hero-parallax" aria-hidden="true" />

        <motion.div
          className="lp-hero-inner"
          initial={{ opacity: 0, y: 28 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >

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
            <HeroVideoStack />
          </motion.div>
        </motion.div>
      </section>

      {/* ── PRIVATE ROOMS ───────────────────────────────────────────── */}
      <section className="lp-section lp-section--private" id="private-rooms">
        <div className="lp-section-inner">
          <div className="lp-feature-split">
            <div
              className="lp-feature-text"
              data-reveal="fade-up"
            >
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
            </div>

            <div
              className="lp-feature-media"
              data-reveal="fade-up"
              style={{ "--reveal-delay": "120ms" }}
            >
              <PrivateRoomShowcase />
            </div>
          </div>
        </div>
      </section>

      {/* ── PUBLIC ROOMS ─────────────────────────────────────────────────── */}
      <section className="lp-section lp-section--tinted" id="features">
        <div className="lp-section-inner">
          <div className="lp-feature-split lp-feature-split--responsive-poster-flow">
            <div
              className="lp-feature-text"
              data-reveal="fade-up"
            >
              <div className="lp-eyebrow">
                <Users size={14} className="inline mr-1.5" />
                Public Rooms &amp; Match
              </div>
              <h2 className="lp-section-headline">Find Your Match in Public Spaces</h2>
              <div className="lp-inline-poster">
                <PosterPreview
                  src="/public-room-poster.png"
                  alt="TogetherUs Public Room coming soon poster"
                />
              </div>
              <p className="lp-section-body lp-responsive-hide-copy">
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
            </div>

            <div
              className="lp-feature-media lp-desktop-poster"
              data-reveal="fade-up"
              style={{ "--reveal-delay": "120ms" }}
            >
              <PosterPreview
                src="/public-room-poster.png"
                alt="TogetherUs Public Room coming soon poster"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── LIVE EVENTS ──────────────────────────────────────────────────── */}
      <section className="lp-section" id="events">
        <div className="lp-section-inner">
          <div className="lp-feature-split lp-feature-split--reverse lp-feature-split--responsive-poster-flow">
            <div
              className="lp-feature-media lp-desktop-poster"
              data-reveal="fade-up"
              style={{ "--reveal-delay": "60ms" }}
            >
              <PosterPreview
                src="/event-date-poster.png"
                alt="TogetherUs Quick Date work in progress poster"
              />
            </div>

            <div
              className="lp-feature-text"
              data-reveal="fade-up"
              style={{ "--reveal-delay": "120ms" }}
            >
              <div className="lp-eyebrow">
                <Calendar size={14} className="inline mr-1.5" />
                Live Events
              </div>
              <h2 className="lp-section-headline">Join Community Events Together</h2>
              <div className="lp-inline-poster">
                <PosterPreview
                  src="/event-date-poster.png"
                  alt="TogetherUs Quick Date work in progress poster"
                />
              </div>
              <p className="lp-section-body lp-responsive-hide-copy">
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
                onClick={handleExploreEvents}
                className="lp-btn-primary mt-8"
              >
                Explore Events
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── PRICING ──────────────────────────────────────────────────────── */}
      <section className="lp-section lp-section--tinted" id="pricing">
        <div className="lp-section-inner lp-pricing-section">
          <div
            className="w-full flex flex-col items-center"
            data-reveal="fade"
          >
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
          </div>

          <div className="lp-pricing-cards">
            <div
              className="lp-pricing-card"
              data-reveal="scale"
            >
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
            </div>

            <div
              className="lp-pricing-card lp-pricing-card--featured"
              data-reveal="scale"
              style={{ "--reveal-delay": "80ms" }}
            >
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
            </div>
          </div>
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────── */}
      <section className="lp-section" id="faq">
        <div className="lp-section-inner lp-faq-section">
          <div
            className="w-full flex flex-col items-center"
            data-reveal="fade"
          >
            <div className="lp-eyebrow">FAQ</div>
            <h2 className="lp-section-headline lp-section-headline--center">
              Common Questions
            </h2>
            <p className="lp-section-body lp-section-body--center">
              Everything you need to know before entering your shared room.
            </p>
          </div>

          <div className="lp-faq-list">
            {FAQS.map((faq, index) => (
              <div
                key={faq.q}
                data-reveal="drift-up"
                style={{ "--reveal-delay": `${index * 80}ms` }}
              >
                <FaqItem q={faq.q} a={faq.a} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <SiteFooter />
    </div>
  );
}
