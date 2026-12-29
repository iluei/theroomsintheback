// One cooldown for talking to anyone, anywhere, so it cannot be spammed.
let last = -Infinity;
export function talkReady() { const now = performance.now(); if (now - last < 1000) return false; last = now; return true; }
