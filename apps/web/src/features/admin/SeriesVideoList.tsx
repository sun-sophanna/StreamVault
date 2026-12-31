import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";

export interface SelectedEpisodeVideo {
  id: string;
  name: string;
  seriesTitle: string;
  durationSec: number | null;
  season: number;
  episode: number;
}

function SortableRow({ file, onUpdate, onRemove }: {
  file: SelectedEpisodeVideo;
  onUpdate: (change: Partial<SelectedEpisodeVideo>) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation("admin");
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: file.id });
  return <div ref={setNodeRef} style={{ transform: transform ? `translate3d(${transform.x}px, ${transform.y}px, 0)` : undefined, transition }}
    className="grid items-center gap-2 rounded-lg border border-border bg-card p-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,120px)_80px_80px_auto]">
    <button type="button" {...attributes} {...listeners} className="cursor-grab rounded px-2 text-muted-foreground focus-visible:outline-2 focus-visible:outline-primary" aria-label={t("wizard.autofill.reorderEpisode")}>☰</button>
    <span className="min-w-0 truncate text-sm">{file.name}</span>
    <Input aria-label={t("wizard.autofill.seriesTitle")} value={file.seriesTitle} onChange={(event) => onUpdate({ seriesTitle: event.target.value })} />
    <Input type="number" min={1} aria-label={t("wizard.autofill.seasonNumber")} value={file.season} onChange={(event) => onUpdate({ season: Number(event.target.value) })} />
    <Input type="number" min={1} aria-label={t("wizard.autofill.episodeNumber")} value={file.episode} onChange={(event) => onUpdate({ episode: Number(event.target.value) })} />
    <Button type="button" variant="ghost" onClick={onRemove}>{t("media.clear")}</Button>
  </div>;
}

export function SeriesVideoList({ files, onChange }: { files: SelectedEpisodeVideo[]; onChange: (files: SelectedEpisodeVideo[]) => void }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = files.findIndex((file) => file.id === active.id);
    const to = files.findIndex((file) => file.id === over.id);
    if (from >= 0 && to >= 0) {
      const moved = arrayMove(files, from, to);
      const seasonCounts = new Map<number, number>();
      onChange(moved.map((file) => {
        const number = (seasonCounts.get(file.season) ?? 0) + 1;
        seasonCounts.set(file.season, number);
        return { ...file, episode: number };
      }));
    }
  };
  return <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
    <SortableContext items={files.map((file) => file.id)} strategy={verticalListSortingStrategy}>
      <div className="space-y-2">{files.map((file) => <SortableRow key={file.id} file={file}
        onUpdate={(change) => onChange(files.map((row) => row.id === file.id ? { ...row, ...change } : row))}
        onRemove={() => onChange(files.filter((row) => row.id !== file.id))} />)}</div>
    </SortableContext>
  </DndContext>;
}
