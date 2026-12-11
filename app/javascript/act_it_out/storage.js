// The device's storage, for the takes kept on it (unsent.js). ugain's own.
//
// navigator.storage.estimate() gives this site's usage and quota: the quota is
// the browser's allowance for the site, not the disk's free space, and both
// are rounded so they can't fingerprint a device, which is plenty for "is
// there room for a page's recording". persist() asks the browser not to evict
// the site's data, takes waiting to upload included, when the device runs low.
// Where the API is missing, there's no estimate, and nothing is held for it.

export const ROOM_NEEDED = 100 * 1024 * 1024;   // 100 MB, about 15 minutes of WAV

const api = () => (typeof navigator !== 'undefined' && navigator.storage) || null;

export const measurable = () => !!(api() && api().estimate);

// { usage, quota } in bytes, or null.
export function estimate() {
    if (!measurable()) return Promise.resolve(null);
    return api().estimate().then(({ usage, quota }) => ({ usage, quota }), () => null);
}

// Whether there's less room left than a page's recording might need.
export function low_on_space() {
    return estimate().then(e => !!e && e.quota - e.usage < ROOM_NEEDED);
}

export function persist() {
    if (api() && api().persist) api().persist().catch(() => {});
}

// 42 MB, 2.0 GB.
export function size(bytes) {
    return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}
