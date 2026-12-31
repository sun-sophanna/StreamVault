import { useMemo, useRef, useState } from "react";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller } from "react-hook-form";
import { QualityBadge, UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Checkbox } from "../../../../components/ui/checkbox";
import { Badge } from "../../../../components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { useAdminGenres } from "../../api/hooks";
import { Button } from "../../../../components/ui/button";
import { api } from "../../../../lib/apiClient";
import type { MediaDraft } from "../useMediaDraft";

const languageCodes = ["en", "km", "th", "ja", "ko", "zh", "fr", "es"];
const countryCodes = ["US", "KH", "TH", "JP", "KR", "CN", "FR", "GB"];
interface Tag { id: string; slug: string; name?: string }
const useTags = () => useQuery({ queryKey: ["wizard-tags"], queryFn: async () => (await api.get<Tag[]>("/admin/catalog/tags")).data });
const useCreateTag = () => { const client = useQueryClient(); return useMutation({ mutationFn: async (slug: string) => (await api.post<Tag>("/admin/catalog/tags", { slug })).data,
  onSuccess: () => void client.invalidateQueries({ queryKey: ["wizard-tags"] }) }); };
const useSetTags = () => useMutation({ mutationFn: async (value: { id: string; ids: string[] }) =>
  (await api.put(`/admin/catalog/media/${value.id}/tags`, { ids: value.ids })).data });
