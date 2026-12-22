import type { CSSProperties } from 'react';

/**
 * GeoBuzz pin-wave mark + wordmark, matching the Flutter GeoBuzzBrandLogo
 * (rounded logo asset, Geo in white, Buzz in cyan, optional tagline).
 */
export function BrandLogo({
  size = 26,
  showText = true,
  showTagline = false,
  tone = 'hero',
  className = '',
  style,
}: {
  size?: number;
  showText?: boolean;
  showTagline?: boolean;
  /** `hero` = cyan Buzz on dark footage; `interior` = Flutter sidebar tones. */
  tone?: 'hero' | 'interior';
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <span
      className={`gb-brand-logo gb-brand-logo--${tone} ${className}`.trim()}
      style={style}
      aria-label="GeoBuzz"
    >
      <img
        className="gb-brand-logo__mark"
        src="/logo.png"
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size, borderRadius: size * 0.22 }}
        draggable={false}
      />
      {showText ? (
        <span className="gb-brand-logo__text" style={{ marginLeft: size * 0.3 }}>
          <span
            className="gb-brand-logo__name"
            style={{ fontSize: size * 0.54 }}
          >
            <span className="gb-brand-logo__geo">Geo</span>
            <span className="gb-brand-logo__buzz">Buzz</span>
          </span>
          {showTagline ? (
            <span className="gb-brand-logo__tagline">AUTOMATE BY LOCATION</span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

/** Thin rounded arrow used by the hero and auth action pills. */
export function ArrowIcon({
  width = 13,
  height = 11,
}: {
  width?: number;
  height?: number;
}) {
  return (
    <svg
      className="arrow-icon"
      width={width}
      height={height}
      viewBox="0 0 13 10"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M0.9 5H11.95"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      <path
        d="M8.05 1.5L12.2 5L8.05 8.5"
        stroke="currentColor"
        strokeWidth="1.35"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
