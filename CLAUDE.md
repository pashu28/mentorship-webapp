# Project rules

## Branches

- Work on and push to `develop`. Changes reach `main` (the live website) only by merging `develop` into it.

## App version

The version shows at the bottom left of every page except the session summary. Raise it with every UI change, once per finished change, in the same commit:

- Change to something that already exists (v1.0 -> v1.1): `npm run version:small -- "What changed"`
- New feature or functionality (v1.1 -> v2.0): `npm run version:feature -- "What was added"`

After v1.9 comes v1.10. Only a new feature raises the first number. If it isn't clear which one applies, ask.
Don't edit the version by hand: the commands update `package.json`, `package-lock.json` and `CHANGELOG.md` together.
Changes users can't see (docs, config, refactoring) don't raise the version.

New pages without the sidebar go inside the `FloatingVersionLayout` route in `src/router/config.tsx`. Pages that use `AppLayout` already show the version.
