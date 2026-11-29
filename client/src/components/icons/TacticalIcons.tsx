import React from 'react';
import type { WeaponId } from '@naval-command/shared';

interface IconProps {
  className?: string;
}

export const NavalCrestIcon: React.FC<IconProps> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 2v4" />
    <circle cx="12" cy="8" r="2" />
    <path d="M12 10v11" />
    <path d="M5 13c0 4.5 3.2 8 7 8s7-3.5 7-8" />
    <path d="M4 13h3" />
    <path d="M17 13h3" />
    <path d="M8.5 5h7" />
  </svg>
);

export const SeaMineIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="5.5" fill="currentColor" fillOpacity="0.22" />
    <line x1="12" y1="2.5" x2="12" y2="6.5" />
    <line x1="12" y1="17.5" x2="12" y2="21.5" />
    <line x1="2.5" y1="12" x2="6.5" y2="12" />
    <line x1="17.5" y1="12" x2="21.5" y2="12" />
    <line x1="5.3" y1="5.3" x2="8.1" y2="8.1" />
    <line x1="15.9" y1="15.9" x2="18.7" y2="18.7" />
    <line x1="18.7" y1="5.3" x2="15.9" y2="8.1" />
    <line x1="8.1" y1="15.9" x2="5.3" y2="18.7" />
  </svg>
);

export const ReefRockIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M3 19L7.5 8.5L11.5 13L15.5 6.5L21 19H3Z" fillOpacity="0.65" />
    <path d="M2 19.5H22" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const SupplyDropIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4.5 10.5a7.5 7.5 0 0 1 15 0Z" fill="currentColor" fillOpacity="0.2" />
    <path d="M4.5 10.5L9.5 15" />
    <path d="M19.5 10.5L14.5 15" />
    <path d="M12 10.5V15" />
    <rect x="8.5" y="15" width="7" height="6" rx="1" fill="currentColor" fillOpacity="0.28" />
  </svg>
);

export const ArmorShieldIcon: React.FC<IconProps> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3l7 3v5.5c0 4.6-3 8.6-7 9.5-4-.9-7-4.9-7-9.5V6l7-3z" fillOpacity="0.28" />
  </svg>
);

export const HitMarkIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" className={className}>
    <line x1="6" y1="6" x2="18" y2="18" />
    <line x1="18" y1="6" x2="6" y2="18" />
  </svg>
);

export const WeaponVectorIcon: React.FC<{ weaponId: WeaponId; className?: string }> = ({
  weaponId,
  className = 'w-5 h-5',
}) => {
  switch (weaponId) {
    case 'standard':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <line x1="12" y1="2" x2="12" y2="5" />
          <line x1="12" y1="19" x2="12" y2="22" />
          <line x1="2" y1="12" x2="5" y2="12" />
          <line x1="19" y1="12" x2="22" y2="12" />
        </svg>
      );
    case 'cross':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
          <rect x="9.5" y="3" width="5" height="5" rx="1" />
          <rect x="3" y="9.5" width="5" height="5" rx="1" />
          <rect x="9.5" y="9.5" width="5" height="5" rx="1" />
          <rect x="16" y="9.5" width="5" height="5" rx="1" />
          <rect x="9.5" y="16" width="5" height="5" rx="1" />
        </svg>
      );
    case 'torpedo':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M4 12h12" />
          <path d="M14 8.5c3.5 0 6.5 1.6 6.5 3.5s-3 3.5-6.5 3.5H9V8.5h5z" fill="currentColor" fillOpacity="0.22" />
          <path d="M5 9l3 3-3 3" />
        </svg>
      );
    case 'carpet':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
          <rect x="3.5" y="3.5" width="4.5" height="4.5" rx="0.8" />
          <rect x="9.75" y="3.5" width="4.5" height="4.5" rx="0.8" opacity="0.4" />
          <rect x="16" y="3.5" width="4.5" height="4.5" rx="0.8" />
          <rect x="3.5" y="9.75" width="4.5" height="4.5" rx="0.8" opacity="0.4" />
          <rect x="9.75" y="9.75" width="4.5" height="4.5" rx="0.8" />
          <rect x="16" y="9.75" width="4.5" height="4.5" rx="0.8" opacity="0.4" />
          <rect x="3.5" y="16" width="4.5" height="4.5" rx="0.8" />
          <rect x="9.75" y="16" width="4.5" height="4.5" rx="0.8" opacity="0.4" />
          <rect x="16" y="16" width="4.5" height="4.5" rx="0.8" />
        </svg>
      );
    case 'napalm':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
          <path d="M12 3c1.5 3.5 5.5 5.5 5.5 10.5a5.5 5.5 0 1 1-11 0c0-2.6 1.4-4.7 3-6.2 0 2 1.2 3 2.2 3 .4-2.4.3-4.8.3-7.3z" fill="currentColor" fillOpacity="0.24" />
        </svg>
      );
    case 'sonar':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" className={className}>
          <circle cx="12" cy="12" r="2" fill="currentColor" />
          <path d="M7.8 7.8a6 6 0 0 1 8.4 0" />
          <path d="M16.2 16.2a6 6 0 0 1-8.4 0" />
          <path d="M4.9 4.9a10 10 0 0 1 14.2 0" />
          <path d="M19.1 19.1a10 10 0 0 1-14.2 0" />
        </svg>
      );
  }
};
