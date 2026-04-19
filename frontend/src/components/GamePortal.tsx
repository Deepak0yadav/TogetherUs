import { useEffect, useMemo, useState } from "react";
import { CircleHelp, X } from "lucide-react";
import CrazyGamesPlayer from "./CrazyGamesPlayer";
import { useArcadeStore } from "../store/arcadeStore";

interface Game {
  id: number;
  title: string;
  slug: string;
  type: string;
  image: string;
  directUrl?: string;
}

const mockGames: Game[] = [
  {
    id: 1,
    title: "Splatmans",
    slug: "splatmans",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/splatmans_1x1/20251117105203/splatmans_1x1-cover?metadata=none&quality=85&width=273&fit=crop",
    directUrl: "https://www.crazygames.com/game/splatmans?instantJoin=true",
  },
  {
    id: 2,
    title: "Smash Karts",
    slug: "smash-karts",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/smash-karts_16x9/20260210123937/smash-karts_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 3,
    title: "Mini Golf Club",
    slug: "mini-golf-club",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/mini-golf-club_16x9/20250106022059/mini-golf-club_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 4,
    title: "Duo With Friends",
    slug: "duo-with-friends",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/duo-with-friends/20211116161001/duo-with-friends-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 5,
    title: "Master Chess",
    slug: "master-chess",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/games/master-chess/cover-1624894080822.png?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 6,
    title: "Chess Free",
    slug: "chess-free",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/chess-free_16x9/20241227034433/chess-free_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
    directUrl: "https://www.crazygames.com/game/chess-free?instantJoin=true",
  },
  {
    id: 7,
    title: "WorldGuessr",
    slug: "worldguessr",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/worldguessr_16x9/20241018082520/worldguessr_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 8,
    title: "Racing Limits",
    slug: "racing-limits",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/racing-limits_16x9/20250711091800/racing-limits_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 9,
    title: "GoKarts.io",
    slug: "gokarts-io",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/gokarts-io_16x9/20250513021946/gokarts-io_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
  {
    id: 10,
    title: "BuildNow GG",
    slug: "buildnow-gg",
    type: "Multiplayer",
    image: "https://imgs.crazygames.com/buildnow-gg_16x9/20251229084241/buildnow-gg_16x9-cover?metadata=none&quality=85&width=273&fit=crop",
  },
];

interface Game {
  id: number;
  title: string;
  slug: string;
  type: string;
  image: string;
  directUrl?: string;
}

interface GamePortalProps {
  open?: boolean;
  onClose?: () => void;
  onShareScreen?: () => void;
  socket?: any;
  isFullscreen?: boolean;
}

function GameCard({ game, onSelect }: { game: Game; onSelect: (game: Game) => void }) {
  const thumbnailCandidates = useMemo(
    () => [
      game.image,
      `https://images.crazygames.com/games/${game.slug}/cover-512x341.png?auto=format,compress&q=75&cs=strip`,
      `https://images.crazygames.com/games/${game.slug}/cover-1024x683.png?auto=format,compress&q=75&cs=strip`,
      `https://images.crazygames.com/games/${game.slug}/cover-16x9.png?auto=format,compress&q=75&cs=strip`,
      `https://images.crazygames.com/games/${game.slug}/cover.png?auto=format,compress&q=75&cs=strip`,
      `https://images.crazygames.com/${game.slug}/cover-16x9.png?auto=format,compress&q=75&cs=strip`,
    ].filter(Boolean),
    [game.image, game.slug],
  );
  const [thumbIndex, setThumbIndex] = useState(0);
  const [thumbUnavailable, setThumbUnavailable] = useState(false);

  useEffect(() => {
    setThumbIndex(0);
    setThumbUnavailable(false);
  }, [game.slug, game.image]);
  const initials = (game.title || "Game")
    .split(" ")
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const gradientSeed =
    (game.slug || "")
      .split("")
      .reduce((sum: any, char: string) => sum + char.charCodeAt(0), 0) % 3;
  const posterGradient =
    gradientSeed === 0
      ? "from-fuchsia-700 via-violet-700 to-indigo-800"
      : gradientSeed === 1
        ? "from-cyan-700 via-blue-700 to-indigo-900"
        : "from-rose-700 via-purple-700 to-slate-900";

  return (
    <button
      type="button"
      onClick={() => onSelect(game)}
      className="group w-full overflow-hidden bg-cloud border-4 border-ink text-left shadow-neo-sm hover:-translate-y-0.5 hover:shadow-neo transition-none cursor-pointer"
    >
      <div
        className={`relative aspect-video w-full overflow-hidden bg-gradient-to-br ${posterGradient} border-b-4 border-ink`}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center">
          <span className="border-2 border-cloud/70 bg-ink/50 px-3 py-1 text-lg font-bold tracking-wide text-cloud font-pixel">
            {initials}
          </span>
          <span className="line-clamp-2 text-[10px] leading-4 text-cloud font-pixel">
            {game.title}
          </span>
        </div>
        {!thumbUnavailable && thumbnailCandidates[thumbIndex] ? (
          <img
            src={thumbnailCandidates[thumbIndex]}
            alt={game.title}
            referrerPolicy="no-referrer"
            onError={() => {
              setThumbIndex((current) => {
                if (current < thumbnailCandidates.length - 1) return current + 1;
                setThumbUnavailable(true);
                return current;
              });
            }}
            className="relative z-10 h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
            loading="lazy"
          />
        ) : null}
      </div>
      <div className="px-3 py-2 sm:px-4 sm:py-3 bg-cloud min-h-[44px] flex items-center">
        <span className="w-full text-[10px] sm:text-[11px] font-pixel text-ink leading-4 line-clamp-2">
          {game.title}
        </span>
      </div>
    </button>
  );
}

export default function GamePortal({
  open = false,
  onClose,
  onShareScreen,
  socket = null,
  isFullscreen = false,
}: GamePortalProps) {
  const currentGameSlug = useArcadeStore((s) => s.currentGameSlug);
  const setCurrentGameSlug = useArcadeStore((s) => s.setCurrentGameSlug);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
  const setArcadeNotice = useArcadeStore((s) => s.setArcadeNotice);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const featuredGames = useMemo(() => mockGames.slice(0, 6), []);

  const activeGame = useMemo(
    () =>
      mockGames.find((game) => game.slug === currentGameSlug) ||
      (currentGameSlug
        ? {
            id: -1,
            slug: currentGameSlug,
            title: currentGameSlug
              .split("-")
              .map((part: string) => part.charAt(0).toUpperCase() + part.slice(1))
              .join(" "),
            type: "Multiplayer",
            image: "",
            directUrl: undefined,
          }
        : null),
    [currentGameSlug],
  );

  function openGame(game: Game) {
    setCurrentGameSlug(game.slug);
    socket?.emit?.("game:select", { gameSlug: game.slug }, (response: any) => {
      if (response?.error === "Game not allowed when a mobile user is present") {
        setCurrentGameSlug("");
        setArcadeNotice("Both you and your partner should be on Laptop or Tablet.");
      }
    });
  }

  if (!open) return null;

  if (currentGameSlug && activeGame) {
    return (
      <CrazyGamesPlayer
        activeGameSlug={activeGame.slug}
        directUrl={activeGame.directUrl}
        title={activeGame.title}
        directUrl={activeGame.directUrl}
        socket={socket}
        isFullscreen={isFullscreen}
        onShareScreen={onShareScreen}
        onBack={() => setCurrentGameSlug("")}
        onClose={() => {
          closeArcade();
          onClose?.();
        }}
      />
    );
  }

  return (
    <div
      className="fixed left-0 right-0 bottom-0 z-50 bg-ink/60 p-3 backdrop-blur-sm sm:p-6"
      style={{ top: isFullscreen ? 0 : 48 }}>
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden border-4 border-ink bg-cloud shadow-neo-lg">
        <div className="relative border-b-4 border-ink px-4 py-3 sm:px-6 sm:py-4 bg-sky/20">
          <div className="mx-auto flex w-full max-w-md items-center justify-center gap-8">
            <div className="relative pb-1 text-[11px] tracking-wide text-ink font-pixel uppercase">
              Game Zone - Multiplayer
              <span className="absolute inset-x-0 -bottom-[2px] h-[3px] bg-action opacity-100" />
            </div>
          </div>

          <div className="absolute right-4 sm:right-6 top-1/2 -translate-y-1/2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsHelpOpen(true)}
              className="w-9 h-9 border-4 border-ink bg-cloud text-ink shadow-neo flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
              aria-label="Open game zone help"
              title="How to use game zone"
            >
              <CircleHelp size={16} strokeWidth={3} />
            </button>

            <button
              type="button"
              onClick={() => {
                closeArcade();
                onClose?.();
              }}
              className="w-9 h-9 border-4 border-ink bg-alert text-cloud shadow-neo flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
              aria-label="Close game section"
              title="Close"
            >
              <X size={16} strokeWidth={3} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-4 pb-5 pt-4 sm:px-6 sm:pb-6 sm:pt-5 bg-cloud">
          <section className="pb-6 border-b-4 border-ink">
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-[11px] sm:text-xs font-pixel text-ink uppercase">
                TogetherUs Picks
              </h2>
              <span className="text-[8px] uppercase tracking-[0.12em] text-ink/50 font-pixel">
                Featured
              </span>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2">
              {featuredGames.map((game) => (
                <div key={game.id} className="w-[250px] shrink-0">
                  <GameCard game={game} onSelect={openGame} />
                </div>
              ))}
            </div>
          </section>

          <section className="mt-6">
            <div className="mb-3 flex items-end justify-between">
              <h3 className="text-[11px] sm:text-xs font-pixel text-ink uppercase">
                All Games
              </h3>
              <span className="text-[8px] uppercase tracking-[0.12em] text-ink/50 font-pixel">
                Browse
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
              {mockGames.map((game) => (
                <GameCard key={game.id} game={game} onSelect={openGame} />
              ))}
            </div>
          </section>
        </div>

        {isHelpOpen && (
          <div
            className="fixed inset-0 z-[13000] bg-ink/70 flex items-center justify-center p-4"
            onClick={(e) => {
              e.stopPropagation();
              if (e.target === e.currentTarget) setIsHelpOpen(false);
            }}
          >
            <div
              className="w-full max-w-2xl bg-cloud border-4 border-ink shadow-neo rounded-sm overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-3 bg-sunny border-b-4 border-ink">
                <h3 className="font-pixel text-ink text-xs m-0">How to play</h3>
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="w-8 h-8 bg-cloud border-4 border-ink shadow-neo font-pixel text-ink text-xs flex items-center justify-center cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                  aria-label="Close game zone help"
                >
                  X
                </button>
              </div>

              <div className="px-4 py-4 space-y-3 bg-cloud font-sans text-ink text-sm leading-relaxed">
                <p>1. Pick a game from <strong>TogetherUs Picks</strong> or <strong>All Games</strong>.</p>
                <p>2. Click a game card to open that game in the in-game player.</p>
                <p>3. Use <strong>Featured</strong> and <strong>Browse</strong> sections to discover options.</p>
                <p>4. Use <strong>Close</strong> in the top-right to exit Game Zone.</p>
                <p>5. Turn-taking, scoring, and winning are handled inside each selected game after it opens.</p>
              </div>

              <div className="px-4 pb-4 pt-1 bg-cloud flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsHelpOpen(false)}
                  className="px-4 py-2 bg-sunny border-4 border-ink shadow-neo font-pixel text-ink text-[10px] cursor-pointer hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-all"
                >
                  Got it!
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
