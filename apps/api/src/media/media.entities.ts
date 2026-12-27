import {
  AgeRating,
  MediaImageKind,
  MediaStatus,
  MediaType,
  PersonRole,
  QualityBadge,
  UserLocale,
} from "@streamvault/shared";
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";

@Entity("genres")
export class Genre {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 120, unique: true }) slug!: string;
  @Column({ name: "parent_id", type: "uuid", nullable: true }) parentId!:
    string | null;
  @Column({ name: "sort_order", type: "integer", default: 0 })
  sortOrder!: number;
  @Column({ type: "varchar", length: 80, nullable: true }) icon!: string | null;
}

@Entity("media")
export class Media {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt!: Date | null;
  @Column({ type: "enum", enum: MediaType, enumName: "media_type" })
  type!: MediaType;
  @Column({ type: "varchar", length: 200, unique: true }) slug!: string;
  @Column({ type: "integer", nullable: true }) year!: number | null;
  @Column({ type: "numeric", precision: 3, scale: 1, nullable: true }) rating!:
    string | null;
  @Column({ name: "poster_file_id", type: "uuid", nullable: true })
  posterFileId!: string | null;
  @Column({ name: "backdrop_file_id", type: "uuid", nullable: true })
  backdropFileId!: string | null;
  @Column({ name: "file_id", type: "uuid", nullable: true }) fileId!:
    string | null;
  @Column({ name: "is_published", type: "boolean", default: false })
  isPublished!: boolean;
  @Column({
    name: "original_title",
    type: "varchar",
    length: 255,
    nullable: true,
  })
  originalTitle!: string | null;
  @Column({ name: "release_date", type: "date", nullable: true }) releaseDate!:
    string | null;
  @Column({ name: "runtime_minutes", type: "integer", nullable: true })
  runtimeMinutes!: number | null;
  @Column({ type: "varchar", length: 2, nullable: true }) country!:
    string | null;
  @Column({
    name: "original_language",
    type: "varchar",
    length: 16,
    nullable: true,
  })
  originalLanguage!: string | null;
  @Column({
    name: "audio_languages",
    type: "text",
    array: true,
    default: "'{}'",
  })
  audioLanguages!: string[];
  @Column({
    name: "subtitle_languages",
    type: "text",
    array: true,
    default: "'{}'",
  })
  subtitleLanguages!: string[];
  @Column({
    name: "age_rating",
    type: "enum",
    enum: AgeRating,
    enumName: "media_age_rating",
    nullable: true,
  })
  ageRating!: AgeRating | null;
  @Column({
    name: "quality_badges",
    type: "enum",
    enum: QualityBadge,
    enumName: "media_quality_badge",
    array: true,
    default: "'{}'",
  })
  qualityBadges!: QualityBadge[];
  @Column({ type: "varchar", length: 180, nullable: true }) studio!:
    string | null;
  @Column({ type: "varchar", length: 180, nullable: true }) network!:
    string | null;
  @Column({
    type: "enum",
    enum: MediaStatus,
    enumName: "media_status",
    default: MediaStatus.Draft,
  })
  status!: MediaStatus;
  @Column({ name: "publish_at", type: "timestamptz", nullable: true })
  publishAt!: Date | null;
  @Column({ name: "published_at", type: "timestamptz", nullable: true })
  publishedAt!: Date | null;
  @Column({ name: "is_featured", type: "boolean", default: false })
  isFeatured!: boolean;
  @Column({ name: "trailer_url", type: "text", nullable: true }) trailerUrl!:
    string | null;
  @Column({ name: "trailer_file_id", type: "uuid", nullable: true })
  trailerFileId!: string | null;
  @Column({ name: "imdb_id", type: "varchar", length: 16, nullable: true })
  imdbId!: string | null;
  @Column({ name: "tmdb_id", type: "varchar", length: 24, nullable: true })
  tmdbId!: string | null;
  @Column({ name: "license_note", type: "text", nullable: true }) licenseNote!:
    string | null;
  @Column({ name: "license_expires_at", type: "timestamptz", nullable: true })
  licenseExpiresAt!: Date | null;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @ManyToMany(() => Genre)
  @JoinTable({
    name: "media_genres",
    joinColumn: { name: "media_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "genre_id", referencedColumnName: "id" },
  })
  genres!: Genre[];
  @ManyToMany(() => Tag)
  @JoinTable({
    name: "media_tags",
    joinColumn: { name: "media_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "tag_id", referencedColumnName: "id" },
  })
  tags!: Tag[];
}

@Entity("tags")
export class Tag {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 120, unique: true }) slug!: string;
}

@Entity("tag_translations")
@Unique("UQ_tag_translation_locale", ["tagId", "locale"])
export class TagTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "tag_id", type: "uuid" }) tagId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 120 }) name!: string;
}

@Entity("people")
export class Person {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "photo_file_id", type: "uuid", nullable: true })
  photoFileId!: string | null;
}

