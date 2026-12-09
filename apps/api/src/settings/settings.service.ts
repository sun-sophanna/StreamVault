import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import {
  defaultSiteSettings,
  FileStatus,
  type SiteConfig,
  type SiteSettingsGroup,
  type SiteSettingsGroups,
} from "@streamvault/shared";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { DataSource, In, Repository } from "typeorm";
import { AuditLog } from "../audit/audit-log.entity";
import { FileEntity } from "../files/file.entity";
import { groupDtoClasses } from "./settings.dto";
import { SiteSetting } from "./site-setting.entity";

@Injectable()
export class SettingsService {
  private publicCache?: { until: number; value: Promise<SiteConfig> };
  constructor(
    @InjectRepository(SiteSetting)
    private readonly settings: Repository<SiteSetting>,
    @InjectRepository(FileEntity)
    private readonly files: Repository<FileEntity>,
    @Inject(DataSource) private readonly database: DataSource,
  ) {}

  isGroup(value: string): value is SiteSettingsGroup {
    return Object.hasOwn(groupDtoClasses, value);
  }

  async publicConfig(): Promise<SiteConfig> {
    if (this.publicCache && this.publicCache.until > Date.now())
      return this.publicCache.value;
    const value = this.loadConfig();
    this.publicCache = { until: Date.now() + 60_000, value };
    return value;
  }

  async getGroup(
    group: string,
  ): Promise<{
    group: SiteSettingsGroup;
    version: number;
    value: SiteSettingsGroups[SiteSettingsGroup];
  }> {
    if (!this.isGroup(group))
      throw new NotFoundException("Settings group not found");
    const config = await this.loadConfig();
    return { group, version: config.version, value: config.groups[group] };
  }

  async registrationOpen(): Promise<boolean> {
    return (await this.publicConfig()).groups.access.registrationOpen;
  }

  async update(
    group: string,
    version: number,
    value: Record<string, unknown>,
    actorId: string,
  ) {
    if (!this.isGroup(group))
      throw new NotFoundException("Settings group not found");
    const dtoClass: new () => object = groupDtoClasses[group];
    const dto = plainToInstance(dtoClass, value);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
    });
    if (errors.length)
      throw new BadRequestException(
        errors.flatMap((error) => Object.values(error.constraints ?? {})),
      );
    this.checkCrossFields(group, value);
    if (group === "branding") await this.checkBrandingFiles(value);

    const updated = await this.database.transaction(async (manager) => {
      await manager
        .createQueryBuilder()
        .insert()
        .into(SiteSetting)
        .values({ id: 1, version: 1, groups: defaultSiteSettings })
        .orIgnore()
        .execute();
      const setting = await manager
        .getRepository(SiteSetting)
        .createQueryBuilder("setting")
        .setLock("pessimistic_write")
        .where("setting.id = 1")
        .getOneOrFail();
      if (setting.version !== version)
        throw new ConflictException("Settings changed since you opened them");
      setting.groups = {
        ...defaultSiteSettings,
        ...setting.groups,
        [group]: value,
      } as SiteSettingsGroups;
      setting.version += 1;
      await manager.save(setting);
      await manager.save(
        AuditLog,
        manager.create(AuditLog, {
          actorId,
          action: "settings.update",
          targetType: "settings",
          targetId: null,
          details: { group, version: setting.version },
        }),
      );
      return { group, version: setting.version, value: setting.groups[group] };
    });
    this.publicCache = undefined;
    return updated;
  }

  private async loadConfig(): Promise<SiteConfig> {
    const setting = await this.settings.findOneBy({ id: 1 });
    return setting
      ? {
          version: setting.version,
          groups: { ...defaultSiteSettings, ...setting.groups },
        }
      : { version: 1, groups: defaultSiteSettings };
  }

  private checkCrossFields(
    group: SiteSettingsGroup,
    value: Record<string, unknown>,
  ): void {
    if (group === "branding" && !String(value.siteName ?? "").trim())
      throw new BadRequestException("Site name is required");
    if (group === "languages") {
      const enabled = value.enabled as string[];
      if (
        new Set(enabled).size !== enabled.length ||
        !enabled.includes(String(value.defaultLanguage))
      )
        throw new BadRequestException(
          "Default language must be enabled and languages must be unique",
        );
    }
    if (group === "home") {
      const sections = value.sections as Array<{ id: string }>;
      if (
        new Set(sections.map((section) => section.id)).size !== sections.length
      )
        throw new BadRequestException("Section IDs must be unique");
    }
    if (group === "menu") {
      const links = value.links as Array<{
        id: string;
        href: string;
        external: boolean;
      }>;
      if (
        new Set(links.map((link) => link.id)).size !== links.length ||
        links.some((link) => link.external !== link.href.startsWith("https://"))
      )
        throw new BadRequestException(
          "Menu links must have unique IDs and valid destinations",
        );
    }
    if (group === "access") {
      const announcement = value.announcement as {
        startsAt: string | null;
        endsAt: string | null;
      };
      if (
        announcement.startsAt &&
        announcement.endsAt &&
        announcement.startsAt > announcement.endsAt
      )
        throw new BadRequestException("Announcement end must follow start");
    }
  }

  private async checkBrandingFiles(
    value: Record<string, unknown>,
  ): Promise<void> {
    const ids = ["logoLight", "logoDark", "favicon", "ogImage"]
      .map((key) => value[key])
      .filter((id): id is string => typeof id === "string");
    if (!ids.length) return;
    const files = await this.files.findBy({ id: In(ids) });
    if (
      files.length !== new Set(ids).size ||
      files.some(
        (file) =>
          file.status !== FileStatus.Ready || !file.mime.startsWith("image/"),
      )
    )
      throw new BadRequestException(
        "Brand assets must be ready images from the file library",
      );
  }
}
