# Image Generation Workflow

## Overview

This document describes how Illusongs ingests song drafts, generates versioned verse-level illustration sets, and surfaces operational controls for editors. Runs are intentionally sequential per song so later verses can use the established visual state.

## Draft Intake

1. **Admin UI** (`/admin/songs`)
   - Editors paste a title and multi-verse text in the “Create song draft” panel.
   - Editors choose `legacy` (the default) or `story_anchored` and may give the latter a short story seed.
   - The server splits verses on blank lines, normalizes tags, and stores an unpublished song (`createSongDraft`).
2. **Job Enqueue**
   - A new `song_generation_runs` row owns the method, status, optional seed, plan, anchor, and style version.
   - Each verse produces one run-scoped pending row in `song_generation_jobs`.

## Dispatcher & Generation Methods

1. **Claiming Jobs**
   - `/api/song-generation/dispatch` calls `processNextSongGenerationJob`, which:
     - Grabs the oldest `pending` verse job ordered by `created_at`, `sequence_number` (ties broken by the sequence).
     - Loads song + verse data for prompts.
2. **Legacy method**
   - Preserves the existing direct OpenAI Images verse-by-verse prompt behavior.
   - When run-scoped, its output is staged like every other new run.
3. **Story-anchored method**
   - `planSong` expands the optional editor seed and full lyrics into a strict structured plan: continuity mode, premise, emotional arc, recurring characters, world rules, and one beat per verse.
   - The first job generates one canonical anchor image for the cast, palette, setting, and visual language.
   - Each verse is generated with the anchor as image reference. From verse two onward, the immediately previous image is also supplied to preserve story state.
   - The shared style explicitly asks for warm, symbolic, child-safe treatment and rejects gruesome, morbid, body-horror, and graphic imagery.
4. **Supabase Storage & Records**
   - Generated images and thumbnails are stored below a run-specific path so a redo cannot overwrite the active set.
   - `recordSongGenerationVerseArtifact` stores prompt, provider, model, main image path, thumbnail path, and the model’s textual summary for audit and future prompts.
5. **Job Completion**
   - On success: job → `completed`; once every artifact exists, run → `ready`.
   - On failure: job and run record `last_error`; editors can requeue without clearing the active verse image.
6. **Activation**
   - A ready run can be previewed in the protected admin UI.
   - Explicit activation atomically copies the complete run’s URLs to `song_verses.illustration_url` and records it as the song’s active generation run.
   - The public song UX continues to read the same active verse URLs and is unchanged.

## Admin Controls

### Songs Page (`/admin/songs`)
- Shows drafts + published songs with verse counts and queued jobs.
- Shows the active generation method and the latest staged redo status.
- Supports staged redo for one song (with an optional story seed) or selected songs in bulk.
- Ready runs can be previewed and activated without disturbing the published set during generation.
- “Publish/Unpublish” toggles call `updateSongPublishStatus`.
- “Create song draft” creates a run and enqueues its jobs immediately.

### Jobs Page (`/admin/jobs`)
- Renders the verse-level queue ordered by status and verse sequence.
- “Process next job” triggers the dispatcher and refreshes the list after every run.
- Each row includes a “Requeue” action to retry failed jobs (status resets to `pending`, original ordering preserved).

## Key Tables

```text
song_generation_jobs
  id, song_id, verse_id, run_id, status, attempts, started_at, completed_at, last_error

song_generation_runs
  id, song_id, method, status, story_seed, plan, style_version,
  anchor image metadata, activation/error/timestamps

song_generation_verse_artifacts
  job_id, verse_id, run_id, prompt, provider, model, image_url, image_path,
  thumbnail_path, image_summary, timestamps
```

## Configuration

- `OPENAI_API_KEY` is required.
- Optional overrides: `OPENAI_IMAGE_MODEL`, `OPENAI_IMAGE_SIZE`, `OPENAI_IMAGE_QUALITY`, and `OPENAI_STORY_PLANNING_MODEL`.
- Supabase storage bucket name via `SUPABASE_VERSE_ILLUSTRATIONS_BUCKET`.

## Cron / Automation

- Schedule a GET to `/api/song-generation/dispatch` (e.g. Vercel Cron) to process the queue continuously.
- Editors can also run jobs manually from `/admin/jobs` during reviews.

---

Phase 3 and 4 ideas remain deferred: automated visual-consistency evaluation, richer editor comparison tools, and more advanced retry/repair policies.
