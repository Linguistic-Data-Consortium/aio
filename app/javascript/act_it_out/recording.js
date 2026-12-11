// Recording for Act it Out. From ugain's act_it_out/recording.js: the capture
// is ugain's reading theater's, and when to record is Xin's design.
//
// When. Each page that has a recording unit (PAGE_REC) records from the moment
// the child arrives until they leave, once the mic is on. Her showView calls
// stopRecording() on the way out of a page and maybeAutoRecord(name) on the way
// in, and the questions' Finish calls stopRecording(); this module provides
// both, in place of her MediaRecorder versions. The mic comes on from the start
// overlay's Start button, the tap a browser needs before it will allow one.
//
// How. Reading theater's chain: one getUserMedia stream (with echo
// cancellation off, so the computer's voice is in the recording), the audio
// worklet in public/recording_processor.js collecting samples, and create_blob
// with a WaveRiff builder turning them into a WAV when the take stops. The
// analyser on the same graph drives the warm-up page's level meter.
//
// Where. Each take is kept on the device (unsent.js), as her app kept every
// take, so a reload or a failed send doesn't lose it, and sent (upload_take):
// its record to the reading session, and its audio where this instance keeps
// audio (AUDIO_STORAGE, server.js):
//
//   none (the default)  nowhere: the audio stays in the tab, for the review page
//   local               with the record, into Active Storage
//   s3                  first to s3://<bucket>/<prefix><file>, as ugain does,
//                       through the signed-in user's Cognito token (s3.js)
//
// Once the server has the take, the device's copy is forgotten. On load, a
// kept take the reading session doesn't have yet is sent again (recover). So
// by default a recording is temporary: in the tab's memory, and on the device
// only until its record is saved.
//
// The file is named by her makeFilename, <reader>_<session>_<page>_trial01.wav.
//
// So that a stalled connection can't fill the device, a page isn't recorded
// while more than MAY_WAIT takes are still waiting to be cleared — stopped but
// not yet sent and gone from the device — so at most four are ever present,
// counting the one being made. A run through the tool makes four, so it never
// waits, however slow the network. A page arrived at otherwise is held behind
// a "One moment" cover, so that no reading goes unrecorded, until the device
// is clear; then the cover goes and the page records. If a send has failed,
// the cover offers to try again. A page is held the same way when the device
// has less than 100 MB of room left (storage.js), until it has; and the
// browser is asked to keep the site's data (persist) when the mic comes on.
// Takes are kept in `takes` too, with their status, for the review page
// (review.js), which plays them back and can retry a failed send. Recording
// logs record_start, record_stop and mic_enabled, as her app did, and shows
// her red banner for a recording problem (see check_health).
//
// A reload carries on the reading session in progress, as her app carried on
// after a refresh: its takes, answers (answers.js) and reader and session IDs
// (events.js) come back, and if there are takes, there's no start screen; the
// mic comes straight on and the page in front of the child, the warm-up, is
// recorded again, the next trial. Without takes, the start screen; its Start
// begins the reading session, if it hasn't begun, and goes to the warm-up.
//
// The next child is a new reading session. Her 🧒 Next Child and Exit & Start
// Next Child ask "Start the next child?" (her confirmClearThen, which counts
// this reading session's takes with totalTakeCount) and then call
// performStartNewSession, which here finishes this reading session and goes
// to the choice of version, instead of clearing the device. Leaving the page
// would cut off what's still on its way, so it first stops any recording and
// waits for every take to be sent, and for the event log.
//
// The start overlay says which version this is, gives the child's reader ID
// and shows the session ID as her app did (events.js makes them; both
// automatic, so not to be typed in), and links back to the versions. Start
// logs reader_id_set, as her start screen did.

