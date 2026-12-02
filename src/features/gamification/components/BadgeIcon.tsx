import React from 'react';
import {
  BadgeCheckIcon,
  BookOpenIcon,
  CalendarIcon,
  CrownIcon,
  DropletsIcon,
  DumbbellIcon,
  FlameIcon,
  TargetIcon,
  TrophyIcon,
  UsersIcon,
} from '@/components/icons';
import type { BadgeIconName } from '../types';

export interface BadgeIconProps {
  name: BadgeIconName | string;
  size?: number;
  color?: string;
}

export function BadgeIcon({ name, size = 28, color = '#FFFFFF' }: BadgeIconProps) {
  switch (name) {
    case 'book-open':
      return <BookOpenIcon size={size} color={color} />;
    case 'flame':
      return <FlameIcon size={size} color={color} />;
    case 'users':
      return <UsersIcon size={size} color={color} />;
    case 'calendar':
      return <CalendarIcon size={Math.max(16, size - 2)} color={color} />;
    case 'crown':
      return <CrownIcon size={size} color={color} />;
    case 'badge-check':
      return <BadgeCheckIcon size={size} color={color} />;
    case 'target':
      return <TargetIcon size={size} color={color} />;
    case 'droplets':
      return <DropletsIcon size={size} color={color} />;
    case 'dumbbell':
      return <DumbbellIcon size={size} color={color} />;
    case 'trophy':
    default:
      return <TrophyIcon size={size} color={color} />;
  }
}
