import 'server-only';
import { sql } from './db';

let ensuring: Promise<void> | null = null;

/**
 * Bring an existing database up to the current schema.
 *
 * Every statement below is CREATE ... IF NOT EXISTS, so this is harmless on a
 * database that is already current. It exists because setup only runs once: a
 * site installed before a table was added would otherwise never get it, and
 * would fail with "relation does not exist" until someone ran SQL by hand.
 */
export async function ensureSchema(): Promise<void> {
  ensuring ??= createSchema().catch((error) => {
    ensuring = null;          // let the next caller try again
    throw error;
  });
  return ensuring;
}

/** Postgres 42P01: the table is not there yet. 42703: the column is not. */
export function isMissingTable(error: unknown): boolean {
  return hasCode(error, '42P01');
}

export function isMissingColumn(error: unknown): boolean {
  return hasCode(error, '42703');
}

function hasCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
}

/**
 * Run a query; if the database is behind this build — a table or a column
 * added since it was set up — bring the schema up to date and try once more.
 *
 * Setup only runs at installation, so without this a site that has been live
 * for a while would start failing the moment a release added a column, and
 * would need SQL run by hand to recover.
 */
export async function withSchema<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isMissingTable(error) && !isMissingColumn(error)) throw error;
    await ensureSchema();
    return run();
  }
}

/**
 * The full schema. Every statement is idempotent, so running setup twice is
 * harmless and adding a table later only needs a new entry here.
 */
