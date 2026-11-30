# Mock Autopilot Validation

Mock Autopilot is the zero-cost validation path for proving the episode production workflow before enabling paid AI APIs.

## Environment

Set these variables for offline validation:

```bash
AICOMIC_MOCK_MODE=1
AICOMIC_ENFORCE_VIDEO_QA=0
```

Optional:

```bash
UPLOAD_DIR=./uploads
DATABASE_URL=file:./data/aicomic.db
FFMPEG_PATH=/path/to/ffmpeg
```

When `FFMPEG_PATH` is unavailable, mock video, mock audio, and mock final assembly write placeholder files so the business workflow can still be tested without external services.

## API

Status for UI or demos:

```http
GET /api/projects/:projectId/episodes/:episodeId/autopilot
```

Response includes:

```json
{
  "workflowState": {},
  "plan": {},
  "summary": {
    "deliveryStatus": "READY_TO_START",
    "progressPercent": 0,
    "currentStep": "SCRIPT",
    "nextAction": "No characters found for this episode."
  }
}
```

Dry run only:

```http
POST /api/projects/:projectId/episodes/:episodeId/autopilot
Content-Type: application/json

{
  "dryRun": true
}
```

Enqueue and continue until blocked:

```http
POST /api/projects/:projectId/episodes/:episodeId/autopilot
Content-Type: application/json

{
  "dryRun": false,
  "continueUntilBlocked": true
}
```

Project workbench summary:

```http
GET /api/projects/:projectId/workbench
```

Project workbench batch enqueue:

```http
POST /api/projects/:projectId/workbench
Content-Type: application/json

{
  "episodeIds": ["optional-episode-id"],
  "continueUntilBlocked": true
}
```

When `episodeIds` is omitted, the workbench enqueues the next zero-cost task batch for every episode in the project.

## Workflow

Autopilot advances one commercial production stage at a time:

```text
SCRIPT -> SCRIPT_QA -> ASSETS -> ASSET_QA -> STORYBOARD -> STORYBOARD_QA
-> FRAME -> FRAME_QA -> VIDEO -> VIDEO_QA -> VOICE -> AUDIO_QA
-> ASSEMBLE -> FINAL_QA -> DONE
```

The worker updates `episodes.workflow_state` when episode tasks start, pass, fail, retry, or need review.

The storyboard page includes an Episode Autopilot panel for manual status checks and starting the zero-cost mock run.

The project top bar includes a Production Workbench entry at `/:locale/project/:projectId/workbench`. It shows total progress, deliverable episodes, blocked or review-needed episodes, `$0` mock validation spend, and per-episode production gate status.

## Tests

Run:

```bash
pnpm test
pnpm typecheck
```

The full database E2E test runs automatically when the `better-sqlite3` native binding is available. If dependency build scripts were not approved during install, that E2E test is skipped while the rest of the suite still validates the planner, QA fail-closed behavior, mock providers, and task mapping.