export function ClassificationStep({ draft }: { draft: MediaDraft }) {
  const { t, i18n } = useTranslation("admin");
  const genres = useAdminGenres();
  const [search, setSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [tagIds, setTagIds] = useState<string[]>([]);
  const initializedTags = useRef<string | null>(null);
  const tags = useTags();
  const createTag = useCreateTag();
  const setTags = useSetTags();
  useEffect(() => { if (draft.detail.data && initializedTags.current !== draft.detail.data.id) {
    setTagIds(draft.detail.data.tags?.map((tag) => tag.id) ?? []); initializedTags.current = draft.detail.data.id;
  } }, [draft.detail.data]);
  const updateTags = (ids: string[]) => { setTagIds(ids); if (draft.draftId) void setTags.mutateAsync({ id: draft.draftId, ids }); };
  const addTag = async () => { const slug = tagSearch.trim().toLowerCase().replace(/\s+/gu, "-"); if (!slug) return;
    const existing = tags.data?.find((tag) => tag.slug === slug || tag.name?.toLowerCase() === tagSearch.toLowerCase());
    const tag = existing ?? await createTag.mutateAsync(slug);
    if (!tagIds.includes(tag.id)) updateTags([...tagIds, tag.id]); setTagSearch(""); };
  const locale = i18n.language.startsWith("km") ? UserLocale.Khmer : UserLocale.English;
  const names = useMemo(() => new Map((genres.data ?? []).map((genre) => [genre.id,
    genre.translations?.find((row) => row.locale === locale)?.name ?? genre.translations?.find((row) => row.locale === UserLocale.English)?.name ?? genre.slug])), [genres.data, locale]);
  const toggle = (id: string) => draft.form.setValue("genreIds", draft.values.genreIds.includes(id)
    ? draft.values.genreIds.filter((value) => value !== id) : [...draft.values.genreIds, id], { shouldDirty: true });
  return <section className="space-y-5"><div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.classification")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.classificationHelp")}</p></div>
    <Card><CardContent className="space-y-4 p-5"><div><h3 className="font-semibold">{t("media.genresTitle")} <span className="text-destructive">*</span></h3><p className="text-xs text-muted-foreground">{t("wizard.flow.genreHelp")}</p></div>
      <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("wizard.searchGenres")} aria-label={t("wizard.searchGenres")} />
      <div className="flex flex-wrap gap-2">{draft.values.genreIds.map((id) => <Badge key={id} variant="secondary"><button type="button" onClick={() => toggle(id)} aria-label={`${t("wizard.flow.remove")} ${names.get(id)}`}>{names.get(id)} ×</button></Badge>)}</div>
      {genres.isPending ? <p className="text-sm text-muted-foreground">{t("media.loading")}</p> : genres.isError ? <p role="alert" className="text-sm text-destructive">{t("media.loadError")}</p> :
        <div className="max-h-80 space-y-1 overflow-y-auto">{genres.data?.filter((genre) => !search || (names.get(genre.id) ?? "").toLocaleLowerCase().includes(search.toLocaleLowerCase())).map((genre) =>
          <label key={genre.id} className={`flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-accent ${genre.parentId ? "ml-5" : "font-semibold"}`}><Checkbox checked={draft.values.genreIds.includes(genre.id)} onCheckedChange={() => toggle(genre.id)} /><span>{names.get(genre.id)}</span></label>)}</div>}
      {draft.blocked.includes("genres") && <p role="alert" className="text-sm text-destructive">{t("wizard.flow.errors.genres")}</p>}
    </CardContent></Card>
    <Card><CardContent className="space-y-3 p-5"><h3 className="font-semibold">{t("wizard.tags")}</h3><div className="flex flex-wrap gap-2">{tagIds.map((id) => { const tag = tags.data?.find((row) => row.id === id); return <Badge key={id} variant="secondary"><button type="button" onClick={() => updateTags(tagIds.filter((value) => value !== id))} aria-label={`${t("wizard.flow.remove")} ${tag?.name ?? tag?.slug ?? id}`}>{tag?.name ?? tag?.slug ?? id} ×</button></Badge>; })}</div>
      <div className="flex gap-2"><Input value={tagSearch} onChange={(event) => setTagSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void addTag(); } }} placeholder={t("wizard.newTag")} aria-label={t("wizard.newTag")} /><Button type="button" variant="outline" onClick={() => void addTag()} disabled={!tagSearch.trim() || createTag.isPending}>{t("wizard.flow.addTag")}</Button></div>
      {tagSearch && <div className="max-h-32 overflow-y-auto rounded-lg border">{tags.data?.filter((tag) => !tagIds.includes(tag.id) && `${tag.name ?? ""} ${tag.slug}`.toLowerCase().includes(tagSearch.toLowerCase())).map((tag) => <button key={tag.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => { updateTags([...tagIds, tag.id]); setTagSearch(""); }}>{tag.name || tag.slug}</button>)}</div>}
      {setTags.isError && <p role="alert" className="text-sm text-destructive">{t("media.saveError")}</p>}
    </CardContent></Card>
    <Card><CardContent className="grid gap-4 p-5 sm:grid-cols-2"><label className="text-sm font-medium">{t("wizard.country")}
      <Controller name="country" control={draft.form.control} render={({ field }) => <Select<string> value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}><SelectTrigger className="mt-2 w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{t("wizard.none")}</SelectItem>{countryCodes.map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select>} /></label>
      <label className="text-sm font-medium">{t("wizard.originalLanguage")}
        <Controller name="originalLanguage" control={draft.form.control} render={({ field }) => <Select<string> value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}><SelectTrigger className="mt-2 w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{t("wizard.none")}</SelectItem>{languageCodes.map((code) => <SelectItem key={code} value={code}>{code}</SelectItem>)}</SelectContent></Select>} /></label>
      <label className="text-sm font-medium">{t("wizard.audioLanguages")}<Input {...draft.form.register("audioLanguages", { onChange: () => draft.markManual("audioLanguages") })} placeholder={t("wizard.languagesHint")} className="mt-2" /></label>
      <label className="text-sm font-medium">{t("wizard.subtitleLanguages")}<Input {...draft.form.register("subtitleLanguages", { onChange: () => draft.markManual("subtitleLanguages") })} placeholder={t("wizard.languagesHint")} className="mt-2" /></label>
      <label className="text-sm font-medium">{t("wizard.autofill.qualityBadge")}
        <Select<string> value={draft.qualityBadge ?? "none"} onValueChange={(value) => draft.setQualityBadge(value === "none" ? null : value)}><SelectTrigger className="mt-2 w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{t("wizard.none")}</SelectItem>{Object.values(QualityBadge).map((badge) => <SelectItem key={badge} value={badge}>{badge}</SelectItem>)}</SelectContent></Select>
      </label>
    </CardContent></Card>
  </section>;
}
