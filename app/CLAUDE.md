# AimStrat web app: notes for Claude

Read `README.md` and `docs/DECISIONS.md` first, and `docs/WHERE_WE_ARE.md` for the latest state and
what's next. `AGENTS.md` (written by Next.js) says to read the
Next.js docs in `node_modules/next/dist/docs/` before writing Next.js code: this is Next 16.

## Rules that are not optional

- **Product wording (the owner's rules):** no sensitivity advice, ever; shots are not part of the
  diagnosis; "Moving" is never judged; no generic tips, only what the clip shows. Applies to UI,
  emails and marketing. Player-facing wording of engine readings lives in `src/lib/engine/words.ts`.
- **Don't overclaim:** the engine is in beta. Stub results must always be labelled as such.
- **Licences:** permissive only (Apache-2.0, MIT, BSD, ISC…). Nothing AGPL. Run `npm run licences`
  after adding a dependency.
- **The engine stays private and separate** (`yash64ag/aimerai`). Nothing from its code goes here;
  only its output format (`fixtures/sample_fight.json`) and the worker contract
  (`docs/WORKER_CONTRACT.md`).
- **Engine output is read in one place:** `src/lib/engine/raw.ts` (shape) and `parse.ts` (into the
  app's model, `model.ts`). Components never read raw engine JSON.
- **Closed access:** `ACCESS_MODE=closed` until the owner decides to release. Sign-up exists
  (`/sign-up`) but, while closed, only invited addresses can make an account: every new way in must
  go through the same rule (`newAccountProblem` in `src/lib/access.ts`). No waitlists or public upload
  around it. The road to release is `docs/LAUNCH_CHECKLIST.md`.
- **Clips are personal data:** private storage, signed links only, deletion must remove the video
  from storage, training use only with the opt-in.

## Working here

- `npm run dev` runs everything locally (embedded Postgres, files on disk, emails at `/dev/outbox`).
  `python worker/stub_worker.py` processes queued clips.
- `npm run check` = typecheck, lint, tests, licences. Run it before committing.
- Schema change: edit `src/lib/db/schema.ts`, then `npm run db:generate -- --name <what>`; commit
  the new file in `drizzle/`.
- The owner is building solo and wants Claude to take initiative on technical choices, explain
  them plainly, and flag anything involving cost, licences or their time before doing it.
