CREATE TABLE song_generation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  song_id uuid NOT NULL REFERENCES songs (id) ON DELETE CASCADE,
  method text NOT NULL CHECK (method IN ('legacy', 'story_anchored')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'in_progress', 'failed', 'ready')),
  story_seed text,
  plan jsonb,
  style_version text,
  anchor_image_url text,
  anchor_image_path text,
  anchor_thumbnail_path text,
  last_error text,
  started_at timestamptz,
  completed_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX song_generation_runs_song_created_idx
  ON song_generation_runs (song_id, created_at DESC);

CREATE INDEX song_generation_runs_status_created_idx
  ON song_generation_runs (status, created_at);

CREATE TRIGGER set_song_generation_runs_updated_at
BEFORE UPDATE ON song_generation_runs
FOR EACH ROW
EXECUTE FUNCTION set_row_updated_at();

ALTER TABLE song_generation_jobs
  ADD COLUMN run_id uuid REFERENCES song_generation_runs (id) ON DELETE CASCADE;

ALTER TABLE song_generation_verse_artifacts
  ADD COLUMN run_id uuid REFERENCES song_generation_runs (id) ON DELETE CASCADE;

ALTER TABLE song_generation_jobs
  DROP CONSTRAINT song_generation_jobs_verse_id_key;

ALTER TABLE song_generation_verse_artifacts
  DROP CONSTRAINT song_generation_verse_artifacts_verse_id_key;

CREATE UNIQUE INDEX song_generation_jobs_run_verse_unique_idx
  ON song_generation_jobs (run_id, verse_id)
  WHERE run_id IS NOT NULL;

CREATE UNIQUE INDEX song_generation_verse_artifacts_run_verse_unique_idx
  ON song_generation_verse_artifacts (run_id, verse_id)
  WHERE run_id IS NOT NULL;

CREATE INDEX song_generation_jobs_run_id_idx
  ON song_generation_jobs (run_id);

CREATE INDEX song_generation_verse_artifacts_run_id_idx
  ON song_generation_verse_artifacts (run_id);

ALTER TABLE songs
  ADD COLUMN active_generation_run_id uuid
    REFERENCES song_generation_runs (id) ON DELETE SET NULL;

DROP TABLE song_generation_conversations;
