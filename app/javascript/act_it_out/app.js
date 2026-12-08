// Act it Out's code, shared by both versions. STUB: stands in for Xin Wei's
// app.js, with the same shape: functions that work on the page's elements by
// id and class, and listeners added with addEventListener.
//
// Her app.js ran once, when its page loaded. Here start(root, version) runs it
// when the version's page appears (controllers/act_it_out_controller.js), and
// the function it returns undoes it when the page goes: Turbo swaps pages
// without reloading, so listeners and timers must not outlive their page.
//
// `document` is the tool's root element, so lookups find only the tool's own
// elements, as they did when the tool was the whole page.

import { VIEWS, VERSIONS } from "act_it_out/constants"

let document, version, currentView, pageStartedAt, timer

export function start(root, v) {
  document = root
  version = VERSIONS[v]
  const cleanups = []

  bindClicks(cleanups)
  showView(VIEWS[0])
  timer = setInterval(updatePageTimer, 1000)
  cleanups.push(() => clearInterval(timer))

  console.info(`act it out: ${version.name} started`)
  return () => cleanups.forEach(f => f())
}

// The tabs and every [data-goto] button go to the page they name.
function bindClicks(cleanups) {
  const onClick = event => {
    const target = event.target.closest("[data-goto]")
    if (target && document.contains(target)) showView(target.dataset.goto)
  }
  document.addEventListener("click", onClick)
  cleanups.push(() => document.removeEventListener("click", onClick))
}

export function showView(name) {
  if (!VIEWS.includes(name)) return
  currentView = name
  for (const section of document.querySelectorAll(".view")) {
    section.hidden = section.id !== `view-${name}`
  }
  for (const tab of document.querySelectorAll(".tab")) {
    tab.classList.toggle("active", tab.dataset.goto === name)
    tab.setAttribute("aria-selected", tab.dataset.goto === name)
  }
  pageStartedAt = Date.now()
  updatePageTimer()
}

function updatePageTimer() {
  const el = document.querySelector("#page-timer")
  if (!el) return
  const seconds = Math.floor((Date.now() - pageStartedAt) / 1000)
  el.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
}
