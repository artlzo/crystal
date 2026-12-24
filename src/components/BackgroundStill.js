// A background as a picture that fills its box, for places that can't run 3D. Same names as <Background>.
import {createElement} from 'react';
import {BASE} from './stills.js';

export function BackgroundStill({name = 'mesh-gradient', className, style, base = BASE}){
  return createElement('img', {src:`${base}/backgrounds/${name}.webp`, alt:'', className, style:{width:'100%', height:'100%', objectFit:'cover', display:'block', ...style}});
}
