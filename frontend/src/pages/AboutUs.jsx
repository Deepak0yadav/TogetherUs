import { Link } from "react-router-dom";
import { FaGithub, FaInstagram, FaLinkedinIn } from "react-icons/fa";

const contributors = [
  {
    name: "Shanidhya Kumar",
    github: "https://github.com/Shanidhya01",
    linkedin: "https://www.linkedin.com/in/shanidhya-kumar/",
    instagram: "https://www.instagram.com/kshanidhya",
  },
  {
    name: "Deepak Yadav",
    github: "https://github.com/Deepak0yadav",
    linkedin: "https://www.linkedin.com/in/deepak-yadav-25686217a",
    instagram:
      "https://www.instagram.com/deepak__yaduvanshi10?igsh=dGR6M3Zyd2hyYTFi",
  },
  {
    name: "Shobhit Aryan",
    github: "https://github.com/Shobhit1729Aryan",
    linkedin: "https://www.linkedin.com/in/shobhit-aryan-6b2219334/",
    instagram:
      "https://www.instagram.com/shobhit__aryan?igsh=a253aHJ3ZHR4ZW5h&utm_source=qr",
  },
  {
    name: "Kumar Yash Raj",
    github: "https://github.com/KrYash1511",
    linkedin: "https://www.linkedin.com/in/kumar-yash-raj-749a4528b/",
    instagram:
      "https://www.instagram.com/yshh_yrr?igsh=MXYxNjd2ZG12MXd1dA==",
  },
  {
    name: "Abhishek Chahar",
    github: "https://github.com/Abhichahar123",
    linkedin:
      "https://www.linkedin.com/in/abhishek-chahar-366ab2287?utm_source=share_via&utm_content=profile&utm_medium=member_android",
    instagram: "https://www.instagram.com/abhi_chahar05/",
  },
  {
    name: "Mayur Pawar",
    github: "https://github.com/mayurCoder2004",
    linkedin: "https://www.linkedin.com/in/mayur-pawar-551a05278",
    instagram: "https://www.instagram.com/mayur_pawar9138",
  },
];

const featureCards = [
  {
    title: "Shared Pixel Apartment",
    body:
      "Users join the same virtual space, move in real time, and stay connected inside one shared room.",
    imageSrc: "/about-shared-apartment.png",
  },
  {
    title: "Live Presence",
    body:
      "Socket-based room presence keeps both users aware of who is online and active in the space.",
    imageSrc: "/about-live-presence.png",
  },
  {
    title: "Chat And Reactions",
    body:
      "Built-in chat and emoji reactions make the apartment feel active even during quick check-ins.",
    imageSrc: "/about-chat-reactions.png",
  },
  {
    title: "Video Call Spaces",
    body:
      "The project includes map-based video call experiences, including the garden call flow and mini call support.",
    imageSrc: "/about-video-call.png",
  },
  {
    title: "Music, Watch, Study, And Games",
    body:
      "Different themed rooms open shared experiences like listening together, watching together, studying, and arcade play.",
    imageSrc: "/about-collab-tools.png",
  },
  {
    title: "Study Room Collaboration",
    body:
      "Study mode provides quick access to Pomodoro Timer, Whiteboard, and PDF Study Viewer so both users can focus together.",
    studyRoomPreview: true,
  },
];

const OUTER_BOX = "bg-sunny";
const INNER_BOX = "bg-cloud";
const SECTION_TITLE_CLASS =
  "mt-0 mb-4 font-pixel text-sm text-ink uppercase leading-relaxed";
const BODY_TEXT_CLASS =
  "m-0 font-pixel text-[10px] text-ink/75 leading-7 sm:leading-8";

