const blobs = new Map();
export function createBlobUrl(blob) { const url = URL.createObjectURL(blob); blobs.set(url, blob); return url; }
export function revokeBlobUrl(url) { try { URL.revokeObjectURL(url); } catch {} blobs.delete(url); }
export const blobCount = () => blobs.size;