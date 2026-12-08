// What of Xin Wei's Act it Out the suggestions include, and what they leave to
// the host app. Taken from ugain's bin/import-act-it-out, which brought across
// only these parts of her app.js: what the host handles itself (recording, the
// mic, the event log, autosave, downloads, the review list, the start screen)
// it left out, and so does this. suggest.js reads these lists; edit them here
// when her code or the host's share of it changes.

// The parts of her app.js the suggestions include. A string names a top-level
// function or variable; { statement } picks another top-level statement by its
// exact source, and { containing } by a piece of it; { name, only } is a name
// for one version only. Order doesn't matter: the suggestions keep hers.
export const PORT = [
  // Playback. Recorded clips, singly or in sequence, falling back to the
  // browser's voice; the button that started it toggles to ⏹ and stops it.
  'activeSpeakBtn', 'activeClipAudio', 'clipSeqCancelled',
  'stopSpeaking', 'markSpeakingButton', 'playClip', 'playClipSequence', 'speakText', 'speakWord',
  // The browser voice used when there's no clip.
  'preferredVoice', 'loadPreferredVoice', 'applyVoice', { containing: 'loadPreferredVoice();' },
  // Word-by-word highlighting from the <clip>.json timings, while Listen First
  // plays the story.
  'clipAlign', 'loadAlign', 'loadListenAlign', 'hlRaf', 'hlStop', 'hlStart',
  // The "Tap to hear directions" buttons.
  { containing: '.banner-directions' },

  // Navigation. The page you're on, and every way of changing it: Next/Back
  // through the warm-up words, the story pages and the questions, and from one
  // page to the next. bindClicks is the one click handler for most of it.
  'currentView', 'showView', 'bindClicks', { statement: 'bindClicks();' },
  'currentWordIndex', 'wordCards', 'renderWordCarousel', 'handleWordNav', 'logWordShown',
  { containing: '[data-word-nav]' }, { statement: 'renderWordCarousel();' },
  'storyIndex', 'renderStory',
  // A moves the storybook scene with the story; B draws each page's script.
  { name: 'updateStoryScene', only: 'a' },
  { name: 'scriptPairCard', only: 'b' }, { name: 'listenPairCard', only: 'b' }, { name: 'wrapWords', only: 'b' },
  'questionIndex', 'questionsFinished', 'answers', 'renderQuestions', 'renderQuestionsNav',
  'questionCard', 'isFirstQuestionOfGroup', 'isQuestionAnswered',
  'renderAll', { statement: 'renderAll();' },
  // The storybook scene, drawn once in Your Turn and cloned onto the others.
  { containing: 'function injectScenes' },
  // Showing the directions condensed on a return visit.
  'seenInstructionViews',
  // The per-page timer in the top bar.
  'pageTimers', 'timerPage', 'timerStart', 'timerInterval', 'startPageTimer', 'stopPageTimer',
  'updateTimerDisplay', 'formatTime', { statement: 'startPageTimer("words");' },
  // The reader and session IDs, in app.js's hidden #reader-id and #session-id:
  // the session ID made as app.js made it, PIGS-<time>-<four random
  // characters>, and the reader ID its last four characters (events.js).
  'makeSessionId', 'readerId', 'sessionId', { statement: 'sessionId.value = makeSessionId();' },
  // The recordings' file names, as app.js named them: <reader>_<session>_<page>_trial01.wav.
  'safeName', 'makeFilename', 'unitPromptFor',
  // The red banner for a recording problem; the host's recording says when.
  'recAlertEl', 'flagRecordingProblem', 'clearRecordingProblem',
  // Her IndexedDB, where the host can keep takes until they're saved.
  'DB_VERSION', 'dbPromise', 'openDB',
  // The next child: 🧒 Next Child on the questions' last page and Exit & Start
  // Next Child on the review page, through app.js's confirmation.
  'startNewButton', 'startNewSession', 'confirmClearThen',
  // The celebration on Finish, and its sound.
  'showConfetti', 'cheerCtx', 'playFanfare',
  // What showView reads of recording, to stop it on leaving a page: what's
  // recording now (the host's recording sets active) and whether the mic check is
  // running. And the 🔴 badge that shows while a page records.
  'active', 'activeWord', 'micCheckStream', 'updateRecordingIndicator',
  // The elements the question pages look up.
  'questionList', 'questionsProgressFill',
  // Stale, but called from showView and the story Next/Back, where with no
  // #read-aloud on the page it does nothing.
  'readAloudButton', 'setReadAloudState',
];

