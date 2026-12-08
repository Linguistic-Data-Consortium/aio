import { Controller } from "@hotwired/stimulus"
import { start } from "act_it_out/app"

// Hosts a version of Act it Out: on <div data-controller="act-it-out"
// data-act-it-out-version-value="a|b">. Starts the shared code when the page
// appears and stops it when the page goes (what act_it_out_host.svelte does
// in ugain).
export default class extends Controller {
  static values = { version: String }

  connect() {
    this.stop = start(this.element, this.versionValue)
  }

  disconnect() {
    this.stop?.()
  }
}
