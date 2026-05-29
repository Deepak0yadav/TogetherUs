import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import LandingSiteHeader from "../components/LandingSiteHeader";
import SiteFooter from "../components/SiteFooter";

const featureCards = [
  {
    title: "Shared Pixel Apartment",
    body: "Users join the same virtual space, move in real time, and stay connected inside one shared room.",
    imageSrc: "/about-shared-apartment.png",
  },
  {
    title: "Live Presence",
    body: "Socket-based room presence keeps both users aware of who is online and active in the space.",
    imageSrc: "/about-live-presence.png",
  },
  {
    title: "Chat And Reactions",
    body: "Built-in chat and emoji reactions make the apartment feel active even during quick check-ins.",
    imageSrc: "/about-chat-reactions.png",
  },
  {
    title: "Video Call Spaces",
    body: "The project includes map-based video call experiences, including the garden call flow and mini call support.",
    imageSrc: "/about-video-call.png",
  },
  {
    title: "Music, Watch, Study, And Games",
    body: "Different themed rooms open shared experiences like listening together, watching together, studying, and arcade play.",
    imageSrc: "/about-collab-tools.png",
  },
  {
    title: "Study Room Collaboration",
    body: "Study mode provides quick access to Pomodoro Timer, Whiteboard, and PDF Study Viewer so both users can focus together.",
    studyRoomPreview: true,
  },
];

const LANDING_HEADER_LINKS = [
  { label: "Features", to: "/#private-rooms" },
  { label: "Public Rooms", to: "/#features" },
  { label: "Pricing", to: "/#pricing" },
  { label: "FAQ", to: "/#faq" },
];