// Click targets nothing produces any more. In the suggested code each is cut
// as a whole branch: the `const x = event.target.closest(SEL)`, the `if (x)`
// after it, and the comment above.
export const DEAD_TARGETS = {
  '[data-line-prev]': 'the green-room script',
  '[data-line-next]': 'the green-room script',
  '[data-speak]': 'the green-room script',
  '[data-record]': "per-line record buttons, from the green-room script and the name recording; recording is per page now",
  '[data-hear]': 'per-line hear buttons, from the green-room script',
  '[data-play]': 'an older playback button',
  '[data-say-steps]': 'hear-the-steps buttons, added only next to a .kid-steps list, which no page has',
  '[data-say-question]': 'a per-question hear button; the directions button reads the question',
  '[data-download]': 'per-recording download buttons; the review list uses data-take-action',
  '#mic-check-btn': 'a mic-check button; the start screen grants the mic',
  '[data-word-say]': "a word card's say button; the directions button reads the word",
  '[data-word-play]': "a word card's play-back button",
  '[data-take-action]': "her review page's play and download buttons; the review list is the host's"
};

// The rest of her app.js, left to the host app, and why. Listed so the
// suggestions can say what they left out. Names, or { containing } for a
// statement with no name.
export const NOT_PORTED = [
  { label: 'recording',
    why: "MediaRecorder capture, and the monitor that watched its chunks arrive. The host records.",
    names: ['toggleRecording', 'startRecording', 'finishRecording', 'preferredMimeType', 'playRecording', 'recIcon',
      'recMonitorTimer', 'startRecordingMonitor', 'micGranted'],
    containing: ['startRecordingMonitor();'] },
  { label: 'the mic check',
    why: 'its own stream and level meter. The host turns the mic on with recording.',
    names: ['micCheckCtx', 'micCheckRaf', 'enableMic', 'toggleMicCheck'] },
  { label: 'word-card recording',
    why: 'per-word record buttons, which the word cards no longer have.',
    names: ['toggleWordRecording', 'startWordRecording', 'finishWordRecording', 'wordFilename', 'celebrateWord',
      'setWordState', 'burstStars', 'playCheer'] },
  { label: 'the green room, the name recording, and other elements no page has',
    why: "earlier designs: a line-by-line green-room script, a name recording, a read-aloud button, per-unit record bars and kid-steps lists. Nothing in the markup they need exists.",
    names: ['prompts', 'currentPromptIndex', 'currentMonologuePage', 'theaterFinished', 'monologueText', 'readerOneList',
      'readerTwoList', 'nameRecordButton', 'nameRecordStatus', 'greenroomProgress', 'greenroomProgressFill',
      'greenroomPrevButton', 'greenroomNextButton', 'monologueProgress', 'monologueProgressFill', 'monologuePrevButton',
      'monologueNextButton', 'renderReaderOne', 'renderNameRecorder', 'renderPromptList', 'renderGreenroomProgress',
      'scriptLineCard', 'speakReaderLine', 'areAllPromptsRecorded', 'encourageLine', 'renderUnitRecorders',
      'toggleReadAloud', 'addInstructionListenButtons', 'speakInstruction'],
    containing: ['addInstructionListenButtons();'] },
  { label: 'takes and the review list',
    why: "the device's takes and the review list drawn from them. The host keeps the takes and draws the list; archiveTheaterFirstTry was never called.",
    names: ['recordings', 'wordRecordings', 'firstTryRecordings', 'takesOf', 'addTake', 'latestTake', 'mapForSrc',
      'firstTryFilename', 'deletePersistedTake', 'archiveTheaterFirstTry', 'reviewItems', 'trialLabel', 'reviewCard',
      'reviewList', 'recordingCount', 'missingCount', 'totalDuration'] },
  { label: 'downloads',
    why: 'Download All, the zip, the session CSV and the per-take downloads. The host saves the takes and the data. pageTimeSeconds and resetPageTimers only served the CSV and the reset.',
    names: ['downloadAll', 'crc32', 'buildZip', 'downloadRecording', 'downloadCsv', 'buildCsvText', 'downloadEventsCsv',
      'buildEventsCsvText', 'downloadBlob', 'downloadMetadata', 'downloadAllButton', 'pageTimeSeconds', 'resetPageTimers'] },
  { label: 'the event log',
    why: 'an array exported as a CSV. The host keeps the log.',
    names: ['sessionStartPerf', 'eventLog'] },
  { label: 'autosave',
    why: "the device's copy of everything, restored on a refresh. The host keeps what it needs to.",
    names: ['persistTake', 'restoreSaved', 'clearSaved'], containing: ['restoreSaved().then'] },
  { label: 'the start screen and the reset',
    why: "the Reader ID form, which the host fills in itself, and the teacher's reset, which the host's fresh start replaces.",
    names: ['showStartScreen', 'resetAllRecordings', 'resetButton', 'studentName'],
    containing: ['readerId.addEventListener("change"'] }
];

