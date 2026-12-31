import { MigrationInterface, QueryRunner } from "typeorm";

export class Feed1796900000011 implements MigrationInterface {
  name = "Feed1796900000011";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users ADD COLUMN username varchar(20), ADD COLUMN bio varchar(500)`);
    await queryRunner.query(`ALTER TABLE users ADD CONSTRAINT UQ_users_username UNIQUE (username)`);
    await queryRunner.query(`ALTER TABLE users ADD CONSTRAINT CHK_users_username CHECK (username IS NULL OR username ~ '^[a-z0-9_]{3,20}$')`);
    await queryRunner.query(`CREATE TYPE feed_status AS ENUM ('published','hidden','removed')`);
    await queryRunner.query(`CREATE TYPE feed_media_kind AS ENUM ('image','video')`);
    await queryRunner.query(`CREATE TYPE feed_reaction_type AS ENUM ('like','love','laugh','wow','sad')`);
    await queryRunner.query(`CREATE TABLE feed_posts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_id uuid NOT NULL REFERENCES users(id), body text NOT NULL DEFAULT '',
      media_id uuid REFERENCES media(id), episode_id uuid REFERENCES episodes(id), status feed_status NOT NULL DEFAULT 'published',
      reaction_count integer NOT NULL DEFAULT 0, comment_count integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), edited_at timestamptz, deleted_at timestamptz,
      CONSTRAINT CHK_feed_post_body CHECK (char_length(body) <= 2000),
      CONSTRAINT CHK_feed_post_counts CHECK (reaction_count >= 0 AND comment_count >= 0)
    )`);
    await queryRunner.query(`CREATE INDEX IDX_feed_posts_cursor ON feed_posts (created_at DESC,id DESC) WHERE deleted_at IS NULL AND status='published'`);
    await queryRunner.query(`CREATE INDEX IDX_feed_posts_author_cursor ON feed_posts (author_id,created_at DESC,id DESC) WHERE deleted_at IS NULL`);
    await queryRunner.query(`CREATE INDEX IDX_feed_posts_media_cursor ON feed_posts (media_id,created_at DESC,id DESC) WHERE deleted_at IS NULL`);
    await queryRunner.query(`CREATE TABLE feed_post_media (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), post_id uuid NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      file_id uuid NOT NULL REFERENCES files(id), kind feed_media_kind NOT NULL, sort_order integer NOT NULL,
      width integer, height integer, duration_sec integer, thumbnail_file_id uuid REFERENCES files(id), blurhash varchar(100),
      CONSTRAINT UQ_feed_post_media_order UNIQUE (post_id,sort_order), CONSTRAINT CHK_feed_post_media_order CHECK (sort_order BETWEEN 0 AND 9)
    )`);
    await queryRunner.query(`CREATE TABLE feed_comments (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), post_id uuid NOT NULL REFERENCES feed_posts(id),
      author_id uuid NOT NULL REFERENCES users(id), parent_id uuid REFERENCES feed_comments(id), body text NOT NULL,
      status feed_status NOT NULL DEFAULT 'published', reaction_count integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
      CONSTRAINT CHK_feed_comment_body CHECK (char_length(body) BETWEEN 1 AND 1000),
      CONSTRAINT CHK_feed_comment_count CHECK (reaction_count >= 0)
    )`);
    await queryRunner.query(`CREATE INDEX IDX_feed_comments_cursor ON feed_comments (post_id,created_at DESC,id DESC) WHERE deleted_at IS NULL`);
    await queryRunner.query(`CREATE TABLE feed_reactions (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), post_id uuid REFERENCES feed_posts(id) ON DELETE CASCADE,
      comment_id uuid REFERENCES feed_comments(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES users(id),
      type feed_reaction_type NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT CHK_feed_reaction_target CHECK ((post_id IS NULL) <> (comment_id IS NULL))
    )`);
    await queryRunner.query(`CREATE UNIQUE INDEX UQ_feed_reaction_post ON feed_reactions(post_id,user_id) WHERE post_id IS NOT NULL`);
    await queryRunner.query(`CREATE UNIQUE INDEX UQ_feed_reaction_comment ON feed_reactions(comment_id,user_id) WHERE comment_id IS NOT NULL`);
    await queryRunner.query(`CREATE TABLE feed_follows (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), follower_id uuid NOT NULL REFERENCES users(id), following_id uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT UQ_feed_follow_pair UNIQUE(follower_id,following_id),
      CONSTRAINT CHK_feed_follow_self CHECK(follower_id <> following_id)
    )`);
    await queryRunner.query(`CREATE INDEX IDX_feed_follows_following ON feed_follows(following_id,created_at DESC)`);
    await queryRunner.query(`CREATE TABLE feed_blocks (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), blocker_id uuid NOT NULL REFERENCES users(id), blocked_id uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT UQ_feed_block_pair UNIQUE(blocker_id,blocked_id),
      CONSTRAINT CHK_feed_block_self CHECK(blocker_id <> blocked_id)
    )`);
    await queryRunner.query(`CREATE TABLE feed_mutes (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id), muted_id uuid NOT NULL REFERENCES users(id),
      created_at timestamptz NOT NULL DEFAULT now(), CONSTRAINT UQ_feed_mute_pair UNIQUE(user_id,muted_id),
      CONSTRAINT CHK_feed_mute_self CHECK(user_id <> muted_id)
    )`);
    await queryRunner.query(`ALTER TABLE upload_sessions ADD COLUMN feed_post_id uuid REFERENCES feed_posts(id)`);
    await queryRunner.query(`UPDATE roles SET permissions = (SELECT array_agg(DISTINCT permission) FROM unnest(permissions || ARRAY['feed.read','feed.post','feed.moderate']) permission) WHERE name IN ('admin','editor') AND is_system = true`);
    await queryRunner.query(`UPDATE roles SET permissions = (SELECT array_agg(DISTINCT permission) FROM unnest(permissions || ARRAY['feed.read','feed.post']) permission) WHERE name = 'viewer' AND is_system = true`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE upload_sessions DROP COLUMN feed_post_id`);
    for (const table of ["feed_mutes", "feed_blocks", "feed_follows", "feed_reactions", "feed_comments", "feed_post_media", "feed_posts"])
      await queryRunner.query(`DROP TABLE ${table}`);
    await queryRunner.query(`DROP TYPE feed_reaction_type`);
    await queryRunner.query(`DROP TYPE feed_media_kind`);
    await queryRunner.query(`DROP TYPE feed_status`);
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT CHK_users_username, DROP CONSTRAINT UQ_users_username, DROP COLUMN username, DROP COLUMN bio`);
    await queryRunner.query(`UPDATE roles SET permissions = array_remove(array_remove(array_remove(permissions,'feed.read'),'feed.post'),'feed.moderate') WHERE is_system = true`);
  }
}
