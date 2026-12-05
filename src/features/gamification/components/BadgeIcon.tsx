import React from 'react';
import {
  BookOpenIcon,
  ClockIcon,
  CutleryIcon,
  DropletsIcon,
  DumbbellIcon,
  FlameIcon,
  MealPlanIcon,
  ScaleOutlineIcon,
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
    case 'utensils':
      return <CutleryIcon size={size} color={color} />;
    case 'droplets':
      return <DropletsIcon size={size} color={color} />;
    case 'target':
      return <TargetIcon size={size} color={color} />;
    case 'dumbbell':
      return <DumbbellIcon size={size} color={color} />;
    case 'clock':
      return <ClockIcon size={size} color={color} />;
    case 'scale':
      return <ScaleOutlineIcon size={size} color={color} />;
    case 'clipboard-list':
      return <MealPlanIcon size={size} color={color} />;
    case 'trophy':
    default:
      return <TrophyIcon size={size} color={color} />;
  }
}
