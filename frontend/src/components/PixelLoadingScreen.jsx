export default function PixelLoadingScreen({ message = 'Loading...' }) {
  return (
    <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 bg-[#3B82F6] text-white">
      <div className="font-pixel text-[14px] uppercase text-white">{message}</div>
      <div className="mt-2 flex gap-1.5">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="h-2 w-2 bg-white"
            style={{ animation: `pixel-loading-blink 1s ${index * 0.3}s infinite` }}
          />
        ))}
      </div>
      <style>{`
        @keyframes pixel-loading-blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.2; }
        }
      `}</style>
    </div>
  );
}
