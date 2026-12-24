// Steady timer for the meeting virtual background: unlike requestAnimationFrame, it keeps running
// when the meeting tab is in the background.
let timer = null
self.onmessage = (event) => {
  clearInterval(timer)
  if (event.data > 0) timer = setInterval(() => self.postMessage(0), event.data)
}
