Illusongs is a generative illustrated songbook for Danish children’s and folk songs.

Built with Next.js, Supabase, and OpenAI’s API, it combines nostalgic design with modern AI tooling to automate the creation of illustrated verses.  
The project aims to bring song culture back into everyday family life through artful, quiet, and connective experiences.

## Local database

- `podman compose up` to start Postgres and pgAdmin.
- Visit <http://localhost:5050>. The `Illusongs` server is preconfigured;
  use database password `illusongs` when prompted.
- `podman compose down` stops the containers; add `-v` to discard persisted
  pgAdmin/DB data.

## Supabase configuration

- `SUPABASE_STORAGE_ACCESS_TOKEN` is required for server-side uploads to Supabase Storage.
- `SUPABASE_VERSE_ILLUSTRATIONS_BUCKET` controls where verse illustrations are stored; it defaults to `verse-illustrations` locally.
- Ensure the configured bucket allows public reads and restricts writes to the storage access token.

## Tests

- Ensure the containers are running and the test database is reachable.
- `POSTGRES_CONNECTION_STRING` should point at the `illusongs_tests` database
  (comes from `.env.test`).
- Run `npm run test` for the full suite or `npm run test:watch` for watch mode.

## Uploading verse illustrations

- Upload via `POST /api/song/{songId}/verse/{verseId}/illustration` with an administrator token; the endpoint converts to WebP, stores in Supabase, and updates the verse record.
- For bulk migration, iterate over local assets with your own tooling (see `curl` example in the docs) and call the endpoint per verse to keep the database and storage in sync.

## Song generation workflow

- Create unpublished drafts through `POST /api/admin/songs` with `title`, a multiline `verses` payload, and an optional `generationMethod` (`legacy` by default or `story_anchored`). A story-anchored request may also include a short `storySeed`.
- Every new image set is an isolated generation run. Trigger `GET /api/song-generation/dispatch` (for example via CRON) to process its verses sequentially; the endpoint returns `204` when no work remains.
- `legacy` uses the existing verse-by-verse OpenAI image prompt. `story_anchored` first creates a structured whole-song plan and a canonical cast/world reference image, then uses that reference and the previous generated verse to preserve continuity.
- Generated runs are staged. Admins can preview and explicitly activate a ready run from `/admin/songs`; active and published verse images remain unchanged until then.
- Configure `OPENAI_API_KEY`. Optional overrides are `OPENAI_IMAGE_MODEL`, `OPENAI_IMAGE_SIZE`, `OPENAI_IMAGE_QUALITY`, and `OPENAI_STORY_PLANNING_MODEL`.
- Story planning defaults to `gpt-6.1-terra` and illustrations to `gpt-image-2.6-sunburst`. Retired GPT Image 1-series, DALL·E, and `chatgpt-image-latest` overrides use the illustration default. Retired `gpt-5-mini` overrides use the story planning default.
- Legacy image settings `256x256` and `512x512` use `1024x1024`. Quality settings `standard` and `hd` use `medium` and `high`, respectively.
