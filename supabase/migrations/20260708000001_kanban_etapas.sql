-- Etapas dinâmicas do Kanban. propostas.status guarda o slug da etapa (TEXT livre).
-- Compartilhado globalmente (board único da agência).
CREATE TABLE IF NOT EXISTS public.kanban_etapas (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug       TEXT NOT NULL UNIQUE,
  nome       TEXT NOT NULL,
  cor        TEXT NOT NULL DEFAULT 'slate',
  ordem      INTEGER NOT NULL DEFAULT 0,
  is_sistema BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.kanban_etapas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "authenticated_read_etapas"
  ON public.kanban_etapas FOR SELECT TO authenticated USING (true);

CREATE POLICY "authenticated_write_etapas"
  ON public.kanban_etapas FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Página pública lê etapa da proposta (anon): só leitura
CREATE POLICY "anon_read_etapas"
  ON public.kanban_etapas FOR SELECT TO anon USING (true);

-- Seed com as 5 etapas atuais (slugs = valores já gravados em propostas.status)
INSERT INTO public.kanban_etapas (slug, nome, cor, ordem, is_sistema) VALUES
  ('novo_lead',        'Novo Lead',        'blue',    0, true),
  ('proposta_enviada', 'Proposta Enviada', 'amber',   1, true),
  ('em_negociacao',    'Em Negociação',    'purple',  2, true),
  ('fechado',          'Fechado',          'emerald', 3, true),
  ('perdido',          'Perdido',          'red',     4, true)
ON CONFLICT (slug) DO NOTHING;

CREATE TRIGGER update_kanban_etapas_updated_at
  BEFORE UPDATE ON public.kanban_etapas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
