import React from 'react';

/**
 * PixelButton — The workhorse 8-bit button atom.
 *
 * Variants:
 *   "primary"   → Sunny yellow bg (default)
 *   "action"    → Blue bg
 *   "danger"    → Red bg
 *   "secondary" → White bg with black border
 *   "ghost"     → Transparent bg, black border
 *
 * All props (onClick, disabled, type, id, aria-*, ref, etc.)
 * are spread directly onto the underlying <button> element.
 */
export const PixelButton = React.forwardRef(function PixelButton(
  { variant = 'primary', className = '', children, ...props },
  ref
) {
  const base =
    'font-pixel uppercase border-4 border-ink shadow-neo ' +
    'hover:-translate-y-1 hover:shadow-neo-lg ' +
    'active:translate-y-1 active:translate-x-1 active:shadow-none ' +
    'transition-all duration-100 cursor-pointer ' +
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none disabled:shadow-neo ' +
    'inline-flex items-center justify-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-3 text-[10px] sm:text-xs leading-none';

  const variants = {
    primary: 'bg-sunny text-ink',
    action: 'bg-action text-cloud',
    danger: 'bg-alert text-cloud',
    secondary: 'bg-cloud text-ink',
    ghost: 'bg-transparent text-ink',
  };

  return (
    <button
      ref={ref}
      className={`${base} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
});

/**
 * PixelInput — Text inputs in the 8-bit style.
 *
 * All props (value, onChange, type, placeholder, id, aria-*, ref, etc.)
 * are spread directly onto the underlying <input> element.
 */
export const PixelInput = React.forwardRef(function PixelInput(
  { className = '', ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={
        'w-full max-w-[100%] border-4 border-ink bg-cloud text-ink font-sans ' +
        'px-2 sm:px-4 py-2 sm:py-3 text-xs sm:text-sm box-border ' +
        'focus:outline-none focus:ring-2 focus:ring-sunny focus:ring-offset-0 ' +
        'placeholder:text-gray-400 ' +
        className
      }
      {...props}
    />
  );
});

/**
 * PixelTextarea — Multiline text input in the 8-bit style.
 *
 * All props (value, onChange, rows, placeholder, ref, etc.)
 * are spread directly onto the underlying <textarea> element.
 */
export const PixelTextarea = React.forwardRef(function PixelTextarea(
  { className = '', ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={
        'w-full border-4 border-ink bg-cloud text-ink font-sans ' +
        'px-4 py-3 text-sm resize-none ' +
        'focus:outline-none focus:ring-2 focus:ring-sunny focus:ring-offset-0 ' +
        'placeholder:text-gray-400 ' +
        className
      }
      {...props}
    />
  );
});

/**
 * PixelPanel — Card / Modal / Container wrapper.
 *
 * All props (style, id, onClick, aria-*, etc.)
 * are spread directly onto the underlying <div> element.
 */
export const PixelPanel = React.forwardRef(function PixelPanel(
  { className = '', children, ...props },
  ref
) {
  return (
    <div
      ref={ref}
      className={
        'bg-cloud border-4 border-ink shadow-neo ' +
        className
      }
      {...props}
    >
      {children}
    </div>
  );
});

/**
 * PixelBadge — Small notification/status badge.
 *
 * Variants:
 *   "default" → Sunny yellow
 *   "alert"   → Red
 *   "action"  → Blue
 *   "success" → Green
 */
export function PixelBadge({ variant = 'default', className = '', children, ...props }) {
  const base =
    'font-pixel text-[8px] uppercase border-2 border-ink px-2 py-1 ' +
    'inline-flex items-center justify-center shadow-neo-sm';

  const variants = {
    default: 'bg-sunny text-ink',
    alert: 'bg-alert text-cloud',
    action: 'bg-action text-cloud',
    success: 'bg-grass text-ink',
  };

  return (
    <span
      className={`${base} ${variants[variant] || variants.default} ${className}`}
      {...props}
    >
      {children}
    </span>
  );
}

/**
 * PixelLabel — Form label styled in pixel font.
 */
export function PixelLabel({ className = '', children, ...props }) {
  return (
    <label
      className={
        'font-pixel text-[10px] text-ink uppercase tracking-wider block mb-2 ' +
        className
      }
      {...props}
    >
      {children}
    </label>
  );
}

/**
 * PixelDivider — A simple black line divider.
 */
export function PixelDivider({ className = '', label, ...props }) {
  if (label) {
    return (
      <div className={`relative my-4 ${className}`} {...props}>
        <div className="h-1 bg-ink" />
        <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-cloud px-3 font-pixel text-[10px] text-ink uppercase">
          {label}
        </span>
      </div>
    );
  }
  return <div className={`h-1 bg-ink my-4 ${className}`} {...props} />;
}
