/*
 * Act it Out! — U-GAIN Reading (Reader's Theater oral-reading practice)
 * Copyright (C) 2026 U-GAIN Reading
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

// What aio provides, in place of the parts it handles itself (recording, the
// event log, saving answers, the review list): app/javascript/act_it_out/.
import { logEvent } from "act_it_out/events";
import { maybeAutoRecord, stopRecording, totalTakeCount, performStartNewSession } from "act_it_out/recording";
import { persistMeta } from "act_it_out/answers";
import { renderReview } from "act_it_out/review";
import { stopWordRecording, stopMicCheck, renderTheater } from "act_it_out/stubs";

// Reader's Theater script (Version B): 10 pairs. Reader 1 = the AI (Jessica);
// Reader 2 = the student (on Your Turn / Read Again) or George (on Listen First).
const readerPairs = [
  { r1: "Once upon a time, three little pigs left home.", r2: "They were ready to build houses of their own. Their mother wished them good luck and warned them to watch out for the big bad wolf. The first pig wanted to finish quickly. He got some straw and built his house in no time. Then he ran off to play." },
  { r1: "The second pig worked a little longer.", r2: "He collected sticks and built a wooden house. When he finished, he sat down to rest. The third pig made a different choice. He carried heavy bricks and stacked them carefully. The work was tiring, but he kept going because he wanted a strong house that would keep him safe." },
  { r1: "Soon, the big bad wolf came down the road.", r2: "He stopped at the straw house and knocked. “Little pig, little pig, let me come in!”", r2as: "as Wolf" },
  { r1: "“Not by the hair on my chinny chin chin!”", r1as: "as Pig", r2: "The wolf took a deep breath. He huffed and puffed. The straw house blew apart, and the pig ran to his brother’s stick house." },
  { r1: "The wolf followed.", r2: "Again, he knocked and told them to let him in. “Little pigs, little pigs, let me come in!”", r2as: "as Wolf" },
  { r1: "“Not by the hair on our chinny chin chins!”", r1as: "as Pigs", r2: "The wolf huffed and puffed even harder. The stick house shook, rattled, and crashed to the ground. The two pigs raced to their brother’s brick house." },
  { r1: "But the wolf wasn’t finished.", r2: "He huffed and puffed with all his strength, but the brick house did not move. Angry, he climbed onto the roof and headed for the chimney." },
  { r1: "The third pig heard him coming.", r2: "He quickly placed a large pot of water over the fire." },
  { r1: "Down the chimney came the wolf!", r2: "Splash! He landed in the hot water. He howled, jumped out, and ran away." },
  { r1: "The three pigs were safe.", r2: "The first two pigs thanked their brother. They learned that careful work, patience, and planning ahead can make a big difference." }
];

// The three story pages. Each is its own page (own index + own auto-recording).
const STORY_VIEWS = ["listen", "yourturn", "readagain"];
const storyIndex = { listen: 0, yourturn: 0, readagain: 0 };

const passageId = "three-pigs-reader-2-standard";

const warmupWords = ["straw", "chimney", "strength", "huff", "patience"];

// Questions page: student listens (text-to-speech) and records an answer.
// `section` is the on-page heading (shown once per group). `reviewGroup`
// buckets items on the Review page.
// Q1-3: comprehension (spoken aloud, captured by the page's auto-recording).
// Q4-10: 4-point face Likert (tap a face). `direction` is the header line read
// by the "Tap to hear directions" flow / shown per group.
const questions = [
  {
    id: "q-comp-1", kind: "question", category: "comprehension",
    section: "About the Story", reviewGroup: "About the Story",
    direction: "Listen to the question.",
    title: "What did the wolf do to blow down the first two houses?",
    listen: "What did the wolf do to blow down the first two houses?"
  },
  {
    id: "q-comp-2", kind: "question", category: "comprehension",
    section: "About the Story", reviewGroup: "About the Story",
    direction: "Listen to the question.",
    title: "What material did the third pig use to build his house?",
    listen: "What material did the third pig use to build his house?"
  },
  {
    id: "q-comp-3", kind: "question", category: "comprehension",
    section: "About the Story", reviewGroup: "About the Story",
    direction: "Listen to the question.",
    title: "Why was the third pig the smartest?",
    listen: "Why was the third pig the smartest?"
  },
  {
    id: "q-refl-1", kind: "question", category: "likert",
    section: "How Did I Read?", reviewGroup: "How Did I Read?",
    direction: "Listen to the question. Then click your answer.",
    title: "Did you use your voice to match the characters' feelings?",
    listen: "Did you use your voice to match the characters' feelings?"
  },
  {
    id: "q-refl-2", kind: "question", category: "likert",
    section: "How Did I Read?", reviewGroup: "How Did I Read?",
    direction: "Listen to the question. Then click your answer.",
    title: "Did you read at a just-right speed, not too fast and not too slow?",
    listen: "Did you read at a just right speed, not too fast and not too slow?"
  },
  {
    id: "q-refl-3", kind: "question", category: "likert",
    section: "How Did I Read?", reviewGroup: "How Did I Read?",
    direction: "Listen to the question. Then click your answer.",
    title: "Did your reading sound smooth, like you were just talking?",
    listen: "Did your reading sound smooth, like you were just talking?"
  },
  {
    id: "q-refl-4", kind: "question", category: "likert",
    section: "How Did I Read?", reviewGroup: "How Did I Read?",
    direction: "Listen to the question. Then click your answer.",
    title: "Did you keep going without getting stuck on too many words?",
    listen: "Did you keep going without getting stuck on too many words?"
  },
  {
    id: "q-exp-1", kind: "question", category: "likert",
    section: "How Did You Like It?", reviewGroup: "How Did You Like It?",
    direction: "Listen to the question. Then click your answer.",
    title: "Did you enjoy reading the story?",
    listen: "Did you enjoy reading the story?"
  },
  {
    id: "q-exp-2", kind: "question", category: "likert",
    section: "How Did You Like It?", reviewGroup: "How Did You Like It?",
    direction: "Listen to the question. Then click your answer.",
    title: "Was the reading easy to follow?",
    listen: "Was the reading easy to follow?"
  },
  {
    id: "q-exp-3", kind: "question", category: "likert",
    section: "How Did You Like It?", reviewGroup: "How Did You Like It?",
    direction: "Listen to the question. Then click your answer.",
    title: "Would you like to read this story again?",
    listen: "Would you like to read this story again?"
  }
];

// The four Likert faces (value 1-4).
const LIKERT_FACES = [
  { value: 1, emoji: "😞", label: "Not really" },
  { value: 2, emoji: "😐", label: "A little" },
  { value: 3, emoji: "🙂", label: "Mostly yes" },
  { value: 4, emoji: "😀", label: "Yes!" }
];

// Tracks which Listen button is currently speaking, so tapping it again stops.
let activeSpeakBtn = null;
// Pre-recorded Jessica (ElevenLabs) clips. When a clip exists for a prompt we
// play the mp3; otherwise we fall back to the browser voice. Keys map to files
// in ./audio/<key>.mp3.
let activeClipAudio = null;
let clipSeqCancelled = false;
const AUDIO_CLIPS = new Set([
  "word-straw", "word-chimney", "word-strength", "word-huff", "word-patience",
  "dir-words", "dir-listen", "dir-yourturn", "dir-readagain", "dir-comprehension", "dir-likert", "listen-outro",
  // Reader 1 lines (Jessica) and Reader 2 lines (George), 10 pairs.
  "r1-1", "r1-2", "r1-3", "r1-4", "r1-5", "r1-6", "r1-7", "r1-8", "r1-9", "r1-10",
  "r2-1", "r2-2", "r2-3", "r2-4", "r2-5", "r2-6", "r2-7", "r2-8", "r2-9", "r2-10",
  "q-comp-1", "q-comp-2", "q-comp-3",
  "q-refl-1", "q-refl-2", "q-refl-3", "q-refl-4",
  "q-exp-1", "q-exp-2", "q-exp-3"
]);

// Per-page elapsed timer. The on-screen clock resets to 0 each time the child
// opens a page; total time spent on each page is accumulated for the CSV.
const PAGE_LABELS = { words: "Warm-up", listen: "Listen First", yourturn: "Your Turn", readagain: "Read Again", questions: "Questions", review: "Review" };
const pageTimers = {};
let timerPage = null;
let timerStart = 0;
let timerInterval = null;

let currentWordIndex = 0;
// Questions page: paginated one-per-page. Comprehension questions record
// audio; reflection questions are yes/no (thumbs) stored here by id.
let questionIndex = 0;
// True once the child taps Finish on the last question — swaps the question
// view for the "Great job reading!" final page.
let questionsFinished = false;
const answers = new Map();

// Which view is showing, and whether the mic has been granted (so content pages
// can auto-record without triggering a permission prompt mid-flow).
let currentView = "words";
// Tracks which tabs' "Tap 🔊 / 🎤 / ⏹ / 🎧" instructions have already been
// shown this child's session, so repeat visits get a compact reminder
// instead of the full box every single time.
const seenInstructionViews = new Set();
const active = {
  id: "",
  recorder: null,
  stream: null,
  chunks: [],
  startedAt: 0
};
const activeWord = { id: "", recorder: null, stream: null, chunks: [], timer: null, raf: null, analyserCtx: null, startedAt: 0 };

const readerId = document.querySelector("#reader-id");
const sessionId = document.querySelector("#session-id");
const questionList = document.querySelector("#question-list");
const startNewButton = document.querySelector("#start-new");
const readAloudButton = document.querySelector("#read-aloud");
const questionsProgressFill = document.querySelector("#questions-progress-fill");

// Prefer a clearer, more natural speech voice when the device offers one;
// otherwise the browser default is used. Voice lists can load asynchronously,
// so we refresh on the "voiceschanged" event too.
let preferredVoice = null;
function loadPreferredVoice() {
  if (!("speechSynthesis" in window)) return;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return;
  const named = [
    "Samantha", "Google US English", "Karen", "Moira",
    "Microsoft Aria Online (Natural) - English (United States)",
    "Microsoft Jenny Online (Natural) - English (United States)"
  ];
  preferredVoice =
    voices.find((v) => named.includes(v.name)) ||
    voices.find((v) => /^en-US$/i.test(v.lang) && v.localService) ||
    voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("en")) ||
    null;
}
function applyVoice(utterance) {
  if (preferredVoice) utterance.voice = preferredVoice;
}
if ("speechSynthesis" in window) {
  loadPreferredVoice();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadPreferredVoice);
}

sessionId.value = makeSessionId();

function makeSessionId() {
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `PIGS-${stamp}-${suffix}`;
}

function safeName(text) {
  return text.trim().replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "student";
}

function renderAll() {
  STORY_VIEWS.forEach(renderStory);
  renderTheater();
  // Version A has no Green Room and no name recording.
  renderQuestions();
  renderReview();
  updateRecordingIndicator();
}

// A fixed "🔴 Recording…" badge so a child (or teacher) can always see the
// mic is live, even when scrolled far from the record button.
function updateRecordingIndicator() {
  let el = document.getElementById("recording-indicator");
  if (!el) {
    el = document.createElement("div");
    el.id = "recording-indicator";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span class="rec-dot"></span><span>Voice Recording…</span>';
    document.body.appendChild(el);
  }
  const on = !!(active.recorder || activeWord.recorder);
  el.classList.toggle("is-visible", on);
}

// --- Recording health alert ------------------------------------------------
// The "recording" badge is hidden from children, so instead we stay silent when
// recording is working and show a clear red banner to the adult if it ISN'T:
// the mic was denied/failed, the recorder errored, or audio stopped flowing.
function recAlertEl() {
  let el = document.getElementById("rec-alert");
  if (!el) {
    el = document.createElement("div");
    el.id = "rec-alert";
    el.setAttribute("role", "alert");
    document.body.appendChild(el);
  }
  return el;
}
function flagRecordingProblem(msg) {
  const el = recAlertEl();
  el.textContent = msg || "⚠️ Recording isn’t working — please check the microphone, or ask for help.";
  el.classList.add("is-visible");
}
function clearRecordingProblem() {
  const el = document.getElementById("rec-alert");
  if (el) el.classList.remove("is-visible");
}

// Theater tab (Version A): the child records the wolf story one page at a
// time, so each monologue page gets its own recording id/take.
// Three continuous recording units (one take each), labeled to match the tab
// names (Warm-Up Words / Theater / Questions). The internal ids stay the same.
// One recording per content page (auto-recorded on entry). Ids/labels match tabs.
const UNIT_LABELS = {
  warmup: "Warm-up",
  listen: "Listen First",
  yourturn: "Your Turn",
  readagain: "Read Again",
  questions: "Questions"
};
// Filename token per unit (keeps downloaded files matching the tab too).
const UNIT_FILE = {
  warmup: "warmup",
  listen: "listen-first",
  yourturn: "your-turn",
  readagain: "read-again",
  questions: "questions"
};
const UNIT_IDS = ["warmup", "listen", "yourturn", "readagain", "questions"];
// Map each view id to its recording unit id (content pages only).
const PAGE_REC = { words: "warmup", listen: "listen", yourturn: "yourturn", readagain: "readagain", questions: "questions" };
function unitPromptFor(id) {
  return UNIT_LABELS[id] ? { id, kind: "unit", label: UNIT_LABELS[id] } : null;
}

// One question per page. First three ("About the Story") record an audio
// answer; the rest ("How Did I Read?") are answered with 👍 Yes / 👎 No.
function renderQuestions() {
  if (!questionList) return;
  const view = document.querySelector("#questions-view");
  const bottom = document.querySelector("#questions-bottom-actions");
  // Final page: shown once every question is answered and the child taps
  // Finish. Replaces the question UI with a celebration + wrap-up buttons.
  if (questionsFinished) {
    if (view) view.classList.add("is-complete");
    if (bottom) bottom.hidden = false;
    questionList.innerHTML = `
      <article class="question-card is-single complete-card">
        <div class="complete-emoji" aria-hidden="true">🎉</div>
        <h3>It was great to hear you read!</h3>
        <p>Thank you for answering the questions.</p>
      </article>`;
    return;
  }
  if (view) view.classList.remove("is-complete");
  if (bottom) bottom.hidden = true;
  questionIndex = Math.min(Math.max(questionIndex, 0), questions.length - 1);
  // Position-based progress (like the theater bar): fills as the child moves
  // through the questions, whether or not each one is answered yet.
  if (questionsProgressFill) {
    questionsProgressFill.style.width = `${((questionIndex + 1) / questions.length) * 100}%`;
  }
  questionList.innerHTML = questionCard(questions[questionIndex]);
  // Only the first question of each group (first comprehension, first Likert)
  // shows "Tap to hear directions". For the rest, Jessica reads automatically
  // after the child taps Next, so there's no button to tap every time.
  const qDirBtn = document.querySelector("#questions-view .banner-directions");
  if (qDirBtn) qDirBtn.style.display = isFirstQuestionOfGroup(questionIndex) ? "" : "none";
  renderQuestionsNav();
}

// A question is the first of its group if it starts the list or its category
// differs from the previous question's (comprehension -> Likert boundary).
function isFirstQuestionOfGroup(idx) {
  return idx === 0 || !questions[idx - 1] || questions[idx].category !== questions[idx - 1].category;
}

function isQuestionAnswered(q) {
  // Likert questions are answered by tapping a face; comprehension answers are
  // spoken and captured by the page's auto-recording (so they always "count").
  return q.category === "likert" ? answers.has(q.id) : true;
}

function renderQuestionsNav() {
  const total = questions.length;
  const onLast = questionIndex === total - 1;
  const label = document.querySelector("#questions-progress");
  if (label) label.textContent = `${questionIndex + 1} of ${total}`;
  const prev = document.querySelector("#questions-prev");
  if (prev) prev.disabled = questionIndex === 0;
  const next = document.querySelector("#questions-next");
  if (next) {
    // On the last question, Next becomes Finish (always tappable) and opens
    // the "Great job reading!" final page.
    next.textContent = onLast ? "Finish 🎉" : "Next ▶";
    next.disabled = false;
  }
}

function questionCard(q) {
  const dir = q.direction ? `<p class="q-direction">${q.direction}</p>` : "";

  // Likert questions: tap one of four faces (value 1-4).
  if (q.category === "likert") {
    const choice = answers.get(q.id);
    const faces = LIKERT_FACES.map((f) => `
        <button class="face-btn ${String(choice) === String(f.value) ? "is-picked" : ""}" data-answer="${q.id}" data-value="${f.value}" aria-pressed="${String(choice) === String(f.value)}" aria-label="${f.label}">
          <span class="face-ico" aria-hidden="true">${f.emoji}</span>
          <span class="face-label">${f.label}</span>
        </button>`).join("");
    return `
    <article class="question-card is-single ${choice ? "is-complete" : ""}">
      ${q.section ? `<p class="q-section">${q.section}</p>` : ""}
      ${dir}
      <div class="q-title-row"><h3>${q.title}</h3></div>
      <div class="face-actions">${faces}</div>
    </article>
  `;
  }

  // Comprehension questions: the child says the answer out loud; the page's
  // auto-recording captures it.
  return `
    <article class="question-card is-single">
      ${q.section ? `<p class="q-section">${q.section}</p>` : ""}
      ${dir}
      <div class="q-title-row"><h3>${q.title}</h3></div>
      <p class="q-say-hint"><span aria-hidden="true">🗣️</span> Say your answer aloud.</p>
    </article>
  `;
}

// Render a story page. Listen First shows the WHOLE story on one page (follow
// along silently). Your Turn and Read Again show the story in 4 chunks, each its
// own page with its own progress + nav + storybook scene.
// One reader's-theater card: Reader 1 (AI) line + Reader 2 line. On Your Turn /
// Read Again, Reader 2 is the student ("You", read aloud). On Listen First,
// Reader 2 is shown as a second reader (both are read by AI voices).
// Spoken + shown on Your Turn / Read Again page 1 (before Jessica's first line).
const YT_INTRO = "Great job listening! Let's read together. I will read first. You will read second.";
// Read Again has its own page-1 intro (the child has already read once).
const RA_INTRO = "I liked how you read the story! Let's read it one more time. This time, use your voice to act it out!";

function scriptPairCard(pair, student) {
  const asLabel = pair.r1as ? ` <span class="reader-as">(${pair.r1as})</span>` : "";
  const two = student
    ? `<div class="reader-line student-line"><strong><span class="rl-ico" aria-hidden="true">🗣️</span><span class="rl-words">You<br>Read</span></strong><div class="read-col"><p class="read-status" aria-live="polite">✅ Your turn to read!</p><p class="read-box">${pair.r2}</p></div></div>`
    : `<div class="reader-line reader-two-line"><strong>Reader 2</strong><p>${pair.r2}</p></div>`;
  return `<article class="script-line-card"><div class="line-stack">
      <div class="reader-line reader-one-line"><strong>Jessica${asLabel}</strong><p>${pair.r1}</p></div>
      ${two}
    </div></article>`;
}

// Wrap each whitespace token in a span tagged with its clip + word index, so
// the karaoke highlighter can light up the exact word the AI voice is reading.
function wrapWords(text, clip) {
  return text.trim().split(/\s+/)
    .map((tok, wi) => `<span class="w" data-clip="${clip}" data-wi="${wi}">${tok}</span>`)
    .join(" ");
}
function listenPairCard(pair, idx) {
  const asLabel = pair.r1as ? ` <span class="reader-as">(${pair.r1as})</span>` : "";
  const asLabel2 = pair.r2as ? ` <span class="reader-as">(${pair.r2as})</span>` : "";
  return `<article class="script-line-card"><div class="line-stack">
      <div class="reader-line reader-one-line"><strong>Jessica${asLabel}</strong><p>${wrapWords(pair.r1, `r1-${idx + 1}`)}</p></div>
      <div class="reader-line reader-two-line"><strong>George${asLabel2}</strong><p>${wrapWords(pair.r2, `r2-${idx + 1}`)}</p></div>
    </div></article>`;
}

// "Wait for Jessica, then go" cue (Jon's suggestion). While Jessica's line
// plays, the student box shows "Listen…" and is greyed; the moment she finishes
// it flips to "Your turn — read!" and turns active, so kids don't talk over her.
function setStudentWaiting(view) {
  const line = document.querySelector(`#${view}-view .student-line`);
  if (!line) return;
  line.classList.add("is-waiting");
  const st = line.querySelector(".read-status");
  if (st) st.textContent = "👂 Listen to Jessica first…";
}
function setStudentReady(view) {
  const line = document.querySelector(`#${view}-view .student-line`);
  if (!line) return;
  line.classList.remove("is-waiting");
  const st = line.querySelector(".read-status");
  if (st) st.textContent = "✅ Your turn to read!";
}

function renderStory(view) {
  // Listen First shows the WHOLE script (both readers) to follow along silently.
  if (view === "listen") {
    const el = document.querySelector("#listen-text");
    if (el) el.innerHTML = readerPairs.map((p, i) => listenPairCard(p, i)).join("");
    const clips = [];
    readerPairs.forEach((p, i) => { clips.push(`r1-${i + 1}`, `r2-${i + 1}`); });
    loadListenAlign(clips);
    return;
  }
  // Your Turn / Read Again: one Reader 1 + You pair per page; the child reads
  // Reader 2 out loud (captured by the page's auto-recording).
  const total = readerPairs.length;
  const i = Math.min(Math.max(storyIndex[view] || 0, 0), total - 1);
  storyIndex[view] = i;
  const el = document.querySelector(`#${view}-text`);
  if (el) el.innerHTML = scriptPairCard(readerPairs[i], true);
  // Jessica reads Reader 1 first, the child reads second. On page 1 the teacher
  // taps the directions button (intro + Jessica's line); on pages 2-10 Jessica's
  // line auto-plays after the child advances, so the button is hidden there.
  const dirBtn = document.querySelector(`#${view}-view .banner-directions`);
  if (dirBtn) dirBtn.style.display = i === 0 ? "" : "none";
  const dirText = document.querySelector(`#${view}-view .page-direction`);
  if (dirText) dirText.textContent = i === 0
    ? (view === "readagain" ? RA_INTRO : YT_INTRO)
    : "Listen to Jessica, then read your part out loud.";
  const fill = document.querySelector(`#${view}-progress-fill`);
  if (fill) fill.style.width = `${((i + 1) / total) * 100}%`;
  const label = document.querySelector(`#${view}-progress`);
  if (label) label.textContent = `${i + 1} of ${total}`;
  const prev = document.querySelector(`#${view}-view [data-story-nav="prev"]`);
  if (prev) prev.disabled = i === 0;
  const next = document.querySelector(`#${view}-view [data-story-nav="next"]`);
  if (next) {
    const onLast = i === total - 1;
    const nextPageLabel = view === "yourturn" ? "Next: Read Again ▶"
      : view === "readagain" ? "Next: Questions ▶" : "Next ▶";
    next.textContent = onLast ? nextPageLabel : "Next ▶";
  }
}

function bindClicks() {
  document.addEventListener("click", (event) => {
    // Tabs are locked (progress indicator only) — navigation is linear via the
    // Next / Back buttons. Only explicit [data-view-target] buttons navigate.
    const viewButton = event.target.closest("[data-view-target]");
    if (viewButton) {
      showView(viewButton.dataset.viewTarget || viewButton.dataset.view);
      return;
    }

    // Exception: once Your Turn is done, the Questions tab unlocks so Read Again
    // can be skipped. (Other tabs stay locked.)
    const unlockedTab = event.target.closest(".tabs button.is-unlocked");
    if (unlockedTab) {
      showView(unlockedTab.dataset.view);
      return;
    }

    // "Exit and Start Over" — clear everything for a brand-new student.
    const startOver = event.target.closest("[data-start-over]");
    if (startOver) {
      startNewSession();
      return;
    }

    const storyNav = event.target.closest("[data-story-nav]");
    if (storyNav) {
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      setReadAloudState(false);
      const view = storyNav.closest(".view").id.replace("-view", "");
      const total = readerPairs.length;
      const goingNext = storyNav.dataset.storyNav !== "prev";
      if (goingNext && storyIndex[view] === total - 1) {
        // Finished this story page — move on to the next page in the flow.
        if (view === "yourturn") showView("readagain");
        else if (view === "readagain") showView("questions");
        return;
      }
      storyIndex[view] = Math.min(Math.max((storyIndex[view] || 0) + (goingNext ? 1 : -1), 0), total - 1);
      renderStory(view);
      logEvent("story_page_shown", `${view}:${storyIndex[view] + 1}`);
      // Pages 2-10: after advancing, pause a beat then auto-read Jessica's line.
      // The student box waits ("Listen…") until Jessica finishes, then says go.
      if ((view === "yourturn" || view === "readagain") && goingNext && storyIndex[view] >= 1) {
        const idx = storyIndex[view];
        stopSpeaking();
        setStudentWaiting(view);
        setTimeout(() => {
          if (currentView === view && storyIndex[view] === idx) {
            playClip(`r1-${idx + 1}`, null, readerPairs[idx].r1, { rate: 0.9, onEnded: () => setStudentReady(view) });
          }
        }, 1000);
      }
      return;
    }

    const answerBtn = event.target.closest("[data-answer]");
    if (answerBtn) {
      answers.set(answerBtn.dataset.answer, answerBtn.dataset.value);
      logEvent("answer", `${answerBtn.dataset.answer}=${answerBtn.dataset.value}`);
      persistMeta();
      renderQuestions();
      renderReview();
      return;
    }

    const questionNav = event.target.closest("[data-question-nav]");
    if (questionNav) {
      const goingNext = questionNav.dataset.questionNav !== "prev";
      const last = questions.length - 1;
      if (goingNext && questionIndex === last) {
        // Finish → stop recording (the child is done), then show the completion
        // page with the wrap-up buttons.
        stopRecording();
        questionsFinished = true;
        renderQuestions();
        logEvent("questions_finished", "");
        showConfetti("🎉 It was great to hear you read! 🎉");
        return;
      }
      questionIndex = Math.min(Math.max(questionIndex + (goingNext ? 1 : -1), 0), last);
      renderQuestions();
      if (questions[questionIndex]) logEvent("question_shown", questions[questionIndex].id);
      // On the questions that have no directions button, Jessica reads the
      // question automatically a beat after the child moves to it.
      if (goingNext && !isFirstQuestionOfGroup(questionIndex)) {
        const idx = questionIndex;
        const q = questions[idx];
        stopSpeaking();
        setTimeout(() => {
          if (currentView === "questions" && questionIndex === idx && !questionsFinished) {
            playClip(q.id, null, q.listen || q.title, { rate: 0.92 });
          }
        }, 1000);
      }
      return;
    }

  });

  if (startNewButton) startNewButton.addEventListener("click", startNewSession);
}

function setReadAloudState(on) {
  if (!readAloudButton) return;
  readAloudButton.classList.toggle("is-speaking", on);
  const label = readAloudButton.querySelector(".ra-text");
  if (label) label.textContent = on ? "Stop" : "Tap to hear the story";
}

// Give every instruction callout a 🔊 button so kids can hear the directions.
// Stop any current read-aloud and restore the button that was speaking.
// --- Karaoke word highlighting (Listen First) ------------------------------
// Each Listen First clip ships an alignment file (audio/<clip>.json) with
// per-word start/end times. While a clip plays we light up the word being read.
const clipAlign = {};            // clipId -> [[word, start, end], ...] | null
function loadAlign(clipId) {
  if (clipId in clipAlign) return Promise.resolve(clipAlign[clipId]);
  clipAlign[clipId] = null;      // pending
  return fetch(`audio/${clipId}.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { clipAlign[clipId] = (j && j.words) || null; return clipAlign[clipId]; })
    .catch(() => { clipAlign[clipId] = null; return null; });
}
function loadListenAlign(clips) { clips.forEach(loadAlign); }

let hlRaf = null, hlSpans = null, hlWords = null, hlLast = -1;
function hlStop() {
  if (hlRaf) { cancelAnimationFrame(hlRaf); hlRaf = null; }
  if (hlSpans) hlSpans.forEach((s) => s.classList.remove("is-reading"));
  hlSpans = null; hlWords = null; hlLast = -1;
}
function hlStart(clipId, audio) {
  hlStop();
  const words = clipAlign[clipId];
  if (!words) return;            // no alignment (or still loading) → no highlight
  const listen = document.querySelector("#listen-view");
  if (!listen || !listen.classList.contains("is-visible")) return;
  const spans = listen.querySelectorAll(`[data-clip="${clipId}"]`);
  if (!spans.length || spans.length !== words.length) return; // guard against drift
  hlSpans = spans; hlWords = words; hlLast = -1;
  const tick = () => {
    if (activeClipAudio !== audio) { hlStop(); return; }
    const t = audio.currentTime;
    let idx = -1;
    for (let k = 0; k < hlWords.length; k++) { if (t >= hlWords[k][1]) idx = k; else break; }
    if (idx !== hlLast) {
      if (hlLast >= 0 && hlSpans[hlLast]) hlSpans[hlLast].classList.remove("is-reading");
      if (idx >= 0 && hlSpans[idx]) {
        hlSpans[idx].classList.add("is-reading");
        hlSpans[idx].scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      hlLast = idx;
    }
    hlRaf = requestAnimationFrame(tick);
  };
  hlRaf = requestAnimationFrame(tick);
}

function stopSpeaking() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  hlStop();
  clipSeqCancelled = true;
  if (activeClipAudio) { try { activeClipAudio.pause(); } catch (e) { /* noop */ } activeClipAudio = null; }
  if (activeSpeakBtn) {
    activeSpeakBtn.classList.remove("is-speaking");
    const ico = activeSpeakBtn.querySelector('[aria-hidden="true"]');
    if (ico && activeSpeakBtn.dataset.icoOrig != null) ico.textContent = activeSpeakBtn.dataset.icoOrig;
    activeSpeakBtn = null;
  }
}

