import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export interface CatalogoPreco {
  produto_nome: string;
  valor_mensal: number;
  valor_setup: number;
}

/** Mapa produto_nome → override de preço do catálogo padrão. */
export function useCatalogoPrecos() {
  return useQuery<Record<string, CatalogoPreco>>({
    queryKey: ["catalogo_precos"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("catalogo_precos")
        .select("produto_nome, valor_mensal, valor_setup");
      if (error) throw error;
      return Object.fromEntries(
        (data || []).map((r) => [
          r.produto_nome,
          { produto_nome: r.produto_nome, valor_mensal: Number(r.valor_mensal), valor_setup: Number(r.valor_setup) },
        ]),
      );
    },
    staleTime: 60_000,
  });
}

/** Salva (upsert) o preço base de um produto do catálogo. */
export function useSaveCatalogoPreco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (p: CatalogoPreco) => {
      const { error } = await supabase
        .from("catalogo_precos")
        .upsert({
          produto_nome: p.produto_nome,
          valor_mensal: p.valor_mensal,
          valor_setup: p.valor_setup,
          updated_at: new Date().toISOString(),
        });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["catalogo_precos"] }),
  });
}

/** Remove o override, voltando ao preço padrão do código. */
export function useResetCatalogoPreco() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (produto_nome: string) => {
      const { error } = await supabase
        .from("catalogo_precos")
        .delete()
        .eq("produto_nome", produto_nome);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["catalogo_precos"] }),
  });
}
