import React, { useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import { notionists } from '@dicebear/collection';

export interface AgentAvatarProps {
  seed: string;
  size?: number;
  className?: string;
  rounded?: 'md' | 'full' | 'lg';
  title?: string;
}

const ROUNDED_CLASSES: Record<NonNullable<AgentAvatarProps['rounded']>, string> = {
  md: 'rounded-md',
  lg: 'rounded-lg',
  full: 'rounded-full',
};

export const AgentAvatar: React.FC<AgentAvatarProps> = ({
  seed,
  size = 24,
  className = '',
  rounded = 'md',
  title,
}) => {
  const normalizedSeed = seed.trim();
  const radiusClass = ROUNDED_CLASSES[rounded] ?? ROUNDED_CLASSES.md;

  const dataUri = useMemo(() => {
    if (!normalizedSeed) return null;
    try {
      return createAvatar(notionists, {
        seed: normalizedSeed,
        size,
        backgroundColor: ['e5e5e5'],
        scale: 95,
      }).toDataUri();
    } catch {
      return null;
    }
  }, [normalizedSeed, size]);

  if (!dataUri) {
    return (
      <span
        role="img"
        aria-label={title ?? 'Agent avatar'}
        title={title}
        style={{ width: size, height: size }}
        className={`inline-flex shrink-0 items-center justify-center bg-[#2a2a2a] text-[#999999] select-none ${radiusClass} ${className}`.trim()}
      >
        <svg
          width={Math.round(size * 0.58)}
          height={Math.round(size * 0.58)}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="8.5" r="3.75" />
          <path d="M5 19.25c1.6-3.1 4.1-4.75 7-4.75s5.4 1.65 7 4.75" />
        </svg>
      </span>
    );
  }

  return (
    <img
      src={dataUri}
      width={size}
      height={size}
      alt={title ?? normalizedSeed}
      title={title ?? normalizedSeed}
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-cover bg-[#e5e5e5] select-none ${radiusClass} ${className}`.trim()}
    />
  );
};

export default AgentAvatar;