import { active, clearRecordingProblem, currentView, flagRecordingProblem, makeFilename, PAGE_REC, showView, unitPromptFor, updateRecordingIndicator } from 'act_it_out/app';
import { flush, logEvent, reader_id, session_id } from 'act_it_out/events';
import { forget, keep, kept } from 'act_it_out/unsent';
import { low_on_space, measurable, persist } from 'act_it_out/storage';
import { renderReview } from 'act_it_out/review';
import { audio_storage, begin, finish, post_take, reading_session, s3_prefix, version } from 'act_it_out/server';
import { create_node_graph, create_blob, get_audio_context } from 'lib/ldcjs/audio/main';
import { WaveRiff } from 'lib/ldcjs/audio/wave_riff';
import { request_animation_frame_loop_init } from 'lib/ldcjs/request_animation_frame_loop';

let stream = null;
let mic_granted = false;
let worklet_loaded = false;   // once per page, as reading theater does
let take = null;          // { unit, filename, started, graph } while recording
const pending = new Set(); // each take's promise, settled once it's saved
const unclear = new Set(); // takes stopped and not yet gone from the device, by filename
const MAY_WAIT = 3;       // how many of them a new recording may start alongside
let hold = null;          // { overlay, unit, timer } while a page waits for the device

// Every take in the reading session, by filename, in the order they were made:
// { unit, trial, filename, seconds, recorded_at, blob, status, key, url },
// status being 'uploading', 'done' or 'error', key the S3 path once it's
// there, url where the server plays it from. Replaced rather than mutated, and
// each change redraws the review page (ugain's was a SvelteMap, which its
// review page watched).
class Takes extends Map {
    set(k, v) { super.set(k, v); renderReview(); return this; }
    delete(k) { const had = super.delete(k); renderReview(); return had; }
    clear() { super.clear(); renderReview(); }
}
export const takes = new Takes();

// Whether the page the child is on records, and if so start it. The same
// checks as her own maybeAutoRecord.
export function maybeAutoRecord(name) {
    const unit = PAGE_REC[name];
    if (!unit || !mic_granted) return;
    if (active.id === unit && active.recorder) return;
    if (held()) return hold_page(unit);
    if (!measurable()) return start_take(unit);
    low_on_space().then(low => {
        if (PAGE_REC[currentView] !== unit || (active.id === unit && active.recorder)) return;
        if (low) hold_page(unit);
        else start_take(unit);
    });
}

// Whether too many takes are still waiting to be cleared to start another.
const held = () => unclear.size > MAY_WAIT;

// Cover the page until the device is clear, then record it.
function hold_page(unit) {
    if (hold) return;
    const overlay = document.createElement('div');
    overlay.className = 'start-overlay hold-overlay';
    overlay.innerHTML = `
    <div class="start-box" role="dialog" aria-modal="true" aria-labelledby="hold-title">
      <h2 id="hold-title">One moment…</h2>
      <p class="hold-waiting">Saving the earlier recordings before this page can be recorded.</p>
      <p class="hold-failed" hidden>An earlier recording didn't save. <button class="secondary-action hold-retry">Try again</button></p>
      <p class="hold-space" hidden>This device is low on storage, so this page can't be recorded yet. <button class="secondary-action hold-check">Check again</button></p>
    </div>`;
    overlay.querySelector('.hold-retry').addEventListener('click', () => {
        for (const f of unclear) if (takes.get(f)?.status === 'error') upload_take(f);
        show_hold();
    });
    overlay.querySelector('.hold-check').addEventListener('click', () => show_hold());
    document.body.appendChild(overlay);
    hold = { overlay, unit };
    show_hold();
}

// Keep the cover up to date: gone once the device is clear and has room, and
// the page then recorded if the child is still on it; Try again once a send
// has failed; and while it's short of room, a look every few seconds.
async function show_hold() {
    if (!hold) return;
    const waiting = held();
    const low = !waiting && await low_on_space();
    if (!hold) return;
    clearTimeout(hold.timer);
    if (!waiting && !low) {
        const { overlay, unit } = hold;
        overlay.remove();
        hold = null;
        if (PAGE_REC[currentView] === unit) maybeAutoRecord(currentView);
        return;
    }
    const failed = waiting && [...unclear].some(f => takes.get(f)?.status === 'error');
    hold.overlay.querySelector('.hold-waiting').hidden = !waiting;
    hold.overlay.querySelector('.hold-failed').hidden = !failed;
    hold.overlay.querySelector('.hold-space').hidden = !low;
    if (low) hold.timer = setTimeout(show_hold, 5000);
}

