// the devices page's library: the same list, with the finishes that suit devices
import {MATERIALS} from '../materials/library.js';
import {CHANGED} from './finishes.js';

for (const m of MATERIALS) Object.assign(m, CHANGED[m.name]);
