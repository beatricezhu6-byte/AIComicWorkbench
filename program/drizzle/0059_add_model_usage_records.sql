CREATE TABLE IF NOT EXISTS model_usage_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  episode_id TEXT REFERENCES episodes(id) ON DELETE SET NULL,
  channel TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '',
  model_id TEXT NOT NULL DEFAULT '',
  operation TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'planned',
  units INTEGER NOT NULL DEFAULT 0,
  estimated_cost_cents INTEGER NOT NULL DEFAULT 0,
  actual_cost_cents INTEGER NOT NULL DEFAULT 0,
  credits_charged INTEGER NOT NULL DEFAULT 0,
  metadata TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS model_usage_records_created_at_idx ON model_usage_records (created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS model_usage_records_user_id_idx ON model_usage_records (user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS model_usage_records_project_id_idx ON model_usage_records (project_id);
