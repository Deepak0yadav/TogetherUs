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
        <div ref={containerRef} className="relative w-full h-[600vh] bg-ink">

            {/* Subtle Navigation handled by Layout */}

            {/* Loading Overlay */}
            {!fullyLoaded && (
                <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-ink">
                    <div className="text-center">
                        <div className="text-5xl animate-pulse text-sunny mb-6 drop-shadow-[0_0_10px_rgba(255,209,43,0.6)]">❤</div>
                        <p className="font-pixel text-[10px] text-cloud drop-shadow-[2px_2px_0_#000]">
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
                    <h1 className="font-pixel text-cloud text-2xl md:text-4xl drop-shadow-[0_5px_8px_rgba(0,0,0,0.9)] mb-4 md:mb-6 text-center leading-normal">
                        TogetherUs
                    </h1>
                    <p className="font-retro text-sunny text-xl md:text-3xl text-center font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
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
                        <h2 className="font-pixel text-cloud text-lg md:text-xl drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] mb-3 md:mb-4 leading-normal">
                            Dive in together.
                        </h2>
                        <p className="font-retro text-sunny text-lg md:text-2xl font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
                            Leave the noise behind.
                        </p>
                    </div>
                </motion.div>

                {/* Beat 3: Right Aligned (60%) */}
                <motion.div style={{ opacity: o3, y: y3 }} className="absolute inset-x-0 top-[40%] px-6 md:px-16 flex flex-col items-end pointer-events-none">
                    <div className="bg-[radial-gradient(ellipse_at_right,rgba(0,0,0,0.5)_0%,transparent_70%)] p-6 -mr-6">
                        <h2 className="font-pixel text-cloud text-lg md:text-xl drop-shadow-[0_4px_6px_rgba(0,0,0,0.9)] mb-3 md:mb-4 text-right leading-normal">
                            Your cozy space awaits.
                        </h2>
                        <p className="font-retro text-sunny text-lg md:text-2xl text-right font-bold tracking-wide drop-shadow-[0_3px_5px_rgba(0,0,0,0.9)]">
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
                    {/* RPG Dialog CTA Box — 8-bit design system */}
                    <div className="w-full max-w-[450px] bg-ink/80 border-4 border-cloud shadow-neo p-4 md:p-5">
                        <p className="font-pixel text-[8px] md:text-[10px] text-cloud mb-3 drop-shadow-[2px_2px_0_#000] leading-relaxed">
                            * You have arrived in a safe place. Our shared pixel world awaits.
                        </p>
                        <div className="flex flex-wrap gap-4 md:gap-6 justify-center items-center pb-2 mt-4">
                            <Link to={user ? "/home" : "/register"} className="block no-underline">
                                <button className="font-pixel text-[8px] md:text-[10px] uppercase tracking-wider bg-sunny text-ink border-4 border-ink px-4 py-3 cursor-pointer shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-none">
                                    {user ? "Enter Your Space" : "Start our journey"}
                                </button>
                            </Link>
                            {!user && (
                                <Link to="/login" className="block no-underline">
                                    <button className="font-pixel text-[8px] md:text-[10px] uppercase tracking-wider bg-action text-cloud border-4 border-ink px-4 py-3 cursor-pointer shadow-neo hover:-translate-y-1 hover:shadow-neo-lg active:translate-y-1 active:translate-x-1 active:shadow-none transition-none">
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