function cleared(filename) {
    unclear.delete(filename);
    show_hold();
}

// Stop the take in progress, if there is one. Its WAV arrives from the worklet
// a moment later, and is saved then.
export function stopRecording() {
    if (!take) return;
    const done = take;
    take = null;
    unclear.add(done.filename);
    logEvent('record_stop', done.unit);
    window.ldc.vars.loop.delete('stream_callback');
    done.graph.destroy();
    active.id = '';
    active.recorder = null;
    updateRecordingIndicator();
    check_health();
}

function start_take(unit) {
    if (take) stopRecording();
    const trial = [...takes.values()].filter(x => x.unit === unit).length + 1;
    const t = {
        unit,
        trial,
        filename: makeFilename(unitPromptFor(unit), 'audio/wav', trial),
        started: performance.now(),
        recorded_at: new Date().toISOString()
    };
    t.graph = create_node_graph({
        stream,
        record: true,
        analyzef: show_level,
        script_processor: false,
        audio_worklet: true
    });
    logEvent('record_start', unit);
    t.done = new Promise(resolve => {
        t.graph.worklet.port.onmessage = (e) => {
            if (e.data.length) save(t, create_blob(e.data, new WaveRiff('builder'))).finally(resolve);
            else resolve();
        };
    });
    pending.add(t.done);
    t.done.finally(() => pending.delete(t.done));
    window.ldc.vars.loop.set('stream_callback', t.graph.analyze);
    take = t;
    active.id = unit;
    active.recorder = t.graph;
    updateRecordingIndicator();
    check_health();
}

async function save(t, blob) {
    const seconds = Math.round((performance.now() - t.started) / 100) / 10;
    takes.set(t.filename, { unit: t.unit, trial: t.trial, filename: t.filename, seconds, recorded_at: t.recorded_at, blob, status: 'uploading', key: null, url: null });
    if (session_id_on_server()) await keep({ id: t.filename, kit_id: session_id_on_server(), unit: t.unit, trial: t.trial, filename: t.filename, seconds, recorded_at: t.recorded_at, blob });
    return upload_take(t.filename);
}

// The reading session's id on the server, which unsent.js files kept takes
// under (as ugain filed them under the kit's).
const session_id_on_server = () => reading_session()?.id;

// Takes kept on the device that this reading session doesn't have yet: on the
// review page, with their audio, and sent again. One it already has is
// forgotten. Without a reading session there's nothing to send them to, and
// nothing was kept.
async function recover() {
    if (!session_id_on_server()) return;
    for (const r of await kept(session_id_on_server())) {
        if (takes.has(r.filename)) {
            forget(r.id);
            continue;
        }
        takes.set(r.filename, { unit: r.unit, trial: r.trial, filename: r.filename, seconds: r.seconds, recorded_at: r.recorded_at, blob: r.blob, status: 'uploading', key: null, url: null });
        unclear.add(r.filename);
        upload_take(r.filename);
    }
}

