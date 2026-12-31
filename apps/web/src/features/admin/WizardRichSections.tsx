import { useEffect, useState, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MediaImageKind, PersonRole, UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { api } from "../../lib/apiClient";
import { filesApi, CHUNK_BYTES } from "../files/api/filesApi";
import { FilePicker } from "./FilePicker";
import type { Media } from "./api/mediaApi";

interface Tag {
  id: string;
  slug: string;
  name: string;
}
interface Person {
  id: string;
  name: string;
  translations?: Array<{ locale: UserLocale; name: string }>;
}
interface Credit {
  personId: string;
  role: PersonRole;
  characterName: string;
  sortOrder: number;
  person?: Person;
}
interface Image {
  id: string;
  fileId: string;
  kind: MediaImageKind;
  translations?: Array<{ locale: UserLocale; caption: string }>;
}
function SortableGalleryItem({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: transform
          ? `translate3d(${transform.x}px, ${transform.y}px, 0)`
          : undefined,
        transition,
      }}
      className={`rounded-xl border border-border bg-card p-3 ${isDragging ? "z-10 opacity-70" : ""}`}
    >
      <button
        type="button"
        aria-label={label}
        className="mb-2 cursor-grab rounded-md border border-input px-3 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        {...attributes}
        {...listeners}
      >
        ↕
      </button>
      {children}
    </div>
  );
}
const base = "/admin/catalog";
const useTags = () =>
  useQuery({
    queryKey: ["wizard-tags"],
    queryFn: async () => (await api.get<Tag[]>(`${base}/tags`)).data,
  });
const usePeople = () =>
  useQuery({
    queryKey: ["wizard-people"],
    queryFn: async () => (await api.get<Person[]>(`${base}/people`)).data,
  });
const useImages = (id: string | null, owner: "media" | "episodes") =>
  useQuery({
    queryKey: ["wizard-images", owner, id],
    queryFn: async () =>
      (await api.get<Image[]>(`${base}/${owner}/${id}/images`)).data,
    enabled: Boolean(id),
  });
const useSaveTags = () =>
  useMutation({
    mutationFn: async ({ id, ids }: { id: string; ids: string[] }) =>
      (await api.put(`${base}/media/${id}/tags`, { ids })).data,
  });
const useSaveCredits = () =>
  useMutation({
    mutationFn: async ({ id, credits }: { id: string; credits: Credit[] }) =>
      (await api.put(`${base}/media/${id}/credits`, { credits })).data,
  });
const useAddImage = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      fileId,
      kind,
      owner,
    }: {
      id: string;
      fileId: string;
      kind: MediaImageKind;
      owner: "media" | "episodes";
    }) =>
      (await api.post(`${base}/${owner}/${id}/images`, { fileId, kind })).data,
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ["wizard-images"] }),
  });
};
const useOrderImages = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ids,
      owner,
    }: {
      id: string;
      ids: string[];
      owner: "media" | "episodes";
    }) => (await api.put(`${base}/${owner}/${id}/images/order`, { ids })).data,
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ["wizard-images"] }),
  });
};
const useCaptionImage = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      locale,
      caption,
    }: {
      id: string;
      locale: UserLocale;
      caption: string;
    }) =>
      (await api.put(`${base}/images/${id}/captions/${locale}`, { caption }))
        .data,
    onSuccess: () =>
      void client.invalidateQueries({ queryKey: ["wizard-images"] }),
  });
};

