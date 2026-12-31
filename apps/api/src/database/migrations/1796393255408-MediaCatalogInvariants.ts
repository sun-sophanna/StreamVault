import { MigrationInterface, QueryRunner } from "typeorm";

export class MediaCatalogInvariants1796393255408 implements MigrationInterface {
  name = "MediaCatalogInvariants1796393255408";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE FUNCTION enforce_genre_depth() RETURNS trigger AS $function$
      DECLARE parent_parent_id uuid;
      BEGIN
        IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
        IF NEW.parent_id = NEW.id THEN
          RAISE EXCEPTION 'Genre cannot be its own parent' USING ERRCODE = 'check_violation';
        END IF;
        SELECT parent_id INTO parent_parent_id FROM genres WHERE id = NEW.parent_id;
        IF parent_parent_id IS NOT NULL THEN
          RAISE EXCEPTION 'Genres have a maximum of two levels' USING ERRCODE = 'check_violation';
        END IF;
        IF EXISTS (SELECT 1 FROM genres WHERE parent_id = NEW.id) THEN
          RAISE EXCEPTION 'A genre with children cannot become a subgenre' USING ERRCODE = 'check_violation';
        END IF;
        RETURN NEW;
      END;
      $function$ LANGUAGE plpgsql
    `);
    await queryRunner.query(`
      CREATE TRIGGER TRG_genres_depth
      BEFORE INSERT OR UPDATE OF parent_id ON genres
      FOR EACH ROW EXECUTE FUNCTION enforce_genre_depth()
    `);
    await queryRunner.query(`
      ALTER TABLE media ADD CONSTRAINT CHK_media_publish_state
      CHECK ((status = 'published') = is_published AND (status = 'scheduled') = (publish_at IS NOT NULL))
    `);
    await queryRunner.query(`
      ALTER TABLE media ADD CONSTRAINT CHK_media_trailer_choice
      CHECK (trailer_url IS NULL OR trailer_file_id IS NULL)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE media DROP CONSTRAINT CHK_media_trailer_choice`,
    );
    await queryRunner.query(
      `ALTER TABLE media DROP CONSTRAINT CHK_media_publish_state`,
    );
    await queryRunner.query(`DROP TRIGGER TRG_genres_depth ON genres`);
    await queryRunner.query(`DROP FUNCTION enforce_genre_depth()`);
  }
}
