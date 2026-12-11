// The takes on Act it Out's Review page, in her #review-list. From ugain's
// review.svelte and take_player.svelte, as plain DOM (aio has no Svelte).
//
// Each take plays through a play/pause button and its time, with no download:
// the audio element has no controls and isn't shown, so the browser offers no
// way to save the recording from the page. Starting one take pauses any other.
// A take still in the tab plays from memory; one from before a reload plays
// from the server (AUDIO_STORAGE=local) or S3 through a signed URL (s3), and
// otherwise has no audio: by default it isn't kept. The cards are hers
// (.record-card and the rest, in styles.css), grouped as she grouped them: the
// page recordings, then the Likert answers.
//
// renderReview is what her showView, renderAll and Likert answers call, and
// recording.js calls it as the takes change. It draws nothing until start().

import { answers, formatTime, UNIT_IDS, UNIT_LABELS, questions, LIKERT_FACES } from 'act_it_out/app';
import { takes, upload_take } from 'act_it_out/recording';
import { estimate, size, ROOM_NEEDED } from 'act_it_out/storage';
import { audio_storage } from 'act_it_out/server';

let list = null;     // #review-list, once started
let root = null;
const players = new Map();   // filename -> its player, kept across redraws
let playing = null;          // the audio element playing now, on any player

const STATUS = { uploading: 'Saving…', done: '✓ Saved', error: "Didn't save" };

export function renderReview() {
    if (!list) return;
    const units = UNIT_IDS.map(unit => ({
        unit,
        label: UNIT_LABELS[unit],
        trials: [...takes.values()].filter(t => t.unit === unit).reverse()
    }));
    const likert = questions.filter(q => q.category === 'likert');
    const groups = [...new Set(likert.map(q => q.reviewGroup))];
    const face = q => LIKERT_FACES.find(f => String(f.value) === String(answers.get(q.id)));

    // The summary strip above the list is her markup; this fills it in.
    const recorded = units.filter(u => u.trials.length).length + likert.filter(q => answers.get(q.id) != null).length;
    const seconds = [...takes.values()].reduce((sum, t) => sum + (t.seconds || 0), 0);
    const set = (sel, text) => { const el = root.querySelector(sel); if (el) el.textContent = String(text); };
    set('#recording-count', recorded);
    set('#missing-count', units.length + likert.length - recorded);
    set('#total-duration', formatTime(seconds * 1000));

    const parts = [el('h3', { class: 'review-group' }, 'Recordings')];
    for (const u of units) {
        const card = el('article', { class: `record-card${u.trials.length ? ' is-complete' : ''}` },
            el('div', { class: 'record-topline' },
                el('h3', {}, u.label),
                el('span', {}, u.trials.length ? `${u.trials.length} trial${u.trials.length > 1 ? 's' : ''}` : 'Missing')));
        const trials = el('div', { class: 'trial-list' });
        if (!u.trials.length) {
            trials.append(el('div', { class: 'trial-row' }, el('span', { class: 'trial-label' }, 'Trial 1'), el('span', { class: 'status' }, 'No audio yet')));
        }
        u.trials.forEach((t, i) => {
            const row = el('div', { class: `trial-row${i === 0 ? ' is-latest' : ''}` },
                el('span', { class: 'trial-label' }, `Trial ${t.trial}${i === 0 ? ' (latest)' : ''}`),
                player_for(t, `${u.label}, trial ${t.trial}`),
                el('span', { class: 'status' }, `${formatTime((t.seconds || 0) * 1000)} · ${STATUS[t.status] || ''}`));
            if (t.status === 'error') {
                const retry = el('button', { class: 'secondary-action' }, 'Retry');
                retry.addEventListener('click', () => upload_take(t.filename));
                row.append(retry);
            }
            trials.append(row);
        });
        card.append(trials);
        parts.push(card);
    }
    for (const group of groups) {
        parts.push(el('h3', { class: 'review-group' }, group));
        for (const q of likert.filter(q => q.reviewGroup === group)) {
            const f = face(q);
            parts.push(el('article', { class: `record-card${f ? ' is-complete' : ''}` },
                el('div', { class: 'record-topline' }, el('h3', {}, q.title), el('span', {}, f ? 'Answered' : 'Missing')),
                el('p', { class: 'choice-answer' }, f ? `${f.emoji} ${f.label} (${f.value}/4)` : 'Not answered yet')));
        }
    }
    list.replaceChildren(...parts);
    show_storage();
}

