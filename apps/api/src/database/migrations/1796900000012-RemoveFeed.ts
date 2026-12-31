import { MigrationInterface, QueryRunner } from "typeorm";
import { Feed1796900000011 } from "./1796900000011-Feed";

export class RemoveFeed1796900000012 implements MigrationInterface {
  name = "RemoveFeed1796900000012";

  async up(queryRunner: QueryRunner): Promise<void> {
    // Refuse to discard content or profile data on any database where the feed was used.
    await queryRunner.query(`DO $$ BEGIN
      IF EXISTS (SELECT 1 FROM feed_posts)
        OR EXISTS (SELECT 1 FROM feed_post_media)
        OR EXISTS (SELECT 1 FROM feed_reactions)
        OR EXISTS (SELECT 1 FROM feed_comments)
        OR EXISTS (SELECT 1 FROM feed_follows)
        OR EXISTS (SELECT 1 FROM feed_blocks)
        OR EXISTS (SELECT 1 FROM feed_mutes)
        OR EXISTS (SELECT 1 FROM upload_sessions WHERE feed_post_id IS NOT NULL)
        OR EXISTS (SELECT 1 FROM users WHERE username IS NOT NULL OR bio IS NOT NULL)
      THEN RAISE EXCEPTION 'Feed data exists; export and review it before removing the feed';
      END IF;
    END $$`);
    await queryRunner.query(`ALTER TABLE upload_sessions DROP COLUMN feed_post_id`);
    for (const table of ["feed_mutes", "feed_blocks", "feed_follows", "feed_reactions", "feed_comments", "feed_post_media", "feed_posts"])
      await queryRunner.query(`DROP TABLE ${table}`);
    await queryRunner.query(`DROP TYPE feed_reaction_type`);
    await queryRunner.query(`DROP TYPE feed_media_kind`);
    await queryRunner.query(`DROP TYPE feed_status`);
    await queryRunner.query(`ALTER TABLE users DROP CONSTRAINT CHK_users_username, DROP CONSTRAINT UQ_users_username, DROP COLUMN username, DROP COLUMN bio`);
    await queryRunner.query(`UPDATE roles SET permissions = array_remove(array_remove(array_remove(permissions,'feed.read'),'feed.post'),'feed.moderate')`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await new Feed1796900000011().up(queryRunner);
  }
}
