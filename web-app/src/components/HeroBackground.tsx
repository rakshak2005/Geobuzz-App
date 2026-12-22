import { useEffect, useRef, useState } from 'react';

// Same looping footage + poster as the Flutter HeroVideoBackground so the
// hero onboarding and auth screen share one identical backdrop.
const VIDEO_URL =
  'https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260912_104036_bd6924f6-3c8e-417e-8465-6d03c8c2e9e6.mp4';
const POSTER_URL =
  'https://d2ol7oe51mr4n9.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/82e7eb75-c65f-490a-99b5-f3d1cad54200.webp';

export function HeroBackground({
  variant = 'hero',
}: {
  variant?: 'hero' | 'auth';
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const apply = () => setReducedMotion(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (reducedMotion) {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        /* not seekable yet */
      }
    } else {
      // Browsers may reject autoplay until muted; the element is muted and
      // the poster covers any buffering delay, so failure is harmless.
      void video.play().catch(() => {});
    }
  }, [reducedMotion]);

  return (
    <div className={`hero-bg hero-bg--${variant}`} aria-hidden="true">
      <img
        className="hero-bg__poster"
        src={POSTER_URL}
        alt=""
        draggable={false}
      />
      <video
        ref={videoRef}
        className="hero-bg__video"
        poster={POSTER_URL}
        muted
        loop
        playsInline
        preload="auto"
        autoPlay={!reducedMotion}
        tabIndex={-1}
      >
        <source src={VIDEO_URL} type="video/mp4" />
      </video>
      <div className="hero-bg__scrim" />
    </div>
  );
}
