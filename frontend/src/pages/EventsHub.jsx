import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Gamepad2, Zap, ChevronLeft, ArrowRight } from "lucide-react";
import { PixelButton } from "../components/PixelUIComponents";
import PixelNavBar from "../components/PixelNavBar";
import FloatingHearts from "../components/FloatingHearts";

export default function EventsHub() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  return (
    <div className="events-hub-route relative h-[100dvh] overflow-hidden bg-sky">
      <PixelNavBar />
      <FloatingHearts count={6} />

      <div className="events-hub-back absolute left-4 sm:left-8 top-14 sm:top-16 z-20">
        <button
          onClick={() => navigate('/home')}
          className="events-hub-back-btn bg-white border-4 border-[#111] shadow-[3px_3px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[5px_5px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 font-pixel text-xs px-4 py-2 flex items-center gap-2"
          style={{ fontFamily: 'var(--font-pixel)' }}
        >
          <ChevronLeft size={14} />
          <span>BACK</span>
        </button>
      </div>

      <div className="events-hub-stage relative z-10 flex h-[100dvh] flex-col items-center justify-start px-3 pb-3 pt-[106px] sm:justify-center sm:px-8 sm:pt-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="events-hub-panel-wrap w-full max-w-lg"
        >
          <div className="events-hub-panel border-4 border-[#111] bg-[#FFF9E6] shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] relative">
            {/* Scanline overlay */}
            <div className="scanline-overlay" />

            {/* Header */}
            <div className="events-hub-panel-title bg-white text-[#111] font-pixel text-xs px-5 py-2.5 border-b-4 border-[#111] flex items-center gap-2" style={{ fontFamily: 'var(--font-pixel)' }}>
              <span>PUBLIC SPACE</span>
            </div>

            {/* Content */}
            <div 
              className="events-hub-content px-6 sm:px-10 py-8 sm:py-12"
              style={{
                backgroundImage: 'radial-gradient(circle, rgba(0,0,0,0.06) 1px, transparent 1px)',
                backgroundSize: '16px 16px'
              }}
            >
              <h1 className="events-hub-heading font-pixel text-2xl sm:text-3xl text-[#111] leading-snug mb-2" style={{ fontFamily: 'var(--font-pixel)' }}>
                Where do you
              </h1>
              <h1 
                className="events-hub-heading events-hub-heading-accent font-pixel text-2xl sm:text-3xl text-[#111] leading-snug mb-2" 
                style={{ 
                  fontFamily: 'var(--font-pixel)',
                  textShadow: '3px 3px 0px rgba(0,0,0,0.8)',
                  color: '#FFD12B'
                }}
              >
                want to go?
              </h1>
              <p className="events-hub-copy text-sm text-gray-500 mt-2 mb-8 leading-relaxed" style={{ fontFamily: 'var(--font-body)' }}>
                Meet people, join live experiences, or manage how others discover you
              </p>

              <div className="events-hub-actions grid gap-3">
                {/* Enter Lobby */}
                <button
                  type="button"
                  onClick={() => navigate('/lobby')}
                  className="events-hub-card min-h-[80px] w-full border-4 border-[#111] border-l-8 border-l-[#111] bg-white text-[#111] px-5 py-4 text-left shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 cursor-pointer flex items-center gap-3"
                >
                  <div className="border-2 border-[#111] bg-purple-100 p-2 flex-shrink-0">
                    <Gamepad2 size={28} color="#111" strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-pixel text-xs sm:text-sm uppercase mb-1" style={{ fontFamily: 'var(--font-pixel)' }}>ENTER LOBBY</p>
                    <p className="text-[11px] sm:text-xs text-gray-600 leading-snug" style={{ fontFamily: 'var(--font-body)' }}>
                      Walk around the live avatar world, view vibe cards and invite people into rooms
                    </p>
                  </div>
                  <ArrowRight size={20} className="text-gray-400 flex-shrink-0" />
                </button>

                {/* Live Events */}
                <button
                  type="button"
                  onClick={() => navigate('/events')}
                  className="events-hub-card min-h-[80px] w-full border-4 border-[#111] border-l-8 border-l-[#6B21A8] bg-white text-[#111] px-5 py-4 text-left shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 cursor-pointer flex items-center gap-3"
                >
                  <div className="border-2 border-[#111] bg-purple-100 p-2 flex-shrink-0">
                    <Zap size={28} color="#6B21A8" strokeWidth={2.5} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-pixel text-xs sm:text-sm uppercase mb-1" style={{ fontFamily: 'var(--font-pixel)' }}>LIVE EVENTS</p>
                    <p className="text-[11px] sm:text-xs text-gray-600 leading-snug" style={{ fontFamily: 'var(--font-body)' }}>
                      Join shared social sessions, community activities and real-time group experiences
                    </p>
                  </div>
                  <ArrowRight size={20} className="text-gray-400 flex-shrink-0" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => navigate("/lobby/directory")}
                className="w-full border-4 border-[#111] bg-white text-[#111] px-5 py-4 text-left shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 cursor-pointer flex items-center gap-3">
                <div className="border-2 border-[#111] bg-[#FFF4B8] p-2 flex-shrink-0">
                  <Gamepad2
                    size={28}
                    color="#111"
                    strokeWidth={2.5}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className="font-pixel text-xs sm:text-sm uppercase mb-1"
                    style={{ fontFamily: "var(--font-pixel)" }}>
                    ENTER LOBBY DIRECTORY
                  </p>
                  <p
                    className="text-[11px] sm:text-xs text-gray-600 leading-snug"
                    style={{ fontFamily: "var(--font-body)" }}>
                    Browse the lobby list, join a room, or create a new one when
                    everything is full.
                  </p>
                </div>
                <ArrowRight
                  size={20}
                  className="text-gray-400 flex-shrink-0"
                />
              </button>

              {/* Live Events */}
              <button
                type="button"
                onClick={() => navigate("/events")}
                className="min-h-[80px] w-full border-4 border-[#111] border-l-8 border-l-[#6B21A8] bg-white text-[#111] px-5 py-4 text-left shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] hover:-translate-y-[2px] hover:shadow-[9px_9px_0px_0px_rgba(0,0,0,1)] active:translate-y-[2px] active:shadow-none transition-all duration-75 cursor-pointer flex items-center gap-3">
                <div className="border-2 border-[#111] bg-purple-100 p-2 flex-shrink-0">
                  <Zap
                    size={28}
                    color="#6B21A8"
                    strokeWidth={2.5}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p
                    className="font-pixel text-xs sm:text-sm uppercase mb-1"
                    style={{ fontFamily: "var(--font-pixel)" }}>
                    LIVE EVENTS
                  </p>
                  <p
                    className="text-[11px] sm:text-xs text-gray-600 leading-snug"
                    style={{ fontFamily: "var(--font-body)" }}>
                    Join shared social sessions, community activities and
                    real-time group experiences
                  </p>
                </div>
                <ArrowRight
                  size={20}
                  className="text-gray-400 flex-shrink-0"
                />
              </button>
            </div>
          </div>
        </motion.div>
      </div>

      {error && (
        <div className="relative z-10 flex min-h-[100dvh] items-center justify-center px-4">
          <div className="border-4 border-alert bg-alert/10 px-5 py-4 max-w-sm text-center">
            <p className="font-pixel text-[9px] uppercase text-alert mb-3">
              {error}
            </p>
            <PixelButton
              variant="secondary"
              onClick={() => setError("")}>
              Dismiss
            </PixelButton>
          </div>
        </div>
      )}
    </div>
  );
}
