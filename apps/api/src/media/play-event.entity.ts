import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from "typeorm";

@Entity("play_events")
@Index("IDX_play_events_started", ["startedAt"])
@Index("IDX_play_events_media_started", ["mediaId", "startedAt"])
export class PlayEvent {
  @PrimaryGeneratedColumn("uuid") id!: string;
  @Column({ name: "user_id", type: "uuid" }) userId!: string;
  @Column({ name: "media_id", type: "uuid" }) mediaId!: string;
  @Column({ name: "episode_id", type: "uuid", nullable: true }) episodeId!:
    string | null;
  @CreateDateColumn({ name: "started_at", type: "timestamptz" })
  startedAt!: Date;
}
