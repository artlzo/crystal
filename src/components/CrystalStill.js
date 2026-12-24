// The crystal as a picture, for places that can't run 3D (Paper, email, slides). Same names as <Crystal>.
// stills.js lists what there is.
import {createElement} from 'react';
import {BASE} from './stills.js';

// glow: light spilling around the crystal, for dark backgrounds; turn it off on light ones
export function CrystalStill({shape = 'shard', material = 'glass', angle = 'right', glow = true, size = 400, base = BASE}){
  return createElement('img', {src:`${base}/${shape}-${material}-${angle}${glow ? '' : '-plain'}.webp`, alt:`${material} crystal, ${shape}`, width:size, height:size});
}
