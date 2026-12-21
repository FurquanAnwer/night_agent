# Morning After CI

A Next.js dashboard and an Omega worker for overnight GitHub Actions failure triage. It identifies one high-confidence failure class, npm lockfile drift, and leaves a timestamped morning handover. Unknown failures are reported for human investigation. The optional Tirion step prepares a local patch; nothing is pushed or merged automatically.

## Requirements

Node.js 22.18+, npm, and (for real monitoring) a GitHub token with Actions read access to the repository. An isolated checkout and Tirion CLI are needed only for the optional fix step.

```sh
npm ci
npm run worker -- --demo
npm run dev
```

Open http://localhost:3000 to see the investigation, evidence, agent events and checkpoint trail. The demo uses a clearly labeled synthetic `npm ci` failure and does not change files. To replay, remove generated files from `runs/`.

## Real overnight run

Export `GITHUB_TOKEN` and `GITHUB_REPO=owner/repo` in your shell (or load `.env` yourself), then run `npm run worker`. It polls failed workflows every five minutes for six hours by default. Set `POLL_SECONDS` and `RUN_HOURS` to change the schedule. `npm run worker -- --once` polls once. Copy an actual six-hour run log into your submission; a demo invocation is not evidence of six hours.

Each GitHub Actions run has a stable checkpoint file. Omega's workflow investigates, prepares an optional patch, and verifies in separate steps. Its `workflow.checkpointed` event is saved atomically before the next step. A restart resumes saved progress. `context-<id>.json` stores tool outputs for the report. Completed reports are skipped. Inspect `runs/events.jsonl` for the timestamped history.

## Optional Tirion fix

Set `TARGET_DIR` to a separate local checkout of the failing commit and `ENABLE_TIRION=1`. Check that the checkout points to the relevant repository and commit before starting. The worker calls `tirion --prompt` to request a lockfile-only change, then runs `npm ci --ignore-scripts` and `npm test`. Review the diff manually. The dashboard shows when verification has not run. This project does not create fix PRs for monitored repositories automatically.

The hackathon also requires a genuine Tirion coding session, a six-hour unattended run, a passing SonarQube Cloud quality gate, and a short video of a restart. This PR does not itself prove those requirements.

## Pull-the-plug demo

Create a failing workflow in a separate sample repo, start the worker with credentials, then terminate it after an `omega/checkpoint` event with `kill -9 <pid>`. Restart it with the same environment and show the `resumed` event followed by the report. Finished steps do not run again; a step interrupted in flight can run again.

## Scope and trust

Only GitHub Actions and npm lockfile drift are supported. Logs can contain secrets: inspect local `runs/` before sharing them. The dashboard reads local files server-side; do not expose it publicly without authentication. No token is displayed or written into reports.