// Show the ⏹ toggle state on the button that started playback.
function markSpeakingButton(button) {
  if (!button) return;
  activeSpeakBtn = button;
  button.classList.add("is-speaking");
  const ico = button.querySelector('[aria-hidden="true"]');
  if (ico) {
    if (button.dataset.icoOrig == null) button.dataset.icoOrig = ico.textContent;
    ico.textContent = "⏹";
  }
}

// Play a pre-recorded clip if we have one; else speak the fallback text. The
// button toggles to ⏹ and tapping again stops (matching speakText).
function playClip(key, button, fallbackText, opts) {
  if (button && button === activeSpeakBtn) { stopSpeaking(); return; } // toggle off
  stopSpeaking();
  clipSeqCancelled = false;
  if (!AUDIO_CLIPS.has(key)) { if (fallbackText) speakText(fallbackText, button, opts); if (opts && opts.onEnded) opts.onEnded(); return; }
  const audio = new Audio(`audio/${key}.mp3`);
  activeClipAudio = audio;
  markSpeakingButton(button);
  audio.addEventListener("ended", () => { if (audio === activeClipAudio) { stopSpeaking(); if (opts && opts.onEnded) opts.onEnded(); } });
  audio.addEventListener("error", () => {
    if (audio === activeClipAudio) { activeClipAudio = null; stopSpeaking(); if (fallbackText) speakText(fallbackText, button, opts); if (opts && opts.onEnded) opts.onEnded(); }
  });
  audio.play().catch(() => { /* if autoplay blocked, ignore */ });
}

