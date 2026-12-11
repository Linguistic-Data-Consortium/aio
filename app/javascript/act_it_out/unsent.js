// Takes kept on the device until they're in the kit. ugain's own, not generated.
//
// app.js wrote each take to the browser's IndexedDB as soon as it stopped
// (persistTake), so a refresh lost nothing that had finished recording. Here a
// take reaches the kit by uploading to S3 and then being annotated, and until
// both are done it would be lost to a reload or a failed upload. So it's kept
// here meanwhile, in app.js's own database (its openDB, ported), and forgotten
// once it's in the kit; on load, recording.js sends whatever is still here.
//
// Each record is the take, its audio and its kit: one device can hold takes
// for several kits, and each kit sends only its own. Best-effort, as app.js's
// autosave was: without IndexedDB, nothing is kept and nothing fails.

import { openDB } from 'act_it_out/app';

function request(store, make) {
    return openDB().then(db => new Promise((resolve, reject) => {
        const r = make(db.transaction('takes', store === 'write' ? 'readwrite' : 'readonly').objectStore('takes'));
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
    }));
}

const quietly = what => e => console.warn(`act it out: couldn't ${what} on this device`, e);

// { id: filename, kit_id, unit, trial, filename, seconds, blob }
export const keep = record => request('write', s => s.put(record)).catch(quietly('keep a take'));

export const forget = id => request('write', s => s.delete(id)).catch(quietly('forget a take'));

// The kit's takes still on the device.
export const kept = kit_id => request('read', s => s.getAll())
    .then(all => (all || []).filter(r => r.kit_id === kit_id))
    .catch(e => { quietly('read the takes')(e); return []; });
