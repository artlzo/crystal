// The crystal as a picture, for places that can't run 3D (Paper, email, slides). Same names as <Crystal>.
// The pictures are made by scripts/render-stills.mjs, which reads the lists below.
import {createElement} from 'react';

export const STILLS = {
  shape:['classic', 'shard', 'faceted-sphere'],
  material:['glass', 'holographic', 'chrome', 'gold'],
  angle:{left:-.35, front:0, right:.35},          // yaw, in radians
};
// glow: light spilling around the crystal, for dark backgrounds; turn it off on light ones
export function CrystalStill({shape = 'shard', material = 'glass', angle = 'right', glow = true, size = 400, base = 'https://crystal.liranzo.art/stills'}){
  return createElement('img', {src:`${base}/${shape}-${material}-${angle}${glow ? '' : '-plain'}.webp`, alt:`${material} crystal, ${shape}`, width:size, height:size});
}
