import { MediaType, UserLocale } from "@streamvault/shared";
import {
  Column,
  CreateDateColumn,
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
}

@Entity("media")
export class Media {
  @PrimaryGeneratedColumn("uuid") id!: string;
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
  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt!: Date;
  @ManyToMany(() => Genre)
  @JoinTable({
    name: "media_genres",
    joinColumn: { name: "media_id", referencedColumnName: "id" },
    inverseJoinColumn: { name: "genre_id", referencedColumnName: "id" },
  })
  genres!: Genre[];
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
