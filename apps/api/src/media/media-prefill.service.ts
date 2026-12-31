import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { FileStatus } from "@streamvault/shared";
import { DataSource } from "typeorm";
import { FileEntity } from "../files/file.entity";
import { VideoJobsService } from "../jobs/video-jobs.service";
import { Media } from "./media.entities";
import { needsVideoProbe } from "../jobs/probe-metadata";
import { prefillFromFile, uniqueMediaSlug } from "./media-prefill";

@Injectable()
export class MediaPrefillService {
  constructor(@Inject(DataSource) private readonly db: DataSource, @Inject(VideoJobsService) private readonly videoJobs: VideoJobsService) {}

  async slugCheck(slug: string, excludeId?: string) {
    const existing = await this.db.getRepository(Media).findOne({ where: { slug }, withDeleted: true });
    return { slug, available: !existing || existing.id === excludeId };
  }

  async forFile(id: string) {
    const file = await this.db.getRepository(FileEntity).findOneBy({ id });
    if (!file || !file.mime.startsWith("video/")) throw new NotFoundException("Video file not found");
    const fields = prefillFromFile(file, new Date());
    const title = String(fields.originalTitle?.value ?? "");
    const year = typeof fields.year?.value === "number" ? fields.year.value : null;
    const slug = await uniqueMediaSlug(title, file.name, year,
      async (candidate) => (await this.slugCheck(candidate)).available === false);
    fields.slug = { value: slug, source: fields.originalTitle?.source ?? "fileName", confidence: fields.originalTitle?.confidence ?? 0.5 };
    const needsProbe = needsVideoProbe(file.metadata ?? {});
    if (needsProbe && file.status === FileStatus.Ready) await this.videoJobs.enqueue(file.id);
    return { status: file.status !== FileStatus.Ready || needsProbe ? "pending" : "ready", fileId: file.id, fields };
  }
}