export default function AboutUs() {
  return (
    <div className="min-h-screen bg-[#5cb8ff] pt-24 pb-16 px-4 sm:px-6">
      <div
        className="fixed inset-0 opacity-15 pointer-events-none"
        style={{
          backgroundImage:
            "radial-gradient(rgba(255,255,255,0.85) 1px, transparent 1px)",
          backgroundSize: "14px 14px",
        }}
      />

      <div className="relative max-w-6xl mx-auto flex flex-col gap-8">
        <section className={`${OUTER_BOX} border-4 border-ink shadow-neo-lg p-6 sm:p-8`}>
          <div className="inline-flex items-center gap-2 bg-cloud border-4 border-ink px-3 py-2 mb-5 shadow-neo-sm">
            <span className="font-pixel text-[10px] text-ink uppercase">
              About TogetherUs
            </span>
          </div>

          <h1 className="m-0 font-pixel text-base sm:text-xl text-ink leading-relaxed">
            A shared virtual apartment for connection, collaboration, and fun.
          </h1>
          <p className={`${BODY_TEXT_CLASS} mt-5 max-w-4xl`}>
            TogetherUs is a real-time pixel-world project where users can enter
            a shared apartment, move around together, talk, study, watch,
            listen, and spend time in one digital space. The idea is to make
            online connection feel warmer, more playful, and more present than
            a normal chat window.
          </p>
        </section>

        <section className="grid lg:grid-cols-2 gap-6">
          <div className={`${OUTER_BOX} border-4 border-ink shadow-neo p-6 flex flex-col`}>
            <h2 className={SECTION_TITLE_CLASS}>
              What It Is Used For
            </h2>
            <div className={`${INNER_BOX} border-4 border-ink p-4 shadow-neo-sm flex-1 min-h-[330px]`}>
              <p className={BODY_TEXT_CLASS}>
                TogetherUs is built for people who want a shared online place
                instead of a plain meeting link. It works well for couples,
                partners, close friends, and collaborators who want to hang out,
                study together, check in during the day, or enjoy activities in a
                single persistent-feeling space.
              </p>
            </div>
          </div>

          <div className={`${OUTER_BOX} border-4 border-ink shadow-neo p-6 flex flex-col`}>
            <h2 className={SECTION_TITLE_CLASS}>
              Why It Was Made
            </h2>
            <div className={`${INNER_BOX} border-4 border-ink p-4 shadow-neo-sm flex-1 min-h-[330px]`}>
              <p className={BODY_TEXT_CLASS}>
                The project was made to turn remote interaction into something
                more human and immersive. Instead of switching between separate
                tools for chat, calls, study, entertainment, and collaboration,
                TogetherUs brings them into one themed environment where movement
                and rooms themselves become part of the experience.
              </p>
            </div>
          </div>
        </section>

        <section className={`${OUTER_BOX} border-4 border-ink shadow-neo p-6 sm:p-8`}>
          <h2 className={SECTION_TITLE_CLASS}>
            How To Use
          </h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className={`border-4 border-ink ${INNER_BOX} p-4`}>
              <div className="font-pixel text-sm text-action uppercase mb-3 leading-relaxed">
                Step 1
              </div>
              <p className={BODY_TEXT_CLASS}>
                Create an account and enter your shared space.
              </p>
            </div>
            <div className={`border-4 border-ink ${INNER_BOX} p-4`}>
              <div className="font-pixel text-sm text-action uppercase mb-3 leading-relaxed">
                Step 2
              </div>
              <p className={BODY_TEXT_CLASS}>
                Invite another user with the room code or invite link.
              </p>
            </div>
            <div className={`border-4 border-ink ${INNER_BOX} p-4`}>
              <div className="font-pixel text-sm text-action uppercase mb-3 leading-relaxed">
                Step 3
              </div>
              <p className={BODY_TEXT_CLASS}>
                Move through the apartment with the arrow keys and interact
                with room prompts.
              </p>
            </div>
            <div className={`border-4 border-ink ${INNER_BOX} p-4`}>
              <div className="font-pixel text-sm text-action uppercase mb-3 leading-relaxed">
                Step 4
              </div>
              <p className={BODY_TEXT_CLASS}>
                Open the activity you want, like chat, music, study, watch,
                games, or video call.
              </p>
            </div>
          </div>
        </section>

        <section className={`${OUTER_BOX} border-4 border-ink shadow-neo p-6 sm:p-8`}>
          <h2 className={SECTION_TITLE_CLASS}>
            Core Features
          </h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {featureCards.map((feature, index) => (
              <div
                key={feature.title}
                className={`border-4 border-ink p-4 shadow-neo-sm ${INNER_BOX}`}
              >
                <h3 className="mt-0 mb-3 font-pixel text-sm text-ink uppercase leading-relaxed">
                  {feature.title}
                </h3>
                {feature.studyRoomPreview ? (
                  <div className="border-4 border-ink bg-cloud p-3 max-w-[300px] mx-auto">
                    <div className="font-pixel text-[11px] text-ink mb-2">Study Room</div>
                    <div className="font-sans text-[11px] text-ink/55 mb-3">
                      Choose how you want to collaborate.
                    </div>
                    <div className="grid gap-2">
                      <div className="border-4 border-ink bg-sky/15 px-3 py-2 font-pixel text-[9px] text-ink uppercase">
                        Pomodoro Timer
                      </div>
                      <div className="border-4 border-ink bg-sunny/25 px-3 py-2 font-pixel text-[9px] text-ink uppercase">
                        Whiteboard
                      </div>
                      <div className="border-4 border-ink bg-action/20 px-3 py-2 font-pixel text-[9px] text-ink uppercase">
                        PDF Study Viewer
                      </div>
                    </div>
                  </div>
                ) : feature.imageSrc ? (
                  <div className="border-4 border-ink bg-[#5cb8ff] overflow-hidden w-full max-w-[220px] aspect-square mx-auto">
                    <img
                      src={feature.imageSrc}
                      alt={feature.title}
                      className="block w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <p className={BODY_TEXT_CLASS}>
                    {feature.body}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className={`${OUTER_BOX} border-4 border-ink shadow-neo p-6 sm:p-8`}>
          <h2 className={SECTION_TITLE_CLASS}>
            Contributors
          </h2>
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {contributors.map((contributor, index) => (
              <div
                key={contributor.name}
                className={`border-4 border-ink p-5 shadow-neo-sm ${INNER_BOX}`}
              >
                <div className="flex items-start gap-3 mb-4">
                  <div className="w-11 h-11 border-4 border-ink bg-cloud flex items-center justify-center font-pixel text-[12px] text-ink shadow-neo-sm flex-shrink-0">
                    {contributor.name
                      .split(" ")
                      .map((part) => part[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </div>
                  <h3 className="m-0 font-pixel text-sm text-ink uppercase leading-relaxed">
                    {contributor.name}
                  </h3>
                </div>
                <div className="flex items-center gap-3 font-pixel text-sm">
                  <a
                    href={contributor.github}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center w-9 h-9 border-2 border-ink bg-cloud text-action no-underline shadow-neo-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
                    aria-label={`${contributor.name} GitHub`}
                    title="GitHub"
                  >
                    <FaGithub className="text-[16px] text-ink" />
                  </a>
                  <a
                    href={contributor.linkedin}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center w-9 h-9 border-2 border-ink bg-cloud text-action no-underline shadow-neo-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
                    aria-label={`${contributor.name} LinkedIn`}
                    title="LinkedIn"
                  >
                    <FaLinkedinIn className="text-[16px] text-[#0A66C2]" />
                  </a>
                  <a
                    href={contributor.instagram}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center w-9 h-9 border-2 border-ink bg-cloud text-action no-underline shadow-neo-sm hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none"
                    aria-label={`${contributor.name} Instagram`}
                    title="Instagram"
                  >
                    <FaInstagram className="text-[16px] text-[#E4405F]" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="flex flex-wrap gap-3 justify-center">
          <Link
            to="/"
            className="font-pixel text-[10px] uppercase no-underline bg-cloud border-4 border-ink text-ink px-5 py-3 shadow-neo-sm"
          >
            Back Home
          </Link>
          <Link
            to="/login"
            className="font-pixel text-[10px] uppercase no-underline bg-sunny border-4 border-ink text-ink px-5 py-3 shadow-neo-sm"
          >
            Enter TogetherUs
          </Link>
        </section>
      </div>
    </div>
  );
}
