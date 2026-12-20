import React from 'react';

export function NavIcon({ name, size = 16, color = 'currentColor' }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: color,
    strokeWidth: '1.8',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    style: { flexShrink: 0 },
  };

  switch (name) {
    case 'order':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="8" y1="13" x2="16" y2="13" />
          <line x1="8" y1="17" x2="13" y2="17" />
        </svg>
      );
    case 'product':
      return (
        <svg {...props}>
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      );
    case 'report':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="14" rx="2" />
          <path d="M8 21h8" />
          <path d="M12 17v4" />
          <path d="M7 12l3-3 3 2 4-4" />
        </svg>
      );
    case 'contact':
      return (
        <svg {...props}>
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      );
    case 'history':
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'warehouse':
      return (
        <svg {...props}>
          <path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
          <path d="M9 21V12h6v9" />
        </svg>
      );
    case 'shop':
      return (
        <svg {...props}>
          <path d="M3 9l1-5h16l1 5" />
          <path d="M4 9v11h16V9" />
          <path d="M9 20v-6h6v6" />
        </svg>
      );
    case 'payment':
      return (
        <svg {...props}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      );
    case 'tax':
      return (
        <svg {...props}>
          <path d="M14 2H6a2 2 0 0 0-2 2v16l3-2 2 2 3-2 3 2 2-2 3 2V8z" />
          <path d="M9 13h6" />
          <path d="M9 9h3" />
        </svg>
      );
    case 'po':
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M7 9h10" />
          <path d="M7 13h6" />
          <path d="M16 14l2 2 3-3" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case 'gear':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case 'search':
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );
    case 'help':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <rect x="3" y="3" width="18" height="18" rx="3" />
        </svg>
      );
  }
}

export function FeatureCardIcon({ name, size = 54, color = '#6d28d9' }) {
  const props = {
    width: size,
    height: size,
    viewBox: '0 0 64 64',
    fill: 'none',
    stroke: color,
    strokeWidth: '2.2',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };

  switch (name) {
    case 'order':
      return (
        <svg {...props}>
          <rect x="16" y="8" width="32" height="48" rx="3" />
          <circle cx="24" cy="20" r="2" />
          <line x1="30" y1="20" x2="42" y2="20" />
          <circle cx="24" cy="30" r="2" />
          <line x1="30" y1="30" x2="42" y2="30" />
          <circle cx="24" cy="40" r="2" />
          <line x1="30" y1="40" x2="42" y2="40" />
        </svg>
      );
    case 'warehouse':
      return (
        <svg {...props}>
          <path d="M8 26L32 10l24 16v28H8V26z" />
          <rect x="18" y="32" width="28" height="22" />
          <line x1="18" y1="39" x2="46" y2="39" />
          <line x1="18" y1="46" x2="46" y2="46" />
        </svg>
      );
    case 'product':
      return (
        <svg {...props}>
          <path d="M10 14h8l6 24h26l6-16H21" />
          <circle cx="26" cy="48" r="4" />
          <circle cx="46" cy="48" r="4" />
        </svg>
      );
    case 'payment':
      return (
        <svg {...props}>
          <rect x="8" y="16" width="48" height="32" rx="4" />
          <line x1="8" y1="26" x2="56" y2="26" />
          <line x1="15" y1="38" x2="29" y2="38" />
          <rect x="40" y="35" width="9" height="6" rx="1" />
        </svg>
      );
    case 'vat':
      return (
        <svg {...props}>
          <rect x="10" y="16" width="44" height="34" rx="3" />
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill={color}
            stroke="none"
            fontSize="16"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            VAT
          </text>
          <circle cx="48" cy="18" r="7" fill="#ffffff" />
          <text
            x="48"
            y="22"
            textAnchor="middle"
            fill={color}
            stroke="none"
            fontSize="11"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            %
          </text>
        </svg>
      );
    case 'po':
      return (
        <svg {...props}>
          <rect x="12" y="28" width="18" height="20" rx="2" />
          <rect x="34" y="28" width="18" height="20" rx="2" />
          <rect x="23" y="12" width="18" height="16" rx="2" />
          <line x1="32" y1="12" x2="32" y2="18" />
          <line x1="21" y1="28" x2="21" y2="34" />
          <line x1="43" y1="28" x2="43" y2="34" />
        </svg>
      );
    case 'crm':
      return (
        <svg {...props}>
          <rect x="10" y="14" width="44" height="34" rx="3" />
          <line x1="10" y1="22" x2="54" y2="22" />
          <rect x="17" y="28" width="22" height="13" rx="2" />
          <text
            x="28"
            y="38"
            textAnchor="middle"
            fill={color}
            stroke="none"
            fontSize="9.5"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            CRM
          </text>
          <line x1="43" y1="31" x2="48" y2="31" />
          <line x1="43" y1="37" x2="48" y2="37" />
        </svg>
      );
    case 'report':
      return (
        <svg {...props}>
          <rect x="10" y="14" width="44" height="32" rx="3" />
          <line x1="22" y1="52" x2="42" y2="52" />
          <line x1="32" y1="46" x2="32" y2="52" />
          <polyline points="17 36 27 26 35 32 47 21" />
          <polyline points="41 21 47 21 47 27" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <circle cx="26" cy="24" r="7" />
          <path d="M12 48c0-7.7 6.3-13 14-13s14 5.3 14 13" />
          <circle cx="44" cy="26" r="5" />
          <path d="M42 36c5.5.8 10 5 10 12" />
        </svg>
      );
    case 'shop':
      return (
        <svg {...props}>
          <path d="M12 24l4-10h32l4 10" />
          <path d="M14 24v26h36V24" />
          <path d="M26 50V36h12v14" />
          <line x1="12" y1="24" x2="52" y2="24" />
        </svg>
      );
    case 'history':
    default:
      return (
        <svg {...props}>
          <circle cx="32" cy="32" r="20" />
          <polyline points="32 20 32 32 41 37" />
        </svg>
      );
  }
}
