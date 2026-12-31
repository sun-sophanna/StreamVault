import { useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { AgeRating, UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../../../../components/ui/button";
import { Card, CardContent } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Textarea } from "../../../../components/ui/textarea";
import { DatePicker } from "../../../../components/ui/date-picker";
import { Tabs, TabsList, TabsTrigger } from "../../../../components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { Badge } from "../../../../components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useMediaSlugCheck, useTmdbConfig, useTmdbSearch } from "../../api/hooks";
import { mediaApi } from "../../api/mediaApi";
import { useAdminGenres } from "../../api/hooks";
import { slugFromTitle } from "../../mediaAutofill";
import type { MediaDraft } from "../useMediaDraft";
import type { AutofillField } from "../../mediaAutofill";

export function DetailsStep({ draft }: { draft: MediaDraft }) {
  const { t } = useTranslation("admin");
  const [language, setLanguage] = useState<UserLocale>(UserLocale.English);
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [tmdbOpen, setTmdbOpen] = useState(false);
  const tmdbConfig = useTmdbConfig();
  const genres = useAdminGenres();
  const tmdbSearch = useTmdbSearch(draft.values.originalTitle || draft.values.titleEn,
    draft.values.year ? Number(draft.values.year) : undefined,
    draft.values.type === "movie" ? "movie" : "tv", tmdbOpen);
  const slugCheck = useMediaSlugCheck(slug, draft.draftId);
  useEffect(() => { const timer = window.setTimeout(() => setSlug(draft.values.slug), 350); return () => window.clearTimeout(timer); }, [draft.values.slug]);
  const auto = (field: AutofillField) => draft.autofilled[field] ? <span className="ml-2 inline-flex items-center gap-1"><Badge variant="secondary" title={t(`wizard.autofill.sources.${draft.autofilled[field]!.source}`)}>{t("wizard.autofill.auto")}</Badge><button type="button" className="text-xs text-primary underline" onClick={() => draft.resetFromVideo(field)}>{t("wizard.autofill.reset")}</button></span> : null;
  const chooseTmdb = async (id: number) => {
    const result = await mediaApi.tmdbDetails(id, draft.values.type === "movie" ? "movie" : "tv");
    for (const field of ["titleEn", "originalTitle", "year", "runtimeMinutes", "releaseDate"] as const) draft.markManual(field);
    draft.setTmdbId(String(result.id));
    draft.form.setValue("titleEn", result.title, { shouldDirty: true });
    draft.form.setValue("originalTitle", result.originalTitle || result.title, { shouldDirty: true });
    draft.form.setValue("descriptionEn", result.description, { shouldDirty: true });
    if (result.releaseDate) { draft.form.setValue("releaseDate", result.releaseDate, { shouldDirty: true }); draft.form.setValue("year", result.releaseDate.slice(0, 4), { shouldDirty: true }); }
    if (result.runtimeMinutes) draft.form.setValue("runtimeMinutes", String(result.runtimeMinutes), { shouldDirty: true });
    if (!draft.form.getFieldState("slug").isDirty) draft.form.setValue("slug", slugFromTitle(result.title), { shouldDirty: true });
    const genreIds = (genres.data ?? []).filter((genre) => genre.translations?.some((row) =>
      result.genreNames?.some((name) => row.name.toLowerCase() === name.toLowerCase()))).map((genre) => genre.id);
    if (genreIds.length) draft.form.setValue("genreIds", genreIds, { shouldDirty: true });
    draft.setTmdbImages({ posterUrl: result.posterUrl, backdropUrl: result.backdropUrl });
    setTmdbOpen(false);
  };
  return <section className="space-y-5"><div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.details")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.detailsHelp")}</p></div>
    <Card><CardContent className="space-y-5 p-5">
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">{t("media.slug")} <span className="text-destructive">*</span>{auto("slug")}
        <Input {...draft.form.register("slug", { onChange: () => draft.markManual("slug") })} className="mt-2" aria-invalid={draft.blocked.includes("slug")} />
        {slug && slugCheck.data && <span className={`mt-1 block text-xs ${slugCheck.data.available ? "text-emerald-600" : "text-destructive"}`}>{t(slugCheck.data.available ? "wizard.autofill.available" : "wizard.autofill.taken")}</span>}
      </label><label className="text-sm font-medium">{t("wizard.originalTitle")}{auto("originalTitle")}<Input {...draft.form.register("originalTitle", { onChange: () => draft.markManual("originalTitle") })} className="mt-2" /></label>
        <label className="text-sm font-medium">{t("media.year")}{auto("year")}<Input {...draft.form.register("year", { onChange: () => draft.markManual("year") })} inputMode="numeric" className="mt-2" /></label>
        <label className="text-sm font-medium">{t("wizard.runtime")}{auto("runtimeMinutes")}<Input {...draft.form.register("runtimeMinutes", { onChange: () => draft.markManual("runtimeMinutes") })} type="number" min={1} className="mt-2" /></label>
        <label className="text-sm font-medium">{t("wizard.ageRating")}
          <Controller name="ageRating" control={draft.form.control} render={({ field }) => <Select<string> value={field.value || "none"} onValueChange={(value) => field.onChange(value === "none" ? "" : value)}><SelectTrigger className="mt-2 w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">{t("wizard.none")}</SelectItem>{Object.values(AgeRating).map((rating) => <SelectItem key={rating} value={rating}>{rating}</SelectItem>)}</SelectContent></Select>} />
        </label>
      </div>
      {draft.blocked.filter((issue) => issue === "title" || issue === "slug" || issue === "year").map((issue) => <p key={issue} role="alert" className="text-sm text-destructive">{t(`wizard.flow.errors.${issue}`)}</p>)}
      {tmdbConfig.data?.enabled && <Button type="button" variant="outline" onClick={() => setTmdbOpen(true)}>{t("wizard.autofill.tmdbMatch")}</Button>}
    </CardContent></Card>
    <Card><CardContent className="space-y-4 p-5"><div><h3 className="font-semibold">{t("media.translations")}</h3><p className="text-xs text-muted-foreground">{t("media.englishRequired")}</p></div>
      <Tabs value={language} onValueChange={(value) => setLanguage(value as UserLocale)}><TabsList aria-label={t("media.languageTabs")}>
        <TabsTrigger value={UserLocale.English}>{t("media.english")} <span aria-hidden="true" className={`ml-1 size-1.5 rounded-full ${draft.values.titleEn ? "bg-emerald-500" : "bg-amber-500"}`} /></TabsTrigger>
        <TabsTrigger value={UserLocale.Khmer}>{t("media.khmer")} <span aria-hidden="true" className={`ml-1 size-1.5 rounded-full ${draft.values.titleKm ? "bg-emerald-500" : "bg-amber-500"}`} /></TabsTrigger>
      </TabsList></Tabs>
      {language === UserLocale.Khmer ? <div className="space-y-4"><label className="block text-sm font-medium">{t("media.titleField")}<Input {...draft.form.register("titleKm")} className="mt-2" /></label>
        <label className="block text-sm font-medium">{t("media.descriptionField")}<Textarea {...draft.form.register("descriptionKm")} rows={5} className="mt-2" /></label>
        <Button type="button" variant="outline" size="sm" onClick={() => { draft.form.setValue("titleKm", draft.values.titleEn, { shouldDirty: true }); draft.form.setValue("descriptionKm", draft.values.descriptionEn, { shouldDirty: true }); }}>{t("wizard.flow.copyEnglish")}</Button></div>
        : <div className="space-y-4"><label className="block text-sm font-medium">{t("media.titleField")} <span className="text-destructive">*</span>{auto("titleEn")}<Input {...draft.form.register("titleEn", { onChange: () => draft.markManual("titleEn") })} className="mt-2" aria-invalid={draft.blocked.includes("title")} /></label>
          <label className="block text-sm font-medium">{t("media.descriptionField")}<Textarea {...draft.form.register("descriptionEn")} rows={5} className="mt-2" /></label></div>}
    </CardContent></Card>
    <details open={optionalOpen} onToggle={(event) => setOptionalOpen(event.currentTarget.open)} className="rounded-xl border bg-card p-5"><summary className="cursor-pointer font-semibold">{t("wizard.flow.optionalDetails")}</summary>
      <div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">{t("wizard.releaseDate")}{auto("releaseDate")}<Controller name="releaseDate" control={draft.form.control} render={({ field }) => <DatePicker value={field.value} onChange={(value) => { draft.markManual("releaseDate"); field.onChange(value); }} label={t("wizard.releaseDate")} className="mt-2" />} /></label>
        <label className="text-sm font-medium">{t("media.rating")}<Input {...draft.form.register("rating")} type="number" min={0} max={10} step={0.1} className="mt-2" /></label>
        <label className="text-sm font-medium">{t("wizard.studio")}<Input {...draft.form.register("studio")} className="mt-2" /></label></div>
    </details>
    <Dialog open={tmdbOpen} onOpenChange={setTmdbOpen}><DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle>{t("wizard.autofill.tmdbMatch")}</DialogTitle></DialogHeader>
      {tmdbSearch.isPending && <p className="text-muted-foreground">{t("media.loading")}</p>}
      {tmdbSearch.data?.map((item) => <Button type="button" variant="ghost" key={item.id} className="h-auto w-full justify-start text-left" onClick={() => void chooseTmdb(item.id)}>{item.title} {item.releaseDate && `(${item.releaseDate.slice(0, 4)})`}</Button>)}
      {tmdbSearch.isError && <p role="alert" className="text-destructive">{t("wizard.autofill.tmdbError")}</p>}</DialogContent></Dialog>
  </section>;
}
