import { createLucideIcon } from 'lucide-react';

/** Solid silhouette with transparent eyes so the robot works at sidebar sizes in either theme. */
export const AndroidMenuIcon = createLucideIcon('AndroidMenu', [
  ['path', { d: 'M8.3 4 6.6 1.3M15.7 4l1.7-2.7', strokeWidth: '1.35', key: 'antennae' }],
  ['path', {
    d: 'M5.4 8.5a6.65 6.65 0 0 1 13.2 0Z M8.1 6.1a.92.92 0 1 0 1.84 0 .92.92 0 1 0-1.84 0'
      + ' M14.06 6.1a.92.92 0 1 0 1.84 0 .92.92 0 1 0-1.84 0',
    fillRule: 'evenodd', fill: 'currentColor', stroke: 'none', key: 'head',
  }],
  ['path', { d: 'M5.4 9.7h13.2v7.8a1.6 1.6 0 0 1-1.6 1.6H7a1.6 1.6 0 0 1-1.6-1.6Z',
    fill: 'currentColor', stroke: 'none', key: 'body' }],
  ['path', { d: 'M2.6 10.9v5M21.4 10.9v5M9 18v3.6M15 18v3.6', strokeWidth: '3.1', key: 'limbs' }],
]);