export async function createSchema(): Promise<void> {
  await sql.unsafe(`
    CREATE TABLE IF NOT EXISTS users (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(120) NOT NULL,
      email         VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      role          VARCHAR(20)  NOT NULL DEFAULT 'editor',
      avatar        VARCHAR(500) DEFAULT '',
      is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
      last_login_at TIMESTAMPTZ,
      created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS settings (
      skey   VARCHAR(120) PRIMARY KEY,
      svalue TEXT         NOT NULL DEFAULT '',
      sgroup VARCHAR(60)  NOT NULL DEFAULT 'general'
    );

    CREATE TABLE IF NOT EXISTS menus (
      id          SERIAL PRIMARY KEY,
      slug        VARCHAR(60) NOT NULL UNIQUE,
      label       VARCHAR(80) NOT NULL,
      kind        VARCHAR(20) NOT NULL DEFAULT 'page',
      description VARCHAR(255) DEFAULT '',
      custom_url  VARCHAR(255) DEFAULT '',
      in_nav      BOOLEAN NOT NULL DEFAULT TRUE,
      enabled     BOOLEAN NOT NULL DEFAULT TRUE,
      locked      BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order  INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS categories (
      id          SERIAL PRIMARY KEY,
      name        VARCHAR(120) NOT NULL,
      slug        VARCHAR(140) NOT NULL UNIQUE,
      description VARCHAR(255) DEFAULT '',
      color       VARCHAR(20)  DEFAULT '#2563eb',
      sort_order  INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS posts (
      id               SERIAL PRIMARY KEY,
      title            VARCHAR(220) NOT NULL,
      slug             VARCHAR(240) NOT NULL UNIQUE,
      excerpt          TEXT    DEFAULT '',
      content          TEXT    DEFAULT '',
      cover_image      VARCHAR(500) DEFAULT '',
      category_id      INTEGER REFERENCES categories(id) ON DELETE SET NULL,
      author_id        INTEGER REFERENCES users(id) ON DELETE SET NULL,
      tags             VARCHAR(255) DEFAULT '',
      status           VARCHAR(20)  NOT NULL DEFAULT 'draft',
      is_featured      BOOLEAN NOT NULL DEFAULT FALSE,
      allow_comments   BOOLEAN NOT NULL DEFAULT TRUE,
      views            INTEGER NOT NULL DEFAULT 0,
      read_seconds     BIGINT  NOT NULL DEFAULT 0,
      read_sessions    INTEGER NOT NULL DEFAULT 0,
      meta_title       VARCHAR(220) DEFAULT '',
      meta_description VARCHAR(320) DEFAULT '',
      published_at     TIMESTAMPTZ,
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS political_sections (
      id         SERIAL PRIMARY KEY,
      number     VARCHAR(8)   NOT NULL DEFAULT '',
      title      VARCHAR(220) NOT NULL,
      subtitle   VARCHAR(300) DEFAULT '',
      body       TEXT         DEFAULT '',
      figures    TEXT         DEFAULT '',
      image      VARCHAR(500) DEFAULT '',
      image_side VARCHAR(10)  NOT NULL DEFAULT 'full',
      audio      VARCHAR(500) DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- One row, id 1: how much the political page has been read. It is kept
    -- apart from the site's other counters because it is the only page whose
    -- audience is counted at all.
    CREATE TABLE IF NOT EXISTS political_stats (
      id            INTEGER PRIMARY KEY DEFAULT 1,
      views         BIGINT NOT NULL DEFAULT 0,
      read_seconds  BIGINT NOT NULL DEFAULT 0,
      read_sessions BIGINT NOT NULL DEFAULT 0,
      CONSTRAINT political_stats_one_row CHECK (id = 1)
    );
    INSERT INTO political_stats (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

    CREATE TABLE IF NOT EXISTS political_slides (
      id         SERIAL PRIMARY KEY,
      image      VARCHAR(500) NOT NULL,
      caption    VARCHAR(300) DEFAULT '',
      width      INTEGER NOT NULL DEFAULT 0,
      height     INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS political_photos (
      id         SERIAL PRIMARY KEY,
      section_id INTEGER REFERENCES political_sections(id) ON DELETE CASCADE,
      image      VARCHAR(500) NOT NULL,
      caption    VARCHAR(300) DEFAULT '',
      width      INTEGER NOT NULL DEFAULT 0,
      height     INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notices (
      id           SERIAL PRIMARY KEY,
      title        VARCHAR(200) NOT NULL DEFAULT '',
      body         TEXT         DEFAULT '',
      image        VARCHAR(500) DEFAULT '',
      link_url     VARCHAR(500) DEFAULT '',
      link_file    VARCHAR(500) DEFAULT '',
      link_label   VARCHAR(120) DEFAULT '',
      dismiss_once BOOLEAN NOT NULL DEFAULT TRUE,
      show_on      VARCHAR(20)  NOT NULL DEFAULT 'home',
      show_paths   TEXT         DEFAULT '',
      enabled      BOOLEAN NOT NULL DEFAULT TRUE,
      starts_at    TIMESTAMPTZ,
      ends_at      TIMESTAMPTZ,
      sort_order   INTEGER NOT NULL DEFAULT 0,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- ---------------------------------------------------------------- quiz
    -- The knowledge game at /play-nepali-congress-quiz. Its own tables rather
    -- than rows in the site's shared ones, because a question bank meant to
    -- grow into the thousands and a per-answer log are nothing like the rest
    -- of the site's content.

    CREATE TABLE IF NOT EXISTS quiz_categories (
      id         SERIAL PRIMARY KEY,
      slug       VARCHAR(80)  NOT NULL UNIQUE,
      name       VARCHAR(120) NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS quiz_questions (
      id            SERIAL PRIMARY KEY,
      question_id   VARCHAR(40)  NOT NULL UNIQUE,
      question      TEXT         NOT NULL,
      option_a      TEXT         NOT NULL DEFAULT '',
      option_b      TEXT         NOT NULL DEFAULT '',
      option_c      TEXT         NOT NULL DEFAULT '',
      option_d      TEXT         NOT NULL DEFAULT '',
      correct_option CHAR(1)     NOT NULL DEFAULT 'A',
      difficulty    VARCHAR(10)  NOT NULL DEFAULT 'basic',
      category      VARCHAR(120) NOT NULL DEFAULT '',
      explanation   TEXT         DEFAULT '',
      source        VARCHAR(200) DEFAULT '',
      source_url    VARCHAR(500) DEFAULT '',
      image_url     VARCHAR(500) DEFAULT '',
      audio_url     VARCHAR(500) DEFAULT '',
      -- Two questions that ask the same fact with the same options share this,
      -- so one game never puts both to the same player. The supplied bank
      -- needs it: its 150 rows are 30 facts, each reworded five times.
      fact_key      VARCHAR(64)  NOT NULL DEFAULT '',
      -- 'mcq' is scored. 'poll' is reserved for unscored opinion content and
      -- is never drawn into a game.
      content_type  VARCHAR(20)  NOT NULL DEFAULT 'mcq',
      active        BOOLEAN NOT NULL DEFAULT TRUE,
      deleted_at    TIMESTAMPTZ,
      verified_date DATE,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS quiz_questions_pick_idx
      ON quiz_questions (difficulty, active, content_type, deleted_at);
    CREATE INDEX IF NOT EXISTS quiz_questions_category_idx ON quiz_questions (category);
    CREATE INDEX IF NOT EXISTS quiz_questions_fact_idx ON quiz_questions (fact_key);

    CREATE TABLE IF NOT EXISTS quiz_sessions (
      id            VARCHAR(36) PRIMARY KEY,
      player_name   VARCHAR(80)  NOT NULL,
      -- The drawn questions and, when option order is shuffled, the order each
      -- was shown in. The answer is never kept here: it is read from the
      -- question row when an answer arrives, so nothing the player's browser
      -- holds can decide whether they were right.
      plan          JSONB        NOT NULL DEFAULT '[]',
      score         INTEGER NOT NULL DEFAULT 0,
      max_score     INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      total_count   INTEGER NOT NULL DEFAULT 0,
      accuracy      NUMERIC(5,2) NOT NULL DEFAULT 0,
      level         VARCHAR(60)  NOT NULL DEFAULT '',
      duration_ms   INTEGER NOT NULL DEFAULT 0,
      ip_hash       VARCHAR(64)  NOT NULL DEFAULT '',
      started_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      completed_at  TIMESTAMPTZ
    );
    CREATE INDEX IF NOT EXISTS quiz_sessions_started_idx ON quiz_sessions (started_at DESC);
    CREATE INDEX IF NOT EXISTS quiz_sessions_done_idx ON quiz_sessions (completed_at DESC);

    CREATE TABLE IF NOT EXISTS quiz_answers (
      id             SERIAL PRIMARY KEY,
      session_id     VARCHAR(36) NOT NULL REFERENCES quiz_sessions(id) ON DELETE CASCADE,
      -- The question is kept by id, and questions are only ever soft deleted,
      -- so a past game still reads correctly after the bank is edited.
      question_id    INTEGER NOT NULL REFERENCES quiz_questions(id),
      position       INTEGER NOT NULL DEFAULT 0,
      selected_option CHAR(1) DEFAULT '',
      correct_option CHAR(1) NOT NULL DEFAULT 'A',
      is_correct     BOOLEAN NOT NULL DEFAULT FALSE,
      points         INTEGER NOT NULL DEFAULT 0,
      difficulty     VARCHAR(10) NOT NULL DEFAULT 'basic',
      category       VARCHAR(120) NOT NULL DEFAULT '',
      response_ms    INTEGER NOT NULL DEFAULT 0,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (session_id, question_id)
    );
    CREATE INDEX IF NOT EXISTS quiz_answers_session_idx ON quiz_answers (session_id);
    CREATE INDEX IF NOT EXISTS quiz_answers_question_idx ON quiz_answers (question_id);

    CREATE TABLE IF NOT EXISTS quiz_settings (
      skey   VARCHAR(120) PRIMARY KEY,
      svalue TEXT NOT NULL DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS comments (
      id         SERIAL PRIMARY KEY,
      post_id    INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      name       VARCHAR(120) NOT NULL,
      email      VARCHAR(190) DEFAULT '',
      body       TEXT NOT NULL,
      status     VARCHAR(20) NOT NULL DEFAULT 'pending',
      ip         VARCHAR(45) DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS experiences (
      id               SERIAL PRIMARY KEY,
      role             VARCHAR(180) NOT NULL,
      organization     VARCHAR(180) DEFAULT '',
      organization_url VARCHAR(255) DEFAULT '',
      location         VARCHAR(140) DEFAULT '',
      track            VARCHAR(30)  NOT NULL DEFAULT 'work',
      employment_type  VARCHAR(60)  DEFAULT '',
      start_date       DATE,
      end_date         DATE,
      is_current       BOOLEAN NOT NULL DEFAULT FALSE,
      summary          TEXT DEFAULT '',
      highlights       TEXT DEFAULT '',
      logo             VARCHAR(500) DEFAULT '',
      enabled          BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS skills (
      id         SERIAL PRIMARY KEY,
      name       VARCHAR(120) NOT NULL,
      category   VARCHAR(80)  NOT NULL DEFAULT 'General',
      level      INTEGER      NOT NULL DEFAULT 70,
      icon       VARCHAR(60)  DEFAULT '',
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS services (
      id         SERIAL PRIMARY KEY,
      title      VARCHAR(160) NOT NULL,
      summary    TEXT DEFAULT '',
      bullets    TEXT DEFAULT '',
      icon       VARCHAR(60) DEFAULT '',
      price_note VARCHAR(120) DEFAULT '',
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS projects (
      id          SERIAL PRIMARY KEY,
      title       VARCHAR(180) NOT NULL,
      slug        VARCHAR(200) NOT NULL UNIQUE,
      summary     TEXT DEFAULT '',
      description TEXT DEFAULT '',
      image       VARCHAR(500) DEFAULT '',
      live_url    VARCHAR(255) DEFAULT '',
      repo_url    VARCHAR(255) DEFAULT '',
      tech        VARCHAR(255) DEFAULT '',
      client      VARCHAR(160) DEFAULT '',
      year        VARCHAR(20)  DEFAULT '',
      category    VARCHAR(80)  DEFAULT '',
      is_featured BOOLEAN NOT NULL DEFAULT FALSE,
      enabled     BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order  INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS certifications (
      id             SERIAL PRIMARY KEY,
      title          VARCHAR(200) NOT NULL,
      issuer         VARCHAR(180) DEFAULT '',
      issue_date     DATE,
      credential_id  VARCHAR(120) DEFAULT '',
      credential_url VARCHAR(255) DEFAULT '',
      image          VARCHAR(500) DEFAULT '',
      enabled        BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order     INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS testimonials (
      id           SERIAL PRIMARY KEY,
      name         VARCHAR(140) NOT NULL,
      role         VARCHAR(180) DEFAULT '',
      organization VARCHAR(180) DEFAULT '',
      quote        TEXT NOT NULL,
      photo        VARCHAR(500) DEFAULT '',
      rating       INTEGER NOT NULL DEFAULT 5,
      enabled      BOOLEAN NOT NULL DEFAULT FALSE,
      sort_order   INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS highlights (
      id         SERIAL PRIMARY KEY,
      label      VARCHAR(140) NOT NULL,
      value      VARCHAR(40)  NOT NULL,
      suffix     VARCHAR(20)  DEFAULT '',
      icon       VARCHAR(60)  DEFAULT '',
      enabled    BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS messages (
      id         SERIAL PRIMARY KEY,
      name       VARCHAR(140) NOT NULL,
      email      VARCHAR(190) NOT NULL,
      phone      VARCHAR(60)  DEFAULT '',
      subject    VARCHAR(200) DEFAULT '',
      body       TEXT NOT NULL,
      ip         VARCHAR(45)  DEFAULT '',
      is_read    BOOLEAN NOT NULL DEFAULT FALSE,
      is_starred BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS subscribers (
      id         SERIAL PRIMARY KEY,
      email      VARCHAR(190) NOT NULL UNIQUE,
      is_active  BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS media (
      id         TEXT PRIMARY KEY,
      filename   VARCHAR(255) NOT NULL,
      folder     VARCHAR(60)  NOT NULL DEFAULT 'media',
      mime       VARCHAR(120) NOT NULL,
      size       INTEGER      NOT NULL,
      width      INTEGER      NOT NULL DEFAULT 0,
      height     INTEGER      NOT NULL DEFAULT 0,
      bytes      BYTEA        NOT NULL,
      created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS gallery (
      id          SERIAL PRIMARY KEY,
      title       VARCHAR(200) NOT NULL DEFAULT '',
      caption     VARCHAR(400) DEFAULT '',
      image       VARCHAR(500) NOT NULL,
      width       INTEGER NOT NULL DEFAULT 0,
      height      INTEGER NOT NULL DEFAULT 0,
      taken_at    DATE,
      enabled     BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order  INTEGER NOT NULL DEFAULT 0,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Simplified Tech: a separate microsite at /tech with its own content.
    CREATE TABLE IF NOT EXISTS tech_collections (
      id             SERIAL PRIMARY KEY,
      name           VARCHAR(160) NOT NULL,
      name_ne        VARCHAR(160) DEFAULT '',
      slug           VARCHAR(180) NOT NULL UNIQUE,
      description    TEXT DEFAULT '',
      description_ne TEXT DEFAULT '',
      cover_image    VARCHAR(500) DEFAULT '',
      in_nav         BOOLEAN NOT NULL DEFAULT TRUE,
      sort_order     INTEGER NOT NULL DEFAULT 0,
      enabled        BOOLEAN NOT NULL DEFAULT TRUE,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tech_links (
      id               SERIAL PRIMARY KEY,
      title            VARCHAR(220) NOT NULL,
      title_ne         VARCHAR(220) DEFAULT '',
      slug             VARCHAR(240) NOT NULL UNIQUE,
      collection_id    INTEGER REFERENCES tech_collections(id) ON DELETE SET NULL,
      kicker           VARCHAR(80)  DEFAULT '',
      kicker_ne        VARCHAR(80)  DEFAULT '',
      summary          TEXT DEFAULT '',
      summary_ne       TEXT DEFAULT '',
      content          TEXT DEFAULT '',
      content_ne       TEXT DEFAULT '',
      cover_image      VARCHAR(500) DEFAULT '',
      badge            VARCHAR(40)  DEFAULT '',
      external_url     VARCHAR(500) DEFAULT '',
      external_label   VARCHAR(80)  DEFAULT '',
      video_url        VARCHAR(500) DEFAULT '',
      status           VARCHAR(20)  NOT NULL DEFAULT 'draft',
      is_featured      BOOLEAN NOT NULL DEFAULT FALSE,
      published_at     TIMESTAMPTZ,
      views            INTEGER NOT NULL DEFAULT 0,
      copies           INTEGER NOT NULL DEFAULT 0,
      meta_description VARCHAR(320) DEFAULT '',
      created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tech_blocks (
      id             SERIAL PRIMARY KEY,
      link_id        INTEGER REFERENCES tech_links(id) ON DELETE CASCADE,
      title          VARCHAR(220) DEFAULT '',
      title_ne       VARCHAR(220) DEFAULT '',
      description    TEXT DEFAULT '',
      description_ne TEXT DEFAULT '',
      label          VARCHAR(60)  DEFAULT 'Prompt',
      body           TEXT NOT NULL DEFAULT '',
      body_ne        TEXT DEFAULT '',
      url            VARCHAR(500) DEFAULT '',
      sort_order     INTEGER NOT NULL DEFAULT 0,
      enabled        BOOLEAN NOT NULL DEFAULT TRUE,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE tech_links ADD COLUMN IF NOT EXISTS short_link VARCHAR(80) NOT NULL DEFAULT '';
    ALTER TABLE tech_links ADD COLUMN IF NOT EXISTS faq TEXT NOT NULL DEFAULT '';
    ALTER TABLE tech_links ADD COLUMN IF NOT EXISTS blog_post_id INTEGER;
    ALTER TABLE posts      ADD COLUMN IF NOT EXISTS faq TEXT NOT NULL DEFAULT '';
    ALTER TABLE posts      ADD COLUMN IF NOT EXISTS source_tech_id INTEGER;
    ALTER TABLE posts      ADD COLUMN IF NOT EXISTS brand_thumb BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE INDEX IF NOT EXISTS idx_tech_links_status ON tech_links (status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_tech_links_short  ON tech_links (short_link) WHERE short_link <> '';
    CREATE INDEX IF NOT EXISTS idx_tech_blocks_link  ON tech_blocks (link_id, sort_order);

    -- The SEO & blog agent: one row per piece of content to write up.
    CREATE TABLE IF NOT EXISTS agent_jobs (
      id            SERIAL PRIMARY KEY,
      source        VARCHAR(20)  NOT NULL DEFAULT 'inbox',
      target        VARCHAR(10)  NOT NULL DEFAULT 'both',
      title         VARCHAR(300) DEFAULT '',
      source_text   TEXT DEFAULT '',
      source_url    VARCHAR(500) DEFAULT '',
      tech_link_id  INTEGER REFERENCES tech_links(id) ON DELETE SET NULL,
      collection_id INTEGER REFERENCES tech_collections(id) ON DELETE SET NULL,
      status        VARCHAR(12)  NOT NULL DEFAULT 'queued',
      attempts      INTEGER NOT NULL DEFAULT 0,
      post_id       INTEGER REFERENCES posts(id) ON DELETE SET NULL,
      result_tech_id INTEGER REFERENCES tech_links(id) ON DELETE SET NULL,
      error         TEXT DEFAULT '',
      usage_note    VARCHAR(200) DEFAULT '',
      started_at    TIMESTAMPTZ,
      finished_at   TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_agent_jobs_status ON agent_jobs (status, created_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_agent_jobs_url ON agent_jobs (source_url) WHERE source_url <> '';

    -- Comment automation has its own dashboard (/social-automation) and its own accounts.
    CREATE TABLE IF NOT EXISTS automation_users (
      id            SERIAL PRIMARY KEY,
      name          VARCHAR(120) NOT NULL DEFAULT '',
      email         VARCHAR(190) NOT NULL UNIQUE,
      password_hash VARCHAR(100) NOT NULL,
      last_login_at TIMESTAMPTZ,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    -- Comment automation: keyword rules and what was done for each comment.
    CREATE TABLE IF NOT EXISTS social_rules (
      id           SERIAL PRIMARY KEY,
      platform     VARCHAR(20)  NOT NULL DEFAULT 'instagram',
      name         VARCHAR(160) NOT NULL DEFAULT '',
      post_url     VARCHAR(500) DEFAULT '',
      keywords     TEXT NOT NULL DEFAULT '',
      public_reply TEXT DEFAULT '',
      dm_text      TEXT DEFAULT '',
      sort_order   INTEGER NOT NULL DEFAULT 10,
      enabled      BOOLEAN NOT NULL DEFAULT TRUE,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS social_events (
      id          SERIAL PRIMARY KEY,
      platform    VARCHAR(20) NOT NULL,
      comment_id  VARCHAR(120) NOT NULL,
      media_id    VARCHAR(120) DEFAULT '',
      rule_id     INTEGER REFERENCES social_rules(id) ON DELETE SET NULL,
      username    VARCHAR(160) DEFAULT '',
      comment     TEXT DEFAULT '',
      result      TEXT DEFAULT '',
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE social_events DROP CONSTRAINT IF EXISTS social_events_comment_id_key;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_social_events_comment ON social_events (platform, comment_id);
    CREATE TABLE IF NOT EXISTS social_media (
      platform   VARCHAR(20)  NOT NULL,
      media_id   VARCHAR(120) NOT NULL,
      permalink  VARCHAR(500) DEFAULT '',
      PRIMARY KEY (platform, media_id)
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id         SERIAL PRIMARY KEY,
      identifier VARCHAR(190) NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_posts_status   ON posts (status, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_posts_category ON posts (category_id);
    CREATE INDEX IF NOT EXISTS idx_comments_post  ON comments (post_id, status);
    CREATE INDEX IF NOT EXISTS idx_exp_track      ON experiences (track, enabled);
    CREATE INDEX IF NOT EXISTS idx_attempts       ON login_attempts (identifier, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_media_created  ON media (created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_gallery_order  ON gallery (enabled, sort_order, id DESC);

    ALTER TABLE media   ADD COLUMN IF NOT EXISTS width  INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE media   ADD COLUMN IF NOT EXISTS height INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE gallery ADD COLUMN IF NOT EXISTS caption VARCHAR(400) DEFAULT '';
    ALTER TABLE posts   ADD COLUMN IF NOT EXISTS read_seconds  BIGINT  NOT NULL DEFAULT 0;
    ALTER TABLE posts   ADD COLUMN IF NOT EXISTS read_sessions INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE notices ADD COLUMN IF NOT EXISTS show_on    VARCHAR(20) NOT NULL DEFAULT 'home';
    ALTER TABLE notices ADD COLUMN IF NOT EXISTS show_paths TEXT DEFAULT '';
    ALTER TABLE political_sections
      ADD COLUMN IF NOT EXISTS image_side VARCHAR(10) NOT NULL DEFAULT 'full';
  `);
}
