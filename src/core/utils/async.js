export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function withTimeout(promise, ms, label = "operation") {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label + " timeout")), ms);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); }
    );
  });
}

/** Pola retry yang dulu ditulis manual di fetchSubText (bg.js) */
export async function retry(fn, { attempts = 3, delayMs = 400 } = {}) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      const value = await fn(i);
      if (value != null && value !== false) return value;
    } catch (error) { lastError = error; }
    if (i < attempts - 1) await sleep(delayMs * (i + 1));
  }
  if (lastError) throw lastError;
  return null;
}