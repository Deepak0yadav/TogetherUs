import { forwardRef } from 'react';

const ProximityKeyHint = forwardRef(function ProximityKeyHint(
  {
    keyText = 'E',
    label = 'Personal Chat',
    className = '',
    keyClassName = '',
    labelClassName = '',
  },
  ref,
) {
  return (
    <div
      ref={ref}
      className={`fixed z-[1001] pointer-events-none select-none hidden xl:flex items-center gap-2 overflow-hidden rounded-lg border-2 border-ink/80 bg-sunny/80 px-2 py-1.5 shadow-neo -translate-x-1/2 -translate-y-full ${className}`}
    >
      <div className={`flex min-w-7 items-center justify-center rounded-full bg-transparent px-1 ${keyClassName}`}>
        <span className="font-pixel text-[12px] leading-none text-ink">{keyText}</span>
      </div>
      <div className={`flex items-center px-1.5 ${labelClassName}`}>
        <span className="font-pixel text-[7px] uppercase tracking-[0.08em] text-ink leading-none">
          {label}
        </span>
      </div>
    </div>
  );
});

export default ProximityKeyHint;
