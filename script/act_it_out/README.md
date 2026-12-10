# Bringing Xin Wei's Act it Out into aio

Act it Out is Xin Wei's (github: xweidp) reading pilot: a plain HTML, CSS and
JavaScript app with two versions, each in its own folder of her repository
(`version_a_control_solo_reading/`, `version_b_treatment_turn_taking/`). aio
runs both versions as pages of its own, `/act_it_out/a` and `/act_it_out/b`.

Her code comes into aio as copies of hers, every line exactly as she wrote it,
so that each copy can be diffed with her original. What aio needs around them
is in aio's own files. For each version there are four things to copy:

| Hers | Into aio | How |
| --- | --- | --- |
| `index.html`'s `<body>` | `app/views/act_it_out/_version_<v>_body.html.erb` | `html.js` |
| `styles.css` | `vendor/act_it_out/version_<v>/styles.css` | copy the file |
| `audio/` | `public/act_it_out/<v>/audio/` | copy the folder |
| `app.js` | `vendor/act_it_out/version_<v>/app.js` | `js.js` |

The two scripts leave out only whole lines, the parts the host app handles
itself (see the end), so a diff with hers is nothing but deletions. They write
nothing into aio: each prints its copy, for you to look over and put in place.

**The copies are never committed to aio's repository.** Whoever clones it runs
the import, and then decides whether to commit the copies in their own clone.
Committing them is how a deploy gets them: Kamal builds the image from a clean
git checkout, so a deployed site has the copies only if they're committed.
Without them, a version's page says it isn't set up yet and how to fix that.

You need Node 18 or later, or Bun, and a checkout of her repository.

## All at once: `import.sh`

From aio's top directory:

1. Run `bin/setup`, if you haven't. As well as the gems, it installs aio's
   JavaScript packages (`package.json`, at the top), which include `acorn`:
   `js.js` uses it to parse her code.

2. Set the two paths at the top of each half of `import.sh`, `A=` and `B=`, to
   her version folders.

3. Run it:

   ```bash
   sh script/act_it_out/import.sh
   ```

It runs the steps below for both versions, writing the copies over what's
there, and creates the folders they go in. It carries on past a step that
fails, so read what it prints.

The sections below are the same steps one at a time, for Version A. For
Version B, `version_b_treatment_turn_taking` and `b`.

## One version's markup, exactly: `html.js`

Point it at one version's folder and it prints her `index.html`'s `<body>`, the lines between `<body>` and
`</body>`, **exactly as she has them**: every line printed is one of hers,
byte for byte, in her order. It needs no packages.

```bash
node script/act_it_out/html.js ~/github/act_it_out/version_a_control_solo_reading > /tmp/version_a_body.html.erb
```

It goes in `app/views/act_it_out/_version_a_body.html.erb`, and nothing else
does: aio's own parts of the page (the title, and the `act-it-out` `<div>` that
starts the code) are in `version_a.html.erb`, which renders it.

It writes nothing into aio: look it over, then copy it in.

Only whole lines are left out, so a diff with hers shows nothing but
deletions:

- her `<script>` line, since aio loads the code itself;
- the lines of what the host handles: the review page's download panel (its
  Exit & Start Next Child button stays) and the teacher's reset button
  (`CUTS` in `selection.js`).

On standard error it says which of her lines it left out and why. If something
in `CUTS` can't be found, or can't be left out without changing a line, it
keeps her lines as they are and says so. To see the difference yourself:

```bash
diff <(sed -n '/<body>/,/<\/body>/p' ~/github/act_it_out/version_a_control_solo_reading/index.html | sed '1d;$d') \
     app/views/act_it_out/_version_a_body.html.erb
```

## One version's styles: copy the file

Her stylesheet comes across whole, as it is, so there's no script for it. Copy
it:

```bash
cp ~/github/act_it_out/version_a_control_solo_reading/styles.css vendor/act_it_out/version_a/styles.css
```

For Version B, `version_b_treatment_turn_taking` into `version_b`. `cmp` or
`diff` with hers then shows nothing.

Nothing is left out: her rules for markup aio leaves out match nothing there
and do no harm. It can stay unchanged because aio fits around it. A version's
page loads only that version's copy and aio's own
`app/assets/stylesheets/act_it_out.css` (`ActItOutController#show`), not the
rest of aio's styles, so her `:root`, `html` and `body` rules style that page
and no other. The copies live in `vendor/act_it_out/`, outside `app/assets`, so
the other pages, which load everything in `app/assets`, never get them. Moving
between a version's page and any other reloads the page fully, so neither's
styles linger on the other.

