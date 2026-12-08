// Act it Out: what the two versions share that isn't code. STUB: stands in for
// the constants in Xin Wei's app.js (the story, the questions, the text);
// what only one version has goes under VERSIONS.

// The pages, in the order the child goes through them. Each is a
// <section class="view" id="view-<name>"> in the version's HTML.
export const VIEWS = ["warmup", "read", "questions", "review"];

export const VERSIONS = {
  a: { name: "Version A", reading: "solo" },
  b: { name: "Version B", reading: "turn taking" }
};
