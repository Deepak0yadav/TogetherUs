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
      className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center justify-center cursor-pointer z-50 group"
      aria-label="Scroll down to Login/Signup section"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          scrollToAuth();
        }
      }}
    >
      <span className="font-pixel text-[8px] md:text-[10px] text-sunny uppercase tracking-widest mb-2 opacity-90 group-hover:opacity-100 drop-shadow-[2px_2px_0_#000]">
        Scroll to Enter
      </span>
      
      <div className="animate-bounce text-sunny text-xl md:text-2xl mt-1 opacity-90 group-hover:opacity-100 drop-shadow-[2px_2px_0_#000]">
        ↓
      </div>
    </div>
  );
};

export default ScrollIndicator;
