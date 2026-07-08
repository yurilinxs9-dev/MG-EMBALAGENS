-- Overrides de preço do catálogo padrão (SERVICOS_PADRAO é hardcoded no front).
-- Chave = nome do produto. Guardado globalmente (app compartilhado da agência).
CREATE TABLE IF NOT EXISTS public.catalogo_precos (
  produto_nome TEXT PRIMARY KEY,
  valor_mensal NUMERIC NOT NULL DEFAULT 0,
  valor_setup  NUMERIC NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.catalogo_precos ENABLE ROW LEVEL SECURITY;

-- App invite-only: todo usuário autenticado lê e escreve (mesmo padrão de app_settings)
CREATE POLICY "authenticated_read_catalogo"
  ON public.catalogo_precos FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_write_catalogo"
  ON public.catalogo_precos FOR ALL TO authenticated USING (true) WITH CHECK (true);
