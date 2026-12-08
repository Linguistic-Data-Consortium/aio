# aio

A small Rails 8 application: accounts, sign-in, and one account page. It has no
annotation dashboard and none of the project/task tables that go with one.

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
`.gitignore` already refuses it — and pass it to a deploy as
`RAILS_MASTER_KEY`, which `.kamal/secrets` reads from `config/master.key`.

The encrypted file is not tracked either, and that is the less obvious half.
It holds `secret_key_base`, which signs session cookies: a cookie signed with
one instance's key is accepted by **any** instance that shares it. Shipping one
in a public repository would hand every clone the same signing key. The file
still reaches the Docker image, because the image is built from the working
tree rather than from git, so a deployment is unaffected by its absence here.

### Deployment configuration

`config/deploy.yml` is ignored; `config/deploy.yml.example` is the template.

```
cp config/deploy.yml.example config/deploy.yml
```

Then fill in your own servers, registry and image name. Your copy stays out of
the repository, so a public clone carries nobody's hosts.

## Email

Outbound email is **off** unless `MAIL_ENABLED` is `true` in the environment.
With it off, signing up lands on a page saying an administrator has to activate
the account, and a password-reset request refuses rather than pretending.

If you configure SMTP, set `MAIL_ENABLED` **in the same change**. An instance
with working SMTP and the flag unset will tell people it sends no email while
sending activation mail, because only the password reset consults the flag.

## Tests

```
bin/rails test
```