// Send a take: its audio to S3 first in s3 mode, as ugain uploads, then its
// record to the reading session, with its audio in local mode. Once the
// server has it, the device needn't keep it. Also the review page's Retry.
export async function upload_take(filename) {
    const t = takes.get(filename);
    if (!t || t.status === 'done') return;
    takes.set(filename, { ...t, status: 'uploading' });
    let key = null;
    let url = null;
    try {
        if (audio_storage() === 's3') {
            const s3 = await import('act_it_out/s3');
            const { uploadObject } = await import('lib/ldcjs/aws_helper');
            s3.connect();
            key = `${s3_prefix()}${t.filename}`;
            await uploadObject(s3.BUCKET, key, t.blob);
            key = `s3://${s3.BUCKET}/${key}`;
        }
        const saved = await post_take(t, audio_storage() === 'local' ? t.blob : null, key);
        url = saved?.url || null;
    } catch (e) {
        console.error(`act it out: sending ${t.filename} failed`, e);
        takes.set(filename, { ...takes.get(filename), status: 'error' });
        show_hold();
        return;
    }
    takes.set(filename, { ...takes.get(filename), status: 'done', key, url });
    await forget(filename);
    cleared(filename);
}

// The reading session's takes from earlier visits, from the page (server.js),
// as ugain read its kit's TakeList, as her app restored the device's takes
// after a refresh. Read once, on start. Their audio isn't in the tab: it plays
// from the server (local) or S3 (s3), and by default isn't kept anywhere.
function read_back(list) {
    for (const r of list) {
        if (takes.has(r.filename)) continue;
        takes.set(r.filename, {
            unit: r.page, trial: r.trial, filename: r.filename, seconds: Number(r.duration) || 0,
            recorded_at: r.recorded_at, blob: null, status: 'done', key: r.s3_key || null, url: r.url || null
        });
    }
}

// How many recordings this reading session has, as her app counted the
// device's, for its "Start the next child?" dialog.
export function totalTakeCount() {
    return takes.size + (take ? 1 : 0);
}

// The next child: this reading session finished, and the choice of version,
// for a new one, once nothing is still on its way — the recording stopped and
// saved, every take sent, the event log sent.
export async function performStartNewSession() {
    stopRecording();
    await Promise.allSettled([...pending]);
    await flush();
    try { await finish(); } catch (e) { console.error("act it out: couldn't finish the reading session", e); }
    window.location.assign('/act_it_out');
}

// The warm-up page's level meter (#mic-meter), from the same RMS reading
// theater's meter uses, scaled as her app scaled it.
function show_level(time_domain) {
    let sum = 0;
    for (let i = 0; i < time_domain.length; i++) sum += time_domain[i] * time_domain[i];
    const level = Math.min(1, Math.sqrt(sum / time_domain.length) * 3);
    const fill = document.querySelector('#mic-meter-fill');
    if (fill) fill.style.width = `${Math.round(level * 100)}%`;
}

// Her red banner for a recording problem, while there's one: the mic's track
// ended or muted, or the audio engine not running, during a recording. Her app
// watched its MediaRecorder's chunks arrive; the worklet hands its audio over
// only when a take stops, so here it's the mic and the engine.
const STOPPED = "⚠️ The microphone may have stopped. Please check it.";
let watching = null;   // what to undo when the mic goes off

function check_health() {
    const track = stream && stream.getAudioTracks ? stream.getAudioTracks()[0] : null;
    const context = get_audio_context();
    const trouble = !!take && ((track && (track.readyState === 'ended' || track.muted)) || context.state !== 'running');
    if (trouble) flagRecordingProblem(STOPPED);
    else clearRecordingProblem();
}

function watch_health() {
    const tracks = stream.getAudioTracks ? stream.getAudioTracks() : [];
    const context = get_audio_context();
    for (const t of tracks) for (const type of ['ended', 'mute', 'unmute']) t.addEventListener?.(type, check_health);
    context.addEventListener?.('statechange', check_health);
    watching = () => {
        for (const t of tracks) for (const type of ['ended', 'mute', 'unmute']) t.removeEventListener?.(type, check_health);
        context.removeEventListener?.('statechange', check_health);
    };
}

