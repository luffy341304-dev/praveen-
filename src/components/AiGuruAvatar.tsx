import React from 'react';

export const AiGuruAvatar: React.FC<{ size?: number; className?: string }> = ({
  size = 44,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="guruBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#2563EB" />
        <stop offset="100%" stopColor="#7C3AED" />
      </linearGradient>
      <linearGradient id="guruFace" x1="16" y1="18" x2="48" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0F172A" />
        <stop offset="100%" stopColor="#1E1B4B" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="30" fill="url(#guruBg)" />
    <rect x="14" y="18" width="36" height="28" rx="14" fill="#FFFFFF" fillOpacity="0.96" />
    <rect x="18" y="22" width="28" height="20" rx="10" fill="url(#guruFace)" />
    <circle cx="26.5" cy="31.5" r="3.2" fill="#60A5FA" />
    <circle cx="37.5" cy="31.5" r="3.2" fill="#60A5FA" />
    <circle cx="27.5" cy="30.5" r="1.1" fill="#FFFFFF" />
    <circle cx="38.5" cy="30.5" r="1.1" fill="#FFFFFF" />
    <path
      d="M27.5 36.5C29 38.2 35 38.2 36.5 36.5"
      stroke="#93C5FD"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path d="M32 12V18" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    <circle cx="32" cy="11" r="2.8" fill="#E0E7FF" />
  </svg>
);
