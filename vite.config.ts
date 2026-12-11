import { defineConfig, type Plugin } from 'vite'
import RubyPlugin from 'vite-plugin-ruby'
import path from 'path'

// Act it Out, one build per version, in one Vite build.
//
// Each version's page loads its entry point, act_it_out_a or act_it_out_b
// (app/javascript/entrypoints), which imports act_it_out/page. aio's modules
// (app/javascript/act_it_out) import from "act_it_out/app", Xin's code, and
// hers import from them; as in ugain, but here there are two of hers, one per
// version (vendor/act_it_out/version_<v>/app.js). So "act_it_out/…" resolves
// by the version it's imported for: "act_it_out/app" to that version's copy of
// her app.js, and the rest to aio's modules marked with the version
// (?version=a), which makes them that version's own instances. Her import
// lines and aio's stay as they are. "lib/…" is ugain's ldcjs library, shared.
const ACT_IT_OUT = path.resolve('app/javascript/act_it_out')
const VENDOR = path.resolve('vendor/act_it_out')

function versionOf(importer: string | undefined): string | null {
  if (!importer) return null
  const m = importer.match(/entrypoints\/act_it_out_([a-z])\.js/) ||
            importer.match(/[?&]version=([a-z])/) ||
            importer.match(/vendor\/act_it_out\/version_([a-z])\/app\.js/)
  return m ? m[1] : null
}

function actItOutVersions(): Plugin {
  return {
    name: 'act-it-out-versions',
    enforce: 'pre',
    resolveId(source, importer) {
      if (source.startsWith('lib/')) return path.resolve('app/javascript', `${source}.js`)
      if (!source.startsWith('act_it_out/')) return null
      const v = versionOf(importer)
      if (!v) this.error(`${source} imported from ${importer}, which isn't one version's`)
      const name = source.slice('act_it_out/'.length)
      if (name === 'app') return path.join(VENDOR, `version_${v}`, 'app.js')
      return `${path.join(ACT_IT_OUT, `${name}.js`)}?version=${v}`
    },
  }
}

export default defineConfig({
  plugins: [
    actItOutVersions(),
    RubyPlugin(),
  ],
})