// The warm-up page's mic status line (#mic-check-status) says what her
// enableMic said, in its words: the mic is on, or to allow it, or that the
// device can't use one. The banner says it too, on any page.
async function enable_mic() {
    const status = document.querySelector('#mic-check-status');
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') {
        console.error("act it out: this browser can't record (no getUserMedia or AudioWorklet)");
        if (status) status.textContent = "This device can't use the microphone.";
        flagRecordingProblem("⚠️ This device can’t record. Please use Chrome or Safari, or ask for help.");
        return;
    }
    try {
        // Echo cancellation off, so the recording has the computer's voice in it
        // too, Jessica's and George's lines and the directions, as the room
        // hears them; browsers turn it on by default and take that voice out.
        stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false }, video: false });
        const context = get_audio_context();
        await context.resume();
        if (!worklet_loaded) await context.audioWorklet.addModule('/recording_processor.js');
        worklet_loaded = true;
    } catch (e) {
        console.error('act it out: the microphone did not start', e);
        if (status) status.textContent = "Please allow the microphone so we can record, or ask your teacher for help.";
        flagRecordingProblem();
        return;
    }
    watch_health();
    request_animation_frame_loop_init();
    persist();
    mic_granted = true;
    logEvent('mic_enabled', '');
    const meter = document.querySelector('#mic-meter');
    if (meter) meter.hidden = false;
    if (status) status.textContent = "🎤 Microphone is on — say hello!";
    maybeAutoRecord(currentView);
}

// Her start overlay, without its Reader ID: that's made automatically. Its
// styles are hers (.start-overlay and the rest, in styles.css). Which version
// this is, as her start screen said it, at its top.
const VERSION_NAME = { a: 'Version A: Monologue', b: 'Version B: Turn Taking' };

function show_start_screen(v) {
    const s = reading_session();
    const made = s && s.created_at
        ? new Date(s.created_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
        : null;
    const overlay = document.createElement('div');
    overlay.className = 'start-overlay';
    overlay.innerHTML = `
    <div class="start-box" role="dialog" aria-modal="true" aria-label="Start">
      <p class="start-version">${VERSION_NAME[v] || `Version ${String(v).toUpperCase()}`}</p>
      <p>The child is assigned <strong class="start-reader">${reader_id()}</strong>, press Start when ready.</p>
      <p class="start-session">Session ID: <strong class="start-session-id">${session_id()}</strong> <span>(created automatically)</span></p>
      <p class="start-failed" hidden>The session couldn't be started. Please try again.</p>
      <button class="start-go">Start ▶</button>
      ${made ? `<p class="start-kit">Started ${made}</p>` : ''}
      <p><a class="start-home" href="/act_it_out">← Back to the versions</a></p>
    </div>`;
    // Start: the reading session begun, then to the warm-up, as her own Start
    // went (which logs page_shown), and then the mic.
    const go = overlay.querySelector('.start-go');
    go.addEventListener('click', async () => {
        go.disabled = true;
        try {
            await begin(session_id());
        } catch (e) {
            console.error("act it out: couldn't begin the reading session", e);
            overlay.querySelector('.start-failed').hidden = false;
            go.disabled = false;
            return;
        }
        overlay.remove();
        logEvent('reader_id_set', reader_id());
        showView('words');
        enable_mic();
    });
    document.body.appendChild(overlay);
    return overlay;
}

// Called by page.js, after her code has run. Returns the teardown, which
// saves the take in progress and turns the mic off.
export function start() {
    mic_granted = false;
    takes.clear();
    pending.clear();
    unclear.clear();
    hold = null;
    const s = reading_session();
    if (s) read_back(s.takes || []);
    // Any takes still on the device, then: as her app did with takes on the
    // device, no start screen, the mic on.
    let overlay = takes.size ? null : show_start_screen(version());
    recover().then(() => {
        if (!takes.size) return;
        if (overlay) overlay.remove();
        overlay = null;
        enable_mic();
    });
    return () => {
        if (overlay) overlay.remove();
        if (hold) {
            clearTimeout(hold.timer);
            hold.overlay.remove();
        }
        hold = null;
        stopRecording();
        if (watching) watching();
        watching = null;
        if (stream) for (const track of stream.getTracks()) track.stop();
        stream = null;
        mic_granted = false;
    };
}
