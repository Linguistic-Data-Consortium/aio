// Act it Out: aio's side of Xin Wei's app.js. A plain script, not a module,
// loaded on a version's page just before her copy
// (vendor/act_it_out/version_<v>/app.js), so these functions are globals her
// code calls, as her own were.
//
// Her copy leaves out the parts the host handles itself (recording, the mic
// check, the event log, autosave, downloads, the review list, the start
// screen; script/act_it_out/selection.js). What she kept still calls a few
// functions from those parts, and these are aio's versions of them. For now
// they do nothing: each comes to life when aio takes on that part.
//
// script/act_it_out/js.js checks that, with these, every name her kept code
// uses is declared.

// The event log (her logEvent kept an array, exported as a CSV).
function logEvent(type, detail) {}

// Recording: start when a page that records is arrived at, stop on leaving it.
function maybeAutoRecord(view) {}
function stopRecording() {}

// The next child: how many takes this one has, and starting over.
function totalTakeCount() { return 0; }
function performStartNewSession() {}

// The review page's list of takes.
function renderReview() {}

// Saving the answers.
function persistMeta() {}

// Parts no page has any more, or not yet in aio: nothing to do.
function stopWordRecording() {}
function stopMicCheck() {}
function renderTheater() {}
