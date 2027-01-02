import { useState, useEffect, useRef, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useNavigate, Link } from "react-router-dom";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Play,
} from "lucide-react";
import { useAuthStore } from "../store/authStore";
import SiteFooter from "../components/SiteFooter";

const NAV_LINKS = [
  { label: "Features", href: "#private-rooms" },
  { label: "Pricing", href: "#pricing" },
  { label: "About Us", href: "/aboutUs" },
  { label: "FAQ", href: "#faq" },
];

const FAQS = [
  {
    q: "What is TogetherUs?",
    a: "TogetherUs gives two people a private pixel apartment where they can talk, play games and spend time together online.",
  },
  {
    q: "How do I invite someone?",
    a: "Sign in, choose a character and create a private room. Share the room code or invite link directly with the person you want to join you.",
  },
  {
    q: "How do I join with a code?",
    a: "Sign in, enter the code on the Private Room screen and select Join. If you received an invite link, open it to join directly.",
  },
  {
    q: "Do I need a public profile?",
    a: "No. You can create or join a room with your account and a character.",
  },
  {
    q: "What can we do together?",
    a: "Watch videos in sync, listen to music, play games or catch up over a video call. For study sessions, you can share a whiteboard and read a PDF together.",
  },
];

const HERO_VIDEOS = [
  { id: "movie", label: "Movie room", src: "/moviefinal.mp4" },
  { id: "music", label: "Music room", src: "/musicfinal.mp4" },
  { id: "study", label: "Study room", src: "/studyfinal.mp4" },
  { id: "gaming", label: "Gaming room", src: "/gamingfinal.mp4" },
  { id: "garden", label: "Garden call", src: "/gardenfinal.mp4" },
];

