

const $ = id => document.getElementById(id);
let awakeUntil = 0;                       // the page draws only while awake (see the loop)
const wake = (s = 1) => { awakeUntil = Math.max(awakeUntil, performance.now() / 1000 + s); };

export {$, awakeUntil, wake};
