

const $ = id => document.getElementById(id);
// The time every animation runs on, in seconds. A video export holds it and moves it on one frame at a
// time; afterwards it carries on from there, so nothing on screen jumps.
let held = null, ahead = 0;
const now = () => held ?? performance.now() / 1000 + ahead;
const holdTime = t => { held = t; };
const releaseTime = () => { ahead = held - performance.now() / 1000; held = null; };
let awakeUntil = 0;                       // the page draws only while awake (see the loop)
const wake = (s = 1) => { awakeUntil = Math.max(awakeUntil, now() + s); };

export {$, awakeUntil, holdTime, now, releaseTime, wake};
