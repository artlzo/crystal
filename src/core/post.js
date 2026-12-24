import {camera, renderer, scene} from './renderer.js';
import {createPost} from './post-chain.js';

// the app's own effects chain
const {bloom, composer, grain, setSamples} = createPost(renderer, scene, camera);

export {bloom, composer, grain, setSamples};
