# Rescue Sprints and named checkpoints

The user selected Rescue Sprints with named checkpoints and authorized implementation, GitHub push and publication. New features must use no AI, paid API, account, or additional infrastructure. Keep the existing public Site and sole Git author identity.

## Chosen approach

The preceding brainstorm compared focused sessions, a project map and offline app caching. The user chose focused sessions with checkpoints. Build on current browser IndexedDB, missions and source comparisons. A cloud timer/history service adds cost and is unnecessary; full Git versioning adds complexity. This increment uses bounded source snapshots and timestamp-based sessions. Offline app installation and code execution remain outside scope.

## User flow

Add Rescue sprints navigation. With a project selected, start a 15- or 30-minute sprint with one required goal (up to 200 characters), an optional mission link, and a checkpoint name (up to 80). Starting atomically captures current source before starting the timer. Default checkpoint names are unique. One active sprint per project. A full checkpoint shelf prevents starting until the person explicitly removes an unused checkpoint; never silently evict named checkpoints.

The active card displays goal, linked mission, countdown, and pause/resume, open editor, and finish actions. Derive elapsed time from persisted timestamps rather than persisting every tick. Running time continues while the tab is closed; pausing freezes elapsed time. Expiry displays a wrap-up prompt but never auto-finishes or changes source. A compact editor banner provides focus and a route back to the sprint. Remember the most recently selected file in the active sprint.

Finish asks what changed (required, 2000 characters maximum), what's next (optional, 2000), and whether the goal was reached or needs more work. Store the latest 20 completed sessions. Mission completion remains a separate explicit action. Overview resumes an active session or shows the latest next-step note and a start-next-sprint action. Changing projects must never mix sessions or snapshots.

## Checkpoints and recovery

Keep up to five named checkpoints per project, plus one separate recovery snapshot. Each captures source files only (not missions, notes, sprint timers or the imported original baseline); the UI explains this before restoring. Support create, rename and confirmed removal. Names must be nonblank, at most 80 characters, and unique ignoring case. A checkpoint used by an active sprint cannot be removed until the sprint ends.

Restore shows affected modified/added/removed file counts and requires confirmation. It captures current source into the recovery slot before replacing files. Recovery persists across reloads and can itself be restored, swapping in a copy of the source being left. Every restore preserves baseline, missions/notes and sprint state. If a restore removes the sprint's remembered file, select the first restored file instead. No automatic rescans that could discard notes. Restored snapshots must contain all imported baseline paths; added files absent from the snapshot are removed.

Each snapshot independently respects 120 files, 128 KiB per file and 3 MiB total, with existing path, secret-file and private-key rules. Five named snapshots plus one recovery bound history storage; show limits and allow users to free slots. Browser storage errors continue surfacing with backup guidance.

## Data and compatibility

Optional new project fields: `checkpoints: []`, `recovery: null`, `sprints: {active: null, history: []}`. Old version-1 workspaces migrate to these defaults. Validate all nested contents, counts, unique IDs/names, dates, timer fields, mission/file links and source bounds before load or restore. Active checkpoint references must resolve; completed history retains checkpoint names even after deletion. Validate elapsed milliseconds as finite, nonnegative safe integers. Timer arithmetic handles backward clocks without negative time; the timer is advisory.

Move shared source-file rules into `shared/files.js`, re-exporting the current `project.js` API to avoid cycles and preserve callers. `shared/sprints.js` owns pure session/checkpoint transitions; `shared/sprintValidation.js` owns backup normalization. Keep UI components focused. Workspace JSON backup must round-trip full checkpoint/recovery file contents, active timer and all session history. Markdown reports include session outcomes, next-step notes and checkpoint metadata only. Source ZIP continues containing only source. Retain a linked mission's title/ID snapshot if rescanning removes that mission; do not invalidate an otherwise valid saved sprint.

## Quality and release

Preserve the warm orange/charcoal design, responsive layouts and accessible native dialogs. Disable mutations in read-only tabs while allowing inspection/export. Test timestamp reload/pause/resume/expiry, duplicate starts, all checkpoint limits, independent snapshots, restoration/recovery, preservation of unrelated state, corrupt backup rejection and old backup migration. Browser-test start/edit/pause/reload/finish/resume, snapshots and restore confirmation/recovery, narrow viewport and read-only behavior. Run full tests/lint/build, independent review, merge/push main and deploy exact source to the existing public URL. No co-author trailer.
