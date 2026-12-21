// The page's icons: Lucide, in aa-controls' <i data-icon="name"> markup, which gives them their size and line.
// They're bundled, not fetched, so they are there on the first frame. To use another, import it here.
import audioWaveform from 'lucide-static/icons/audio-waveform.svg?raw';
import blend from 'lucide-static/icons/blend.svg?raw';
import chevronLeft from 'lucide-static/icons/chevron-left.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import contrast from 'lucide-static/icons/contrast.svg?raw';
import eye from 'lucide-static/icons/eye.svg?raw';
import eyeOff from 'lucide-static/icons/eye-off.svg?raw';
import focus from 'lucide-static/icons/focus.svg?raw';
import grip from 'lucide-static/icons/grip.svg?raw';
import imageDown from 'lucide-static/icons/image-down.svg?raw';
import imageUp from 'lucide-static/icons/image-up.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import rotateCcw from 'lucide-static/icons/rotate-ccw.svg?raw';
import slidersHorizontal from 'lucide-static/icons/sliders-horizontal.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import triangle from 'lucide-static/icons/triangle.svg?raw';
import video from 'lucide-static/icons/video.svg?raw';
import x from 'lucide-static/icons/x.svg?raw';

const ICONS = {'audio-waveform':audioWaveform, blend, 'chevron-left':chevronLeft, 'chevron-right':chevronRight, contrast, eye, 'eye-off':eyeOff,
  focus, grip, 'image-down':imageDown, 'image-up':imageUp, plus, 'rotate-ccw':rotateCcw, 'sliders-horizontal':slidersHorizontal, sun, triangle, video, x};
const draw = name => ICONS[name].replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[^>]*>/, '<svg viewBox="0 0 24 24" focusable="false">').trim();
const icon = name => `<i data-icon="${name}" aria-hidden="true">${draw(name)}</i>`;

for (const el of document.querySelectorAll('[data-icon]')) el.innerHTML = draw(el.dataset.icon);   // the ones in the page's own markup

export {icon};
