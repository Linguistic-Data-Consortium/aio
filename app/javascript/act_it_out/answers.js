// Saving Act it Out's Likert answers. From ugain's act_it_out/answers.js.
//
// Her code records a tapped face in `answers` and then calls persistMeta(),
// which saved the session to the browser. This persistMeta saves to the
// reading session instead: a row in answers. Only a change is saved, so tapping
// the same face again adds nothing, and a change adds a new answer rather than
// editing the old one, so each answer is kept as it was given, the latest
// being the one that stands. Her code lets the child go back and change an
// answer, and so does this.
//
// On start, the reading session's answers are read back into `answers`, as
// her code restored its answers from the device after a reload.

import { answers, renderQuestions } from 'act_it_out/app';
import { renderReview } from 'act_it_out/review';
import { reading_session, post_answer } from 'act_it_out/server';

const saved = new Map();   // question -> the value last saved

export function persistMeta() {
    if (!reading_session()) return;
    for (const [question, value] of answers) {
        if (saved.get(question) === String(value)) continue;
        saved.set(question, String(value));
        post_answer(question, String(value)).catch(e => {
            console.error(`act it out: answer to ${question} not saved`, e);
            saved.delete(question);   // so the next change tries again
        });
    }
}

// The reading session's answers from earlier visits, in the order they were
// given: [{ question, value }].
function read_back(list) {
    let changed = false;
    for (const { question, value } of list) {
        saved.set(question, String(value));
        if (answers.get(question) !== String(value)) {
            answers.set(question, String(value));
            changed = true;
        }
    }
    if (changed) {
        renderQuestions();
        renderReview();
    }
}

// Called by page.js. Returns the teardown.
export function start() {
    saved.clear();
    const s = reading_session();
    if (s) read_back(s.answers || []);
    return () => {};
}
