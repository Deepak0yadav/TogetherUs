import { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useMotionValueEvent, useTransform, useMotionValue, useSpring } from 'framer-motion';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { getMyCouple } from '../api/client';
import ScrollIndicator from './ScrollIndicator';

const FRAME_COUNT = 192; // Number of frames extracted

export default function SkyDescentScroll() {
    const containerRef = useRef(null);
    const canvasRef = useRef(null);
    const [loadedPercent, setLoadedPercent] = useState(0);
    const [fullyLoaded, setFullyLoaded] = useState(false);
    const imagesRef = useRef([]);

    const user = useAuthStore((s) => s.user);
    const navigate = useNavigate();

    // If user is already logged in and linked to a couple, redirect to /home.
    // Wait, the prompt says "landing page". Let's handle auth redirect smoothly.
    useEffect(() => {
        if (!user) return;
        getMyCouple()
            .then((data) => { if (data.couple) navigate('/home'); })
            .catch(() => { });
    }, [user, navigate]);

    // Preload Images
    useEffect(() => {
        let loadedCount = 0;
        const imgs = [];

        for (let i = 1; i <= FRAME_COUNT; i++) {
            const img = new Image();
            // Expecting /frames2/00001.jpg
            const frameStr = String(i).padStart(5, '0');
            img.src = `/frames2/${frameStr}.jpg`;

            // Attach handlers synchronously FIRST to strictly catch all events
            img.onload = () => {
                loadedCount++;
                setLoadedPercent(Math.floor((loadedCount / FRAME_COUNT) * 100));
                if (loadedCount === FRAME_COUNT) setFullyLoaded(true);
            };
            img.onerror = () => {
                loadedCount++;
                setLoadedPercent(Math.floor((loadedCount / FRAME_COUNT) * 100));
                if (loadedCount === FRAME_COUNT) setFullyLoaded(true);
            };

            // Attempt to force decode for smoothness, but rely on handlers for logic
            img.decode().catch(() => {}); // catch silently as fallback events will handle it
            imgs.push(img);
        }
        imagesRef.current = imgs;
    }, []);

    const { scrollYProgress: defaultScroll } = useScroll({ 
        target: containerRef,
        offset: ["start start", "end end"]
    });
    const scrollYProgress = useMotionValue(0);

    // 2. Add useSpring for buttery-smooth gliding deceleration that feels like a premium web app
    const smoothProgress = useSpring(scrollYProgress, {
        stiffness: 100,
        damping: 30,
        restDelta: 0.001
    });

    // Sync `.page-scroll` to our manual MotionValue
    useEffect(() => {
        const scrollContainer = document.querySelector('.page-scroll');
        if (!scrollContainer) {
            return defaultScroll.onChange(v => scrollYProgress.set(v));
        }

        const onScroll = () => {
            const maxScroll = scrollContainer.scrollHeight - scrollContainer.clientHeight;
            if (maxScroll <= 0) return;
            scrollYProgress.set(scrollContainer.scrollTop / maxScroll);
        };

        scrollContainer.addEventListener('scroll', onScroll, { passive: true });
        onScroll(); // init

        return () => scrollContainer.removeEventListener('scroll', onScroll);
    }, [defaultScroll, scrollYProgress]);

    const drawFrame = (index) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const img = imagesRef.current[index];
        if (!img || !img.complete || img.naturalWidth === 0) return;

        // Reset transform to redraw full frame correctly
        ctx.setTransform(1, 0, 0, 1, 0, 0);

        // Calculate "object-fit: cover" coordinates
        const canvasRatio = canvas.width / canvas.height;
        const imgRatio = img.width / img.height;

        let renderW, renderH, x, y;
        if (canvasRatio > imgRatio) {
            renderW = canvas.width;
            renderH = canvas.width / imgRatio;
            x = 0;
            y = (canvas.height - renderH) / 2;
        } else {
            renderW = canvas.height * imgRatio;
            renderH = canvas.height;
            x = (canvas.width - renderW) / 2;
            y = 0;
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        ctx.imageSmoothingEnabled = false;
        ctx.mozImageSmoothingEnabled = false;
        ctx.webkitImageSmoothingEnabled = false;
        ctx.msImageSmoothingEnabled = false;
        
        ctx.drawImage(img, x, y, renderW, renderH);
    };

    // Sync smooth scroll with frame sequence
    useMotionValueEvent(smoothProgress, "change", (latest) => {
        if (!fullyLoaded && loadedPercent < 50) return; // Need at least 50% loaded to start drawing
        let frameIndex = Math.floor(latest * (FRAME_COUNT - 1));
        frameIndex = Math.max(0, Math.min(FRAME_COUNT - 1, frameIndex));
        requestAnimationFrame(() => drawFrame(frameIndex));
    });

    // Handle Resize and initial frame
    useEffect(() => {
        const handleResize = () => {
            const canvas = canvasRef.current;
            if (canvas) {
                // 1. Maintain logical CSS dimensions and physical DPR dimensions independently for absolute crispness
                const dpr = window.devicePixelRatio || 1;
                canvas.style.width = window.innerWidth + 'px';
                canvas.style.height = window.innerHeight + 'px';
                canvas.width = window.innerWidth * dpr;
                canvas.height = window.innerHeight * dpr;

                const initialIndex = Math.max(0, Math.min(FRAME_COUNT - 1, Math.floor(smoothProgress.get() * (FRAME_COUNT - 1))));
                requestAnimationFrame(() => drawFrame(initialIndex));
            }
        };

        if (loadedPercent > 10) handleResize();

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [loadedPercent, smoothProgress]);

    // Framer Motion transforms for scroll-tied animations (tied to smoothProgress)
    const o1 = useTransform(smoothProgress, [0, 0.15, 0.2], [1, 1, 0]);
    const y1 = useTransform(smoothProgress, [0.15, 0.2], [0, -20]);

    const o2 = useTransform(smoothProgress, [0.2, 0.25, 0.35, 0.4], [0, 1, 1, 0]);
    const y2 = useTransform(smoothProgress, [0.2, 0.25, 0.35, 0.4], [20, 0, 0, -20]);

    const o3 = useTransform(smoothProgress, [0.55, 0.6, 0.75, 0.8], [0, 1, 1, 0]);
    const y3 = useTransform(smoothProgress, [0.55, 0.6, 0.75, 0.8], [20, 0, 0, -20]);

    const endOpacity = useTransform(smoothProgress, [0.85, 0.95], [0, 1]);
    const endY = useTransform(smoothProgress, [0.85, 0.95], [20, 0]);

    const [endPointer, setEndPointer] = useState('none');
    useMotionValueEvent(smoothProgress, "change", (v) => {
        setEndPointer(v > 0.85 ? 'auto' : 'none');
    });

    return (
        <div ref={containerRef} className="relative w-full h-[600vh] bg-[#0F0C20]">

            {/* Subtle Navigation handled by Layout */}

            {/* Loading Overlay */}
            {!fullyLoaded && (
                <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#0F0C20] transition-opacity duration-1000">
                    <div className="text-white text-center">
                        <div className="text-5xl animate-pulse text-[#FFD1DC] mb-6 filter drop-shadow-[0_0_10px_#FFD1DC]">❤</div>
                        <p style={{ fontFamily: '"Press Start 2P", monospace' }} className="text-sm drop-shadow-[2px_2px_0_#000]">
                            Loading World... {loadedPercent}%
                        </p>
                    </div>
                </div>
            )}

            {/* Sticky Canvas Container */}
            <div className="sticky top-0 h-screen w-full overflow-hidden">

                {/* The Frame Renderer */}
                <canvas ref={canvasRef} className="block" />

                {/* --- SCROLLYTELLING TEXT OVERLAYS --- */}

                {/* Beat 1: Centered, Top (0%) */}
                <motion.div style={{ opacity: o1, y: y1 }} className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none p-4 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0.4)_0%,transparent_50%)]">
                    <h1 style={{ fontFamily: '"Press Start 2P", monospace' }} className="text-white text-3xl md:text-5xl drop-shadow-[0_5px_8px_rgba(0,0,0,0.9)] mb-4 md:mb-6 text-center leading-normal">
                        TogetherUs
                    </h1>
                    <p style={{ fontFamily: '"VT323", monospace' }} className="text-[#FFD1DC] text-xl md:text-3xl text-center font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
                        A private universe for two
                    </p>
                </motion.div>

                {/* The new ScrollIndicator linked to the first beat's opacity */}
                <motion.div style={{ opacity: o1, zIndex: 50 }}>
                    <ScrollIndicator />
                </motion.div>

                {/* Beat 2: Left Aligned (25%) */}
                <motion.div style={{ opacity: o2, y: y2 }} className="absolute inset-x-0 top-[40%] px-6 md:px-16 flex flex-col items-start pointer-events-none">
                    <div className="bg-[radial-gradient(ellipse_at_left,rgba(0,0,0,0.5)_0%,transparent_70%)] p-6 -ml-6">
                        <h2 style={{ fontFamily: '"Press Start 2P", monospace' }} className="text-white text-xl md:text-2xl drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] mb-3 md:mb-4 leading-normal">
                            Dive in together.
                        </h2>
                        <p style={{ fontFamily: '"VT323", monospace' }} className="text-[#FFD1DC] text-lg md:text-2xl font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
                            Leave the noise behind.
                        </p>
                    </div>
                </motion.div>

                {/* Beat 3: Right Aligned (60%) */}
                <motion.div style={{ opacity: o3, y: y3 }} className="absolute inset-x-0 top-[40%] px-6 md:px-16 flex flex-col items-end pointer-events-none">
                    <div className="bg-[radial-gradient(ellipse_at_right,rgba(0,0,0,0.5)_0%,transparent_70%)] p-6 -mr-6">
                        <h2 style={{ fontFamily: '"Press Start 2P", monospace' }} className="text-white text-xl md:text-2xl drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] mb-3 md:mb-4 text-right leading-normal">
                            Your cozy space awaits.
                        </h2>
                        <p style={{ fontFamily: '"VT323", monospace' }} className="text-[#FFD1DC] text-lg md:text-2xl text-right font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
                            Watch, listen, study, and talk.
                        </p>
                    </div>
                </motion.div>

                {/* Beat 4: RPG Dialog Footer CTA (90%-100%) */}
                <motion.div
                    id="auth-section"
                    style={{ opacity: endOpacity, y: endY, pointerEvents: endPointer }}
                    className="absolute bottom-16 w-full flex justify-center px-4"
                >
                    {/* Custom style mapping for the chunky box shadow mimicking 16-bit physical borders */}
                    <style>{`
            .pixel-shadow-border {
              box-shadow: 4px 0 0 0 white, -4px 0 0 0 white, 0 -4px 0 0 white, 0 4px 0 0 white, 8px 4px 0 0 white, -8px 4px 0 0 white, 4px 8px 0 0 white, -4px 8px 0 0 white, 0 0 0 4px rgba(0,0,0,0.8) inset;
            }
            .pixel-btn {
              font-family: 'Press Start 2P', monospace;
              text-transform: uppercase;
              transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s;
              cursor: pointer;
            }
            .pixel-btn:active {
              transform: translateY(4px) scale(0.95);
            }
            .pixel-btn-primary {
              background-color: #FFB3C6; /* Brighter Pastel Pink */
              color: #24113A;
              box-shadow: 4px 0 0 0 #FFB3C6, -4px 0 0 0 #FFB3C6, 0 -4px 0 0 #FFB3C6, 0 4px 0 0 #FFB3C6, 0 8px 0 0 rgba(0,0,0,0.7);
            }
            .pixel-btn-primary:hover {
               background-color: #fff;
               transform: scale(1.05) translateY(-2px);
               box-shadow: 4px 0 0 0 #fff, -4px 0 0 0 #fff, 0 -4px 0 0 #fff, 0 4px 0 0 #fff, 0 10px 0 0 rgba(0,0,0,0.5), 0 0 20px 8px rgba(255, 179, 198, 0.6);
            }
            .pixel-btn-secondary {
              background-color: #3B1C5A; /* Richer purple */
              color: white;
              box-shadow: 4px 0 0 0 #3B1C5A, -4px 0 0 0 #3B1C5A, 0 -4px 0 0 #3B1C5A, 0 4px 0 0 #3B1C5A, 0 8px 0 0 rgba(0,0,0,0.7);
            }
            .pixel-btn-secondary:hover {
              background-color: #552782;
              transform: scale(1.05) translateY(-2px);
              box-shadow: 4px 0 0 0 #552782, -4px 0 0 0 #552782, 0 -4px 0 0 #552782, 0 4px 0 0 #552782, 0 10px 0 0 rgba(0,0,0,0.5), 0 0 20px 8px rgba(255, 179, 198, 0.3);
            }
          `}</style>

                    <div className="w-full max-w-[450px] bg-black/70 p-[16px_12px] md:p-[20px_16px] pixel-shadow-border">
                        <p style={{ fontFamily: '"Press Start 2P", monospace', lineHeight: '1.8' }} className="text-white text-[10px] md:text-xs mb-[12px] drop-shadow-[2px_2px_0_#000]">
                            * You have arrived in a safe place. Our shared pixel world awaits.
                        </p>
                        <div className="flex flex-wrap gap-4 md:gap-6 justify-center items-center pb-2 mt-4">
                            <Link to={user ? "/home" : "/register"} className="block" style={{ textDecoration: 'none' }}>
                                <button className="pixel-btn pixel-btn-primary px-4 py-3 text-[8px] md:text-[10px] tracking-wider">
                                    {user ? "Enter Your Space" : "Start our journey"}
                                </button>
                            </Link>
                            {!user && (
                                <Link to="/login" className="block" style={{ textDecoration: 'none' }}>
                                    <button className="pixel-btn pixel-btn-secondary px-4 py-3 text-[8px] md:text-[10px] tracking-wider">
                                        Login
                                    </button>
                                </Link>
                            )}
                        </div>
                    </div>
                </motion.div>

            </div>
        </div>
    );
}
