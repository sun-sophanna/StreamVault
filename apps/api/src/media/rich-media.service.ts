import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { FileStatus, UserLocale } from "@streamvault/shared";
import { DataSource, In } from "typeorm";
import { FileEntity } from "../files/file.entity";
import {
  CaptionDto,
  CollectionDto,
  CollectionTranslationDto,
  MediaImageDto,
  MediaPersonDto,
  PersonDto,
  TagDto,
  UpdateCollectionDto,
} from "./media.dto";
import {
  Collection,
  CollectionMedia,
  CollectionTranslation,
  Episode,
  Media,
  MediaImage,
  MediaImageTranslation,
  MediaPerson,
  Person,
  PersonTranslation,
  Tag,
  TagTranslation,
} from "./media.entities";
import { MediaService } from "./media.service";

@Injectable()
export class RichMediaService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(MediaService) private readonly mediaService: MediaService,
  ) {}
  private get media() {
    return this.db.getRepository(Media);
  }
  private get episodes() {
    return this.db.getRepository(Episode);
  }
  private get tags() {
    return this.db.getRepository(Tag);
  }
  private get tagTranslations() {
    return this.db.getRepository(TagTranslation);
  }
  private get people() {
    return this.db.getRepository(Person);
  }
  private get personTranslations() {
    return this.db.getRepository(PersonTranslation);
  }
  private get credits() {
    return this.db.getRepository(MediaPerson);
  }
  private get images() {
    return this.db.getRepository(MediaImage);
  }
  private get imageTranslations() {
    return this.db.getRepository(MediaImageTranslation);
  }
  private get collections() {
    return this.db.getRepository(Collection);
  }
  private get collectionTranslations() {
    return this.db.getRepository(CollectionTranslation);
  }
  private get collectionMedia() {
    return this.db.getRepository(CollectionMedia);
  }

  private pick<T extends { locale: UserLocale }>(
    rows: T[],
    locale: UserLocale,
  ) {
    return (
      rows.find((row) => row.locale === locale) ??
      rows.find((row) => row.locale === UserLocale.English)
    );
  }
  private async requireMedia(id: string) {
    if (!(await this.media.existsBy({ id })))
      throw new NotFoundException("Media not found");
  }
  private async requireEpisode(id: string) {
    if (!(await this.episodes.existsBy({ id })))
      throw new NotFoundException("Episode not found");
  }
  private async requireImage(id: string) {
    const image = await this.images.findOneBy({ id });
    if (!image) throw new NotFoundException("Image not found");
    return image;
  }
  private async requireCollection(id: string) {
    const collection = await this.collections.findOneBy({ id });
    if (!collection) throw new NotFoundException("Collection not found");
    return collection;
  }
  private async requireReadyImage(id: string) {
    const file = await this.db
      .getRepository(FileEntity)
      .findOneBy({ id, status: FileStatus.Ready });
    if (!file?.mime.startsWith("image/"))
      throw new BadRequestException("Ready image file required");
  }

  private async requireReadyClip(id: string) {
    const file = await this.db.getRepository(FileEntity).findOneBy({ id, status: FileStatus.Ready });
    if (!file?.mime.startsWith("video/") || file.durationSec === null || file.durationSec <= 0 || file.durationSec > 300)
      throw new BadRequestException("Ready video clip of at most five minutes required");
  }

  async listTags(locale: UserLocale, admin = false) {
    const tags = await this.tags.find({ order: { slug: "ASC" } });
    const translations = tags.length
      ? await this.tagTranslations.findBy({
          tagId: In(tags.map((tag) => tag.id)),
        })
      : [];
    return tags.map((tag) => ({
      ...tag,
      name:
        this.pick(
          translations.filter((row) => row.tagId === tag.id),
          locale,
        )?.name ?? tag.slug,
      ...(admin
        ? { translations: translations.filter((row) => row.tagId === tag.id) }
        : {}),
    }));
  }
  async createTag(dto: TagDto) {
    if (await this.tags.existsBy({ slug: dto.slug }))
      throw new ConflictException("Tag slug already exists");
    return this.tags.save(this.tags.create({ slug: dto.slug }));
  }
  async updateTag(id: string, dto: TagDto) {
    if (!(await this.tags.existsBy({ id })))
      throw new NotFoundException("Tag not found");
    const other = await this.tags.findOneBy({ slug: dto.slug });
    if (other && other.id !== id)
      throw new ConflictException("Tag slug already exists");
    await this.tags.update(id, { slug: dto.slug });
    return this.tags.findOneByOrFail({ id });
  }
  async deleteTag(id: string) {
    if (!(await this.tags.existsBy({ id })))
      throw new NotFoundException("Tag not found");
    await this.tags.delete(id);
  }
  async setTagTranslation(id: string, locale: UserLocale, name: string) {
    if (!(await this.tags.existsBy({ id })))
      throw new NotFoundException("Tag not found");
    const existing = await this.tagTranslations.findOneBy({
      tagId: id,
      locale,
    });
    return this.tagTranslations.save(
      existing
        ? { ...existing, name }
        : this.tagTranslations.create({ tagId: id, locale, name }),
    );
  }
  async setMediaTags(mediaId: string, ids: string[]) {
    const media = await this.media.findOne({
      where: { id: mediaId },
      relations: { tags: true },
    });
    if (!media) throw new NotFoundException("Media not found");
    const tags = ids.length ? await this.tags.findBy({ id: In(ids) }) : [];
    if (tags.length !== ids.length)
      throw new BadRequestException("Tag not found");
    media.tags = tags;
    await this.media.save(media);
    return tags;
  }
  async tagsForMedia(mediaId: string, locale: UserLocale) {
    const media = await this.media.findOne({
      where: { id: mediaId },
      relations: { tags: true },
    });
    if (!media) throw new NotFoundException("Media not found");
    const rows = media.tags.length
      ? await this.tagTranslations.findBy({
          tagId: In(media.tags.map((tag) => tag.id)),
        })
      : [];
    return media.tags.map((tag) => ({
      id: tag.id,
      slug: tag.slug,
      name:
        this.pick(
          rows.filter((row) => row.tagId === tag.id),
          locale,
        )?.name ?? tag.slug,
    }));
  }

  async listPeople(locale: UserLocale, admin = false) {
    const people = await this.people.find({ order: { id: "ASC" } });
    const rows = people.length
      ? await this.personTranslations.findBy({
          personId: In(people.map((person) => person.id)),
        })
      : [];
    return people.map((person) => ({
      ...person,
      name:
        this.pick(
          rows.filter((row) => row.personId === person.id),
          locale,
        )?.name ?? "",
      ...(admin
        ? { translations: rows.filter((row) => row.personId === person.id) }
        : {}),
    }));
  }
  async createPerson(dto: PersonDto) {
    if (dto.photoFileId) await this.requireReadyImage(dto.photoFileId);
    return this.people.save(
      this.people.create({ photoFileId: dto.photoFileId ?? null }),
    );
  }
  async updatePerson(id: string, dto: PersonDto) {
    if (!(await this.people.existsBy({ id })))
      throw new NotFoundException("Person not found");
    if (dto.photoFileId) await this.requireReadyImage(dto.photoFileId);
    await this.people.update(id, dto);
    return this.people.findOneByOrFail({ id });
  }
  async deletePerson(id: string) {
    if (!(await this.people.existsBy({ id })))
      throw new NotFoundException("Person not found");
    if (await this.credits.existsBy({ personId: id }))
      throw new ConflictException("Remove credits before deleting this person");
    await this.people.delete(id);
  }
  async setPersonTranslation(id: string, locale: UserLocale, name: string) {
    if (!(await this.people.existsBy({ id })))
      throw new NotFoundException("Person not found");
    const existing = await this.personTranslations.findOneBy({
      personId: id,
      locale,
    });
    return this.personTranslations.save(
      existing
        ? { ...existing, name }
        : this.personTranslations.create({ personId: id, locale, name }),
    );
  }
  async setCredits(mediaId: string, credits: MediaPersonDto[]) {
    await this.requireMedia(mediaId);
    const ids = [...new Set(credits.map((credit) => credit.personId))];
    if (
      ids.length &&
      (await this.people.countBy({ id: In(ids) })) !== ids.length
    )
      throw new BadRequestException("Person not found");
    await this.db.transaction(async (manager) => {
      await manager.delete(MediaPerson, { mediaId });
      if (credits.length)
        await manager.save(
          MediaPerson,
          credits.map((credit, index) =>
            manager.create(MediaPerson, {
              mediaId,
              personId: credit.personId,
              role: credit.role,
              characterName: credit.characterName ?? "",
              sortOrder: credit.sortOrder ?? index,
            }),
          ),
        );
    });
    return this.creditsForMedia(mediaId, UserLocale.English);
  }
  async creditsForMedia(mediaId: string, locale: UserLocale) {
    const credits = await this.credits.find({
      where: { mediaId },
      order: { sortOrder: "ASC", id: "ASC" },
    });
    const ids = [...new Set(credits.map((row) => row.personId))];
    const people = ids.length ? await this.people.findBy({ id: In(ids) }) : [];
    const names = ids.length
      ? await this.personTranslations.findBy({ personId: In(ids) })
      : [];
    return credits.map((credit) => ({
      ...credit,
      person: {
        id: credit.personId,
        photoFileId:
          people.find((person) => person.id === credit.personId)?.photoFileId ??
          null,
        name:
          this.pick(
            names.filter((row) => row.personId === credit.personId),
            locale,
          )?.name ?? "",
      },
    }));
  }

  async gallery(
    owner: "media" | "episode",
    id: string,
    locale: UserLocale,
    admin = false,
  ) {
    const where = owner === "media" ? { mediaId: id } : { episodeId: id };
    const images = await this.images.find({
      where,
      order: { sortOrder: "ASC", id: "ASC" },
    });
    const rows = images.length
      ? await this.imageTranslations.findBy({
          imageId: In(images.map((image) => image.id)),
        })
      : [];
    const files = images.length ? await this.db.getRepository(FileEntity).findBy({ id: In(images.map((image) => image.fileId)) }) : [];
    const fileById = new Map(files.map((file) => [file.id, file]));
    return images.map((image) => ({
      ...image,
      thumbnailUrl: fileById.get(image.fileId)?.thumbnailFileId ? `/files/${image.fileId}/thumbnail` : image.kind === "video" ? null : `/files/${image.fileId}/image`,
      blurhash: fileById.get(image.fileId)?.metadata?.blurhash ?? null,
      width: fileById.get(image.fileId)?.width ?? null,
      height: fileById.get(image.fileId)?.height ?? null,
      durationSec: fileById.get(image.fileId)?.durationSec ?? null,
      caption:
        this.pick(
          rows.filter((row) => row.imageId === image.id),
          locale,
        )?.caption ?? "",
      ...(admin
        ? { translations: rows.filter((row) => row.imageId === image.id) }
        : {}),
    }));
  }
  async addImage(owner: "media" | "episode", id: string, dto: MediaImageDto) {
    if (owner === "media") await this.requireMedia(id);
    else await this.requireEpisode(id);
    if (dto.kind === "video") await this.requireReadyClip(dto.fileId);
    else await this.requireReadyImage(dto.fileId);
    const where = owner === "media" ? { mediaId: id } : { episodeId: id };
    return this.db.transaction(async (manager) => {
      if (owner === "media") await manager.getRepository(Media).findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
      else await manager.getRepository(Episode).findOne({ where: { id }, lock: { mode: "pessimistic_write" } });
      const repository = manager.getRepository(MediaImage);
      const last = await repository.findOne({ where, order: { sortOrder: "DESC" } });
      return repository.save(repository.create({
        mediaId: owner === "media" ? id : null,
        episodeId: owner === "episode" ? id : null,
        fileId: dto.fileId,
        kind: dto.kind,
        sortOrder: dto.sortOrder ?? (last?.sortOrder ?? -1) + 1,
      }));
    });
  }
  async deleteImage(id: string) {
    await this.requireImage(id);
    await this.images.softDelete(id);
  }
  async restoreImage(id: string) {
    const image = await this.images.findOne({ where: { id }, withDeleted: true });
    if (!image) throw new NotFoundException("Image not found");
    await this.images.restore(id);
    return image;
  }
  async setCaption(id: string, locale: UserLocale, dto: CaptionDto) {
    await this.requireImage(id);
    const existing = await this.imageTranslations.findOneBy({
      imageId: id,
      locale,
    });
    return this.imageTranslations.save(
      existing
        ? { ...existing, caption: dto.caption }
        : this.imageTranslations.create({
            imageId: id,
            locale,
            caption: dto.caption,
          }),
    );
  }
  async reorderGallery(owner: "media" | "episode", id: string, ids: string[]) {
    if (owner === "media") await this.requireMedia(id);
    else await this.requireEpisode(id);
    const where = owner === "media" ? { mediaId: id } : { episodeId: id };
    await this.db.transaction(async (manager) => {
      const rows = await manager.getRepository(MediaImage).findBy(where);
      if (
        rows.length !== ids.length ||
        new Set(ids).size !== ids.length ||
        rows.some((row) => !ids.includes(row.id))
      )
        throw new BadRequestException(
          "Reorder must include every image for this owner exactly once",
        );
      for (const [index, imageId] of ids.entries())
        await manager.update(MediaImage, { id: imageId }, { sortOrder: index });
    });
    return this.gallery(owner, id, UserLocale.English, true);
  }

  async listCollections(locale: UserLocale, admin = false) {
    const collections = await this.collections.find({
      where: admin ? {} : { isPublic: true },
      order: { sortOrder: "ASC", slug: "ASC" },
    });
    const rows = collections.length
      ? await this.collectionTranslations.findBy({
          collectionId: In(collections.map((item) => item.id)),
        })
      : [];
    return collections.map((item) => ({
      ...item,
      title:
        this.pick(
          rows.filter((row) => row.collectionId === item.id),
          locale,
        )?.title ?? item.slug,
      description:
        this.pick(
          rows.filter((row) => row.collectionId === item.id),
          locale,
        )?.description ?? "",
      ...(admin
        ? { translations: rows.filter((row) => row.collectionId === item.id) }
        : {}),
    }));
  }
  async collectionBySlug(slug: string, locale: UserLocale) {
    const collection = await this.collections.findOneBy({
      slug,
      isPublic: true,
    });
    if (!collection) throw new NotFoundException("Collection not found");
    return this.collectionDetail(collection.id, locale);
  }
  async collectionDetail(id: string, locale: UserLocale, admin = false) {
    const collection = await this.requireCollection(id);
    if (!admin && !collection.isPublic)
      throw new NotFoundException("Collection not found");
    const translations = await this.collectionTranslations.findBy({
      collectionId: id,
    });
    const entries = await this.collectionMedia.find({
      where: { collectionId: id },
      order: { sortOrder: "ASC", id: "ASC" },
    });
    return {
      ...collection,
      title: this.pick(translations, locale)?.title ?? collection.slug,
      description: this.pick(translations, locale)?.description ?? "",
      media: await this.mediaService.collection(
        entries.map((entry) => entry.mediaId),
        locale,
      ),
      ...(admin ? { translations, entries } : {}),
    };
  }
  async createCollection(dto: CollectionDto) {
    if (await this.collections.existsBy({ slug: dto.slug }))
      throw new ConflictException("Collection slug already exists");
    return this.collections.save(
      this.collections.create({
        slug: dto.slug,
        isPublic: dto.isPublic ?? false,
        sortOrder: dto.sortOrder ?? 0,
      }),
    );
  }
  async updateCollection(id: string, dto: UpdateCollectionDto) {
    await this.requireCollection(id);
    if (dto.slug) {
      const other = await this.collections.findOneBy({ slug: dto.slug });
      if (other && other.id !== id)
        throw new ConflictException("Collection slug already exists");
    }
    await this.collections.update(id, dto);
    return this.requireCollection(id);
  }
  async deleteCollection(id: string) {
    await this.requireCollection(id);
    await this.collections.delete(id);
  }
  async setCollectionTranslation(
    id: string,
    locale: UserLocale,
    dto: CollectionTranslationDto,
  ) {
    await this.requireCollection(id);
    const existing = await this.collectionTranslations.findOneBy({
      collectionId: id,
      locale,
    });
    return this.collectionTranslations.save(
      existing
        ? { ...existing, ...dto }
        : this.collectionTranslations.create({
            collectionId: id,
            locale,
            ...dto,
          }),
    );
  }
  async setCollectionMedia(id: string, ids: string[]) {
    await this.requireCollection(id);
    if (
      ids.length &&
      (await this.media.countBy({ id: In(ids) })) !== ids.length
    )
      throw new BadRequestException("Media not found");
    await this.db.transaction(async (manager) => {
      await manager.delete(CollectionMedia, { collectionId: id });
      if (ids.length)
        await manager.save(
          CollectionMedia,
          ids.map((mediaId, index) =>
            manager.create(CollectionMedia, {
              collectionId: id,
              mediaId,
              sortOrder: index,
            }),
          ),
        );
    });
    return this.collectionDetail(id, UserLocale.English, true);
  }
}
