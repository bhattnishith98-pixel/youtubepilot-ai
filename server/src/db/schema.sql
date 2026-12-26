-- YouTubePilot AI PostgreSQL Schema
-- Run via: npm run db:migrate (in server/)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  google_subject TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS oauth_connections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'google',
  encrypted_access_token TEXT NOT NULL,
  encrypted_refresh_token TEXT,
  token_iv TEXT NOT NULL,
  token_auth_tag TEXT NOT NULL,
  scopes TEXT[] NOT NULL DEFAULT '{}',
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, provider)
);

-- 2. Connected YouTube Channels
CREATE TABLE IF NOT EXISTS channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  youtube_channel_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  custom_url TEXT,
  thumbnail_url TEXT,
  subscriber_count BIGINT,
  view_count BIGINT,
  video_count BIGINT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, youtube_channel_id)
);

CREATE TABLE IF NOT EXISTS channel_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID UNIQUE REFERENCES channels(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  niche TEXT NOT NULL DEFAULT '',
  target_audience TEXT DEFAULT '',
  tone_and_style TEXT DEFAULT '',
  preferred_formats TEXT[] NOT NULL DEFAULT ARRAY['long_form', 'shorts'],
  posting_cadence TEXT DEFAULT 'weekly',
  goals TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Encrypted User-Provided AI API Credentials
CREATE TABLE IF NOT EXISTS ai_credentials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- openai | anthropic | gemini | openrouter | custom
  label TEXT NOT NULL,
  base_url TEXT,
  default_model TEXT NOT NULL,
  encrypted_api_key TEXT NOT NULL,
  iv TEXT NOT NULL,
  auth_tag TEXT NOT NULL,
  key_hint TEXT NOT NULL, -- last 4 characters only
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent_role TEXT NOT NULL, -- manager | research | script_writer | video_director | video_editor | thumbnail_designer | seo | analytics | quality_checker
  credential_id UUID REFERENCES ai_credentials(id) ON DELETE SET NULL,
  model_override TEXT,
  system_instructions TEXT,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, agent_role)
);

-- 4. Multi-Agent Execution Runs
CREATE TABLE IF NOT EXISTS agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  workflow_type TEXT NOT NULL, -- full_video_pipeline | content_plan | analytics_review | seo_pack | custom
  objective TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | running | completed | failed
  final_summary JSONB,
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_run_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES agent_runs(id) ON DELETE CASCADE,
  agent_role TEXT NOT NULL,
  sequence_order INT NOT NULL,
  provider_used TEXT,
  model_used TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | running | completed | skipped | failed
  input_payload JSONB,
  output_payload JSONB,
  error_message TEXT,
  duration_ms INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 5. Content Planner
