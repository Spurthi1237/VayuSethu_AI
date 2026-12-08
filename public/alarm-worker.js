/* Lightweight Web Worker heartbeat for reliable alarm schedule checking across throttled tabs */

let timerId = null;

self.onmessage = (event) => {
  if (event.data?.type === 'START') {
    if (timerId) clearInterval(timerId);
    const intervalMs = Math.max(1000, Number(event.data.intervalMs) || 5000);
    timerId = setInterval(() => {
      self.postMessage({ type: 'TICK', timestamp: Date.now() });
    }, intervalMs);
  } else if (event.data?.type === 'STOP') {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }
};
