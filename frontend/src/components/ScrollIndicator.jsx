import React from 'react';

const ScrollIndicator = () => {
  const scrollToAuth = () => {
    const authSection = document.getElementById('auth-section');
    if (authSection) {
      authSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div 
      onClick={scrollToAuth}
      className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center cursor-pointer z-50 group hover:scale-105 transition-transform duration-300"
      aria-label="Scroll down to Login/Signup section"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          scrollToAuth();
        }
      }}
    >
      <span 
        className="text-pink-300 text-[10px] md:text-xs uppercase tracking-widest mb-2 opacity-90 group-hover:opacity-100 transition-opacity"
        style={{ 
          fontFamily: "'Press Start 2P', 'VT323', monospace",
          textShadow: '0 0 5px #f472b6, 0 0 10px #f472b6, 2px 2px 0px #831843'
        }}
      >
        Scroll to Enter
      </span>
      
      <div 
        className="animate-bounce text-pink-300 text-xl md:text-2xl mt-1 opacity-90 group-hover:opacity-100 transition-opacity"
        style={{
          textShadow: '0 0 8px #f472b6, 0 0 15px #f472b6'
        }}
      >
        ↓
      </div>
    </div>
  );
};

export default ScrollIndicator;
