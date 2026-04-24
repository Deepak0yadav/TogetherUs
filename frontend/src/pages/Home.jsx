import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import SkyDescentScroll from '../components/SkyDescentScroll';

const HOME_POSTER_SRC = '/public_space_poster.png';

export default function Home() {
  const [showPoster, setShowPoster] = useState(false);

  useEffect(() => {
    let isMounted = true;

    const posterImage = new Image();
    posterImage.src = HOME_POSTER_SRC;

    const revealPoster = () => {
      if (!isMounted) return;
      setShowPoster(true);
    };

    if (posterImage.complete) {
      revealPoster();
    } else {
      posterImage.onload = revealPoster;
      posterImage.onerror = revealPoster;
    }

    return () => {
      isMounted = false;
      posterImage.onload = null;
      posterImage.onerror = null;
    };
  }, []);

  return (
    <div className="w-full bg-ink relative">
      <SkyDescentScroll />
      
      <AnimatePresence>
        {showPoster && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }} 
            className="fixed inset-0 z-[9999] flex items-center justify-center p-4 sm:p-6" style={{ background: "rgba(0,0,0,0.8)" }}>
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative max-w-2xl w-full bg-cloud border-4 border-ink shadow-neo flex flex-col"
            >
              <button
                onClick={() => setShowPoster(false)}
                className="absolute -top-4 -right-4 w-10 h-10 bg-alert text-cloud border-4 border-ink flex items-center justify-center hover:bg-sunny hover:text-ink active:translate-y-1 active:translate-x-1 shadow-neo z-10 cursor-pointer"
              >
                <X size={20} strokeWidth={3} />
              </button>
              
              <div className="w-full h-auto overflow-hidden bg-cloud p-3 md:p-4 flex flex-col items-center">
                <h2 className="font-pixel text-lg sm:text-xl md:text-2xl text-ink uppercase tracking-widest mb-3 sm:mb-4 text-center"
                    style={{ textShadow: "2px 2px 0px rgba(0,0,0,0.1)" }}>
                  Coming Soon!
                </h2>
                <img 
                  src={HOME_POSTER_SRC}
                  alt="Coming Soon: Public Spaces" 
                  width="1200"
                  height="896"
                  loading="eager"
                  decoding="async"
                  fetchpriority="high"
                  className="w-full max-h-[70vh] h-auto object-contain border-4 border-ink shadow-neo-sm"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