// A take's player: from memory, the server or S3, or a note that its audio
// isn't kept. One per take, made once and moved from redraw to redraw.
function player_for(t, label) {
    const known = players.get(t.filename);
    if (known && (known.dataset.source === 'blob' || !t.blob)) return known;
    let p;
    if (t.blob) p = take_player(URL.createObjectURL(t.blob), t.seconds, label, 'blob');
    else if (t.url) p = take_player(t.url, t.seconds, label, 'url');
    else if (t.key && audio_storage() === 's3') {
        p = el('span', { class: 'status' }, 'Loading audio…');
        signed_url(t.key).then(url => {
            const ready = take_player(url, t.seconds, label, 'url');
            players.set(t.filename, ready);
            p.replaceWith(ready);
        }, () => { p.textContent = "Couldn't load the audio"; });
    }
    else p = el('span', { class: 'status' }, 'Audio not kept');
    players.set(t.filename, p);
    return p;
}

// From ugain's review.svelte: a take kept in S3 plays through a signed URL.
async function signed_url(key) {
    const s3 = await import('act_it_out/s3');
    const { getSignedUrlPromise } = await import('lib/ldcjs/aws_helper');
    s3.connect();
    return getSignedUrlPromise(s3.BUCKET, key.replace(`s3://${s3.BUCKET}/`, ''));
}

// ugain's take_player.svelte: a play/pause button and the time, elapsed /
// total; no download, no browser controls, no seeking.
function take_player(src, seconds, label, source) {
    const audio = el('audio', { src, preload: 'metadata' });
    const button = el('button', { type: 'button', class: 'play-action', 'aria-pressed': 'false' });
    const time = el('span', { class: 'take-time', 'aria-live': 'off' });
    let duration = seconds || 0;
    const show = () => {
        const paused = audio.paused;
        button.innerHTML = `<span aria-hidden="true">${paused ? '▶' : '❚❚'}</span> ${paused ? 'Play' : 'Pause'}`;
        button.setAttribute('aria-label', `${paused ? 'Play' : 'Pause'} ${label}`);
        button.setAttribute('aria-pressed', String(!paused));
        time.textContent = `${formatTime(audio.currentTime * 1000)} / ${formatTime(duration * 1000)}`;
    };
    button.addEventListener('click', () => {
        if (audio.paused) {
            if (playing && playing !== audio) playing.pause();
            playing = audio;
            audio.play()?.catch?.(() => {});
        } else {
            audio.pause();
        }
    });
    audio.addEventListener('play', show);
    audio.addEventListener('pause', show);
    audio.addEventListener('timeupdate', show);
    audio.addEventListener('loadedmetadata', () => { if (isFinite(audio.duration)) duration = audio.duration; show(); });
    audio.addEventListener('ended', () => { audio.currentTime = 0; show(); });
    show();
    const p = el('span', { class: 'take-player' }, audio, button, time);
    p.dataset.source = source;
    return p;
}

// How much of the device's storage the site is using (storage.js), which the
// takes kept until they're saved add to.
function show_storage() {
    estimate().then(e => {
        if (!e || !list) return;
        let line = list.querySelector('.device-storage');
        if (!line) { line = el('p', { class: 'choice-answer device-storage' }); list.prepend(line); }
        line.textContent = `Device storage: ${size(e.usage)} used of about ${size(e.quota)}` +
            (e.quota - e.usage < ROOM_NEEDED ? ' — low; recording waits for room' : '');
    });
}

function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    node.append(...children);
    return node;
}

// Called by page.js. Returns the teardown.
export function start() {
    root = document.querySelector('.act-it-out');
    list = root && root.querySelector('#review-list');
    renderReview();
    return () => {
        playing?.pause();
        for (const p of players.values()) {
            const a = p.querySelector?.('audio');
            if (a && p.dataset.source === 'blob') URL.revokeObjectURL(a.src);
        }
        players.clear();
        list = null;
    };
}
