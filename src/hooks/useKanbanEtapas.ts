import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface KanbanEtapa {
  id: string;
  slug: string;
  nome: string;
  cor: string;
  ordem: number;
  is_sistema: boolean;
}

function slugify(nome: string) {
  const base = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return `${base || "etapa"}_${Math.random().toString(36).slice(2, 7)}`;
}

/** Lista etapas ordenadas. */
export function useKanbanEtapas() {
  return useQuery<KanbanEtapa[]>({
    queryKey: ["kanban_etapas"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kanban_etapas")
        .select("id, slug, nome, cor, ordem, is_sistema")
        .order("ordem", { ascending: true });
      if (error) throw error;
      return (data || []) as KanbanEtapa[];
    },
    staleTime: 60_000,
  });
}

export function useCreateEtapa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ nome, cor, ordem }: { nome: string; cor: string; ordem: number }) => {
      const { error } = await supabase.from("kanban_etapas").insert({
        slug: slugify(nome),
        nome,
        cor,
        ordem,
        is_sistema: false,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kanban_etapas"] }),
  });
}

export function useUpdateEtapa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; nome?: string; cor?: string; ordem?: number }) => {
      const { error } = await supabase.from("kanban_etapas").update(updates).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kanban_etapas"] }),
  });
}

/** Persiste nova ordem (array de ids na ordem desejada). */
export function useReorderEtapas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      await Promise.all(
        ids.map((id, ordem) => supabase.from("kanban_etapas").update({ ordem }).eq("id", id)),
      );
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["kanban_etapas"] }),
  });
}

/**
 * Apaga uma etapa. Move as propostas dessa etapa para `fallbackSlug` antes,
 * pra não deixar cards órfãos (status apontando pra etapa inexistente).
 */
export function useDeleteEtapa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, slug, fallbackSlug }: { id: string; slug: string; fallbackSlug: string }) => {
      const { error: moveErr } = await supabase
        .from("propostas")
        .update({ status: fallbackSlug })
        .eq("status", slug);
      if (moveErr) throw moveErr;
      const { error } = await supabase.from("kanban_etapas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["kanban_etapas"] });
      qc.invalidateQueries({ queryKey: ["propostas"] });
    },
  });
}
