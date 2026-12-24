// Steady timer for the meeting virtual background: unlike requestAnimationFrame, it keeps running
// when the meeting tab is in the background. The page asks for each tick ("next in N ms") only after it
// has drawn the last frame, so ticks never pile up on a slow computer.
let timer = null
self.onmessage = (event) => {
  clearTimeout(timer)
  if (event.data >= 0) timer = setTimeout(() => self.postMessage(0), event.data)
}