// Play several clips back-to-back (used for the whole story on Listen First).
function playClipSequence(keys, button, fallbackText, opts) {
  if (button && button === activeSpeakBtn) { stopSpeaking(); return; }
  stopSpeaking();
  clipSeqCancelled = false;
  if (!keys.every((k) => AUDIO_CLIPS.has(k))) { if (fallbackText) speakText(fallbackText, button, opts); return; }
  markSpeakingButton(button);
  let i = 0;
  let played = 0;
  const playNext = () => {
    if (clipSeqCancelled || i >= keys.length) { if (!clipSeqCancelled) { stopSpeaking(); if (opts && opts.onEnded) opts.onEnded(); } return; }
    const audio = new Audio(`audio/${keys[i]}.mp3`);
    activeClipAudio = audio;
    hlStart(keys[i], audio);
    audio.addEventListener("ended", () => { if (audio === activeClipAudio) { hlStop(); i += 1; played += 1; playNext(); } });
    audio.addEventListener("error", () => {
      if (audio !== activeClipAudio) return;
      // A clip failed to load (e.g. the audio folder wasn't deployed). If nothing
      // has played yet, fall back to the browser voice so it's never silent.
      activeClipAudio = null;
      stopSpeaking();
      if (played === 0 && fallbackText) speakText(fallbackText, button, opts);
    });
    audio.play().catch(() => {});
  };
  playNext();
}