export function WizardTags({
  id,
  selectedIds,
}: {
  id: string | null;
  selectedIds: string[];
}) {
  const { t } = useTranslation("admin");
  const tags = useTags();
  const save = useSaveTags();
  const [ids, setIds] = useState(selectedIds);
  const [slug, setSlug] = useState("");
  useEffect(() => setIds(selectedIds), [selectedIds.join(",")]);
  const create = async () => {
    if (!slug.trim()) return;
    const result = (
      await api.post<Tag>(`${base}/tags`, {
        slug: slug.trim().toLowerCase().replace(/\s+/g, "-"),
      })
    ).data;
    setIds((old) => [...old, result.id]);
    setSlug("");
    void tags.refetch();
  };
  return (
    <section className="sv-admin-card space-y-3">
      <h2 className="text-lg font-semibold">{t("wizard.tags")}</h2>
      <div className="flex flex-wrap gap-2">
        {tags.data?.map((item) => (
          <label key={item.id} className="sv-admin-secondary">
            <input
              type="checkbox"
              checked={ids.includes(item.id)}
              onChange={(event) =>
                setIds(
                  event.target.checked
                    ? [...ids, item.id]
                    : ids.filter((value) => value !== item.id),
                )
              }
            />{" "}
            {item.name || item.slug}
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="sv-admin-input"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          placeholder={t("wizard.newTag")}
        />
        <button
          type="button"
          className="sv-admin-secondary"
          onClick={() => void create()}
        >
          {t("media.addGenre")}
        </button>
      </div>
      <button
        type="button"
        className="sv-admin-primary"
        disabled={!id || save.isPending}
        onClick={() => id && void save.mutateAsync({ id, ids })}
      >
        {t("media.save")}
      </button>
      {!id && <p className="text-sm text-muted">{t("wizard.saveFirst")}</p>}
      {save.isError && (
        <p role="alert" className="text-red-500">
          {t("media.actionError")}
        </p>
      )}
    </section>
  );
}

export function WizardPeople({
  id,
  initial,
}: {
  id: string | null;
  initial: Credit[];
}) {
  const { t } = useTranslation("admin");
  const people = usePeople();
  const save = useSaveCredits();
  const [credits, setCredits] = useState<Credit[]>(initial);
  const [name, setName] = useState("");
  useEffect(() => setCredits(initial), [initial]);
  const create = async () => {
    if (!name.trim()) return;
    const person = (await api.post<Person>(`${base}/people`, {})).data;
    await api.put(`${base}/people/${person.id}/translations/en`, {
      name: name.trim(),
    });
    await people.refetch();
    setCredits((old) => [
      ...old,
      {
        personId: person.id,
        role: PersonRole.Actor,
        characterName: "",
        sortOrder: old.length,
      },
    ]);
    setName("");
  };
  return (
    <section className="sv-admin-card space-y-4">
      <h2 className="text-xl font-semibold">{t("wizard.peopleTitle")}</h2>
      {credits.map((credit, index) => (
        <div
          key={`${credit.personId}-${index}`}
          className="grid gap-2 rounded-xl border border-[var(--sv-border)] p-3 sm:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <select
            className="sv-admin-input"
            aria-label={t("wizard.person")}
            value={credit.personId}
            onChange={(event) =>
              setCredits(
                credits.map((row, position) =>
                  position === index
                    ? { ...row, personId: event.target.value }
                    : row,
                ),
              )
            }
          >
            {people.data?.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name || person.translations?.[0]?.name || person.id}
              </option>
            ))}
          </select>
          <select
            className="sv-admin-input"
            aria-label={t("wizard.role")}
            value={credit.role}
            onChange={(event) =>
              setCredits(
                credits.map((row, position) =>
                  position === index
                    ? { ...row, role: event.target.value as PersonRole }
                    : row,
                ),
              )
            }
          >
            {Object.values(PersonRole).map((role) => (
              <option key={role} value={role}>
                {t(`wizard.roles.${role}`)}
              </option>
            ))}
          </select>
          <input
            className="sv-admin-input"
            value={credit.characterName}
            onChange={(event) =>
              setCredits(
                credits.map((row, position) =>
                  position === index
                    ? { ...row, characterName: event.target.value }
                    : row,
                ),
              )
            }
            placeholder={t("wizard.characterName")}
          />
          <button
            type="button"
            className="sv-admin-danger"
            onClick={() =>
              setCredits(credits.filter((_, position) => position !== index))
            }
          >
            {t("media.delete")}
          </button>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="sv-admin-secondary"
          disabled={!people.data?.length}
          onClick={() => {
            const first = people.data?.[0];
            if (first)
              setCredits([
                ...credits,
                {
                  personId: first.id,
                  role: PersonRole.Actor,
                  characterName: "",
                  sortOrder: credits.length,
                },
              ]);
          }}
        >
          {t("wizard.addPerson")}
        </button>
        <input
          className="sv-admin-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("wizard.newPerson")}
        />
        <button
          type="button"
          className="sv-admin-secondary"
          onClick={() => void create()}
        >
          {t("wizard.createPerson")}
        </button>
      </div>
      <button
        type="button"
        className="sv-admin-primary"
        disabled={!id || save.isPending}
        onClick={() =>
          id &&
          void save.mutateAsync({
            id,
            credits: credits.map((row, index) => ({
              ...row,
              sortOrder: index,
            })),
          })
        }
      >
        {t("media.save")}
      </button>
      {!id && <p className="text-sm text-muted">{t("wizard.saveFirst")}</p>}
    </section>
  );
}

export function WizardGallery({
  id,
  onCover,
  owner = "media",
}: {
  id: string | null;
  onCover: (fileId: string) => void;
  owner?: "media" | "episodes";
}) {
  const { t } = useTranslation("admin");
  const gallery = useImages(id, owner);
  const add = useAddImage();
  const order = useOrderImages();
  const caption = useCaptionImage();
  const [fileId, setFileId] = useState<string | null>(null);
  const [kind, setKind] = useState<MediaImageKind>(MediaImageKind.Screenshot);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(false);
  const items = gallery.data ?? [];
  const move = async (from: string, to: string) => {
    if (!id || from === to) return;
    const ids = items.map((item) => item.id);
    const a = ids.indexOf(from);
    const b = ids.indexOf(to);
    if (a < 0 || b < 0) return;
    ids.splice(a, 1);
    ids.splice(b, 0, from);
    await order.mutateAsync({ id, ids, owner });
  };
  const onDragEnd = (event: DragEndEvent) => {
    if (event.over && event.active.id !== event.over.id)
      void move(String(event.active.id), String(event.over.id));
  };
  const upload = async (files: FileList | null) => {
    if (!id || !files?.length) return;
    setUploading(true);
    setError(false);
    try {
      for (const file of Array.from(files)) {
        const session = await filesApi.createUpload({
          name: file.name,
          size: file.size,
          mime: file.type || "image/jpeg",
          folderId: null,
        });
        const controller = new AbortController();
        for (let start = 0; start < file.size; start += CHUNK_BYTES)
          await filesApi.appendChunk({
            id: session.id,
            chunk: file.slice(start, start + CHUNK_BYTES),
            start,
            total: file.size,
            signal: controller.signal,
            onProgress: () => undefined,
          });
        const result = await filesApi.completeUpload(session.id);
        let completed = false;
        for (let attempt = 0; attempt < 60; attempt++) {
          const ready = await filesApi.file(result.id);
          if (ready.status === "ready") {
            await add.mutateAsync({
              id,
              fileId: ready.id,
              kind: MediaImageKind.Screenshot,
              owner,
            });
            completed = true;
            break;
          }
          if (ready.status === "failed") throw new Error("upload failed");
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
        if (!completed) throw new Error("upload timed out");
      }
    } catch {
      setError(true);
    } finally {
      setUploading(false);
    }
  };
  return (
    <section className="sv-admin-card space-y-4">
      <h2 className="text-xl font-semibold">{t("wizard.gallery")}</h2>
      <div className="flex flex-wrap items-end gap-2">
        <FilePicker
          label={t("wizard.imageFile")}
          kind={kind === MediaImageKind.Video ? "video" : "image"}
          value={fileId}
          onChange={setFileId}
        />
        <select
          className="sv-admin-input"
          value={kind}
          onChange={(event) => { setKind(event.target.value as MediaImageKind); setFileId(null); }}
          aria-label={t("wizard.imageKind")}
        >
          {Object.values(MediaImageKind).map((value) => (
            <option value={value} key={value}>
              {t(`wizard.imageKinds.${value}`)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="sv-admin-secondary"
          disabled={!id || !fileId}
          onClick={() =>
            id && fileId && void add.mutateAsync({ id, fileId, kind, owner })
          }
        >
          {t("wizard.addImage")}
        </button>
      </div>
      <label
        className="block rounded-xl border border-dashed border-[var(--sv-border)] p-5 text-center"
        onDrop={(event) => {
          event.preventDefault();
          if (id && !uploading) void upload(event.dataTransfer.files);
        }}
        onDragOver={(event) => event.preventDefault()}
      >
        {t("wizard.dropScreenshots")}
        <input
          type="file"
          multiple
          accept="image/*"
          className="mt-2 block w-full"
          disabled={!id || uploading}
          onChange={(event) => void upload(event.target.files)}
        />
      </label>
      {uploading && <p role="status">{t("wizard.uploadingImages")}</p>}
      {error && (
        <p role="alert" className="text-red-500">
          {t("media.actionError")}
        </p>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
      >
        <SortableContext
          items={items.map((item) => item.id)}
          strategy={rectSortingStrategy}
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <SortableGalleryItem
                key={item.id}
                id={item.id}
                label={t("wizard.reorderImage", { index: index + 1 })}
              >
                <img
                  alt=""
                  src={`${import.meta.env.VITE_API_URL ?? "http://localhost:3000"}/files/${item.fileId}/${item.kind === MediaImageKind.Video ? "thumbnail" : "image"}`}
                  className="h-32 w-full rounded-lg object-cover"
                />
                <p className="mt-2 text-sm">
                  {t(`wizard.imageKinds.${item.kind}`)} · {index + 1}
                </p>
                <div className="mt-2 flex gap-1">
                  <button
                    type="button"
                    className="sv-admin-secondary"
                    disabled={index === 0}
                    onClick={() => {
                      const target = items[index - 1];
                      if (target) void move(item.id, target.id);
                    }}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className="sv-admin-secondary"
                    disabled={index === items.length - 1}
                    onClick={() => {
                      const target = items[index + 1];
                      if (target) void move(item.id, target.id);
                    }}
                  >
                    ↓
                  </button>
                  {owner === "media" && (
                    <button
                      type="button"
                      className="sv-admin-secondary"
                      onClick={() => onCover(item.fileId)}
                    >
                      {t("wizard.setCover")}
                    </button>
                  )}
                </div>
                {([UserLocale.Khmer, UserLocale.English] as const).map(
                  (locale) => (
                    <label key={locale} className="mt-2 block text-xs">
                      {locale}
                      <input
                        className="sv-admin-input mt-1 w-full"
                        defaultValue={
                          item.translations?.find(
                            (row) => row.locale === locale,
                          )?.caption ?? ""
                        }
                        onBlur={(event) =>
                          void caption.mutateAsync({
                            id: item.id,
                            locale,
                            caption: event.target.value,
                          })
                        }
                      />
                    </label>
                  ),
                )}
              </SortableGalleryItem>
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {!id && <p className="text-sm text-muted">{t("wizard.saveFirst")}</p>}
    </section>
  );
}

export function WizardPreview({
  media,
  title,
  description,
  posterFileId,
  backdropFileId,
  missing,
}: {
  media: Media | undefined;
  title: string;
  description: string;
  posterFileId: string;
  backdropFileId: string;
  missing: string[];
}) {
  const { t } = useTranslation("admin");
  const baseUrl = import.meta.env.VITE_API_URL ?? "http://localhost:3000";
  return (
    <section className="sv-admin-card space-y-5">
      <h2 className="text-xl font-semibold">{t("wizard.preview")}</h2>
      <div className="grid gap-4 md:grid-cols-[180px_1fr]">
        <div className="overflow-hidden rounded-2xl bg-[var(--sv-surface-raised)]">
          {posterFileId && (
            <img
              alt=""
              className="aspect-[2/3] w-full object-cover"
              src={`${baseUrl}/files/${posterFileId}/image`}
            />
          )}
          <div className="p-3">
            <strong>{title || media?.slug}</strong>
            <p className="text-sm text-muted">{media?.year}</p>
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl bg-[var(--sv-surface-raised)]">
          {backdropFileId && (
            <img
              alt=""
              className="h-36 w-full object-cover"
              src={`${baseUrl}/files/${backdropFileId}/image`}
            />
          )}
          <div className="p-4">
            <h3 className="text-2xl font-bold">{title || media?.slug}</h3>
            <p className="mt-2 line-clamp-4 text-muted">{description}</p>
          </div>
        </div>
      </div>
      <h3 className="font-semibold">{t("wizard.checklist")}</h3>
      {missing.length ? (
        <ul className="list-inside list-disc text-amber-500">
          {missing.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="text-emerald-500">{t("wizard.ready")}</p>
      )}
    </section>
  );
}