function RevealBlock({ children, className = "", delay = 0, direction = "up" }) {
  const variants = {
    up: { opacity: 0, y: 32 },
    left: { opacity: 0, x: -32 },
    right: { opacity: 0, x: 32 },
  };

  return (
    <motion.div
      className={className}
      initial={variants[direction] ?? variants.up}
      whileInView={{ opacity: 1, y: 0, x: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export default function AboutUs({ isModal = false, onClose = null }) {
  const backControl = onClose ? (
    <button type="button" onClick={onClose} className="lp-btn-primary">
      Back Home
    </button>
  ) : (
    <Link to="/" className="lp-btn-primary no-underline">
      Back To Landing
    </Link>
  );

  return (
    <div
      className={`${isModal ? "fixed inset-0 z-[25000] overflow-y-auto overscroll-contain" : "relative min-h-screen flex flex-col"} lp-root overflow-x-hidden`}
      style={isModal ? { WebkitOverflowScrolling: "touch", touchAction: "pan-y" } : undefined}
    >
      {!isModal ? <LandingSiteHeader links={LANDING_HEADER_LINKS} /> : null}

      <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
        <div className="lp-blob lp-blob--1" />
        <div className="lp-blob lp-blob--2" />
        <div className="lp-blob lp-blob--3" />
      </div>

      <div className="relative w-full flex-1">
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 sm:pt-32 pb-12 sm:pb-16">
          {isModal ? <div className="mb-6">{backControl}</div> : null}

          <RevealBlock className="mb-8 sm:mb-10">
            <section className="rounded-[36px] border-[3px] border-black/90 bg-white/72 backdrop-blur-md px-6 py-8 sm:px-8 sm:py-10 md:px-12 md:py-14 shadow-[0_30px_80px_rgba(15,23,42,0.14)]">
              <div className="lp-hero-badge mb-5">About TogetherUs</div>
              <h1 className="m-0 text-[2.4rem] sm:text-[3.5rem] md:text-[4.4rem] font-[900] tracking-[-0.05em] text-ink leading-[0.95] max-w-4xl">
                A shared pixel world for connection, collaboration, and play.
              </h1>
              <p className="mt-5 mb-0 text-base sm:text-lg md:text-[1.2rem] leading-7 md:leading-8 text-ink/75 max-w-3xl">
                TogetherUs turns remote interaction into a warm, interactive place. Instead of bouncing between separate tools, you and your people can share one persistent-feeling digital apartment for hanging out, studying, watching, listening, and simply being present together.
              </p>
            </section>
          </RevealBlock>

          <section className="grid lg:grid-cols-2 gap-6 mb-8 sm:mb-10">
            <RevealBlock direction="left">
              <div className="rounded-[28px] border-[3px] border-black/90 bg-white/88 backdrop-blur-sm p-6 sm:p-7 shadow-[0_22px_70px_rgba(15,23,42,0.12)] h-full">
                <div className="lp-eyebrow mb-4">What It Is Used For</div>
                <h2 className="m-0 text-2xl sm:text-[2rem] font-[800] tracking-[-0.03em] text-ink">
                  A digital place that feels more alive than a meeting link.
                </h2>
                <p className="mt-4 mb-0 text-sm sm:text-[15px] leading-7 text-ink/75">
                  TogetherUs is built for couples, partners, close friends, and collaborators who want a shared online place instead of a plain chat window. It supports casual hangouts, study sessions, shared downtime, and everyday check-ins inside one cohesive environment.
                </p>
              </div>
            </RevealBlock>

            <RevealBlock direction="right" delay={0.08}>
              <div className="rounded-[28px] border-[3px] border-black/90 bg-white/88 backdrop-blur-sm p-6 sm:p-7 shadow-[0_22px_70px_rgba(15,23,42,0.12)] h-full">
                <div className="lp-eyebrow mb-4">Why It Was Made</div>
                <h2 className="m-0 text-2xl sm:text-[2rem] font-[800] tracking-[-0.03em] text-ink">
                  Remote connection should feel playful, human, and shared.
                </h2>
                <p className="mt-4 mb-0 text-sm sm:text-[15px] leading-7 text-ink/75">
                  The project was created to make online interaction more immersive. TogetherUs blends presence, movement, rooms, and collaborative tools so the space itself becomes part of the relationship rather than just a container for messages and calls.
                </p>
              </div>
            </RevealBlock>
          </section>

          <RevealBlock className="mb-8 sm:mb-10">
            <section className="rounded-[32px] border-[3px] border-black/90 bg-[#fff8de] px-6 py-8 sm:px-8 sm:py-10 shadow-[0_24px_70px_rgba(15,23,42,0.12)]">
              <div className="lp-eyebrow mb-5">How It Works</div>
              <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
                {[
                  "Create an account and step into your shared space.",
                  "Invite someone with a room code or a direct link.",
                  "Move through the apartment and interact with room prompts.",
                  "Open chat, music, study, games, watch mode, or video together.",
                ].map((step, index) => (
                  <div key={step} className="rounded-[22px] border-[3px] border-black/90 bg-white p-5 shadow-[0_14px_40px_rgba(15,23,42,0.08)]">
                    <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-action mb-3">
                      Step {index + 1}
                    </div>
                    <p className="m-0 text-sm leading-7 text-ink/75">{step}</p>
                  </div>
                ))}
              </div>
            </section>
          </RevealBlock>

          <RevealBlock className="mb-8 sm:mb-10">
            <section className="rounded-[32px] border-[3px] border-black/90 bg-white/84 backdrop-blur-sm px-6 py-8 sm:px-8 sm:py-10 shadow-[0_24px_70px_rgba(15,23,42,0.12)]">
              <div className="lp-eyebrow mb-5">Core Features</div>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
                {featureCards.map((feature, index) => (
                  <RevealBlock
                    key={feature.title}
                    delay={index * 0.04}
                    className="rounded-[24px] border-[3px] border-black/90 bg-white px-5 py-5 shadow-[0_16px_44px_rgba(15,23,42,0.08)]"
                  >
                    <h3 className="mt-0 mb-3 text-xl font-[800] tracking-[-0.02em] text-ink">
                      {feature.title}
                    </h3>
                    {feature.studyRoomPreview ? (
                      <div className="rounded-[20px] border-[3px] border-black/90 bg-[#f7fbff] p-4">
                        <div className="text-[12px] font-bold uppercase tracking-[0.16em] text-ink mb-2">
                          Study Room
                        </div>
                        <div className="text-[13px] text-ink/55 mb-3">
                          Choose how you want to collaborate.
                        </div>
                        <div className="grid gap-2">
                          <div className="rounded-[14px] border-[2px] border-black/80 bg-sky/10 px-3 py-2 text-[12px] font-semibold text-ink">
                            Pomodoro Timer
                          </div>
                          <div className="rounded-[14px] border-[2px] border-black/80 bg-sunny/20 px-3 py-2 text-[12px] font-semibold text-ink">
                            Whiteboard
                          </div>
                          <div className="rounded-[14px] border-[2px] border-black/80 bg-action/12 px-3 py-2 text-[12px] font-semibold text-ink">
                            PDF Study Viewer
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        {feature.imageSrc ? (
                          <div className="rounded-[22px] border-[3px] border-black/90 bg-sky/10 overflow-hidden w-full max-w-[220px] aspect-square mx-auto">
                            <img
                              src={feature.imageSrc}
                              alt={feature.title}
                              className="block w-full h-full object-cover"
                            />
                          </div>
                        ) : null}
                        <p className="mt-4 mb-0 text-sm leading-7 text-ink/75">{feature.body}</p>
                      </>
                    )}
                  </RevealBlock>
                ))}
              </div>
            </section>
          </RevealBlock>
        </div>
      </div>

      {!isModal ? <SiteFooter /> : null}
    </div>
  );
}
