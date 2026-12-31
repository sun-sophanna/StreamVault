import { useEffect, useRef, useState } from "react";
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { PersonRole, UserLocale } from "@streamvault/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../../../../components/ui/button";
import { Card, CardContent } from "../../../../components/ui/card";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { useCreateWizardPerson, useSaveWizardCredits, useWizardPeople, type WizardCredit } from "../peopleHooks";
import type { MediaDraft } from "../useMediaDraft";
import { api } from "../../../../lib/apiClient";

function CreditRow({ row, index, names, onChange, onDelete }: {
  row: WizardCredit; index: number; names: Map<string, string>;
  onChange: (row: WizardCredit) => void; onDelete: () => void;
}) {
  const { t } = useTranslation("admin");
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: `${row.personId}-${index}` });
  return <div ref={setNodeRef} style={{ transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined, transition }} className="grid gap-2 rounded-lg border bg-card p-3 sm:grid-cols-[auto_minmax(0,1fr)_140px_minmax(0,1fr)_auto]">
    <button type="button" {...attributes} {...listeners} aria-label={t("wizard.flow.reorderPerson")} className="cursor-grab rounded px-2 focus-visible:outline-2 focus-visible:outline-primary">☰</button>
    <span className="self-center truncate text-sm">{names.get(row.personId) ?? row.personId}</span>
    <Select<PersonRole> value={row.role} onValueChange={(value) => { if (value) onChange({ ...row, role: value }); }}><SelectTrigger aria-label={t("wizard.role")}><SelectValue /></SelectTrigger><SelectContent>{Object.values(PersonRole).map((role) => <SelectItem key={role} value={role}>{t(`wizard.roles.${role}`)}</SelectItem>)}</SelectContent></Select>
    <Input value={row.characterName} onChange={(event) => onChange({ ...row, characterName: event.target.value })} placeholder={t("wizard.characterName")} aria-label={t("wizard.characterName")} />
    <Button type="button" variant="ghost" onClick={onDelete}>{t("media.delete")}</Button>
  </div>;
}
export function PeopleStep({ draft }: { draft: MediaDraft }) {
  const { t, i18n } = useTranslation("admin");
  const people = useWizardPeople();
  const create = useCreateWizardPerson();
  const save = useSaveWizardCredits();
  const [credits, setCredits] = useState<WizardCredit[]>([]);
  const [search, setSearch] = useState("");
  const [newName, setNewName] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const loaded = useRef<string | null>(null);
  const latestCredits = useRef<WizardCredit[]>([]);
  const changed = useRef(false);
  useEffect(() => { latestCredits.current = credits; if (loaded.current) changed.current = true; }, [credits]);
  useEffect(() => () => {
    if (draft.draftId && changed.current) void api.put(`/admin/catalog/media/${draft.draftId}/credits`,
      { credits: latestCredits.current.map((row, index) => ({ ...row, sortOrder: index })) });
  }, [draft.draftId]);
  useEffect(() => { if (draft.detail.data && loaded.current !== draft.detail.data.id) {
    setCredits(draft.detail.data.people?.map((row) => ({ personId: row.personId, role: row.role, characterName: row.characterName, sortOrder: row.sortOrder })) ?? []);
    loaded.current = draft.detail.data.id;
    changed.current = false;
  } }, [draft.detail.data]);
  useEffect(() => { if (!draft.draftId || loaded.current !== draft.draftId) return;
    const timer = window.setTimeout(() => void save.mutateAsync({ mediaId: draft.draftId!, credits: credits.map((row, index) => ({ ...row, sortOrder: index })) }), 1500);
    return () => window.clearTimeout(timer);
  }, [credits, draft.draftId]);
  const names = new Map((people.data ?? []).map((person) => [person.id,
    person.translations?.find((row) => row.locale === (i18n.language.startsWith("km") ? UserLocale.Khmer : UserLocale.English))?.name ?? person.translations?.[0]?.name ?? person.name ?? person.id]));
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const dragEnd = ({ active, over }: DragEndEvent) => { if (!over || active.id === over.id) return;
    const from = Number(String(active.id).split("-").at(-1)); const to = Number(String(over.id).split("-").at(-1));
    if (Number.isInteger(from) && Number.isInteger(to)) setCredits(arrayMove(credits, from, to)); };
  const addPerson = (id: string) => { setCredits((old) => [...old, { personId: id, role: PersonRole.Actor, characterName: "", sortOrder: old.length }]); setSearch(""); };
  const createPerson = async () => { if (!newName.trim()) return; const result = await create.mutateAsync(newName.trim()); addPerson(result.id); setNewName(""); setDialogOpen(false); };
  return <section className="space-y-5"><div><h2 id="wizard-step-heading" tabIndex={-1} className="text-xl font-semibold">{t("wizard.flow.people")}</h2><p className="mt-1 text-sm text-muted-foreground">{t("wizard.flow.peopleHelp")}</p></div>
    <Card><CardContent className="space-y-4 p-5"><div className="flex flex-wrap gap-2"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("wizard.flow.searchPeople")} aria-label={t("wizard.flow.searchPeople")} className="max-w-xs" /><Button type="button" variant="outline" onClick={() => setDialogOpen(true)}>{t("wizard.createPerson")}</Button></div>
      {search && <div className="max-h-40 overflow-y-auto rounded-lg border">{people.data?.filter((person) => (names.get(person.id) ?? "").toLocaleLowerCase().includes(search.toLocaleLowerCase())).map((person) => <button key={person.id} type="button" className="block w-full px-3 py-2 text-left text-sm hover:bg-accent" onClick={() => addPerson(person.id)}>{names.get(person.id)}</button>)}</div>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}><SortableContext items={credits.map((row, index) => `${row.personId}-${index}`)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">{credits.map((row, index) => <CreditRow key={`${row.personId}-${index}`} row={row} index={index} names={names}
          onChange={(next) => setCredits((old) => old.map((item, position) => position === index ? next : item))}
          onDelete={() => setCredits((old) => old.filter((_, position) => position !== index))} />)}</div>
      </SortableContext></DndContext>
      {save.isPending && <p role="status" className="text-xs text-muted-foreground">{t("media.saving")}</p>}
      {save.isError && <p role="alert" className="text-xs text-destructive">{t("media.saveError")}</p>}
    </CardContent></Card>
    <Dialog open={dialogOpen} onOpenChange={setDialogOpen}><DialogContent><DialogHeader><DialogTitle>{t("wizard.createPerson")}</DialogTitle></DialogHeader>
      <Input value={newName} onChange={(event) => setNewName(event.target.value)} placeholder={t("wizard.newPerson")} aria-label={t("wizard.newPerson")} />
      <Button type="button" onClick={() => void createPerson()} disabled={create.isPending || !newName.trim()}>{t("wizard.createPerson")}</Button></DialogContent></Dialog>
  </section>;
}