@Entity("person_translations")
@Unique("UQ_person_translation_locale", ["personId", "locale"])
export class PersonTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "person_id", type: "uuid" }) personId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 180 }) name!: string;
}

@Entity("media_people")
@Unique("UQ_media_person_role", [
  "mediaId",
  "personId",
  "role",
  "characterName",
])
export class MediaPerson {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ name: "person_id", type: "uuid" }) personId!: string;
  @Column({ type: "enum", enum: PersonRole, enumName: "media_person_role" })
  role!: PersonRole;
  @Column({ name: "character_name", type: "varchar", length: 180, default: "" })
  characterName!: string;
  @Column({ name: "sort_order", type: "integer", default: 0 })
  sortOrder!: number;
}

@Entity("media_images")
export class MediaImage {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "media_id", type: "uuid", nullable: true }) mediaId!:
    string | null;
  @Column({ name: "episode_id", type: "uuid", nullable: true }) episodeId!:
    string | null;
  @Column({ name: "file_id", type: "uuid" }) fileId!: string;
  @Column({ type: "enum", enum: MediaImageKind, enumName: "media_image_kind" })
  kind!: MediaImageKind;
  @Column({ name: "sort_order", type: "integer", default: 0 })
  sortOrder!: number;
  @DeleteDateColumn({ name: "deleted_at", type: "timestamptz", nullable: true })
  deletedAt!: Date | null;
}

@Entity("media_image_translations")
@Unique("UQ_media_image_translation_locale", ["imageId", "locale"])
export class MediaImageTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "image_id", type: "uuid" }) imageId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 255 }) caption!: string;
}

@Entity("collections")
export class Collection {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ type: "varchar", length: 120, unique: true }) slug!: string;
  @Column({ name: "is_public", type: "boolean", default: false })
  isPublic!: boolean;
  @Column({ name: "sort_order", type: "integer", default: 0 })
  sortOrder!: number;
}

@Entity("collection_translations")
@Unique("UQ_collection_translation_locale", ["collectionId", "locale"])
export class CollectionTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "collection_id", type: "uuid" }) collectionId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 180 }) title!: string;
  @Column({ type: "text" }) description!: string;
}

@Entity("collection_media")
@Unique("UQ_collection_media", ["collectionId", "mediaId"])
export class CollectionMedia {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "collection_id", type: "uuid" }) collectionId!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ name: "sort_order", type: "integer" }) sortOrder!: number;
}

@Entity("media_translations")
@Unique("UQ_media_translation_locale", ["mediaId", "locale"])
export class MediaTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 255 }) title!: string;
  @Column({ type: "text" }) description!: string;
}

@Entity("genre_translations")
@Unique("UQ_genre_translation_locale", ["genreId", "locale"])
export class GenreTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "genre_id", type: "uuid" }) genreId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 120 }) name!: string;
}

@Entity("seasons")
@Unique("UQ_season_media_number", ["mediaId", "number"])
export class Season {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ type: "integer" }) number!: number;
}

@Entity("episodes")
@Unique("UQ_episode_season_number", ["seasonId", "number"])
export class Episode {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @CreateDateColumn({ name: "created_at", type: "timestamptz" }) createdAt!: Date;
  @Column({ name: "season_id", type: "uuid" }) seasonId!: string;
  @Column({ type: "integer" }) number!: number;
  @Column({ name: "file_id", type: "uuid" }) fileId!: string;
  @Column({ name: "duration_sec", type: "integer", nullable: true })
  durationSec!: number | null;
}

@Entity("episode_translations")
@Unique("UQ_episode_translation_locale", ["episodeId", "locale"])
export class EpisodeTranslation {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "episode_id", type: "uuid" }) episodeId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 255 }) title!: string;
  @Column({ type: "text" }) description!: string;
}

@Entity("subtitles")
export class Subtitle {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "media_id", type: "uuid", nullable: true }) mediaId!:
    string | null;
  @Column({ name: "episode_id", type: "uuid", nullable: true }) episodeId!:
    string | null;
  @Column({ name: "file_id", type: "uuid" }) fileId!: string;
  @Column({ type: "enum", enum: UserLocale, enumName: "user_locale" })
  locale!: UserLocale;
  @Column({ type: "varchar", length: 120 }) label!: string;
}

@Entity("favorites")
@Unique("UQ_favorite_user_media", ["userId", "mediaId"])
export class Favorite {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
}

@Entity("watch_progress")
@Index("UQ_watch_progress_movie", ["userId", "mediaId"], {
  unique: true,
  where: '"episode_id" IS NULL',
})
@Index("UQ_watch_progress_episode", ["userId", "mediaId", "episodeId"], {
  unique: true,
  where: '"episode_id" IS NOT NULL',
})
export class WatchProgress {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ name: "episode_id", type: "uuid", nullable: true }) episodeId!:
    string | null;
  @Column({ name: "position_sec", type: "integer" }) positionSec!: number;
  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
