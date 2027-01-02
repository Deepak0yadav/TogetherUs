import { Heart } from "lucide-react";

export default function PixelLoadingScreen({ message = "Loading..." }) {
  return (
    <div role="status" className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[#fffaf7] text-[#301625]">
      <Heart size={36} fill="currentColor" className="text-[#d62654] motion-safe:animate-pulse" />
      <p className="text-base font-semibold">{message}</p>
    </div>
  );
}