CREATE TABLE IF NOT EXISTS content_series (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  theme TEXT,
  target_episodes INT DEFAULT 4,
  aspect_ratio TEXT NOT NULL DEFAULT '16:9',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_ideas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  series_id UUID REFERENCES content_series(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  angle TEXT,
  hook_idea TEXT,
  format TEXT NOT NULL DEFAULT 'long_form', -- long_form | shorts
  source TEXT NOT NULL DEFAULT 'user', -- user | ai_generated
  status TEXT NOT NULL DEFAULT 'backlog', -- backlog | planned | in_production | published | archived
  priority INT NOT NULL DEFAULT 3,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS content_calendar_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idea_id UUID REFERENCES content_ideas(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  scheduled_date DATE NOT NULL,
  publish_time TEXT,
  format TEXT NOT NULL DEFAULT 'long_form',
  status TEXT NOT NULL DEFAULT 'scheduled', -- scheduled | drafted | ready | published
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Video Production & Assets
CREATE TABLE IF NOT EXISTS video_projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  idea_id UUID REFERENCES content_ideas(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  aspect_ratio TEXT NOT NULL DEFAULT '16:9', -- 16:9 | 9:16 | 1:1
  resolution TEXT NOT NULL DEFAULT '1920x1080',
  target_duration_sec INT NOT NULL DEFAULT 60,
  status TEXT NOT NULL DEFAULT 'draft', -- draft | scripting | storyboard | editing | rendering | ready | uploaded
  audio_settings JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS video_scripts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  version INT NOT NULL DEFAULT 1,
  hook TEXT,
  body TEXT NOT NULL,
  cta TEXT,
  voiceover_notes TEXT,
  created_by_agent BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS storyboard_scenes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  scene_number INT NOT NULL,
  duration_sec NUMERIC(6,2) NOT NULL DEFAULT 5.0,
  narration TEXT,
  visual_prompt TEXT,
  camera_direction TEXT,
  b_roll_cue TEXT,
  sfx_cue TEXT,
  transition TEXT DEFAULT 'cut',
  asset_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS media_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID REFERENCES video_projects(id) ON DELETE SET NULL,
  asset_type TEXT NOT NULL, -- video | image | voiceover | music | sfx | subtitle | thumbnail
  filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT,
  duration_sec NUMERIC(8,2),
  size_bytes BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Built-in Video Editor & FFmpeg Render Jobs
CREATE TABLE IF NOT EXISTS editor_timelines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID UNIQUE NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  timeline_json JSONB NOT NULL DEFAULT '{"tracks": [], "durationSec": 60, "fps": 30}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS render_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES video_projects(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued', -- queued | processing | completed | failed | ffmpeg_unavailable
  preset TEXT NOT NULL DEFAULT '1080p_h264',
  aspect_ratio TEXT NOT NULL DEFAULT '16:9',
  progress INT NOT NULL DEFAULT 0,
  output_path TEXT,
  ffmpeg_command TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

-- 8. YouTube Uploads (Strict Explicit Approval Gate) & Playlists
CREATE TABLE IF NOT EXISTS youtube_uploads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  project_id UUID REFERENCES video_projects(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tags TEXT[] NOT NULL DEFAULT '{}',
  category_id TEXT DEFAULT '22',
  privacy_status TEXT NOT NULL DEFAULT 'private', -- private | unlisted | public
  scheduled_publish_at TIMESTAMPTZ,
  thumbnail_asset_id UUID REFERENCES media_assets(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review', -- pending_review | approved | rejected
  approved_by_user_at TIMESTAMPTZ,
  approved_payload_hash TEXT,
  upload_status TEXT NOT NULL DEFAULT 'draft', -- draft | uploading | uploaded | failed
  youtube_video_id TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS youtube_playlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  youtube_playlist_id TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  item_count INT DEFAULT 0,
  privacy_status TEXT DEFAULT 'private',
  last_synced_at TIMESTAMPTZ,
  UNIQUE (channel_id, youtube_playlist_id)
);

-- 9. Historical YouTube Analytics & Self-Improving AI Learning History
CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  views BIGINT,
  estimated_minutes_watched BIGINT,
  average_view_duration_sec NUMERIC(10,2),
  impressions BIGINT,
  impressions_ctr NUMERIC(6,4),
  subscribers_gained INT,
  subscribers_lost INT,
  likes INT,
  comments INT,
  shares INT,
  shorts_views BIGINT,
  raw_response JSONB,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS video_analytics_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
  youtube_video_id TEXT NOT NULL,
  title TEXT,
  is_short BOOLEAN NOT NULL DEFAULT FALSE,
  metric_date DATE NOT NULL,
  views BIGINT,
  impressions BIGINT,
  impressions_ctr NUMERIC(6,4),
  estimated_minutes_watched BIGINT,
  avg_view_percentage NUMERIC(6,2),
  likes INT,
  comments INT,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (channel_id, youtube_video_id, metric_date)
);

CREATE TABLE IF NOT EXISTS learning_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
  video_ids TEXT[] NOT NULL DEFAULT '{}',
  category TEXT NOT NULL, -- hook | pacing | thumbnail | title_ctr | retention | format
  observation TEXT NOT NULL,
  hypothesis TEXT NOT NULL,
  recommended_experiment TEXT NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'low', -- low | medium | high
  causation_disclaimer TEXT NOT NULL DEFAULT 'Observational pattern only — analytics correlations do not prove causation.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Official API Quota Usage & Audit Logs
CREATE TABLE IF NOT EXISTS api_quota_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  quota_date DATE NOT NULL DEFAULT CURRENT_DATE,
  api_service TEXT NOT NULL, -- youtube_data_v3 | youtube_analytics_v2
  endpoint TEXT NOT NULL,
  units_used INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_runs_user ON agent_runs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_ideas_user ON content_ideas(user_id, status);
CREATE INDEX IF NOT EXISTS idx_video_projects_user ON video_projects(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_snapshots_channel ON analytics_snapshots(channel_id, period_end DESC);
CREATE INDEX IF NOT EXISTS idx_quota_date ON api_quota_usage(quota_date, api_service);
