// Act it Out's reading session, and what's sent to the server about it. aio's
// own, in the place of ugain's kit (window.ldc.obj) and its annotations.
//
// The page hands over the reading session in progress for this version, if
// there is one, as data on the .act-it-out root (ActItOutController#show):
// { id, session_code, reader_id, takes: [...], answers: [...] }, and how audio
// is stored here (AUDIO_STORAGE: none, local or s3). Without one, the start
// screen's Start begins one (begin).

// A request to aio, as JSON, with the page's CSRF token. A 401 means the
// sign-in is gone (signed out, or replaced by another app's on localhost):
// the page then says so, once, and offers to sign in again (signed_out).
// Anything else not OK is an error for the caller, as before.
async function request(url, body, { form = false } = {}) {
    const headers = { 'Accept': 'application/json', 'X-CSRF-Token': csrf() };
    if (!form) headers['Content-Type'] = 'application/json';
    const r = await fetch(url, {
        method: 'POST', headers, credentials: 'same-origin',
        body: form ? body : JSON.stringify(body)
    });
    if (r.status === 401) {
        signed_out();
        throw new Error('signed out');
    }
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.json();
}

const csrf = () => document.querySelector('meta[name="csrf-token"]')?.content || '';

// The sign-in is gone. Whatever's on its way can't be sent, so say so, over
// the page, in her overlay's style. Signing in again reloads the page through
// the sign-in, which comes back here: the reading session carries on, and
// takes still on the device are sent then (recording.js's recover).
let told = false;
function signed_out() {
    if (told) return;
    told = true;
    const overlay = document.createElement('div');
    overlay.className = 'start-overlay signed-out-overlay';
    overlay.innerHTML = `
    <div class="start-box" role="alertdialog" aria-modal="true" aria-labelledby="signed-out-title">
      <h2 id="signed-out-title">You've been signed out</h2>
      <p>Nothing more can be saved until you sign in again. The recordings so far are kept on this device and will be sent then.</p>
      <button class="start-go signed-out-go">Sign in again</button>
    </div>`;
    overlay.querySelector('.signed-out-go').addEventListener('click', () => window.location.reload());
    document.body.appendChild(overlay);
}

let session = null;
let data = {};

// Read the page's data. Called first, by page.js.
export function load() {
    data = document.querySelector('.act-it-out')?.dataset || {};
    session = data.readingSession ? JSON.parse(data.readingSession) : null;
    return session;
}

export const reading_session = () => session;
export const version = () => data.version;

// How audio is kept: 'none' (the default: only until the server has the
// take's record), 'local' (Active Storage) or 's3' (straight to S3, as ugain).
export const audio_storage = () => data.audioStorage || 'none';

// Where takes go in the bucket, in s3 mode: <prefix><filename>.
export const s3_prefix = () => data.audioS3Prefix || '';

const url = path => `/act_it_out/reading_sessions/${session.id}/${path}`;

// Begin a reading session with her session code, unless there's one already.
export async function begin(session_code) {
    if (session) return session;
    session = await request(`/act_it_out/${version()}/reading_sessions`, { session_code });
    return session;
}

// A take's record, with its audio where audio is stored here (local), or its
// S3 key where it went to S3 (s3).
export function post_take(t, audio = null, s3_key = null) {
    const fields = { page: t.unit, trial: t.trial, filename: t.filename, duration: t.seconds, recorded_at: t.recorded_at };
    if (!audio) return request(url('takes'), { ...fields, s3_key });
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v != null) form.append(k, v);
    form.append('audio', audio, t.filename);
    return request(url('takes'), form, { form: true });
}

export const post_events = events => request(url('events'), { events });

export const post_answer = (question, value) =>
    request(url('answers'), { question, value, answered_at: new Date().toISOString() });

// The reading session done: Next Child.
export const finish = () => session ? request(url('finish'), {}) : Promise.resolve();

