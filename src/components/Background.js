'use client';
// <Background name="mesh-gradient" color="#ff5c9d" style={{position:'absolute', inset:0}} />
// The props are listed in create-background.js (DEFAULTS).
import {live} from './live.js';

export const Background = live(() => import('./create-background.js').then(m => m.createBackground), 'Background');
