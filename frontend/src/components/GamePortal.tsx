import { useMemo, useState } from "react";
import CrazyGamesPlayer from "./CrazyGamesPlayer";
import { useArcadeStore } from "../store/arcadeStore";

const mockGames = [
  {
    id: 2,
    title: "Smash Karts",
    slug: "smash-karts",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/smash-karts/cover-1583248383437.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 3,
    title: "Mini Golf Club",
    slug: "mini-golf-club",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/mini-golf-club/cover-1701964036807.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 4,
    title: "Duo With Friends",
    slug: "duo-with-friends",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/duo-with-friends/cover-1714050662171.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 5,
    title: "Master Chess",
    slug: "master-chess",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/master-chess/cover-1601046187884.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 6,
    title: "WorldGuessr",
    slug: "worldguessr",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/worldguessr/cover-1706699127351.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 7,
    title: "Racing Limits",
    slug: "racing-limits",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/racing-limits/cover-1694762634648.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 8,
    title: "GoKarts.io",
    slug: "gokarts-io",
    type: "Multiplayer",
    image: "https://images.crazygames.com/gokarts-io/cover-1681987546747.png?auto=format,compress&q=75&cs=strip",
  },
  {
    id: 9,
    title: "BuildNow GG",
    slug: "buildnow-gg",
    type: "Multiplayer",
    image: "https://images.crazygames.com/games/buildnow-gg/cover-1630043815049.png?auto=format,compress&q=75&cs=strip",
  },
];

interface Game {
  id: number;
  title: string;
  slug: string;
  type: string;
  image: string;
}

interface GamePortalProps {
  open?: boolean;
  onClose?: () => void;
  onShareScreen?: () => void;
  socket?: any;
}

function GameCard({ game, onSelect }: { game: Game; onSelect: (game: Game) => void }) {
  const [imageFailed, setImageFailed] = useState(false);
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
      className="group overflow-hidden rounded-xl bg-[#221b4a] text-left shadow-lg hover:scale-105 transition-transform duration-200 cursor-pointer hover:shadow-purple-500/50"
    >
      <div
        className={`relative aspect-video w-full overflow-hidden bg-gradient-to-br ${posterGradient}`}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-3 text-center">
          <span className="rounded-lg border border-white/25 bg-black/30 px-3 py-1 text-xl font-extrabold tracking-wide text-white">
            {initials}
          </span>
          <span className="line-clamp-2 text-[11px] font-semibold leading-4 text-white/90">
            {game.title}
          </span>
        </div>
        {!imageFailed && game.image ? (
          <img
            src={game.image}
            alt={game.title}
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="relative z-10 h-full w-full object-cover transition-transform duration-200 group-hover:scale-110"
            loading="lazy"
          />
        ) : null}
      </div>
      <div className="flex items-center justify-between px-3 py-2 sm:px-4 sm:py-3">
        <span className="line-clamp-1 text-xs font-semibold text-white sm:text-sm">
          {game.title}
        </span>
        <span className="ml-2 rounded-full border border-purple-300/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-medium text-purple-200">
          {game.type}
        </span>
      </div>
    </button>
  );
}

export default function GamePortal({ open = false, onClose, onShareScreen, socket = null }: GamePortalProps) {
  const currentGameSlug = useArcadeStore((s) => s.currentGameSlug);
  const setCurrentGameSlug = useArcadeStore((s) => s.setCurrentGameSlug);
  const closeArcade = useArcadeStore((s) => s.closeArcade);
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
          }
        : null),
    [currentGameSlug],
  );

  function openGame(game: { slug: any; }) {
    setCurrentGameSlug(game.slug);
    socket?.emit?.("game:select", { gameSlug: game.slug });
  }

  if (!open) return null;

  if (currentGameSlug && activeGame) {
    return (
      <CrazyGamesPlayer
        activeGameSlug={activeGame.slug}
        title={activeGame.title}
        socket={socket}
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
    <div className="fixed inset-0 z-[520] bg-black/60 p-3 backdrop-blur-sm sm:p-6">
      <div className="mx-auto flex h-full w-full max-w-7xl flex-col overflow-hidden rounded-3xl border border-purple-400/20 bg-[#1a153a] shadow-[0_30px_100px_rgba(0,0,0,0.7)]">
        <div className="relative border-b border-purple-300/15 px-6 py-4">
          <div className="mx-auto flex w-full max-w-md items-center justify-center gap-8">
            <div className="relative pb-2 text-sm font-semibold tracking-wide text-white">
              Multiplayer
              <span className="absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-purple-300 opacity-100" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              closeArcade();
              onClose?.();
            }}
            className="absolute right-6 top-1/2 -translate-y-1/2 rounded-md border border-purple-300/25 bg-purple-500/15 px-3 py-1 text-xs font-semibold text-purple-100 hover:bg-purple-500/25"
          >
            Close
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 pb-6 pt-5">
          <section>
            <div className="mb-3 flex items-end justify-between">
              <h2 className="text-base font-semibold text-purple-100 sm:text-lg">
                TogetherUs Picks
              </h2>
              <span className="text-xs uppercase tracking-[0.15em] text-purple-200/60">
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

          <section className="mt-8">
            <div className="mb-3 flex items-end justify-between">
              <h3 className="text-base font-semibold text-purple-100 sm:text-lg">
                All Games
              </h3>
              <span className="text-xs uppercase tracking-[0.15em] text-purple-200/60">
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
      </div>
    </div>
  );
}
