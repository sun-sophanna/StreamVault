import { createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pipeline } from "node:stream/promises";
import { randomBytes } from "node:crypto";
import { BadRequestException, Inject, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { FileSource, FileStatus } from "@streamvault/shared";
import bigInt from "big-integer";
import { Api } from "teleproto";
import { CustomFile } from "teleproto/client/uploads";
import { DataSource, In } from "typeorm";
import { AuditService } from "../audit/audit.service";
import { FileEntity } from "../files/file.entity";
import { UploadSession } from "../files/upload-session.entity";
import { SettingsService } from "../settings/settings.service";
import { MediaIndexService } from "../telegram/media-index.service";
import { TelegramImportService } from "../telegram/telegram-import.service";
import { mediaFromMessage } from "../telegram/telegram-media";
import { TelegramService } from "../telegram/telegram.service";
import { AlbumCategory, AlbumCategoryMap, AlbumEntity, AlbumItem, AlbumModel } from "./album.entities";
import { telegramAbout, telegramCaption, telegramName } from "./telegram-sync-format";
import { AlbumImageVariantsQueue } from "./album-image-variants.queue";

type SyncSettings = Awaited<ReturnType<SettingsService["publicConfig"]>>["groups"]["telegramSync"];
type PullResult = { added: number; skipped: number; failed: number };

@Injectable()
export class TelegramSyncService {
  constructor(
    @Inject(DataSource) private readonly db: DataSource,
    @Inject(TelegramService) private readonly telegram: TelegramService,
    @Inject(TelegramImportService) private readonly imports: TelegramImportService,
    @Inject(MediaIndexService) private readonly index: MediaIndexService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(AlbumImageVariantsQueue) private readonly variants: AlbumImageVariantsQueue,
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(ConfigService) private readonly config: ConfigService,
  ) {}

  private websiteLink(path: string): string {
    return new URL(path, this.config.get<string>("WEB_PUBLIC_URL") ?? this.config.getOrThrow<string>("CORS_ORIGIN")).toString();
  }

  private async options(): Promise<SyncSettings> {
    return (await this.settings.publicConfig()).groups.telegramSync;
  }

  private async captionLimit(): Promise<number> {
    const client = await this.telegram.getMtprotoClient();
    try {
      const config = await this.telegram.retry(() => client.invoke(new Api.help.GetConfig()));
      return Math.max(1, config.captionLengthMax || 1024);
    } catch {
      return 1024;
    }
  }

  private inputGroup(model: AlbumModel): Api.InputPeerChannel {
    if (!model.telegramChatId || !model.telegramAccessHash) throw new NotFoundException("Model Telegram group is not linked");
    return new Api.InputPeerChannel({ channelId: bigInt(model.telegramChatId), accessHash: bigInt(model.telegramAccessHash) });
  }

  async modelFolders(): Promise<Array<{ id: number; title: string; emoji: string | null }>> {
    const client = await this.telegram.getMtprotoClient();
    const result = await this.telegram.retry(() => client.invoke(new Api.messages.GetDialogFilters()));
    return result.filters.filter((filter): filter is Api.DialogFilter => filter instanceof Api.DialogFilter)
      .map((filter) => ({ id: filter.id, title: filter.title.text, emoji: filter.emoticon ?? null }));
  }

  private async organizeModel(model: AlbumModel, actorId: string | null): Promise<void> {
    const peer = this.inputGroup(model);
    const client = await this.telegram.getMtprotoClient();
    const response = await this.telegram.retry(() => client.invoke(new Api.messages.GetDialogFilters()));
    const filters = response.filters.filter((filter): filter is Api.DialogFilter => filter instanceof Api.DialogFilter);
    const samePeer = (value: Api.TypeInputPeer) => value instanceof Api.InputPeerChannel && value.channelId.toString() === model.telegramChatId;
    const selected = model.telegramFolderId == null ? null : filters.find((filter) => filter.id === model.telegramFolderId);
    if (model.telegramFolderId != null && !selected) throw new BadRequestException("Selected Telegram folder no longer exists");
    for (const filter of filters) {
      const wasApplied = filter.id === model.telegramAppliedFolderId;
      const isSelected = filter.id === model.telegramFolderId;
      if (!wasApplied && !isSelected) continue;
      const includePeers = filter.includePeers.filter((value) => !wasApplied || isSelected || !samePeer(value));
      if (isSelected && !includePeers.some(samePeer) && !filter.pinnedPeers.some(samePeer)) includePeers.push(peer);
      const excludePeers = isSelected ? filter.excludePeers.filter((value) => !samePeer(value)) : filter.excludePeers;
      if (includePeers.length === filter.includePeers.length && excludePeers.length === filter.excludePeers.length &&
        (!isSelected || filter.includePeers.some(samePeer) || filter.pinnedPeers.some(samePeer))) continue;
      const updated = new Api.DialogFilter({ id: filter.id, title: filter.title, emoticon: filter.emoticon, color: filter.color,
        contacts: filter.contacts, nonContacts: filter.nonContacts, groups: filter.groups, broadcasts: filter.broadcasts,
        bots: filter.bots, excludeMuted: filter.excludeMuted, excludeRead: filter.excludeRead,
        excludeArchived: filter.excludeArchived, titleNoanimate: filter.titleNoanimate,
        pinnedPeers: filter.pinnedPeers, includePeers, excludePeers });
      await this.telegram.retry(() => client.invoke(new Api.messages.UpdateDialogFilter({ id: filter.id, filter: updated })));
      if (actorId) await this.audit.record(actorId, "albums.telegram.folder.update", "album_model", model.id, { folderId: filter.id });
    }
    await this.telegram.retry(() => client.invoke(new Api.folders.EditPeerFolders({
      folderPeers: [new Api.InputFolderPeer({ peer, folderId: model.telegramArchive ? 1 : 0 })],
    })));
    if (actorId) await this.audit.record(actorId, "albums.telegram.archive.update", "album_model", model.id, { archived: model.telegramArchive });
    if (model.telegramAppliedFolderId !== model.telegramFolderId)
      await this.db.getRepository(AlbumModel).update(model.id, { telegramAppliedFolderId: model.telegramFolderId });
  }

  private async syncModelCover(model: AlbumModel, actorId: string | null): Promise<void> {
    if (!model.coverFileId || model.coverFileId === model.telegramCoverFileId && model.telegramCoverMessageId) return;
    const peer = this.inputGroup(model);
    const client = await this.telegram.getMtprotoClient();
    const messageId = await this.imageFile(model.coverFileId, async (file) => {
      if (!file) throw new BadRequestException("Model cover photo is unavailable in Telegram storage");
      const sent = await this.telegram.retry(() => client.sendFile(peer, { file, caption: telegramName(model.name), forceDocument: false }));
      return sent.id;
    });
    await this.db.getRepository(AlbumModel).update(model.id, { telegramCoverMessageId: messageId, telegramCoverFileId: model.coverFileId });
    if (actorId) await this.audit.record(actorId, "albums.telegram.cover.upload", "album_model", model.id, { messageId });
  }

  private async imageFile<T>(fileId: string | null, operation: (file: CustomFile | null) => Promise<T>): Promise<T> {
    if (!fileId) return operation(null);
    const file = await this.db.getRepository(FileEntity).findOneBy({ id: fileId });
    if (!file || file.status !== FileStatus.Ready || !file.mime.startsWith("image/") || !file.channelId || file.telegramMessageId == null)
      return operation(null);
    const size = Number(file.size);
    if (!Number.isSafeInteger(size) || size < 1 || size > 10 * 1024 * 1024) return operation(null);
    const directory = await mkdtemp(join(tmpdir(), "streamvault-album-card-"));
    const path = join(directory, file.name.endsWith(".png") ? "card.png" : "card.jpg");
    try {
      const stream = await this.telegram.downloadRange(file.channelId, file.telegramMessageId, 0, size - 1, file.telegramFileId, size);
      await pipeline(stream, createWriteStream(path));
      return operation(new CustomFile(file.name, size, path));
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }

  private async modelCaption(model: AlbumModel, options: SyncSettings): Promise<string> {
    const albums = await this.db.getRepository(AlbumEntity).findBy({ modelId: model.id });
    const maps = albums.length ? await this.db.getRepository(AlbumCategoryMap).findBy({ albumId: In(albums.map((album) => album.id)) }) : [];
    const categories = maps.length ? await this.db.getRepository(AlbumCategory).findBy({ id: In(maps.map((map) => map.categoryId)) }) : [];
    return telegramCaption([
      { label: "Name", value: model.name },
      { label: "Bio", value: model.bio },
    ], options.captionLanguages, await this.captionLimit(), [categories.map((item) => telegramName(item.name)).join(" · "), this.websiteLink(`/model/${model.slug}`)]);
  }

  private async albumCaption(album: AlbumEntity, options: SyncSettings): Promise<string> {
    const maps = await this.db.getRepository(AlbumCategoryMap).findBy({ albumId: album.id });
    const categories = maps.length ? await this.db.getRepository(AlbumCategory).findByIds(maps.map((row) => row.categoryId)) : [];
    const counts = await this.db.getRepository(AlbumItem).findBy({ albumId: album.id });
    const footer = [album.albumDate ?? "", categories.map((item) => telegramName(item.name)).join(" · "),
      `${counts.filter((item) => item.kind === "image").length} photos · ${counts.filter((item) => item.kind === "video").length} videos`, this.websiteLink(`/album/${album.slug}`)];
    return telegramCaption([{ label: "Title", value: album.title }, { label: "Description", value: album.description }],
      options.captionLanguages, await this.captionLimit(), footer);
  }

  private async sendCard(peer: Api.InputPeerChannel, fileId: string | null, caption: string, topicId?: number): Promise<number> {
    const client = await this.telegram.getMtprotoClient();
    const message = await this.imageFile(fileId, async (file) => file
      ? this.telegram.retry(() => client.sendFile(peer, { file, caption, parseMode: "md", forceDocument: false, replyTo: topicId, topMsgId: topicId }))
      : this.telegram.retry(() => client.sendMessage(peer, { message: caption, parseMode: "md", replyTo: topicId, topMsgId: topicId })));
    await this.telegram.retry(() => client.invoke(new Api.messages.UpdatePinnedMessage({ peer, id: message.id, silent: true })));
    return message.id;
  }

  private async updateCard(peer: Api.InputPeerChannel, messageId: number | null, previousFileId: string | null, fileId: string | null, caption: string, topicId?: number): Promise<number> {
    if (!messageId) return this.sendCard(peer, fileId, caption, topicId);
    const client = await this.telegram.getMtprotoClient();
    const existing = (await this.telegram.retry(() => client.getMessages(peer, { ids: messageId })))[0];
    if (!(existing instanceof Api.Message)) return this.sendCard(peer, fileId, caption, topicId);
    if (previousFileId !== fileId) {
      const replacement = await this.sendCard(peer, fileId, caption, topicId);
      await this.telegram.retry(() => client.invoke(new Api.messages.UpdatePinnedMessage({ peer, id: messageId, unpin: true })));
      return replacement;
    }
    if (existing.message !== caption.replaceAll("**", ""))
      await this.telegram.retry(() => client.editMessage(peer, { message: messageId, text: caption, parseMode: "md" }));
    return messageId;
  }

  async syncModel(modelId: string, actorId: string | null = null, force = false): Promise<void> {
    const repo = this.db.getRepository(AlbumModel);
    const model = await repo.findOneBy({ id: modelId });
    if (!model) throw new NotFoundException("Model not found");
    const options = await this.options();
    if (!options.enabled && !force) return;
    if (!model.telegramSyncEnabled && !force) return;
    if (model.contentRating === "mature" && !options.syncMature && !model.telegramSyncEnabled && !force) return;
    const client = await this.telegram.getMtprotoClient();
    let group: Api.Channel | undefined;
    if (model.telegramChatId) {
      try {
        const entity = await this.telegram.retry(() => client.getEntity(this.inputGroup(model)));
        if (entity instanceof Api.Channel) group = entity;
      } catch {
        const dialogs = await this.telegram.retry(() => client.getDialogs({ limit: 500 }));
        const found = dialogs.find((dialog) => dialog.entity instanceof Api.Channel && dialog.entity.id.toString() === model.telegramChatId);
        if (found?.entity instanceof Api.Channel) group = found.entity;
      }
    }
    if (group?.accessHash && group.accessHash.toString() !== model.telegramAccessHash) {
      model.telegramAccessHash = group.accessHash.toString();
      await repo.update(model.id, { telegramAccessHash: model.telegramAccessHash });
    }
    if (!group) {
      const created = await this.telegram.retry(() => client.invoke(new Api.channels.CreateChannel({
        title: telegramName(model.name), about: telegramAbout(model.bio, options.captionLanguages), megagroup: true, forum: true,
      })));
      group = "chats" in created ? created.chats.find((chat): chat is Api.Channel => chat instanceof Api.Channel) : undefined;
      if (!group?.accessHash) throw new ServiceUnavailableException("Telegram did not return the new group");
      await repo.update(model.id, { telegramChatId: group.id.toString(), telegramAccessHash: group.accessHash.toString() });
      model.telegramChatId = group.id.toString();
      model.telegramAccessHash = group.accessHash.toString();
      if (actorId) await this.audit.record(actorId, "albums.telegram.group.create", "album_model", model.id, { chatId: model.telegramChatId });
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    const peer = this.inputGroup(model);
    if (!group.forum)
      await this.telegram.retry(() => client.invoke(new Api.channels.ToggleForum({ channel: peer, enabled: true, tabs: false, sidebar: true })));
    if (group.title !== telegramName(model.name))
      await this.telegram.retry(() => client.invoke(new Api.channels.EditTitle({ channel: peer, title: telegramName(model.name) })));
    const full = await this.telegram.retry(() => client.invoke(new Api.channels.GetFullChannel({ channel: peer })));
    if (full.fullChat.about !== telegramAbout(model.bio, options.captionLanguages))
      await this.telegram.retry(() => client.invoke(new Api.messages.EditChatAbout({ peer, about: telegramAbout(model.bio, options.captionLanguages) })));
    if (model.avatarFileId && model.avatarFileId !== model.telegramCardFileId) await this.imageFile(model.avatarFileId, async (file) => {
      if (!file) return;
      const uploaded = await this.telegram.retry(() => client.uploadFile({ file, workers: 1 }));
      await this.telegram.retry(() => client.invoke(new Api.channels.EditPhoto({ channel: peer, photo: new Api.InputChatUploadedPhoto({ file: uploaded }) })));
    });
    const cardId = await this.updateCard(peer, model.telegramCardMessageId, model.telegramCardFileId, model.avatarFileId, await this.modelCaption(model, options));
    await this.syncModelCover(model, actorId);
    await this.organizeModel(model, actorId);
    await repo.update(model.id, { telegramCardMessageId: cardId, telegramCardFileId: model.avatarFileId,
      telegramSyncStatus: "synced", telegramSyncError: null, telegramSyncedAt: new Date() });
    if (actorId) await this.audit.record(actorId, "albums.telegram.group.sync", "album_model", model.id, { chatId: model.telegramChatId });
  }

  async syncAlbum(albumId: string, actorId: string | null = null, force = false): Promise<void> {
    const repo = this.db.getRepository(AlbumEntity);
    const album = await repo.findOneBy({ id: albumId });
    if (!album) throw new NotFoundException("Album not found");
    const options = await this.options();
    if (!options.enabled && !force) return;
    if (!album.telegramSyncEnabled && !force) return;
    if (album.rating === "mature" && !options.syncMature && !album.telegramSyncEnabled && !force) return;
    let model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
    if (!model.telegramChatId || model.telegramSyncStatus !== "synced") {
      await this.syncModel(album.modelId, actorId, true);
      model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
    } else {
      const checkClient = await this.telegram.getMtprotoClient();
      try { await this.telegram.retry(() => checkClient.getEntity(this.inputGroup(model))); }
      catch {
        await this.syncModel(album.modelId, actorId, true);
        model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
      }
    }
    const peer = this.inputGroup(model);
    const client = await this.telegram.getMtprotoClient();
    if (album.telegramTopicId) {
      let topic: Api.ForumTopic | undefined;
      try {
        const topics = await this.telegram.retry(() => client.invoke(new Api.messages.GetForumTopicsByID({ peer, topics: [album.telegramTopicId!] })));
        topic = topics instanceof Api.messages.ForumTopics ? topics.topics.find((item): item is Api.ForumTopic =>
          item instanceof Api.ForumTopic && item.id === album.telegramTopicId) : undefined;
      } catch (error) {
        if (!/TOPIC_ID_INVALID|TOPIC_DELETED|TOPIC_NOT_FOUND/i.test(String(error))) throw error;
      }
      if (!topic) {
        album.telegramTopicId = null;
        album.telegramCardMessageId = null;
      } else if (topic.title !== telegramName(album.title)) {
        await this.telegram.retry(() => client.invoke(new Api.messages.EditForumTopic({ peer, topicId: album.telegramTopicId!, title: telegramName(album.title) })));
      }
    }
    if (!album.telegramTopicId) {
      const created = await this.telegram.retry(() => client.invoke(new Api.messages.CreateForumTopic({
        peer, title: telegramName(album.title), randomId: bigInt(randomBytes(8).toString("hex"), 16),
      })));
      const update = "updates" in created ? created.updates.find((item): item is Api.UpdateNewChannelMessage =>
        item instanceof Api.UpdateNewChannelMessage && item.message instanceof Api.MessageService && item.message.action instanceof Api.MessageActionTopicCreate) : undefined;
      if (!(update?.message instanceof Api.MessageService)) throw new ServiceUnavailableException("Telegram did not return the new topic");
      album.telegramTopicId = update.message.id;
      await repo.update(album.id, { telegramTopicId: album.telegramTopicId, telegramCardMessageId: null });
      if (actorId) await this.audit.record(actorId, "albums.telegram.topic.create", "album", album.id, { topicId: album.telegramTopicId });
    }
    const cardId = await this.updateCard(peer, album.telegramCardMessageId, album.telegramCardFileId, album.coverFileId, await this.albumCaption(album, options), album.telegramTopicId);
    await repo.update(album.id, { telegramCardMessageId: cardId, telegramCardFileId: album.coverFileId,
      telegramSyncStatus: "synced", telegramSyncError: null, telegramSyncedAt: new Date() });
    if (actorId) await this.audit.record(actorId, "albums.telegram.topic.sync", "album", album.id, { topicId: album.telegramTopicId });
  }

  async uploadItemsToTopic(albumId: string, itemIds: string[], actorId: string | null): Promise<{ added: number; skipped: number }> {
    await this.syncAlbum(albumId, actorId, true);
    const album = await this.db.getRepository(AlbumEntity).findOneByOrFail({ id: albumId });
    if (!album.telegramTopicId) throw new ServiceUnavailableException("Telegram album topic is not ready");
    const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
    const peer = this.inputGroup(model);
    const client = await this.telegram.getMtprotoClient();
    const channel = await this.imports.ensureSource(await this.imports.resolveSource(model.telegramChatId!));
    const options = await this.options();
    const result = { added: 0, skipped: 0 };
    type PreparedItem = { item: AlbumItem; file: FileEntity; size: number; directory: string; path: string };
    const pending: PreparedItem[] = [];
    const sendPending = async (): Promise<void> => {
      if (!pending.length) return;
      const batch = pending.splice(0);
      try {
        const files = batch.map(({ file, size, path }) => new CustomFile(file.name, size, path));
        // teleproto's declaration says sendFile returns one Message, but its array path
        // calls SendMultiMedia and returns one Message per input in the same order.
        const response: unknown = await this.telegram.retry(() => client.sendFile(peer, {
          file: files.length === 1 ? files[0]! : files,
          forceDocument: options.sendAs === "document",
          replyTo: album.telegramTopicId!, topMsgId: album.telegramTopicId!,
        }));
        const messages = Array.isArray(response) ? response : [response];
        if (messages.length !== batch.length || !messages.every((message) => message instanceof Api.Message))
          throw new ServiceUnavailableException("Telegram did not return all uploaded messages");
        const stored = await this.telegram.retry(() => client.getMessages(peer, { ids: messages.map((message) => (message as Api.Message).id) }));
        if (stored.length !== messages.length || stored.some((message) => !(message instanceof Api.Message) ||
          !(message.replyTo instanceof Api.MessageReplyHeader) ||
          (message.replyTo.replyToTopId !== album.telegramTopicId && message.replyTo.replyToMsgId !== album.telegramTopicId))) {
          await this.telegram.retry(() => client.deleteMessages(peer, messages.map((message) => (message as Api.Message).id), { revoke: true }));
          throw new ServiceUnavailableException("Telegram placed album media outside its topic");
        }
        for (const [index, { item, file }] of batch.entries()) {
          const sent = messages[index] as Api.Message;
          const media = mediaFromMessage(sent);
          if (!media) throw new ServiceUnavailableException("Telegram did not return the uploaded media");
          const copied = await this.index.saveMedia({ channelId: channel.id, messageId: sent.id, media, source: FileSource.Upload,
            folderId: null, originalChatId: model.telegramChatId, originalMessageId: sent.id, isReference: true,
            forceNewReference: true });
          await this.db.getRepository(FileEntity).update(copied.file.id, { thumbnailFileId: file.thumbnailFileId,
            width: media.width ?? file.width, height: media.height ?? file.height, durationSec: media.durationSec ?? file.durationSec });
          await this.db.getRepository(AlbumItem).update(item.id, { fileId: copied.file.id, telegramChatId: model.telegramChatId,
            telegramMessageId: sent.id, telegramTopicId: album.telegramTopicId, telegramUniqueId: media.uniqueId });
          const ownUpload = await this.db.getRepository(UploadSession).existsBy({ albumId, fileId: file.id });
          if (ownUpload && file.id !== copied.file.id) {
            if (album.coverFileId === file.id) {
              await this.db.getRepository(AlbumEntity).update(albumId, { coverFileId: copied.file.id });
              album.coverFileId = copied.file.id;
            }
            const inUse = await this.db.getRepository(AlbumItem).existsBy({ fileId: file.id }) ||
              await this.db.getRepository(AlbumModel).existsBy([{ avatarFileId: file.id }, { coverFileId: file.id }]) ||
              await this.db.getRepository(AlbumEntity).existsBy({ coverFileId: file.id }) ||
              await this.db.getRepository(AlbumCategory).existsBy({ coverFileId: file.id }) ||
              await this.fileUsedOutsideAlbums(file.id);
            if (!inUse) {
              await this.telegram.deleteMessage(file.channelId!, file.telegramMessageId!);
              await this.db.getRepository(FileEntity).softDelete(file.id);
            }
          }
          if (item.kind === "image") await this.variants.enqueue(item.id);
          result.added++;
        }
      } finally {
        await Promise.all(batch.map(({ directory }) => rm(directory, { recursive: true, force: true })));
      }
    };
    try {
    for (const itemId of itemIds) {
      const item = await this.db.getRepository(AlbumItem).findOneBy({ id: itemId, albumId });
      if (!item) { result.skipped++; continue; }
      if (item.telegramChatId === model.telegramChatId && item.telegramTopicId === album.telegramTopicId && item.telegramMessageId) {
        result.skipped++; continue;
      }
      if (item.telegramChatId === model.telegramChatId && item.telegramMessageId) {
        const source = (await this.telegram.retry(() => client.getMessages(peer, { ids: item.telegramMessageId! })))[0];
        if (source instanceof Api.Message && source.replyTo instanceof Api.MessageReplyHeader &&
          (source.replyTo.replyToTopId === album.telegramTopicId || source.replyTo.replyToMsgId === album.telegramTopicId)) {
          await this.db.getRepository(AlbumItem).update(item.id, { telegramTopicId: album.telegramTopicId });
          result.skipped++;
          continue;
        }
      }
      const file = await this.db.getRepository(FileEntity).findOneBy({ id: item.fileId });
      if (!file?.channelId || file.telegramMessageId == null || file.status !== FileStatus.Ready)
        throw new BadRequestException("Album item file is unavailable");
      const size = Number(file.size);
      if (!Number.isSafeInteger(size) || size < 1 || size > 4 * 1024 * 1024 * 1024)
        throw new BadRequestException("Album item exceeds the 4 GB Telegram limit");
      const directory = await mkdtemp(join(tmpdir(), "streamvault-album-copy-"));
      const path = join(directory, "item");
      try {
        const stream = await this.telegram.downloadRange(file.channelId, file.telegramMessageId, 0, size - 1, file.telegramFileId, size);
        await pipeline(stream, createWriteStream(path));
        pending.push({ item, file, size, directory, path });
        if (options.sendAs === "document" || pending.length === 10) await sendPending();
      } catch (error) {
        await rm(directory, { recursive: true, force: true });
        throw error;
      }
    }
    await sendPending();
    } finally {
      await Promise.all(pending.map(({ directory }) => rm(directory, { recursive: true, force: true })));
    }
    if (result.added) await this.syncAlbum(albumId, actorId, true);
    return result;
  }

  async deleteItemMessage(album: AlbumEntity, item: AlbumItem, model: AlbumModel): Promise<void> {
    if (item.telegramMessageId && (item.telegramMessageId === album.telegramCardMessageId || item.telegramMessageId === album.telegramTopicId))
      throw new BadRequestException("Album card and topic cannot be removed as an item");
    if (item.telegramMessageId && model.telegramChatId && item.telegramChatId === model.telegramChatId) {
      const peer = this.inputGroup(model);
      const client = await this.telegram.getMtprotoClient();
      const message = (await this.telegram.retry(() => client.getMessages(peer, { ids: item.telegramMessageId! })))[0];
      if (message instanceof Api.Message)
        await this.telegram.retry(() => client.deleteMessages(peer, [item.telegramMessageId!], { revoke: true }));
      return;
    }
    // Older album uploads used a regular storage channel. Only callers that
    // verified the file belongs exclusively to this album reach this branch.
    const file = await this.db.getRepository(FileEntity).findOneBy({ id: item.fileId });
    if (file?.channelId && file.telegramMessageId)
      await this.telegram.deleteMessage(file.channelId, file.telegramMessageId);
  }

  async deleteAlbumTopic(album: AlbumEntity, model: AlbumModel): Promise<void> {
    if (!album.telegramTopicId) return;
    if (album.telegramTopicId <= 1) throw new BadRequestException("General is not an album topic");
    const peer = this.inputGroup(model);
    const client = await this.telegram.getMtprotoClient();
    for (let attempt = 0; attempt < 1000; attempt++) {
      try {
        const result = await this.telegram.retry(() => client.invoke(new Api.messages.DeleteTopicHistory({ peer, topMsgId: album.telegramTopicId! })));
        if (!(result instanceof Api.messages.AffectedHistory) || result.offset <= 0) return;
      } catch (error) {
        // A retry after Telegram succeeded must still finish the local soft delete.
        if (!/TOPIC_ID_INVALID|TOPIC_DELETED|TOPIC_NOT_FOUND/i.test(String(error))) throw error;
        return;
      }
    }
    throw new ServiceUnavailableException("Telegram did not finish deleting the album topic");
  }

  async deleteGeneratedFileMessage(fileId: string): Promise<void> {
    const file = await this.db.getRepository(FileEntity).findOneBy({ id: fileId });
    if (file?.channelId && file.telegramMessageId)
      await this.telegram.deleteMessage(file.channelId, file.telegramMessageId);
  }

  private async fileUsedOutsideAlbums(id: string): Promise<boolean> {
    const rows = await this.db.query(`SELECT
      EXISTS(SELECT 1 FROM users WHERE avatar_file_id=$1) OR
      EXISTS(SELECT 1 FROM media WHERE poster_file_id=$1 OR backdrop_file_id=$1 OR file_id=$1 OR trailer_file_id=$1) OR
      EXISTS(SELECT 1 FROM people WHERE photo_file_id=$1) OR
      EXISTS(SELECT 1 FROM media_images WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM episodes WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM subtitles WHERE file_id=$1) OR
      EXISTS(SELECT 1 FROM files WHERE deleted_at IS NULL AND id<>$1 AND (thumbnail_file_id=$1 OR poster_file_id=$1)) AS used`, [id]) as Array<{ used: boolean }>;
    return rows[0]?.used ?? false;
  }

  async pull(albumId: string, actorId: string): Promise<PullResult> {
    const album = await this.db.getRepository(AlbumEntity).findOneBy({ id: albumId });
    if (!album?.telegramTopicId) throw new BadRequestException("Sync the album topic first");
    const model = await this.db.getRepository(AlbumModel).findOneByOrFail({ id: album.modelId });
    const peer = this.inputGroup(model);
    const source = await this.imports.resolveSource(model.telegramChatId!);
    const channel = await this.imports.ensureSource(source);
    const client = await this.telegram.getMtprotoClient();
    const result: PullResult = { added: 0, skipped: 0, failed: 0 };
    const existing = await this.db.getRepository(AlbumItem).createQueryBuilder("item").withDeleted().where("item.albumId=:albumId", { albumId }).getMany();
    const files = existing.length ? await this.db.getRepository(FileEntity).createQueryBuilder("file").withDeleted()
      .where("file.id IN (:...ids)", { ids: existing.map((item) => item.fileId) }).getMany() : [];
    const seen = new Set([...existing.flatMap((item) => item.telegramChatId === model.telegramChatId && item.telegramMessageId != null ? [item.telegramMessageId] : []),
      ...files.flatMap((file) => file.channelId === channel.id && file.telegramMessageId != null ? [file.telegramMessageId] : [])]);
    // Telegram may assign a new message ID when the same media is reposted. Keep
    // tombstoned items in this set so a manual pull never restores removed media.
    const seenMedia = new Set([...existing.flatMap((item) => item.telegramUniqueId ? [item.telegramUniqueId] : []),
      ...files.flatMap((file) => file.telegramUniqueId ? [file.telegramUniqueId] : [])]);
    const since = album.telegramLastPullAt?.getTime() ?? 0;
    const started = new Date();
    for await (const message of client.iterMessages(peer, { replyTo: album.telegramTopicId })) {
      if (!(message instanceof Api.Message)) continue;
      // Telegram message dates have one-second precision. Revisit the boundary
      // second and let the identity sets discard anything already imported.
      if (message.date < Math.floor(since / 1000)) break;
      if (message.id === album.telegramCardMessageId || seen.has(message.id)) { result.skipped++; continue; }
      const media = mediaFromMessage(message);
      if (!media) { result.skipped++; continue; }
      if (seenMedia.has(media.uniqueId)) { result.skipped++; continue; }
      try {
        const saved = await this.index.saveMedia({ channelId: channel.id, messageId: message.id, media, source: FileSource.Import,
          folderId: null, originalChatId: model.telegramChatId, originalMessageId: message.id, isReference: true });
        if (existing.some((item) => item.fileId === saved.file.id)) { result.skipped++; continue; }
        const order = await this.db.getRepository(AlbumItem).createQueryBuilder("item").select("COALESCE(MAX(item.sortOrder), -1)", "value")
          .where("item.albumId=:albumId", { albumId }).getRawOne<{ value: string }>();
        const item = await this.db.getRepository(AlbumItem).save(this.db.getRepository(AlbumItem).create({ albumId, fileId: saved.file.id,
          kind: media.type, sortOrder: Number(order?.value ?? -1) + 1, caption: { en: media.caption ?? "", km: "" }, width: media.width ?? null,
          height: media.height ?? null, durationSec: media.durationSec ?? null, telegramTopicId: album.telegramTopicId,
          telegramChatId: model.telegramChatId, telegramMessageId: message.id, telegramUniqueId: media.uniqueId,
          contentRating: album.rating }));
        if (item.kind === "image" && !album.coverFileId) {
          await this.db.getRepository(AlbumEntity).update(album.id, { coverFileId: saved.file.id });
          album.coverFileId = saved.file.id;
        }
        if (item.kind === "image") await this.variants.enqueue(item.id);
        seen.add(message.id);
        seenMedia.add(media.uniqueId);
        result.added++;
      } catch { result.failed++; }
    }
    if (!result.failed) await this.db.getRepository(AlbumEntity).update(album.id, { telegramLastPullAt: started });
    await this.audit.record(actorId, "albums.telegram.pull", "album", album.id, result);
    return result;
  }
}
