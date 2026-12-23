import {camera, renderer} from './renderer.js';
import {composer} from './post.js';
import {createStill} from './still-chain.js';

// the app's own
const {refine, renderStill} = createStill(renderer, camera, composer);

export {refine, renderStill};
