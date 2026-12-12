import React from 'react';

interface GothamLogoProps {
  className?: string;
  size?: number;
  showBadge?: boolean;
}

export const GothamLogo: React.FC<GothamLogoProps> = ({
  className = '',
  size = 24,
  showBadge = false,
}) => {
  const uid = React.useId().replace(/:/g, '');
  const bodyGradId = `gotham-body-${uid}`;
  const rimGradId = `gotham-rim-${uid}`;
  const facetGradId = `gotham-facet-${uid}`;
  const badgeGradId = `gotham-badge-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Gotham Audio Emblem"
    >
      <defs>
        <linearGradient id={badgeGradId} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#121726" />
          <stop offset="55%" stopColor="#090b12" />
          <stop offset="100%" stopColor="#05060a" />
        </linearGradient>

        <linearGradient id={bodyGradId} x1="32" y1="15" x2="32" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2a3245" />
          <stop offset="45%" stopColor="#141926" />
          <stop offset="100%" stopColor="#080a10" />
        </linearGradient>

        <linearGradient id={facetGradId} x1="10" y1="18" x2="54" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.28" />
          <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.22" />
        </linearGradient>

        <linearGradient id={rimGradId} x1="6" y1="16" x2="58" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.9" />
          <stop offset="48%" stopColor="#cbd5e1" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.85" />
        </linearGradient>
      </defs>

      {showBadge && (
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="15"
          fill={`url(#${badgeGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="1.25"
          strokeOpacity="0.5"
        />
      )}

      {/* Main stylized geometric bat silhouette */}
      <path
        d="M32 21.2 L33.8 20.6 L35.6 16.2 L36.9 22.2 L44.5 19.6 L58.5 17.2 L50.2 31.2 L44.6 29.4 L39.8 36.8 L35.4 34.2 L32 43.8 L28.6 34.2 L24.2 36.8 L19.4 29.4 L13.8 31.2 L5.5 17.2 L19.5 19.6 L27.1 22.2 L28.4 16.2 L30.2 20.6 Z"
        fill={`url(#${bodyGradId})`}
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.35"
        strokeLinejoin="miter"
        strokeMiterlimit="4"
      />

      {/* Metallic silver upper-wing facets */}
      <path
        d="M32 21.2 L36.9 22.2 L44.5 19.6 L56.8 17.8 L39.2 27.4 L32 29.2 L24.8 27.4 L7.2 17.8 L19.5 19.6 L27.1 22.2 Z"
        fill={`url(#${facetGradId})`}
      />

      {/* Central spine accent */}
      <path
        d="M32 21.2 L34.6 28.8 L32 42.2 L29.4 28.8 Z"
        fill="#cbd5e1"
        fillOpacity="0.14"
      />
    </svg>
  );
};
