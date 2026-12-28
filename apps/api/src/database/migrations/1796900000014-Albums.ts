import { MigrationInterface, QueryRunner } from "typeorm";

export class Albums1796900000014 implements MigrationInterface {
  name = "Albums1796900000014";

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE album_models (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug varchar(160) NOT NULL UNIQUE,
      name jsonb NOT NULL, bio jsonb NOT NULL DEFAULT '{"km":"","en":""}'::jsonb,
      avatar_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      cover_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
    )`);
    await queryRunner.query(`CREATE TABLE album_categories (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug varchar(160) NOT NULL UNIQUE,
      name jsonb NOT NULL, cover_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
    )`);
    await queryRunner.query(`CREATE TABLE albums (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug varchar(180) NOT NULL UNIQUE,
      model_id uuid NOT NULL REFERENCES album_models(id) ON DELETE RESTRICT,
      title jsonb NOT NULL, description jsonb NOT NULL DEFAULT '{"km":"","en":""}'::jsonb,
      album_date date, rating varchar(20) NOT NULL DEFAULT 'general' CHECK (rating IN ('general','mature')),
      status varchar(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','hidden')),
      cover_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      publish_at timestamptz, published_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz
    )`);
    await queryRunner.query(`CREATE INDEX IDX_albums_public_order ON albums (published_at DESC, id DESC)`);
    await queryRunner.query(`CREATE INDEX IDX_albums_model_status ON albums (model_id, status, published_at DESC)`);
    await queryRunner.query(`CREATE INDEX IDX_albums_scheduled ON albums (publish_at) WHERE status = 'scheduled'`);
    await queryRunner.query(`CREATE TABLE album_categories_map (
      album_id uuid NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      category_id uuid NOT NULL REFERENCES album_categories(id) ON DELETE RESTRICT,
      PRIMARY KEY (album_id, category_id)
    )`);
    await queryRunner.query(`CREATE INDEX IDX_album_categories_map_category ON album_categories_map (category_id, album_id)`);
    await queryRunner.query(`CREATE TABLE album_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      album_id uuid NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
      file_id uuid NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
      kind varchar(10) NOT NULL CHECK (kind IN ('image','video')),
      sort_order integer NOT NULL DEFAULT 0,
      caption jsonb NOT NULL DEFAULT '{"km":"","en":""}'::jsonb,
      width integer, height integer, duration_sec integer,
      thumbnail_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      variant_320_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      variant_720_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      blurhash varchar(100),
      created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
      CONSTRAINT CHK_album_item_dimensions CHECK ((width IS NULL OR width > 0) AND (height IS NULL OR height > 0)),
      CONSTRAINT CHK_album_item_duration CHECK (duration_sec IS NULL OR duration_sec >= 0)
    )`);
    await queryRunner.query(`CREATE INDEX IDX_album_items_order ON album_items (album_id, sort_order, id)`);
    await queryRunner.query(`CREATE UNIQUE INDEX UQ_album_items_active_file ON album_items (album_id, file_id) WHERE deleted_at IS NULL`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE album_items`);
    await queryRunner.query(`DROP TABLE album_categories_map`);
    await queryRunner.query(`DROP TABLE albums`);
    await queryRunner.query(`DROP TABLE album_categories`);
    await queryRunner.query(`DROP TABLE album_models`);
  }
}