// Speak text; the triggering button toggles to ⏹ and tapping it again stops.
function speakText(text, button, opts) {
  opts = opts || {};
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
  if (button && button === activeSpeakBtn) { stopSpeaking(); return; } // toggle off
  stopSpeaking();
  let clean = String(text || "");
  try { clean = clean.replace(/\p{Extended_Pictographic}/gu, ""); } catch (error) { /* older browser */ }
  clean = clean.replace(/\s+/g, " ").trim();
  if (!clean) return;
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.rate = opts.rate != null ? opts.rate : 0.9;
  if (opts.pitch != null) utterance.pitch = opts.pitch;
  applyVoice(utterance);
  if (button) {
    activeSpeakBtn = button;
    button.classList.add("is-speaking");
    const ico = button.querySelector('[aria-hidden="true"]');
    if (ico) {
      if (button.dataset.icoOrig == null) button.dataset.icoOrig = ico.textContent;
      ico.textContent = "⏹";
    }
    const clear = () => { if (button === activeSpeakBtn) stopSpeaking(); };
    utterance.addEventListener("end", clear);
    utterance.addEventListener("error", clear);
  }
  window.speechSynthesis.speak(utterance);
}

function showView(name) {
  // Stop any read-aloud / listen speech, and any in-progress recording, when
  // changing pages — otherwise the mic keeps recording unseen in the background.
  stopSpeaking();
  setReadAloudState(false);
  if (active.recorder) stopRecording();
  if (activeWord.recorder) stopWordRecording();
  if (micCheckStream) stopMicCheck();
  // Re-entering the Questions tab after finishing shows the questions again
  // (not the stuck "Great job reading!" completion page).
  if (name === "questions" && questionsFinished) {
    questionsFinished = false;
    questionIndex = 0;
    renderQuestions();
  }
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("is-visible", view.id === `${name}-view`);
  });
  document.querySelectorAll(".tabs button").forEach((button) => {
    button.classList.toggle("is-active", button.dataset.view === name);
  });
  // Once the child reaches Read Again (i.e., has finished Your Turn), unlock the
  // Questions tab so Read Again can be skipped. Other tabs stay locked.
  if (name === "readagain" || name === "questions") {
    const qTab = document.querySelector('.tabs button[data-view="questions"]');
    if (qTab) qTab.classList.add("is-unlocked");
  }
  // Condense the instruction callout on repeat visits to this tab so a child
  // re-checking their work isn't forced to scroll past it every time.
  const stepsList = document.querySelector(`#${name}-view .kid-steps`);
  if (stepsList) {
    stepsList.classList.toggle("is-condensed", seenInstructionViews.has(name));
    seenInstructionViews.add(name);
  }
  currentView = name;
  if (STORY_VIEWS.includes(name)) renderStory(name);
  renderReview();
  startPageTimer(name);
  logEvent("page_shown", name);
  // Auto-record content pages (one recording per page). Only once the mic has
  // been granted (via the mic check) so we never trigger a permission prompt
  // in the middle of the flow.
  maybeAutoRecord(name);
  // Log the first prompt shown on the page (subsequent ones log on navigation).
  if (STORY_VIEWS.includes(name)) logEvent("story_page_shown", `${name}:${(storyIndex[name] || 0) + 1}`);
  else if (name === "questions" && questions[questionIndex]) logEvent("question_shown", questions[questionIndex].id);
  else if (name === "words") {
    const cur = wordCards()[currentWordIndex];
    if (cur) logEvent("word_shown", cur.dataset.word);
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function makeFilename(prompt, mimeType, trial) {
  const extension = mimeType.includes("mp4") || mimeType.includes("aac") ? "m4a" : "webm";
  const trialTag = `trial${String(trial).padStart(2, "0")}`;
  // IRB: identify files only by Reader ID + Session ID (no name).
  const base = `${safeName(readerId.value)}_${safeName(sessionId.value)}`;
  if (prompt.kind === "unit") {
    return `${base}_${UNIT_FILE[prompt.id] || prompt.id}_${trialTag}.${extension}`;
  }
  if (prompt.kind === "question") {
    return `${base}_${safeName(prompt.id)}_${trialTag}.${extension}`;
  }
  return `${base}_line-${String(prompt.number).padStart(2, "0")}_${trialTag}.${extension}`;
}

function showConfetti(message) {
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  const pieces = Array.from({ length: 90 }, (_, index) => (
    `<span style="--i:${index}; --x:${Math.random() * 100}%; --d:${Math.random() * 1.6 + 1.9}s; --delay:${(Math.random() * 0.6).toFixed(2)}s;"></span>`
  )).join("");
  layer.innerHTML = `<div class="confetti-message">${message}</div>${pieces}`;
  document.body.append(layer);
  playFanfare();
  window.setTimeout(() => layer.remove(), 4400);
}

function formatTime(ms) {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// --- Per-page timer -------------------------------------------------------
function updateTimerDisplay() {
  const el = document.querySelector("#page-timer");
  if (!el) return;
  const cur = timerStart ? (performance.now() - timerStart) : 0;
  el.textContent = formatTime(cur);
}

function startPageTimer(name) {
  if (name === timerPage) return; // already timing this page
  stopPageTimer();
  timerPage = name;
  timerStart = performance.now();
  updateTimerDisplay();
  timerInterval = window.setInterval(updateTimerDisplay, 1000);
}

function stopPageTimer() {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  if (timerPage && timerStart) {
    pageTimers[timerPage] = (pageTimers[timerPage] || 0) + (performance.now() - timerStart);
  }
  timerStart = 0;
}

let micCheckStream = null;

// Reuse Your Turn's storybook scene (houses + pigs + wolf) as the background on
// Read Again and Listen First, cloned once on load (no giant SVG duplicated in
// HTML). A mount marked data-scene-static gets a still wolf (no blow animation).
(function injectScenes() {
  const source = document.querySelector("#yourturn-view .storybook-scene");
  if (!source) return;
  document.querySelectorAll("[data-scene-mount]").forEach((mount) => {
    if (mount.querySelector(".storybook-scene")) return;
    const clone = source.cloneNode(true);
    if (mount.dataset.sceneStatic === "1") clone.classList.add("is-static");
    mount.prepend(clone);
  });
})();

bindClicks();
renderAll();
renderWordCarousel();
// Start the timer for the page the child lands on first (Warm-Up Words).
startPageTimer("words");

/* -----------------------------------------------------------------
   Warm-Up Words page: record a word, then cheer for the effort.
------------------------------------------------------------------ */
let cheerCtx = null;

// One-word-at-a-time carousel on the Warm-Up Words page.
function wordCards() {
  return Array.from(document.querySelectorAll(".word-carousel .word-card"));
}

function renderWordCarousel() {
  const cards = wordCards();
  if (!cards.length) return;
  const total = cards.length;
  currentWordIndex = Math.max(0, Math.min(currentWordIndex, total - 1));
  cards.forEach((card, i) => card.classList.toggle("is-current", i === currentWordIndex));
  const cur = currentWordIndex + 1;
  const label = document.querySelector("#words-progress");
  if (label) label.textContent = `${cur} of ${total}`;
  const fill = document.querySelector("#words-progress-fill");
  if (fill) fill.style.width = `${(cur / total) * 100}%`;
  // One continuous "green room" recording spans the warm-up, so the child
  // pages through the words freely while it runs — no navigation lock.
  const back = document.querySelector("#words-back");
  if (back) back.disabled = currentWordIndex === 0;
  const next = document.querySelector("#words-next");
  if (next) {
    const last = currentWordIndex === total - 1;
    next.classList.toggle("is-ready", last);
    next.innerHTML = last ? "Go to Listen First ▶" : "Next ▶";
  }
  // Show the "Turn on mic & recording" button only on the first word, so kids
  // can't keep tapping it on later words.
  const micCheck = document.querySelector(".mic-check");
  if (micCheck) micCheck.style.display = currentWordIndex === 0 ? "" : "none";
  // "Tap to hear directions" shows only on the first word; for later words
  // Jessica reads the word automatically after the child taps Next.
  const dirBtn = document.querySelector("#words-view .banner-directions");
  if (dirBtn) dirBtn.style.display = currentWordIndex === 0 ? "" : "none";
  updateRecordingIndicator();
}

function handleWordNav(button) {
  const total = wordCards().length;
  if (button.dataset.wordNav === "prev") {
    currentWordIndex = Math.max(0, currentWordIndex - 1);
    renderWordCarousel();
    logWordShown();
    return;
  }
  // On the last word, "Next" moves on to the Listen First page.
  if (currentWordIndex >= total - 1) {
    showView("listen");
    return;
  }
  currentWordIndex += 1;
  renderWordCarousel();
  logWordShown();
  // Jessica reads the new word automatically a beat after the child advances
  // (words after the first have no "Tap to hear directions" button).
  const card = wordCards()[currentWordIndex];
  const w = card && card.dataset.word;
  if (w) {
    const idx = currentWordIndex;
    stopSpeaking();
    setTimeout(() => {
      if (currentView === "words" && currentWordIndex === idx) {
        playClip(`word-${w}`, null, w, { rate: 0.8, pitch: 1.05 });
      }
    }, 1000);
  }
}

function logWordShown() {
  const cur = wordCards()[currentWordIndex];
  if (cur) logEvent("word_shown", cur.dataset.word);
}

document.addEventListener("click", (event) => {
  const wordNav = event.target.closest("[data-word-nav]");
  if (wordNav) {
    handleWordNav(wordNav);
    return;
  }
});

// Text-to-speech: let a child hear how the word sounds before trying.
function speakWord(word, button) {
  speakText(word, button, { rate: 0.8, pitch: 1.05 });
}

// Banner "Tap to hear..." buttons. Warm-Up reads the words, Questions reads the
// current question. (The Theater banner uses its own read-aloud handler, and the
// Reading tab's button is an inert placeholder for now.)
document.addEventListener("click", (event) => {
  // "Tap to hear directions" plays the page's direction clip (Jessica), with the
  // on-screen text as a fallback voice.
  const directions = event.target.closest(".banner-directions");
  if (directions) {
    const view = directions.closest(".view").id.replace("-view", "");
    const el = document.querySelector(`#${view}-view .page-direction, #${view}-view .q-direction`);
    const text = el ? el.textContent.trim() : "";
    // Warm-Up: the directions button also reads the word on screen (there is no
    // separate "hear the word" button), so play the directions clip then the word.
    if (view === "words") {
      const card = document.querySelector(".word-carousel .word-card.is-current");
      const w = card && card.dataset.word;
      const keys = w ? ["dir-words", `word-${w}`] : ["dir-words"];
      const fallback = w ? `${text} ${w}` : text;
      playClipSequence(keys, directions, fallback, { rate: 0.92 });
      return;
    }
    // Listen First: the directions button also reads the whole story (both
    // voices), so there is no separate "hear the story" button.
    if (view === "listen") {
      const seq = ["dir-listen"];
      readerPairs.forEach((p, i) => { seq.push(`r1-${i + 1}`); seq.push(`r2-${i + 1}`); });
      seq.push("listen-outro");
      const fallback = `${text} ${readerPairs.map((p) => `${p.r1} ${p.r2}`).join(" ")} Great job listening! Now it is your turn! Tap Next: Your Turn.`;
      playClipSequence(seq, directions, fallback, { rate: 0.92 });
      return;
    }
    // Questions: the directions button also reads the current question on screen
    // (there is no separate "hear the question" button).
    if (view === "questions") {
      const q = questions[questionIndex];
      const dirKey = q && q.category === "likert" ? "dir-likert" : "dir-comprehension";
      const keys = q ? [dirKey, q.id] : [dirKey];
      const fallback = q ? `${text} ${q.listen || q.title}` : text;
      playClipSequence(keys, directions, fallback, { rate: 0.92 });
      return;
    }
    // Your Turn / Read Again page 1: directions button plays the intro, then
    // Jessica's first line. (Pages 2-10 auto-play Jessica and hide this button.)
    if (view === "yourturn" || view === "readagain") {
      const i = storyIndex[view] || 0;
      const keys = [`dir-${view}`, `r1-${i + 1}`];
      const intro = view === "readagain" ? RA_INTRO : YT_INTRO;
      const fallback = `${intro} ${readerPairs[i].r1}`;
      setStudentWaiting(view);
      playClipSequence(keys, directions, fallback, { rate: 0.92, onEnded: () => setStudentReady(view) });
      return;
    }
    const key = `dir-${view}`;
    playClip(key, directions, text, { rate: 0.92 });
    return;
  }

  const listen = event.target.closest(".banner-listen");
  if (!listen) return;
  const scope = listen.dataset.listenScope;
  if (scope === "words") {
    const card = document.querySelector(".word-carousel .word-card.is-current");
    const w = card && card.dataset.word;
    if (w) playClip(`word-${w}`, listen, w, { rate: 0.8, pitch: 1.05 });
  } else if (scope === "question") {
    const q = questions[questionIndex];
    if (q) playClip(q.id, listen, q.listen || q.title);
  } else if (scope === "story") {
    const view = listen.closest(".view").id.replace("-view", "");
    if (view === "listen") {
      // Whole script, both voices: Reader 1 (Jessica) then Reader 2 (George), per pair.
      const seq = [];
      readerPairs.forEach((p, i) => { seq.push(`r1-${i + 1}`); seq.push(`r2-${i + 1}`); });
      const fallback = readerPairs.map((p) => `${p.r1} ${p.r2}`).join(" ");
      playClipSequence(seq, listen, fallback, { rate: 0.9 });
    } else {
      const i = storyIndex[view] || 0;
      playClip(`r1-${i + 1}`, listen, readerPairs[i].r1, { rate: 0.9 });
    }
  }
});

// A bigger celebration for finishing the whole Green Room: a triumphant
// rising fanfare, a held major chord, a sparkle, and warm applause.
function playFanfare() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!cheerCtx) cheerCtx = new AudioCtx();
    const ctx = cheerCtx;
    if (ctx.state === "suspended") ctx.resume();
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = 0.9;
    master.connect(ctx.destination);

    const tone = (freq, start, dur, type = "triangle", peak = 0.2) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      const t = now + start;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    };

    // Rising run: C5 E5 G5 C6
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.12, 0.5));
    // Held major chord: C6 E6 G6
    [1046.5, 1318.51, 1567.98].forEach((f) => tone(f, 0.5, 1.0, "triangle", 0.15));
    // Sparkle on top
    [1567.98, 2093.0].forEach((f, i) => tone(f, 0.64 + i * 0.09, 0.35, "sine", 0.09));

    // Warm applause: filtered noise bursts.
    const noise = ctx.createBuffer(1, ctx.sampleRate * 1.6, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const claps = 28;
    for (let i = 0; i < claps; i++) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const band = ctx.createBiquadFilter();
      band.type = "bandpass";
      band.frequency.value = 1300 + Math.random() * 1800;
      band.Q.value = 0.7;
      const gain = ctx.createGain();
      const t = now + 0.5 + i * (1.05 / claps) + Math.random() * 0.02;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      src.connect(band).connect(gain).connect(master);
      src.start(t);
      src.stop(t + 0.12);
    }
  } catch (error) {
    /* audio is a bonus; ignore failures */
  }
}

