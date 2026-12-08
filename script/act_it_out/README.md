# Bringing Xin Wei's Act it Out into aio

Act it Out is Xin Wei's (github: xweidp) reading pilot: a plain HTML, CSS and
JavaScript app with two versions, each in its own folder. aio runs both versions
as pages of its own (`/act_it_out/a`, `/act_it_out/b`). This script reads her
code and writes **suggestions** for bringing it across: which pieces go into
which of aio's files, and how.

It changes nothing. It writes a directory of Markdown files; you read them and
copy what you want into aio. The app never reads that directory.

## Running it

You need Node 18 or later, or Bun, and a checkout of her repository.

```bash
cd script/act_it_out
npm install
cd ../..
node script/act_it_out/suggest.js ~/github/act_it_out
```

That writes `act_it_out_suggestions/` in the directory you run it from (git
ignores it in aio's). Choose another with `--out path`. Running it again
replaces the directory it made, and refuses to write over one it didn't.

Start with `act_it_out_suggestions/README.md`.

## What it suggests

| Her file | Into aio |
| --- | --- |
| `index.html`'s `<body>` | `app/views/act_it_out/version_<v>.html.erb` |
| `styles.css` | `app/assets/stylesheets/act_it_out.css`: the rules both versions have in `.act-it-out { }`, a version's own in `.act-it-out:where(.act-it-out-<v>) { }` |
| `app.js`: text and data | `app/javascript/act_it_out/constants.js` (both versions), `version_<v>.js` (one version's) |
| `app.js`: functions | `app/javascript/act_it_out/app.js` (both), `version_<v>.js` (one version's) |
| `app.js`: variables, code run on load | declared in `app.js`, run inside its `start()` |
| `audio/` | `public/act_it_out/<v>/audio/` |

A piece is shared when both versions have it the same, ignoring comments.

Every piece is compared with what aio has now and marked **new**, **changed**
(both copies shown) or **unchanged**. So after her code moves on, a new run
points at what's different. What aio has that hers doesn't is listed as well.

## What it doesn't do

It doesn't decide anything. ugain's import script, which this comes from, also
cut what ugain didn't use, rewrote parts, and wrote its output straight into the
app. Here those choices are yours: where her code does something aio does
differently, the suggestion is still her code, and you choose.