// Functions the included code calls that the host provides: its own versions
// of these, in place of hers.
export const PROVIDED = [
  { names: ['logEvent'], why: 'the event log' },
  { names: ['maybeAutoRecord', 'stopRecording'], why: 'recording, when a page is arrived at and left' },
  { names: ['performStartNewSession', 'totalTakeCount'], why: 'the next child, and how many takes this one has' },
  { names: ['renderReview'], why: 'the review list' },
  { names: ['persistMeta'], why: 'saving the answers' }
];

// Functions the included code calls that belong to parts left out. The host
// can give each an empty function, as ugain does.
export const STUB = {
  stopWordRecording: 'word-card recording, which no page has',
  stopMicCheck: 'the mic check',
  renderTheater: 'stale: it draws .unit-record bars, which no page has'
};

// Constants left behind from earlier versions of her app: copy/paste residue,
// not content.
const GREEN_ROOM = 'the green-room script, which the current Theater replaced; only code left out reads it';
const NAME_PROMPT = 'the name recording, removed for IRB; only code left out reads it';
export const STALE = { greenRoomTurns: GREEN_ROOM, namePrompt: NAME_PROMPT };

// Cuts to her markup and the included code: pieces of the parts left out that
// sit inside parts included. Each is removed, and the suggestion says so.
// { name, file: 'html' | 'app', in?, from, loose? }. A `loose` cut matches
// across differences in whitespace. One that no longer matches is reported,
// not an error: her code may have moved on.
export const CUTS = [
  { name: "the review page's download panel and its note about downloading (keeping Exit & Start Next Child)",
    file: 'html', loose: true,
    from: `<div class="proctor-note" role="note">
      <strong>How to play a recording 🎧</strong>
      <ul>
        <li>Right here: tap <strong>Play</strong> or <strong>🎧 Hear</strong> on any recording below.</li>
        <li>From the download: unzip the file, then open the <strong>.webm</strong> named in the CSV's <strong>filename</strong> column.</li>
        <li>The spreadsheet's <em>audio_link</em> can't click through to a file on your computer — that becomes a working link once the audio is hosted online.</li>
      </ul>
    </div>
    <div class="download-panel">
      <button class="primary-action" id="download-all">Download All (audio + CSV)</button>
      <button class="secondary-action" id="download-metadata">Download Session CSV</button>
      <button class="secondary-action" id="start-new">Exit &amp; Start Next Child</button>
      <p>Recordings autosave on this device, so a refresh won't lose them. “Download All” saves every recording plus the CSV (reader ID, session ID, category, item, trial, duration, filename — no child names). “Exit &amp; Start Next Child” clears this device for the next child — download first.</p>
    </div>`,
    to: `<div class="download-panel">
      <button class="secondary-action" id="start-new">Exit &amp; Start Next Child</button>
    </div>` },
  { name: "the warm-up page's Reset all recordings (teacher) button",
    file: 'html', loose: true,
    from: `<div class="teacher-tools">
  <button class="reset-recordings" id="reset-recordings">↺ Reset all recordings (teacher)</button>
</div>`,
    to: '' },
  { name: "bindClicks: the review page's download and reset buttons' listeners",
    file: 'app', in: 'bindClicks',
    from: `
  downloadMetadata.addEventListener("click", downloadCsv);
  if (downloadAllButton) downloadAllButton.addEventListener("click", downloadAll);
  if (startNewButton) startNewButton.addEventListener("click", startNewSession);
  if (resetButton) resetButton.addEventListener("click", resetAllRecordings);`,
    to: `
  if (startNewButton) startNewButton.addEventListener("click", startNewSession);` },
  { name: "the word card's record button handler; word cards have none",
    file: 'app',
    from: `
  const button = event.target.closest("[data-word-record]");
  if (!button) return;
  toggleWordRecording(button.dataset.wordRecord);`,
    to: '' },
  { name: 'the #read-aloud button listener; no page has one',
    file: 'app',
    from: `
  if (readAloudButton) readAloudButton.addEventListener("click", toggleReadAloud);`,
    to: '' },
  { name: "confirmClearThen: the dialog's Download first button",
    file: 'app', in: 'confirmClearThen',
    from: `        <button class="confirm-download" data-confirm="download">⬇ Download first</button>
`,
    to: '' },
  { name: "confirmClearThen: Download first's handler",
    file: 'app', in: 'confirmClearThen',
    from: `    if (choice === "download") { downloadAll(); return; }        // keep dialog open
`,
    to: '' },
  { name: 'confirmClearThen: focus Cancel, Download first being gone',
    file: 'app', in: 'confirmClearThen',
    from: `overlay.querySelector(".confirm-download")?.focus();`,
    to: `overlay.querySelector(".confirm-cancel")?.focus();` }
];