/* -----------------------------------------------------------------
   Local autosave (IndexedDB) — recordings + session metadata are saved
   on the device as they happen and restored on reload, so a refresh or
   crash loses nothing. Still fully local: nothing is uploaded anywhere.
------------------------------------------------------------------ */
const DB_NAME = "readers-theater";
const DB_VERSION = 1;
let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) {
      reject(new Error("no-indexeddb"));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("takes")) db.createObjectStore("takes", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "k" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

// A guarded confirmation dialog shown before clearing a child's recordings.
// Nothing is deleted unless the teacher explicitly chooses "Clear & start new";
// Cancel is the highlighted default. This prevents the app from ever wiping a
// child's data on its own.
function confirmClearThen(onClear) {
  const count = totalTakeCount();
  // No recordings at risk — nothing to warn about, just proceed.
  if (count === 0) { onClear(); return; }

  const overlay = document.createElement("div");
  overlay.className = "confirm-overlay";
  overlay.innerHTML = `
    <div class="confirm-box" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <h2 id="confirm-title">Start the next child?</h2>
      <p>This device still has <strong>${count} recording${count === 1 ? "" : "s"}</strong>
         for <strong>${readerId.value} / ${sessionId.value}</strong>.
         Clearing cannot be undone.</p>
      <div class="confirm-actions">
        <button class="confirm-cancel" data-confirm="cancel">Cancel</button>
        <button class="confirm-clear" data-confirm="clear">Clear &amp; start new</button>
      </div>
    </div>`;
  const close = () => overlay.remove();
  overlay.addEventListener("click", (event) => {
    const choice = event.target.closest("[data-confirm]")?.dataset.confirm;
    if (!choice && event.target !== overlay) return;
    if (choice === "clear") { close(); onClear(); return; }
    if (choice === "cancel" || event.target === overlay) { close(); }
  });
  document.body.appendChild(overlay);
  overlay.querySelector(".confirm-cancel")?.focus();
}

// Reset everything for the next child (teacher action on the Review page).
function startNewSession() {
  confirmClearThen(performStartNewSession);
}

// What aio's code uses of this file: app/javascript/act_it_out/.
export {
  active, currentView, showView, makeFilename, unitPromptFor, PAGE_REC,
  updateRecordingIndicator, flagRecordingProblem, clearRecordingProblem,
  readerId, sessionId, answers, renderQuestions, openDB,
  formatTime, UNIT_IDS, UNIT_LABELS, questions, LIKERT_FACES
};
