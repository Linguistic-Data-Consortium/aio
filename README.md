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

## Accounts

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

### Recording

Recording is in `app/javascript/act_it_out/`, with the audio library it uses
in `app/javascript/lib/`. The pilot's `app.js` is an ES module: it imports what aio
provides (recording, the event log, answers, the review list) and exports what
those use of it.

Act it Out's JavaScript is built by Vite (`vite_rails`, `config/vite.json`,
`vite.config.ts`), with the packages `bun install` puts in
`node_modules`. Each version has an entry point,
`app/javascript/entrypoints/act_it_out_<v>.js`, and in each, `act_it_out/app` is
that version's copy of the pilot's code (`vite.config.ts` says how). In development
and tests Vite builds on demand; `bin/vite dev` rebuilds faster as you edit.
The rest of the app stays on importmap. The Docker build installs Node and bun
to build, and leaves both out of the final image.

A take is recorded in the browser as a WAV. It's kept on the device, in
IndexedDB, until the server has it, then forgotten; one left there by a reload
is sent again. A page won't start recording while more than three
takes are waiting, or while the device has under 100 MB free.

What the server keeps of a take depends on `AUDIO_STORAGE`:

| `AUDIO_STORAGE` | kept |
| --- | --- |
| unset, or `none` (**the default**) | the take's record only. Its audio is temporary: in the tab's memory, and on the device only until the record is saved. |
| `local` | the record and the audio, through Active Storage, on the server's disk under `storage/` (in a Kamal deploy, the same volume as the databases, so back it up) |
| `s3` | the record, and the audio in S3, uploaded from the browser with short-lived Cognito credentials |

For `s3`, set `AUDIO_S3_BUCKET` (and optionally `AUDIO_S3_PREFIX`, by default
`act_it_out/`), `COGNITO_POOL_ID`, `COGNITO_PROVIDER_NAME` and `AWS_REGION`, and
give the server AWS credentials that may issue Cognito tokens. Without them,
`POST /token` answers that S3 isn't configured. The browser loads the AWS SDK
only when `AUDIO_STORAGE` is `s3`.

## Tests

```
bin/rails test
```

## Copyright and license

Copyright © 2026 The Trustees of the University of Pennsylvania and Digital Promise.

Licensed under the GNU Affero General Public License, version 3: see
[LICENSE](LICENSE).