If her stylesheet ever names a file of its own, with a `url()` or `@import` (a
font, an image), copy that file into the same folder too. Hers names none: its
images are `data:` URLs.

After the first copy into `vendor/act_it_out/`, restart the Rails server: it
reads asset paths when it starts.

## One version's audio: copy the folder

Her recorded clips (`<key>.mp3`) and their word timings (`<key>.json`) come
across whole too. Copy the version's `audio/` folder into `public/`:

```bash
mkdir -p public/act_it_out/a
cp -R ~/github/act_it_out/version_a_control_solo_reading/audio public/act_it_out/a/
```

For Version B, `version_b_treatment_turn_taking` into `public/act_it_out/b`.
To bring a later version of hers up to date, replace the folder rather than
copying over it, so that clips she has removed go too:

```bash
rm -r public/act_it_out/a/audio
cp -R ~/github/act_it_out/version_a_control_solo_reading/audio public/act_it_out/a/
```

Then `diff -r` with hers shows nothing.

Her code asks for a clip as `audio/<key>.mp3`, next to its page. A version's
page in aio sets `<base href="/act_it_out/a/">`, so that's
`/act_it_out/a/audio/<key>.mp3`, which Rails serves from
`public/act_it_out/a/audio/`. Each version has its own folder: the two use some
of the same names for different recordings. Where a clip is missing, her code
falls back to the browser's voice.

One thing to know about replacing a clip with a new recording under the same
name: in production, files in `public/` are served with a year-long cache
(`config/environments/production.rb`), so a browser that has the old one may
keep playing it. A new name avoids that.

## One version's code, exactly: `js.js`

The same for her `app.js`. Every line it prints is one of hers, byte for byte,
in her order; it leaves out only whole lines, so a diff with hers is nothing
but deletions. Unlike `html.js` it parses her code, with `acorn`, which
`bin/setup` installs.

```bash
node script/act_it_out/js.js ~/github/act_it_out/version_a_control_solo_reading > /tmp/version_a_app.js
```

It goes in `vendor/act_it_out/version_a/app.js`.

What it leaves out is the host's share, from `selection.js`:

- the top-level functions, variables and statements for what the host handles
  itself (`NOT_PORTED`: recording, the mic check, the event log, autosave,
  downloads, the review list, the start screen) and stale constants (`STALE`);
- her versions of the functions the host provides instead (`PROVIDED`:
  `logEvent`, `stopRecording`, …) or can leave empty (`STUB`);
- inside the functions it keeps, the click branches for buttons no page has
  (`DEAD_TARGETS`) and the lines in `CUTS`.

Anything that can't go by whole lines stays, and is reported. Everything else of
hers stays, including anything the lists don't mention. On standard error it
lists every line it left out and why. Then it checks what's left: that it still
parses, and that every name it uses is declared by her kept code, by aio's
`app/javascript/act_it_out/host.js`, or by the browser. Anything else it names,
for `host.js` to provide.

aio runs it as her page did. A version's page (`version_a.html.erb`) loads
`host.js` and then her copy as plain scripts, not modules, after her markup.
Every visit to the page is a full page load, and so is leaving it. Her code runs
once, top to bottom, and its listeners and timers end with the page. `host.js`
is aio's side: the functions her kept code calls for the parts aio handles. For
now they do nothing.

To see the difference yourself:

```bash
diff ~/github/act_it_out/version_a_control_solo_reading/app.js vendor/act_it_out/version_a/app.js
```

## What's left to the host: `selection.js`

What the scripts leave out, and why, is in `selection.js`, taken from ugain's
import script, which left out the same parts:

- `NOT_PORTED`: the parts of her `app.js` the host handles itself (recording,
  the mic check, the event log, autosave, downloads, the review list, the start
  screen), each with its reason.
- `PROVIDED`: functions her kept code calls that the host provides instead:
  aio's versions are in `app/javascript/act_it_out/host.js`.
- `STUB`: functions her kept code calls that belong to parts left out, which
  `host.js` has empty.
- `STALE`: constants left over from her earlier designs.
- `DEAD_TARGETS`: click branches for buttons no page has.
- `CUTS`: pieces of the host's parts inside parts kept, in her markup and her
  functions.

Anything in her code the lists don't mention is kept. When she adds something
the host should handle, add it to `NOT_PORTED` and copy again. When `js.js`
reports a name her kept code uses that nothing declares, give it to `host.js`.

ugain's script also rewrote some of her text for ugain's own setup (kits, S3,
WAV file names). These don't: apart from the lines left out, the copies are her
code as she wrote it.
