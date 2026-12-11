# Second copy of the translation bundles

These files are **not** what the app renders. The app reads `src/messages/*.json`
(see `src/i18n/request.ts`). This copy is read by the i18n completeness test in
`src/lib/__tests__/i18n-keys.test.ts`.

If you change a label, change it in **both** `messages/` and `src/messages/`,
then run `npm test`. Editing one copy only means the app keeps showing the old
text, or the test passes while the screen is wrong.

Product names do not live here: they come from `src/branding/brand.config.ts` at
request time. See `docs/WHITE-LABEL.md`.

Both pairs must stay identical. After any merge or rebase:

```bash
diff messages/ar.json src/messages/ar.json && diff messages/en.json src/messages/en.json
```

Both diffs must be empty. Resolve merges in these four files by key path, taking
the union of keys, never one side whole.
