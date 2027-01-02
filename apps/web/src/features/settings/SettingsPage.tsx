import { useEffect, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import {
  Building2,
  Home,
  Languages,
  Menu,
  Palette,
  Play,
  Clapperboard,
  Images,
  Search,
  Share2,
  Shield,
  Upload,
  type LucideIcon,
} from "lucide-react";
import {
  UserRole,
  type LocalizedText,
  type SiteSettingsGroup,
  type SiteSettingsGroups,
} from "@streamvault/shared";
import { useAuth } from "../auth/AuthProvider";
import { FilePicker } from "../admin/FilePicker";
import { filesApi, CHUNK_BYTES } from "../files/api/filesApi";
import { useAdminMedia } from "../admin/api/hooks";
import { useSettingsGroup, useUpdateSettingsGroup } from "./api/hooks";
import { useSiteSettings } from "./SiteConfigProvider";
import { apiBaseUrl } from "../../lib/apiBaseUrl";
import { PageHeader } from "../../components/admin/PageHeader";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { DateTimePicker } from "../../components/ui/date-picker";
import { Switch } from "../../components/ui/switch";
import { Checkbox } from "../../components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";

type EditableGroup = Exclude<SiteSettingsGroup, "appearance">;
const groups: EditableGroup[] = [
  "branding",
  "theme",
  "home",
  "menu",
  "seo",
  "socialFooter",
  "languages",
  "access",
  "player",
  "feed",
  "albums",
  "telegramSync",
];
const groupIcons: Record<EditableGroup, LucideIcon> = {
  branding: Building2,
  theme: Palette,
  home: Home,
  menu: Menu,
  seo: Search,
  socialFooter: Share2,
  languages: Languages,
  access: Shield,
  player: Play,
  feed: Clapperboard,
  albums: Images,
  telegramSync: Upload,
};
const field = "w-full";
const panel =
  "rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm sm:p-6";
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2 text-sm font-medium text-foreground">
      <span className="block leading-[1.6]">{label}</span>
      {children}
    </label>
  );
}
function SettingsSelect<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <Select<T>
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next);
      }}
    >
      <SelectTrigger className="w-full" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm font-semibold">
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
      {label}
    </label>
  );
}
function LocalizedEditor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: LocalizedText;
  onChange: (value: LocalizedText) => void;
}) {
  const { t } = useTranslation("admin");
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`${label} · ${t("settings.km")}`}>
        <Input
          className={field}
          value={value.km}
          onChange={(event) => onChange({ ...value, km: event.target.value })}
        />
      </Field>
      <Field label={`${label} · ${t("settings.en")}`}>
        <Input
          className={field}
          value={value.en}
          onChange={(event) => onChange({ ...value, en: event.target.value })}
        />
      </Field>
    </div>
  );
}

function SettingsImagePicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (value: string | null) => void;
}) {
  const { t } = useTranslation("admin");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(false);
    try {
      const session = await filesApi.createUpload({
        name: file.name,
        size: file.size,
        mime: file.type,
        folderId: null,
      });
      for (let start = 0; start < file.size; start += CHUNK_BYTES)
        await filesApi.appendChunk({
          id: session.id,
          chunk: file.slice(start, start + CHUNK_BYTES),
          start,
          total: file.size,
          signal: new AbortController().signal,
          onProgress: () => undefined,
        });
      const uploaded = await filesApi.completeUpload(session.id);
      for (let attempt = 0; attempt < 60; attempt++) {
        const current = await filesApi.file(uploaded.id);
        if (current.status === "ready") {
          onChange(current.id);
          return;
        }
        if (current.status === "failed") break;
        await new Promise((resolve) => window.setTimeout(resolve, 2000));
      }
      setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
      <FilePicker
        label={label}
        kind="image"
        value={value}
        onChange={onChange}
      />
      <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg border border-input bg-background px-3 py-1.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground">
        <Upload className="size-4" aria-hidden="true" />
        {busy ? t("settings.uploadingImage") : t("settings.uploadImage")}
        <Input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          onChange={(event) => void upload(event.target.files?.[0])}
        />
      </label>
      {error && (
        <p role="alert" className="text-destructive">
          {t("media.actionError")}
        </p>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { t } = useTranslation("admin");
  const { user } = useAuth();
  const live = useSiteSettings();
  const [group, setGroup] = useState<EditableGroup>("branding");
  const current = useSettingsGroup(group);
  const catalogMedia = useAdminMedia();
  const update = useUpdateSettingsGroup(group);
  const [draft, setDraft] = useState<SiteSettingsGroups>(live);
  const [saved, setSaved] = useState(false);
  const dirty = Boolean(
    current.data &&
    JSON.stringify(draft[group]) !== JSON.stringify(current.data.value),
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    const warnNavigation = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest("a[href]")
          : null;
      if (
        !link ||
        new URL(link.getAttribute("href") ?? "", window.location.href)
          .pathname === window.location.pathname
      )
        return;
      if (!window.confirm(t("settings.unsavedWarning"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", warnNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", warnNavigation, true);
    };
  }, [dirty, t]);
  useEffect(() => {
    if (current.data)
      setDraft((old) => ({ ...old, [group]: current.data.value }));
  }, [current.data, group]);
  const set = <G extends SiteSettingsGroup>(
    key: G,
    value: SiteSettingsGroups[G],
  ) => {
    setSaved(false);
    setDraft((old) => ({ ...old, [key]: value }));
  };
  const save = async () => {
    if (!current.data) return;
    try {
      await update.mutateAsync({
        version: current.data.version,
        value: draft[group],
      });
      setSaved(true);
    } catch {
      setSaved(false);
    }
  };
  if (user?.role !== UserRole.Admin)
    return (
      <main className="py-8">
        <h1 className="text-2xl font-semibold">{t("accessDeniedTitle")}</h1>
        <p className="mt-3 text-muted-foreground">{t("accessDeniedBody")}</p>
      </main>
    );
  return (
    <main className="space-y-6">
      <PageHeader
        title={t("settings.title")}
        description={t("settings.description")}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[240px_minmax(0,1fr)]">
        <nav
          aria-label={t("settings.groupsLabel")}
          className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-card p-2 lg:sticky lg:top-20 lg:flex-col"
        >
          {groups.map((item) => {
            const Icon = groupIcons[item];
            return (
              <Button
                key={item}
                type="button"
                variant="ghost"
                size="sm"
                aria-current={group === item ? "page" : undefined}
                onClick={() => {
                  if (dirty && !window.confirm(t("settings.unsavedWarning")))
                    return;
                  setGroup(item);
                  setSaved(false);
                }}
                className={`shrink-0 justify-start gap-3 px-3 text-sm font-medium lg:w-full ${group === item ? "bg-primary/10 text-primary hover:bg-primary/15" : "text-muted-foreground"}`}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                {t(`settings.groups.${item}`)}
              </Button>
            );
          })}
        </nav>
        <section className={`${panel} min-w-0 max-w-5xl space-y-6`}>
          <div className="border-b border-border pb-5">
            <h2 className="text-xl font-semibold tracking-tight">
              {t(`settings.groups.${group}`)}
            </h2>
            {current.data && (
              <p className="mt-1 text-xs text-muted-foreground">
                {t("settings.version", { version: current.data.version })}
              </p>
            )}
          </div>
          {current.isPending ? (
            <p className="text-muted-foreground">{t("settings.loading")}</p>
          ) : current.isError ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void current.refetch()}
            >
              {t("settings.loadError")}
            </Button>
          ) : (
            <>
              {group === "branding" && (
                <div className="space-y-6">
                  <Field label={t("settings.siteName")}>
                    <Input
                      className={field}
                      value={draft.branding.siteName}
                      onChange={(event) =>
                        set("branding", {
                          ...draft.branding,
                          siteName: event.target.value,
                        })
                      }
                    />
                  </Field>
                  <LocalizedEditor
                    label={t("settings.tagline")}
                    value={draft.branding.tagline}
                    onChange={(value) =>
                      set("branding", { ...draft.branding, tagline: value })
                    }
                  />
                  <div className="grid gap-4 md:grid-cols-2">
                    {(
                      ["logoLight", "logoDark", "favicon", "ogImage"] as const
                    ).map((key) => (
                      <SettingsImagePicker
                        key={key}
                        label={t(`settings.${key}`)}
                        value={draft.branding[key]}
                        onChange={(value) =>
                          set("branding", { ...draft.branding, [key]: value })
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
              {group === "theme" && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Field label={t("settings.accentColor")}>
                    <Input
                      type="color"
                      className="h-10 w-full cursor-pointer border-border bg-background p-1"
                      value={draft.theme.accentColor}
                      onChange={(event) =>
                        set("theme", {
                          ...draft.theme,
                          accentColor: event.target.value,
                        })
                      }
                    />
                  </Field>
                  <Field label={t("settings.defaultTheme")}>
                    <SettingsSelect
                      label={t("settings.defaultTheme")}
                      value={draft.theme.defaultTheme}
                      onChange={(defaultTheme) =>
                        set("theme", { ...draft.theme, defaultTheme })
                      }
                      options={(["dark", "light", "system"] as const).map(
                        (value) => ({
                          value,
                          label: t(`settings.themeModes.${value}`),
                        }),
                      )}
                    />
                  </Field>
                  <Field label={t("settings.cornerRadius")}>
                    <SettingsSelect
                      label={t("settings.cornerRadius")}
                      value={draft.theme.cornerRadius}
                      onChange={(cornerRadius) =>
                        set("theme", { ...draft.theme, cornerRadius })
                      }
                      options={(["small", "medium", "large"] as const).map(
                        (value) => ({
                          value,
                          label: t(`settings.radius.${value}`),
                        }),
                      )}
                    />
                  </Field>
                  <Field label={t("settings.fontChoice")}>
                    <SettingsSelect
                      label={t("settings.fontChoice")}
                      value={draft.theme.fontChoice}
                      onChange={(fontChoice) =>
                        set("theme", { ...draft.theme, fontChoice })
                      }
                      options={[
                        { value: "inter", label: "Inter" },
                        { value: "noto-sans-khmer", label: "Noto Sans Khmer" },
                      ]}
                    />
                  </Field>
                </div>
              )}
              {group === "home" && (
                <div className="space-y-4">
                  {draft.home.sections.map((section, index) => (
                    <div
                      key={section.id}
                      className={panel}
                      draggable
                      onDragStart={(event) =>
                        event.dataTransfer.setData(
                          "application/x-streamvault-home-section",
                          section.id,
                        )
                      }
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        const dragged = event.dataTransfer.getData(
                          "application/x-streamvault-home-section",
                        );
                        if (!dragged || dragged === section.id) return;
                        const sections = [...draft.home.sections];
                        const from = sections.findIndex(
                          (item) => item.id === dragged,
                        );
                        if (from < 0) return;
                        const [moved] = sections.splice(from, 1);
                        if (!moved) return;
                        sections.splice(index, 0, moved);
                        set("home", { sections });
                      }}
                    >
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <strong>
                          {t(`settings.sectionTypes.${section.type}`)}
                        </strong>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={index === 0}
                            onClick={() => {
                              const sections = [...draft.home.sections];
                              [sections[index - 1], sections[index]] = [
                                sections[index]!,
                                sections[index - 1]!,
                              ];
                              set("home", { sections });
                            }}
                            type="button"
                          >
                            ↑
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={index === draft.home.sections.length - 1}
                            onClick={() => {
                              const sections = [...draft.home.sections];
                              [sections[index], sections[index + 1]] = [
                                sections[index + 1]!,
                                sections[index]!,
                              ];
                              set("home", { sections });
                            }}
                            type="button"
                          >
                            ↓
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              set("home", {
                                sections: draft.home.sections.filter(
                                  (item) => item.id !== section.id,
                                ),
                              })
                            }
                            type="button"
                          >
                            {t("settings.remove")}
                          </Button>
                        </div>
                      </div>
                      <div className="space-y-4">
                        <Toggle
                          label={t("settings.enabled")}
                          checked={section.enabled}
                          onChange={(enabled) =>
                            set("home", {
                              sections: draft.home.sections.map((item) =>
                                item.id === section.id
                                  ? { ...item, enabled }
                                  : item,
                              ),
                            })
                          }
                        />
                        <LocalizedEditor
                          label={t("settings.sectionTitle")}
                          value={section.title}
                          onChange={(title) =>
                            set("home", {
                              sections: draft.home.sections.map((item) =>
                                item.id === section.id
                                  ? { ...item, title }
                                  : item,
                              ),
                            })
                          }
                        />
                        {section.type === "genre" && (
                          <Field label={t("settings.genreSlug")}>
                            <Input
                              className={field}
                              value={section.genreSlug ?? ""}
                              onChange={(event) =>
                                set("home", {
                                  sections: draft.home.sections.map((item) =>
                                    item.id === section.id
                                      ? {
                                          ...item,
                                          genreSlug: event.target.value || null,
                                        }
                                      : item,
                                  ),
                                })
                              }
                            />
                          </Field>
                        )}
                        {section.type === "collection" && (
                          <div className="space-y-2">
                            <Field label={t("settings.collectionSlug")}>
                              <Input
                                className={field}
                                value={section.collectionSlug ?? ""}
                                onChange={(event) =>
                                  set("home", {
                                    sections: draft.home.sections.map((item) =>
                                      item.id === section.id
                                        ? {
                                            ...item,
                                            collectionSlug:
                                              event.target.value || null,
                                          }
                                        : item,
                                    ),
                                  })
                                }
                              />
                            </Field>
                            <span className="text-sm font-semibold">
                              {t("settings.collectionMedia")}
                            </span>
                            <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-border p-3">
                              {catalogMedia.data?.map((media) => (
                                <label
                                  key={media.id}
                                  className="flex items-center gap-3 text-sm"
                                >
                                  <Checkbox
                                    checked={
                                      section.mediaIds?.includes(media.id) ??
                                      false
                                    }
                                    onCheckedChange={(checked) =>
                                      set("home", {
                                        sections: draft.home.sections.map(
                                          (item) =>
                                            item.id === section.id
                                              ? {
                                                  ...item,
                                                  mediaIds:
                                                    checked === true
                                                      ? [
                                                          ...(item.mediaIds ??
                                                            []),
                                                          media.id,
                                                        ]
                                                      : (
                                                          item.mediaIds ?? []
                                                        ).filter(
                                                          (id) =>
                                                            id !== media.id,
                                                        ),
                                                }
                                              : item,
                                        ),
                                      })
                                    }
                                  />
                                  {media.translations.find(
                                    (row) => row.locale === "en",
                                  )?.title ?? media.slug}
                                </label>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        "hero",
                        "genre",
                        "collection",
                        "trending",
                        "new",
                        "continue",
                      ] as const
                    ).map((type) => (
                      <Button
                        key={type}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          set("home", {
                            sections: [
                              ...draft.home.sections,
                              {
                                id: crypto.randomUUID(),
                                type,
                                enabled: true,
                                title: { km: "", en: "" },
                                genreSlug: null,
                                collectionSlug: null,
                                mediaIds: [],
                              },
                            ],
                          })
                        }
                      >
                        + {t(`settings.sectionTypes.${type}`)}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              {group === "menu" && (
                <div className="space-y-4">
                  <Toggle
                    label={t("settings.showGenreMegaMenu")}
                    checked={draft.menu.showGenreMegaMenu}
                    onChange={(showGenreMegaMenu) =>
                      set("menu", { ...draft.menu, showGenreMegaMenu })
                    }
                  />
                  {draft.menu.links.map((link, index) => (
                    <div key={link.id} className={`${panel} space-y-4`}>
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          disabled={index === 0}
                          onClick={() => {
                            const links = [...draft.menu.links];
                            [links[index - 1], links[index]] = [
                              links[index]!,
                              links[index - 1]!,
                            ];
                            set("menu", { ...draft.menu, links });
                          }}
                        >
                          ↑
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          disabled={index === draft.menu.links.length - 1}
                          onClick={() => {
                            const links = [...draft.menu.links];
                            [links[index], links[index + 1]] = [
                              links[index + 1]!,
                              links[index]!,
                            ];
                            set("menu", { ...draft.menu, links });
                          }}
                        >
                          ↓
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          type="button"
                          onClick={() =>
                            set("menu", {
                              ...draft.menu,
                              links: draft.menu.links.filter(
                                (item) => item.id !== link.id,
                              ),
                            })
                          }
                        >
                          {t("settings.remove")}
                        </Button>
                      </div>
                      <LocalizedEditor
                        label={t("settings.menuLabel")}
                        value={link.label}
                        onChange={(label) =>
                          set("menu", {
                            ...draft.menu,
                            links: draft.menu.links.map((item) =>
                              item.id === link.id ? { ...item, label } : item,
                            ),
                          })
                        }
                      />
                      <Field label={t("settings.href")}>
                        <Input
                          className={field}
                          value={link.href}
                          onChange={(event) =>
                            set("menu", {
                              ...draft.menu,
                              links: draft.menu.links.map((item) =>
                                item.id === link.id
                                  ? {
                                      ...item,
                                      href: event.target.value,
                                      external:
                                        event.target.value.startsWith(
                                          "https://",
                                        ),
                                    }
                                  : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Toggle
                        label={t("settings.enabled")}
                        checked={link.enabled}
                        onChange={(enabled) =>
                          set("menu", {
                            ...draft.menu,
                            links: draft.menu.links.map((item) =>
                              item.id === link.id ? { ...item, enabled } : item,
                            ),
                          })
                        }
                      />
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      set("menu", {
                        ...draft.menu,
                        links: [
                          ...draft.menu.links,
                          {
                            id: crypto.randomUUID(),
                            label: { km: "", en: "" },
                            href: "/",
                            external: false,
                            enabled: true,
                          },
                        ],
                      })
                    }
                  >
                    + {t("settings.addLink")}
                  </Button>
                </div>
              )}
              {group === "seo" && (
                <div className="space-y-5">
                  <LocalizedEditor
                    label={t("settings.titleTemplate")}
                    value={draft.seo.titleTemplate}
                    onChange={(titleTemplate) =>
                      set("seo", { ...draft.seo, titleTemplate })
                    }
                  />
                  <LocalizedEditor
                    label={t("settings.seoDescription")}
                    value={draft.seo.description}
                    onChange={(description) =>
                      set("seo", { ...draft.seo, description })
                    }
                  />
                  {(["km", "en"] as const).map((lang) => (
                    <Field
                      key={lang}
                      label={`${t("settings.keywords")} · ${t(`settings.${lang}`)}`}
                    >
                      <Input
                        className={field}
                        value={draft.seo.keywords[lang].join(", ")}
                        onChange={(event) =>
                          set("seo", {
                            ...draft.seo,
                            keywords: {
                              ...draft.seo.keywords,
                              [lang]: event.target.value
                                .split(",")
                                .map((word) => word.trim())
                                .filter(Boolean),
                            },
                          })
                        }
                      />
                    </Field>
                  ))}
                </div>
              )}
              {group === "socialFooter" && (
                <div className="space-y-5">
                  <LocalizedEditor
                    label={t("settings.footerText")}
                    value={draft.socialFooter.footerText}
                    onChange={(footerText) =>
                      set("socialFooter", { ...draft.socialFooter, footerText })
                    }
                  />
                  <LocalizedEditor
                    label={t("settings.copyrightText")}
                    value={draft.socialFooter.copyrightText}
                    onChange={(copyrightText) =>
                      set("socialFooter", {
                        ...draft.socialFooter,
                        copyrightText,
                      })
                    }
                  />
                  <Field label={t("settings.contactEmail")}>
                    <Input
                      type="email"
                      className={field}
                      value={draft.socialFooter.contactEmail ?? ""}
                      onChange={(event) =>
                        set("socialFooter", {
                          ...draft.socialFooter,
                          contactEmail: event.target.value || null,
                        })
                      }
                    />
                  </Field>
                  {draft.socialFooter.socialLinks.map((link, index) => (
                    <div
                      key={index}
                      className="grid gap-2 sm:grid-cols-[1fr_2fr_auto]"
                    >
                      <Input
                        aria-label={t("settings.platform")}
                        placeholder={t("settings.platform")}
                        className={field}
                        value={link.platform}
                        onChange={(event) =>
                          set("socialFooter", {
                            ...draft.socialFooter,
                            socialLinks: draft.socialFooter.socialLinks.map(
                              (item, i) =>
                                i === index
                                  ? { ...item, platform: event.target.value }
                                  : item,
                            ),
                          })
                        }
                      />
                      <Input
                        aria-label={t("settings.socialUrl")}
                        placeholder="https://"
                        className={field}
                        value={link.url}
                        onChange={(event) =>
                          set("socialFooter", {
                            ...draft.socialFooter,
                            socialLinks: draft.socialFooter.socialLinks.map(
                              (item, i) =>
                                i === index
                                  ? { ...item, url: event.target.value }
                                  : item,
                            ),
                          })
                        }
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          set("socialFooter", {
                            ...draft.socialFooter,
                            socialLinks: draft.socialFooter.socialLinks.filter(
                              (_item, i) => i !== index,
                            ),
                          })
                        }
                      >
                        {t("settings.remove")}
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      set("socialFooter", {
                        ...draft.socialFooter,
                        socialLinks: [
                          ...draft.socialFooter.socialLinks,
                          { platform: "", url: "https://" },
                        ],
                      })
                    }
                  >
                    + {t("settings.addSocial")}
                  </Button>
                </div>
              )}
              {group === "languages" && (
                <div className="space-y-5">
                  {(["km", "en"] as const).map((lang) => (
                    <Toggle
                      key={lang}
                      label={t(`settings.${lang}`)}
                      checked={draft.languages.enabled.includes(lang)}
                      onChange={(checked) =>
                        set("languages", {
                          ...draft.languages,
                          enabled: checked
                            ? [...draft.languages.enabled, lang]
                            : draft.languages.enabled.filter(
                                (item) => item !== lang,
                              ),
                        })
                      }
                    />
                  ))}
                  <Field label={t("settings.defaultLanguage")}>
                    <SettingsSelect
                      label={t("settings.defaultLanguage")}
                      value={draft.languages.defaultLanguage}
                      onChange={(defaultLanguage) =>
                        set("languages", {
                          ...draft.languages,
                          defaultLanguage,
                        })
                      }
                      options={draft.languages.enabled.map((lang) => ({
                        value: lang,
                        label: t(`settings.${lang}`),
                      }))}
                    />
                  </Field>
                </div>
              )}
              {group === "access" && (
                <div className="space-y-5">
                  <Toggle
                    label={t("settings.maintenanceMode")}
                    checked={draft.access.maintenanceMode}
                    onChange={(maintenanceMode) =>
                      set("access", { ...draft.access, maintenanceMode })
                    }
                  />
                  <LocalizedEditor
                    label={t("settings.maintenanceMessage")}
                    value={draft.access.maintenanceMessage}
                    onChange={(maintenanceMessage) =>
                      set("access", { ...draft.access, maintenanceMessage })
                    }
                  />
                  <Toggle
                    label={t("settings.registrationOpen")}
                    checked={draft.access.registrationOpen}
                    onChange={(registrationOpen) =>
                      set("access", { ...draft.access, registrationOpen })
                    }
                  />
                  <div className={`${panel} space-y-4`}>
                    <Toggle
                      label={t("settings.announcementEnabled")}
                      checked={draft.access.announcement.enabled}
                      onChange={(enabled) =>
                        set("access", {
                          ...draft.access,
                          announcement: {
                            ...draft.access.announcement,
                            enabled,
                          },
                        })
                      }
                    />
                    <LocalizedEditor
                      label={t("settings.announcementText")}
                      value={draft.access.announcement.text}
                      onChange={(text) =>
                        set("access", {
                          ...draft.access,
                          announcement: { ...draft.access.announcement, text },
                        })
                      }
                    />
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(["startsAt", "endsAt"] as const).map((key) => (
                        <div key={key} className="flex flex-col gap-2 text-sm font-medium text-foreground">
                          <span className="block leading-[1.6]">{t(`settings.${key}`)}</span>
                          <DateTimePicker
                            value={draft.access.announcement[key] ? format(new Date(draft.access.announcement[key]!), "yyyy-MM-dd'T'HH:mm") : ""}
                            label={t(`settings.${key}`)}
                            onChange={(value) =>
                              set("access", {
                                ...draft.access,
                                announcement: {
                                  ...draft.access.announcement,
                                  [key]: value
                                    ? new Date(value).toISOString()
                                    : null,
                                },
                              })
                            }
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
              {group === "player" && (
                <div className="space-y-5">
                  <Field label={t("settings.defaultQuality")}>
                    <SettingsSelect
                      label={t("settings.defaultQuality")}
                      value={draft.player.defaultQuality}
                      onChange={(defaultQuality) =>
                        set("player", { ...draft.player, defaultQuality })
                      }
                      options={(["auto", "480p", "720p", "1080p"] as const).map(
                        (quality) => ({
                          value: quality,
                          label:
                            quality === "auto" ? t("settings.auto") : quality,
                        }),
                      )}
                    />
                  </Field>
                  <Toggle
                    label={t("settings.autoplayNext")}
                    checked={draft.player.autoplayNext}
                    onChange={(autoplayNext) =>
                      set("player", { ...draft.player, autoplayNext })
                    }
                  />
                  <Field label={t("settings.watermarkText")}>
                    <Input
                      className={field}
                      value={draft.player.watermarkText}
                      onChange={(event) =>
                        set("player", {
                          ...draft.player,
                          watermarkText: event.target.value,
                        })
                      }
                    />
                  </Field>
                </div>
              )}
              {group === "feed" && (
                <div className="space-y-5">
                  <Toggle label={t("settings.feedEnabled")} checked={draft.feed.enabled} onChange={(enabled) => set("feed", { ...draft.feed, enabled })} />
                  <Toggle label={t("settings.feedMenu")} checked={draft.feed.showInMenu} onChange={(showInMenu) => set("feed", { ...draft.feed, showInMenu })} />
                  <LocalizedEditor label={t("settings.feedTitle")} value={draft.feed.title} onChange={(title) => set("feed", { ...draft.feed, title })} />
                  <div className="space-y-2"><h3 className="font-medium">{t("settings.feedPinned")}</h3><p className="text-sm text-muted-foreground">{t("settings.feedPinnedHelp")}</p>
                    <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border p-3">{catalogMedia.data?.map((media) => <label key={media.id} className="flex items-center gap-2 text-sm"><Checkbox checked={draft.feed.pinnedMediaIds.includes(media.id)} onCheckedChange={(checked) => set("feed", { ...draft.feed, pinnedMediaIds: checked ? [...draft.feed.pinnedMediaIds, media.id] : draft.feed.pinnedMediaIds.filter((id) => id !== media.id) })} /><span>{media.slug}</span></label>)}</div>
                  </div>
                </div>
              )}
              {group === "albums" && (
                <div className="space-y-5">
                  <Toggle label={t("settings.albumsEnabled")} checked={draft.albums.enabled} onChange={(enabled) => set("albums", { ...draft.albums, enabled })} />
                  <Toggle label={t("settings.albumsMenu")} checked={draft.albums.showInMenu} onChange={(showInMenu) => set("albums", { ...draft.albums, showInMenu })} />
                  <Toggle label={t("settings.albumsAgeGate")} checked={draft.albums.requireAgeGate} onChange={(requireAgeGate) => set("albums", { ...draft.albums, requireAgeGate })} />
                  <SettingsSelect label={t("settings.albumsDefaultView")} value={draft.albums.defaultView ?? "grid"} options={[{ value: "grid", label: t("settings.albumsGridView") }, { value: "stack", label: t("settings.albumsStackView") }]} onChange={(defaultView) => set("albums", { ...draft.albums, defaultView })} />
                </div>
              )}
              {group === "telegramSync" && (
                <div className="space-y-5">
                  <Toggle label={t("settings.telegramSyncEnabled")} checked={draft.telegramSync.enabled} onChange={(enabled) => set("telegramSync", { ...draft.telegramSync, enabled })} />
                  <SettingsSelect label={t("settings.telegramSyncSendAs")} value={draft.telegramSync.sendAs} options={[{ value: "document", label: t("settings.telegramSyncDocument") }, { value: "media", label: t("settings.telegramSyncMedia") }]} onChange={(sendAs) => set("telegramSync", { ...draft.telegramSync, sendAs })} />
                  <SettingsSelect label={t("settings.telegramSyncLanguages")} value={draft.telegramSync.captionLanguages} options={[{ value: "both", label: t("settings.telegramSyncBoth") }, { value: "en", label: t("settings.en") }, { value: "km", label: t("settings.km") }]} onChange={(captionLanguages) => set("telegramSync", { ...draft.telegramSync, captionLanguages })} />
                  <Toggle label={t("settings.telegramSyncMature")} checked={draft.telegramSync.syncMature} onChange={(syncMature) => set("telegramSync", { ...draft.telegramSync, syncMature })} />
                  <p className="text-sm text-muted-foreground">{t("settings.telegramSyncDelete")}</p>
                </div>
              )}
              <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-3 rounded-b-xl border-t border-border bg-card/95 p-4 backdrop-blur sm:-mx-6 sm:-mb-6">
                <Button
                  type="button"
                  disabled={update.isPending || !dirty}
                  onClick={() => void save()}
                >
                  {update.isPending ? t("settings.saving") : t("settings.save")}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!dirty}
                  onClick={() => {
                    if (current.data)
                      setDraft((old) => ({
                        ...old,
                        [group]: current.data.value,
                      }));
                  }}
                >
                  {t("settings.discard")}
                </Button>
                {dirty && (
                  <span className="text-sm text-amber-500">
                    {t("settings.unsaved")}
                  </span>
                )}
                {saved && (
                  <span className="text-sm text-emerald-500">
                    {t("settings.saved")}
                  </span>
                )}
                {update.isError && (
                  <span role="alert" className="text-sm text-destructive">
                    {t("settings.saveError")}
                  </span>
                )}
              </div>
            </>
          )}
        </section>
        <section
          className={`${panel} max-w-5xl lg:col-start-2`}
          aria-label={t("settings.livePreview")}
        >
          <h2 className="text-lg font-semibold">{t("settings.livePreview")}</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(["dark", "light"] as const).map((theme) => (
              <div
                key={theme}
                className="min-h-44 rounded-xl border p-5"
                style={{
                  background: theme === "dark" ? "#09090d" : "#f8f8fb",
                  color: theme === "dark" ? "#fff" : "#17151f",
                  borderColor: theme === "dark" ? "#34343b" : "#e4e4e7",
                }}
              >
                <p className="text-sm opacity-70">
                  {t(`settings.themeModes.${theme}`)}
                </p>
                <h3 className="mt-3 text-xl font-semibold">
                  {draft.branding[
                    theme === "dark" ? "logoDark" : "logoLight"
                  ] ? (
                    <img
                      alt={draft.branding.siteName}
                      src={`${apiBaseUrl}/files/${draft.branding[theme === "dark" ? "logoDark" : "logoLight"]}/image`}
                      className="h-12 max-w-full object-contain"
                    />
                  ) : (
                    draft.branding.siteName
                  )}
                </h3>
                <p className="mt-1">
                  {draft.branding.tagline.en || draft.branding.tagline.km}
                </p>
                <span
                  className="mt-4 inline-block rounded-full px-4 py-2 text-white"
                  style={{ background: draft.theme.accentColor }}
                >
                  {t("settings.previewButton")}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
