# aio

A small Rails 8 application: accounts, sign-in, and one account page.

## Running it

```
bin/setup
bin/rails server
```

You need [bun](https://bun.sh) as well as Ruby: `bin/setup` runs `bun install`
for the JavaScript packages in `package.json`, which Vite builds Act it Out's
code with (below). Ruby is pinned in `.ruby-version`, which is the authority; the Dockerfile's
`ARG RUBY_VERSION` matches it and both must move together.

## What a fresh clone has to create for itself

Two things are deliberately **not** in this repository, because they belong to
one deployment rather than to the code. A clone is expected to make its own.

### Credentials

`config/credentials.yml.enc` and `config/master.key` are both absent and both
ignored. Create them once:

```
bin/rails credentials:edit
```

That writes the encrypted file and the key together. Keep the key out of git —
`.gitignore` already refuses it.

The encrypted file is not tracked either, and that is the less obvious half.
It holds `secret_key_base`, which signs session cookies: a cookie signed with
one instance's key is accepted by **any** instance that shares it. Shipping one
in a public repository would hand every clone the same signing key.

So the file never reaches a deployment. Kamal builds the image from a clean
git checkout, which doesn't have it, and production would fail at boot with
"Missing `secret_key_base`". Instead `.kamal/secrets` reads the key from your
credentials at deploy time (`bin/rails credentials:fetch secret_key_base`) and
`config/deploy.yml` passes it to the container as `SECRET_KEY_BASE`, which
Rails reads before credentials. Keep that `env.secret` entry when you copy the
example.

### Deployment configuration

`config/deploy.yml` is ignored; `config/deploy.yml.example` is the template.

```
cp config/deploy.yml.example config/deploy.yml
```

Then fill in your own servers, registry and image name. Your copy stays out of
the repository, so a public clone carries nobody's hosts.

## Accounts without email

The app is built to run with no outbound email, and that is the default:
`MAIL_ENABLED` is off unless set to `true` in the environment. Nothing needs
mail to work.

- **Invitations, the only way in.** There is no sign-up. An admin invites
  people from **Invitations**. Each pending invitation's link is on that page,
  to copy and pass on. It lasts a week, and it can be sent again or withdrawn.
  The person follows it, chooses a password, and is signed in, already in any
  groups the admin ticked.
- **Changing a password.** A signed-in user does this from their account page,
  with their current password. Their other sessions are signed out.
- **A forgotten password.** An admin makes a reset link from **Users** and
  passes it on. It lasts a day and works once.

Links are of the form `/invites/accept#<token>` and `/recover#<token>`. A
browser never sends the part after `#`, so tokens stay out of the server's
logs. The page posts it once it has loaded.

If you do set `MAIL_ENABLED`, invitations are also emailed. There is no
emailed password reset either way.

### The first admin

With no sign-up, a new instance's first admin is made from the console, on the
server (`bin/kamal console` for a Kamal deploy, or `bin/rails console`
locally). `getpass` asks for the password without showing it:

```ruby
User.create!(email_address: "you@example.com", password: IO.console.getpass("Password: "), admin: true).activate
```

Everyone after that is invited.

## Roles

There is one role, admin, plus groups: named sets of users that admins create
and fill from **Groups**. Anyone who is not an admin and in no group is a basic
user.

Two groups mean something to the app, found by name, and `bin/rails db:seed`
makes both:

- **Act It Out Test**: its members, and admins, may use Act it Out.
- **Reading Passage Admins**: its members, and admins, may use Act it Out's
  further features, such as downloading the recordings. Being an admin doesn't
  make you a member.

## Act it Out

The Act it Out pages (`/act_it_out`, for admins and the Act It Out Test group)
run Xin Wei's reading pilot, The Three Little Pigs, in two versions. Her code
was brought in from her own repository, with the parts aio handles itself
(recording, the event log, saving, downloads) left out, and is kept here now:
for each version, `app/views/act_it_out/_version_<v>_body.html.erb`,
`vendor/act_it_out/version_<v>/` (`styles.css`, `app.js`) and
`public/act_it_out/<v>/audio/`. `app/views/act_it_out/version_<v>.html.erb` says
how aio runs it.

What a run records is kept in four tables. There's no child's name anywhere,
for the IRB:

- `reading_sessions`: one child's run through one version, from the start
  screen to Next Child. It has her session code (`PIGS-<time>-<4 characters>`)
  and the reader ID made from its last four characters, the version, the account
  that ran it, and when it finished.
- `takes`: each recording, by page and trial, with her file name and length.
- `answers`: each answer given. A changed answer is a new row, and the latest
  is the one that stands.
- `reading_session_events`: her event log.

### Recording

Recording is ugain's, ported in `app/javascript/act_it_out/` with the parts of
ugain's `ldcjs` library it uses in `app/javascript/lib/`. Her `app.js` is an ES
module: it imports what aio provides (recording, the event log, answers, the
review list) and exports what those use of hers.

Act it Out's JavaScript is built by Vite, as ugain's is (`vite_rails`,
`config/vite.json`, `vite.config.ts`), with the packages `bun install` puts in
`node_modules`. Each version has an entry point,
`app/javascript/entrypoints/act_it_out_<v>.js`, and in each, `act_it_out/app` is
that version's copy of her code (`vite.config.ts` says how). In development
and tests Vite builds on demand; `bin/vite dev` rebuilds faster as you edit.
The rest of the app stays on importmap. The Docker build installs Node and bun
to build, and leaves both out of the final image.

A take is recorded in the browser as a WAV. It's kept on the device, in
IndexedDB, until the server has it, then forgotten; one left there by a reload
is sent again. As in ugain, a page won't start recording while more than three
takes are waiting, or while the device has under 100 MB free.

What the server keeps of a take depends on `AUDIO_STORAGE`:

| `AUDIO_STORAGE` | kept |
| --- | --- |
| unset, or `none` (**the default**) | the take's record only. Its audio is temporary: in the tab's memory, and on the device only until the record is saved. |
| `local` | the record and the audio, through Active Storage, on the server's disk under `storage/` (in a Kamal deploy, the same volume as the databases, so back it up) |
| `s3` | the record, and the audio in S3, uploaded from the browser as ugain does, through Cognito |

For `s3`, set `AUDIO_S3_BUCKET` (and optionally `AUDIO_S3_PREFIX`, by default
`act_it_out/`), `COGNITO_POOL_ID`, `COGNITO_PROVIDER_NAME` and `AWS_REGION`, and
give the server AWS credentials that may issue Cognito tokens. Without them,
`POST /token` answers that S3 isn't configured. The browser loads the AWS SDK
only when `AUDIO_STORAGE` is `s3`.

## Tests

```
bin/rails test
```