function useScrollAnimations(rootRef, progressRef) {
  useEffect(() => {
    const root = rootRef.current;
    const bar = progressRef.current;
    if (!root) return;

    const scrollContainer = root.closest(".page-scroll");
    const scrollTarget = scrollContainer || window;
    const getScrollTop = () => scrollContainer?.scrollTop ?? window.scrollY;
    const getClientHeight = () => scrollContainer?.clientHeight ?? window.innerHeight;
    const getScrollHeight = () =>
      scrollContainer?.scrollHeight ?? document.documentElement.scrollHeight;

    const onScroll = () => {
      const scrolled = getScrollTop();
      const total = getScrollHeight() - getClientHeight();
      const pct = total > 0 ? Math.min(scrolled / total, 1) : 0;
      if (bar) {
        bar.style.transform = `scaleX(${pct})`;
      }

      const nav = root.querySelector(".lp-nav");
      nav?.classList.toggle("lp-nav--scrolled", scrolled > 24);

      root.querySelectorAll(".lp-hero-parallax").forEach((el, index) => {
        el.style.setProperty("--parallax-y", `${scrolled * (0.04 + index * 0.015)}px`);
      });
    };

    const revealItems = Array.from(root.querySelectorAll("[data-reveal]"));
    let revealObserver;
    const revealDoneTimers = [];

    if ("IntersectionObserver" in window) {
      revealObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;

            entry.target.classList.add("lp-revealed");
            revealObserver.unobserve(entry.target);

            const timer = window.setTimeout(() => {
              entry.target.classList.add("lp-reveal-done");
            }, 800);
            revealDoneTimers.push(timer);
          });
        },
        {
          root: scrollContainer || null,
          rootMargin: "0px 0px -10% 0px",
          threshold: 0.12,
        },
      );

      revealItems.forEach((item) => revealObserver.observe(item));
    } else {
      revealItems.forEach((item) => {
        item.classList.add("lp-revealed", "lp-reveal-done");
      });
    }

    scrollTarget.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    return () => {
      scrollTarget.removeEventListener("scroll", onScroll);
      revealObserver?.disconnect();
      revealDoneTimers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [rootRef, progressRef]);
}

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
          <img
            src="/logo.png"
            alt=""
            className="lp-logo-mark"
            aria-hidden="true"
            decoding="async"
            fetchpriority="high"
          />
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
          preload="auto"
          src={src}
          aria-label={src ? label : undefined}
        />
        {!src && (
          <div className="lp-video-placeholder">
          <div className="lp-video-icon"><Play size={32} fill="currentColor" strokeWidth={0} /></div>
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
  const [slideDirection, setSlideDirection] = useState(1);
  const activeVideo = HERO_VIDEOS[activeVideoIndex];

  const showNextVideo = () => {
    setSlideDirection(1);
    setActiveVideoIndex((current) => (current + 1) % HERO_VIDEOS.length);
  };

  const showPreviousVideo = () => {
    setSlideDirection(-1);
    setActiveVideoIndex((current) => (current - 1 + HERO_VIDEOS.length) % HERO_VIDEOS.length);
  };

  const prevIndex = (activeVideoIndex - 1 + HERO_VIDEOS.length) % HERO_VIDEOS.length;
  const nextIndex = (activeVideoIndex + 1) % HERO_VIDEOS.length;

  return (
    <div className="lp-video-carousel-wrap">
      {/* Preload adjacent videos so navigation is instant */}
      <div className="lp-video-carousel-preload" aria-hidden="true">
        <video src={HERO_VIDEOS[prevIndex].src} preload="auto" muted playsInline />
        <video src={HERO_VIDEOS[nextIndex].src} preload="auto" muted playsInline />
      </div>
      <div className="lp-video-carousel" aria-live="polite">
        <AnimatePresence initial={false} custom={slideDirection} mode="popLayout">
          <motion.video
            key={activeVideo.id}
            custom={slideDirection}
            initial={{ x: slideDirection > 0 ? "100%" : "-100%", opacity: 0.96 }}
            animate={{ x: "0%", opacity: 1 }}
            exit={{ x: slideDirection > 0 ? "-100%" : "100%", opacity: 0.96 }}
            transition={{ duration: 0.42, ease: [0.42, 0, 0.2, 1] }}
            autoPlay
            muted
            playsInline
            preload="auto"
            className="lp-video-carousel-media"
            src={activeVideo.src}
            aria-label={activeVideo.label}
            onEnded={showNextVideo}
          />
        </AnimatePresence>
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
      <img
        src={src}
        alt={alt}
        className="lp-poster-img pixelated"
        loading="lazy"
        decoding="async"
      />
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
          loading="lazy"
          decoding="async"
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
  const user = useAuthStore((s) => s.user);
  const handleGetStarted = () => navigate(user ? "/home" : "/app");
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
            Share a room code to watch videos, play games or study together. You can also
            set up an optional profile to meet people in Discover.
          </p>

          <div className="lp-hero-actions">
            <button
              id="hero-get-started"
              onClick={() => navigate("/room")}
              className="lp-btn-primary lp-btn-primary--lg"
            >
              Private Room
              <ChevronRight size={18} className="ml-1" />
            </button>
            <button className="lp-btn-ghost" onClick={() => navigate("/discover")}>Discover People</button>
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

      {/* ── PRIVATE ROOMS ─────────────────────────────────────────────── */}
      <section className="lp-section lp-section--private" id="private-rooms">
        <div className="lp-section-inner lp-private-rooms-centered">
          <h2 className="lp-section-headline lp-section-headline--center lp-private-rooms-heading">
            Private Rooms
          </h2>
          <div data-reveal="fade-up">
            <PrivateRoomShowcase />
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
              Free To Use Together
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
                <li>Voice, video, and shared activities</li>
                <li>Chat, study tools and games</li>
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
              <RevealBlock key={faq.q} delay={index * 0.05}>
                <FaqItem q={faq.q} a={faq.a} />
              </RevealBlock>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────────────────────── */}
      <SiteFooter />
    </div>
  );
}
