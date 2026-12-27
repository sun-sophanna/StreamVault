import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../lib/apiClient";
import { UserLocale, type PersonRole } from "@streamvault/shared";

export interface WizardPerson { id: string; name?: string; translations?: Array<{ locale: UserLocale; name: string }> }
export interface WizardCredit { personId: string; role: PersonRole; characterName: string; sortOrder: number }
export const useWizardPeople = () => useQuery({ queryKey: ["wizard-people"], queryFn: async () => (await api.get<WizardPerson[]>("/admin/catalog/people")).data });
export const useCreateWizardPerson = () => {
  const client = useQueryClient();
  return useMutation({ mutationFn: async (name: string) => {
    const person = (await api.post<WizardPerson>("/admin/catalog/people", {})).data;
    await api.put(`/admin/catalog/people/${person.id}/translations/en`, { name });
    return person;
  }, onSuccess: () => void client.invalidateQueries({ queryKey: ["wizard-people"] }) });
};
export const useSaveWizardCredits = () => useMutation({ mutationFn: async (value: { mediaId: string; credits: WizardCredit[] }) =>
  (await api.put(`/admin/catalog/media/${value.mediaId}/credits`, { credits: value.credits })).data });
