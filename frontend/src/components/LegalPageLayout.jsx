import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUp, ChevronRight } from "lucide-react";
import { PixelButton } from "./PixelUIComponents";
import LandingSiteHeader from "./LandingSiteHeader";
import SiteFooter from "./SiteFooter";

const LANDING_HEADER_LINKS = [
  { label: "Features", to: "/#private-rooms" },
  { label: "Public Rooms", to: "/#features" },
  { label: "Events", to: "/#events" },
  { label: "About Us", to: "/aboutUs" },
  { label: "FAQ", to: "/#faq" },
];

const SECTION_ANIMATION = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.18 },
  transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] },
};

function LegalSection({ index, section }) {
  return (
    <motion.section
      id={section.id}
      aria-labelledby={`${section.id}-heading`}
      className="scroll-mt-28"
      {...SECTION_ANIMATION}
    >
      <div className="rounded-[28px] border-[3px] border-black/90 bg-white/88 backdrop-blur-sm p-5 sm:p-6 md:p-8 shadow-[0_22px_70px_rgba(15,23,42,0.12)]">
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="w-10 h-10 rounded-[14px] border-[3px] border-black/90 bg-sunny flex items-center justify-center font-pixel text-[9px] text-ink shadow-[3px_3px_0_#000]">
            {String(index + 1).padStart(2, "0")}
          </div>
          <h2
            id={`${section.id}-heading`}
            className="m-0 text-lg sm:text-xl font-bold text-ink tracking-[-0.02em]"
          >
            {section.title}
          </h2>
        </div>

        <div className="space-y-4 text-sm sm:text-[15px] leading-7 text-ink/75">
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph} className="m-0">
              {paragraph}
            </p>
          ))}
          {section.bullets ? (
            <ul className="m-0 pl-5 space-y-2">
              {section.bullets.map((bullet) => (
                <li key={bullet}>{bullet}</li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </motion.section>
  );
}

export default function LegalPageLayout({
  pageLabel,
  title,
  subtitle,
  lastUpdated,
  intro,
  sections,
}) {
  const [activeSection, setActiveSection] = useState(sections[0]?.id ?? "");
  const [progress, setProgress] = useState(0);
  const [showTopButton, setShowTopButton] = useState(false);
  const containerRef = useRef(null);
  const sectionIds = useMemo(() => sections.map((section) => section.id), [sections]);

  useEffect(() => {
    const scrollRoot = document.querySelector(".page-scroll");
    const root = scrollRoot || window;

    const updateScrollState = () => {
      const currentScrollTop =
        scrollRoot?.scrollTop ?? window.scrollY ?? document.documentElement.scrollTop ?? 0;
      const maxScroll =
        scrollRoot
          ? scrollRoot.scrollHeight - scrollRoot.clientHeight
          : document.documentElement.scrollHeight - window.innerHeight;

      setProgress(maxScroll > 0 ? Math.max(0, Math.min(1, currentScrollTop / maxScroll)) : 0);
      setShowTopButton(currentScrollTop > 320);

      let currentActive = sectionIds[0] ?? "";
      sectionIds.forEach((id) => {
        const element = document.getElementById(id);
        if (!element) return;
        const rect = element.getBoundingClientRect();
        if (rect.top <= 180) {
          currentActive = id;
        }
      });
      setActiveSection(currentActive);
    };

    updateScrollState();
    root.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      root.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [sectionIds]);

  const scrollToSection = (id) => {
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const scrollToTop = () => {
    const scrollRoot = document.querySelector(".page-scroll");
    if (scrollRoot) {
      scrollRoot.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div ref={containerRef} className="lp-root relative min-h-screen flex flex-col overflow-x-hidden">
      <LandingSiteHeader links={LANDING_HEADER_LINKS} />

      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="lp-blob lp-blob--1" />
        <div className="lp-blob lp-blob--2" />
        <div className="lp-blob lp-blob--3" />
      </div>

      <div className="fixed top-0 left-0 right-0 z-[70] h-1.5 bg-ink/10 pointer-events-none">
        <motion.div
          className="h-full bg-sunny border-r-2 border-ink shadow-neo-sm"
          animate={{ width: `${Math.max(progress * 100, 0)}%` }}
          transition={{ duration: 0.12, ease: "easeOut" }}
        />
      </div>

      <div className="relative w-full flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-12 sm:pb-16">
        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="mb-8 sm:mb-10"
        >
          <div className="rounded-[36px] border-[3px] border-black/90 bg-white/72 backdrop-blur-md px-6 py-8 sm:px-8 sm:py-10 md:px-12 md:py-14 shadow-[0_30px_80px_rgba(15,23,42,0.14)]">
            <div className="max-w-3xl">
              <div className="lp-hero-badge mb-5">{pageLabel}</div>
              <h1 className="m-0 text-[2.3rem] sm:text-[3.4rem] md:text-[4.3rem] font-[900] tracking-[-0.05em] text-ink leading-[0.95]">
                {title}
              </h1>
              <p className="mt-5 mb-0 text-base sm:text-lg md:text-[1.2rem] leading-7 md:leading-8 text-ink/75 max-w-2xl">
                {subtitle}
              </p>
              <div className="mt-6 inline-flex flex-wrap items-center gap-2 rounded-[16px] border-[3px] border-black/90 bg-[#fff6cf] px-4 py-3 shadow-[4px_4px_0_#000]">
                <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink/60">
                  Last Updated
                </span>
                <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-ink">
                  {lastUpdated}
                </span>
              </div>
              <p className="mt-6 mb-0 text-sm sm:text-[15px] md:text-base leading-7 md:leading-8 text-ink/80 max-w-3xl">
                {intro}
              </p>
            </div>
          </div>
        </motion.section>

        <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)] items-start">
          <aside className="hidden lg:block lg:sticky lg:top-24">
            <div className="rounded-[28px] border-[3px] border-black/90 bg-white/84 backdrop-blur-sm p-5 shadow-[0_20px_60px_rgba(15,23,42,0.1)]">
              <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink/55 mb-4">
                On This Page
              </div>
              <nav aria-label={`${title} sections`} className="space-y-2">
                {sections.map((section, index) => {
                  const isActive = activeSection === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className={`w-full text-left rounded-[18px] border-[3px] px-4 py-3 transition-all ${
                        isActive
                          ? "bg-[#fff2ad] border-black/90 shadow-[3px_3px_0_#000]"
                          : "bg-white/90 border-black/15 hover:border-black/60 hover:bg-white"
                      }`}
                    >
                      <span className="flex items-center gap-2 text-[13px] font-semibold text-ink leading-relaxed">
                        <ChevronRight size={14} className={isActive ? "opacity-100" : "opacity-40"} />
                        {String(index + 1).padStart(2, "0")} {section.title}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>

          <main className="min-w-0">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.05 }}
              className="mb-6 lg:hidden"
            >
              <div className="rounded-[24px] border-[3px] border-black/90 bg-white/84 backdrop-blur-sm p-4 shadow-[0_18px_50px_rgba(15,23,42,0.08)]">
                <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-ink/55 mb-3">
                  Quick Jump
                </div>
                <div className="flex flex-wrap gap-2">
                  {sections.map((section, index) => {
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => scrollToSection(section.id)}
                        className={`rounded-[16px] border-[3px] px-3 py-2 text-[12px] font-semibold ${
                          isActive
                            ? "bg-[#fff2ad] border-black/90 shadow-[3px_3px_0_#000]"
                            : "bg-white border-black/70"
                        }`}
                      >
                        {index + 1}. {section.title}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>

            <div className="space-y-5 sm:space-y-6">
              {sections.map((section, index) => (
                <LegalSection key={section.id} index={index} section={section} />
              ))}
            </div>
          </main>
        </div>
      </div>

      <SiteFooter />

      {showTopButton ? (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          className="fixed right-4 sm:right-6 bottom-5 sm:bottom-6 z-[80]"
        >
          <PixelButton onClick={scrollToTop} className="px-3 py-3 min-w-[52px]">
            <ArrowUp size={16} />
          </PixelButton>
        </motion.div>
      ) : null}
    </div>
  );
}
