import { useEffect, useState, type FormEvent } from "react";
import { UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { z } from "zod";
import { Pencil, Plus, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../../components/ui/card";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { Separator } from "../../components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../../components/ui/sheet";
import { ConfirmDialog } from "../../components/admin/ConfirmDialog";
import { EmptyState } from "../../components/admin/EmptyState";
import {
  useAdminGenre,
  useAdminGenres,
  useCreateGenre,
  useDeleteGenre,
  useDeleteGenreTranslation,
  useSetGenreTranslation,
  useUpdateGenre,
} from "./api/hooks";
import type { Genre } from "./api/mediaApi";

const genreSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  en: z.string().trim().min(1),
  km: z.string(),
});

function genreName(genre: Genre, locale: UserLocale) {
  return (
    genre.translations?.find((row) => row.locale === locale)?.name ??
    genre.translations?.find((row) => row.locale === UserLocale.English)
      ?.name ??
    genre.slug
  );
}

function GenreEditor({
  genre,
  onClose,
}: {
  genre: Genre;
  onClose: () => void;
}) {
  const { t } = useTranslation("admin");
  const detail = useAdminGenre(genre.id);
  const update = useUpdateGenre();
  const setTranslation = useSetGenreTranslation();
  const deleteTranslation = useDeleteGenreTranslation();
  const remove = useDeleteGenre();
  const [slug, setSlug] = useState(genre.slug);
  const [en, setEn] = useState("");
  const [km, setKm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!detail.data) return;
    setSlug(detail.data.slug);
    setEn(
      detail.data.translations?.find((row) => row.locale === UserLocale.English)
        ?.name ?? "",
    );
    setKm(
      detail.data.translations?.find((row) => row.locale === UserLocale.Khmer)
        ?.name ?? "",
    );
  }, [detail.data]);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = genreSchema.safeParse({ slug, en, km });
    if (!parsed.success) {
      setError(t("media.validation.genre"));
      return;
    }
    setBusy(true);
    try {
      await update.mutateAsync({ id: genre.id, slug: parsed.data.slug });
      await setTranslation.mutateAsync({
        genreId: genre.id,
        locale: UserLocale.English,
        name: parsed.data.en,
      });
      if (parsed.data.km.trim()) {
        await setTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
          name: parsed.data.km.trim(),
        });
      } else if (
        detail.data?.translations?.some(
          (row) => row.locale === UserLocale.Khmer,
        )
      ) {
        await deleteTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
        });
      }
      onClose();
    } catch {
      setError(t("media.actionError"));
    } finally {
      setBusy(false);
    }
  };
  const deleteGenre = async () => {
    try {
      await remove.mutateAsync(genre.id);
      onClose();
    } catch {
      setError(t("media.actionError"));
      throw new Error(t("media.actionError"));
    }
  };
  return (
    <SheetContent
      className="w-full overflow-y-auto p-6 sm:max-w-md"
      showCloseButton={false}
    >
      <SheetHeader className="p-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <SheetTitle>{genreName(genre, UserLocale.English)}</SheetTitle>
            <SheetDescription>{t("media.genresHelp")}</SheetDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t("users.close")}
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        </div>
      </SheetHeader>
      {detail.isError && (
        <p role="alert" className="mt-4 text-sm text-destructive">
          {t("media.loadError")}
        </p>
      )}
      <form onSubmit={(event) => void save(event)} className="mt-6 space-y-5">
        <div className="space-y-2">
          <Label htmlFor="genre-edit-slug">{t("media.slug")}</Label>
          <Input
            id="genre-edit-slug"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="genre-edit-en">{t("media.englishName")}</Label>
          <Input
            id="genre-edit-en"
            value={en}
            onChange={(event) => setEn(event.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="genre-edit-km">{t("media.khmerName")}</Label>
          <Input
            id="genre-edit-km"
            value={km}
            onChange={(event) => setKm(event.target.value)}
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2 pt-2">
          <Button
            type="submit"
            disabled={busy || detail.isPending || detail.isError}
          >
            {t("media.save")}
          </Button>
          <ConfirmDialog
            trigger={
              <Button type="button" variant="destructive" disabled={busy}>
                {t("media.delete")}
              </Button>
            }
            title={t("media.delete")}
            description={t("media.deleteGenreConfirm", { name: en || slug })}
            destructive
            onConfirm={deleteGenre}
          />
        </div>
      </form>
    </SheetContent>
  );
}

export function GenresPanel() {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en")
    ? UserLocale.English
    : UserLocale.Khmer;
  const genres = useAdminGenres();
  const create = useCreateGenre();
  const setTranslation = useSetGenreTranslation();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slug, setSlug] = useState("");
  const [en, setEn] = useState("");
  const [km, setKm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = genres.data?.find((genre) => genre.id === selectedId);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    const parsed = genreSchema.safeParse({ slug, en, km });
    if (!parsed.success) {
      setError(t("media.validation.genre"));
      return;
    }
    setBusy(true);
    try {
      const genre = await create.mutateAsync(parsed.data.slug);
      await setTranslation.mutateAsync({
        genreId: genre.id,
        locale: UserLocale.English,
        name: parsed.data.en,
      });
      if (parsed.data.km.trim())
        await setTranslation.mutateAsync({
          genreId: genre.id,
          locale: UserLocale.Khmer,
          name: parsed.data.km.trim(),
        });
      setSlug("");
      setEn("");
      setKm("");
    } catch {
      setError(t("media.actionError"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>{t("media.genresTitle")}</CardTitle>
        <CardDescription>{t("media.genresHelp")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="genre-new-slug">{t("media.slug")}</Label>
            <Input
              id="genre-new-slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="genre-new-en">{t("media.englishName")}</Label>
            <Input
              id="genre-new-en"
              value={en}
              onChange={(event) => setEn(event.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="genre-new-km">{t("media.khmerName")}</Label>
            <Input
              id="genre-new-km"
              value={km}
              onChange={(event) => setKm(event.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" disabled={busy} className="w-full">
            <Plus className="size-4" />
            {t("media.addGenre")}
          </Button>
        </form>
        <Separator />
        {genres.isPending ? (
          <p className="text-sm text-muted-foreground">{t("media.loading")}</p>
        ) : genres.isError ? (
          <p role="alert" className="text-sm text-destructive">
            {t("media.loadError")}
          </p>
        ) : genres.data.length === 0 ? (
          <EmptyState title={t("media.noGenres")} />
        ) : (
          <div className="max-h-80 space-y-1 overflow-y-auto pr-1">
            {genres.data.map((genre) => (
              <Button
                key={genre.id}
                type="button"
                variant="ghost"
                className="h-auto w-full justify-between gap-3 px-3 py-2 text-left"
                onClick={() => setSelectedId(genre.id)}
              >
                <span className="min-w-0 truncate">
                  {genreName(genre, locale)}
                </span>
                <Pencil
                  className="size-4 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              </Button>
            ))}
          </div>
        )}
      </CardContent>
      <Sheet
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
      >
        {selected && (
          <GenreEditor
            key={selected.id}
            genre={selected}
            onClose={() => setSelectedId(null)}
          />
        )}
      </Sheet>
    </Card>
  );
}
