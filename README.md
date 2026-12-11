# aio

A small Rails 8 application: accounts, sign-in, and one account page.

## Running it

```
bin/setup
bin/rails server
```

Ruby is pinned in `.ruby-version`, which is the authority; the Dockerfile's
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

The audio of the recordings is **not stored by default**: a take is recorded,
but its audio isn't kept anywhere. Set `STORE_AUDIO=true` to keep it, through
Active Storage, on the server's disk under `storage/` (in a Kamal deploy, the
same volume as the databases, so back it up), or wherever `config/storage.yml`
and `active_storage.service` point instead.

## Tests

```
bin/rails test
```
