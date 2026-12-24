'use client';
// <Crystal shape="shard" material="glass" settings={{IOR:1.3}} spin style={{height:400}} />
// The props are listed in create-crystal.js and viewer.js (DEFAULTS).
import {live} from './live.js';

export const Crystal = live(() => import('./create-crystal.js').then(m => m.createCrystal), '3D crystal');
