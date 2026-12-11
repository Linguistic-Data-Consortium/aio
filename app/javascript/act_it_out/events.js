// Act it Out's event log. From ugain's act_it_out/events.js.
//
// Her code logs what happened (each page, word, story page and question shown,
// each answer, each recording started and stopped) with logEvent, which here
// records { seconds, iso, type, detail } in the reading session's log on the
// server, posting as it goes. Events logged while a post is in flight go
// together in the next one; a post that fails is tried again with the next
// event, not before.
//
// The session is her session ID, which her code makes and keeps in its hidden
// #session-id: PIGS-<UTC time>-<four random characters>, new with each load.
// The reader ID is those last four characters, put in her hidden #reader-id,
// so that her makeFilename names the recordings with both, as in ugain. A
// reload carries on the reading session in progress: its session code and
// reader ID come back from the page (server.js), where ugain read them back
// from the kit's log.

import { readerId, sessionId } from 'act_it_out/app';
import { reading_session, post_events } from 'act_it_out/server';

let started = 0;
let queue = [];
let sending = null;

export function logEvent(type, detail) {
    if (!reading_session()) return;
    const event = {
        seconds: ((performance.now() - started) / 1000).toFixed(2),
        iso: new Date().toISOString(),
        type,
        detail: detail == null ? '' : String(detail)
    };
    queue.push(event);
    send();
}

function send() {
    if (sending || !queue.length || !reading_session()) return sending;
    const events = queue;
    queue = [];
    sending = post_events(events)
        .then(() => {
            sending = null;
            send();   // whatever was logged meanwhile
        }, e => {
            console.error('act it out: events not logged; will try again with the next', e);
            queue = events.concat(queue);
            sending = null;
        });
    return sending;
}

// Send whatever is still queued, and wait for it; one try, so a page about to
// be left isn't held up by a server that's down.
export async function flush() {
    if (sending) await sending;
    if (queue.length) await send();
}

export const session_id = () => sessionId.value;
export const reader_id = () => readerId.value;

// Called by page.js, after her code has run. Carries on the reading session
// in progress, if there is one.
export function start() {
    const s = reading_session();
    if (s) sessionId.value = s.session_code;
    readerId.value = sessionId.value.split('-').pop();
    started = performance.now();
    queue = [];
    return () => { send(); };
}
