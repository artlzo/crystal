// The device frames page.
import '../styles/app.css';
import '../styles/devices.css';
import './config.js';
// The shared app reads the page's config as it loads, so it loads only once the config is in.
// (A plain import can't promise that: a production build may run shared code first.)
await import('./parts.js');
