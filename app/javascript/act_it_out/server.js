// Act it Out's reading session, and what's sent to the server about it. aio's
// own, in the place of ugain's kit (window.ldc.obj) and its annotations.
//
// The page hands over the reading session in progress for this version, if
// there is one, as data on the .act-it-out root (ActItOutController#show):
// { id, session_code, reader_id, takes: [...], answers: [...] }, and how audio
// is stored here (AUDIO_STORAGE: none, local or s3). Without one, the start
// screen's Start begins one (begin).

import { getp_no_catch, postp_no_catch, postpf_no_catch } from 'lib/ldcjs/getp';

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
    session = await postp_no_catch(`/act_it_out/${version()}/reading_sessions`, { session_code });
    return session;
}

// A take's record, with its audio where audio is stored here (local), or its
// S3 key where it went to S3 (s3).
export function post_take(t, audio = null, s3_key = null) {
    const fields = { page: t.unit, trial: t.trial, filename: t.filename, duration: t.seconds, recorded_at: t.recorded_at };
    if (!audio) return postp_no_catch(url('takes'), { ...fields, s3_key });
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v != null) form.append(k, v);
    form.append('audio', audio, t.filename);
    return postpf_no_catch(url('takes'), form);
}

export const post_events = events => postp_no_catch(url('events'), { events });

export const post_answer = (question, value) =>
    postp_no_catch(url('answers'), { question, value, answered_at: new Date().toISOString() });

// The reading session done: Next Child.
export const finish = () => session ? postp_no_catch(url('finish'), {}) : Promise.resolve();

export { getp_no_catch };
