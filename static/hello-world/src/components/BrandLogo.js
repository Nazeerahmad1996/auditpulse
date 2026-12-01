import React from 'react';

export function BrandLogo({ size = 24 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M32 55.4C20.5 51.4 12 42.1 12 29.8V16.6L32 9L45.5 14.1"
        stroke="#F3F4F6"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M52 20.5V29.8C52 40.3 45.8 48.6 36.8 53.3"
        stroke="#10B981"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M24.2 35.4L29.8 29.8L34.2 34.2L39.8 26.6"
        stroke="#10B981"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="21.5" cy="38.2" r="4.2" fill="#F3F4F6" />
      <circle cx="42.5" cy="24.2" r="4.2" fill="#F3F4F6" />
    </svg>
  );
}
