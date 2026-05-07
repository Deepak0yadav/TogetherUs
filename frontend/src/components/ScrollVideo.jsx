import { useRef, useEffect } from 'react';
import { motion, useInView } from 'framer-motion';

export default function ScrollVideo({ src, alt, poster }) {
  const containerRef = useRef(null);
  const videoRef = useRef(null);
  
  // Trigger animation when the container comes into view
  const isInView = useInView(containerRef, { margin: "-20% 0px -20% 0px", once: false });

  // Handle play/pause based on intersection observer
  useEffect(() => {
    if (!videoRef.current) return;
    
    // We shouldn't rely solely on framer-motion useInView for media play because of browser autoplay policies
    // But since it's muted, it should work. Let's use intersection observer directly on the video element for better precision.
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          videoRef.current?.play().catch(e => console.log('Autoplay blocked:', e));
        } else {
          videoRef.current?.pause();
        }
      });
    }, { threshold: 0.3 }); // Play when 30% of video is visible
    
    observer.observe(videoRef.current);
    return () => observer.disconnect();
  }, []);

  return (
    <motion.div 
      ref={containerRef}
      initial={{ opacity: 0, y: 40 }}
      animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="relative w-full overflow-hidden border-4 border-ink shadow-neo rounded-xl bg-ink group"
    >
      <div className="absolute top-0 left-0 right-0 h-8 bg-cloud border-b-4 border-ink flex items-center px-4 gap-2 z-10">
        <div className="w-3 h-3 rounded-full bg-alert border-2 border-ink"></div>
        <div className="w-3 h-3 rounded-full bg-sunny border-2 border-ink"></div>
        <div className="w-3 h-3 rounded-full bg-action border-2 border-ink"></div>
      </div>
      
      {/* Video Placeholder Content */}
      <div className="pt-8">
        {src ? (
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            muted
            loop
            playsInline
            className="w-full h-auto object-cover opacity-90 transition-opacity duration-300 group-hover:opacity-100"
          />
        ) : (
          <div className="w-full aspect-video bg-gradient-to-br from-sky to-action/20 flex flex-col items-center justify-center opacity-80 group-hover:opacity-100 transition-opacity">
            <div className="w-16 h-16 rounded-full bg-cloud/30 border-4 border-ink flex items-center justify-center shadow-neo backdrop-blur-sm mb-4">
               <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" className="text-ink ml-1">
                 <polygon points="5 3 19 12 5 21 5 3"></polygon>
               </svg>
            </div>
            <p className="font-pixel text-[10px] text-ink uppercase tracking-widest">{alt || "Demo Video Placeholder"}</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
