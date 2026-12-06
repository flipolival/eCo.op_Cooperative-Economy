-- ============================================================
-- MIGRAÇÃO: migration_origens_materiais.sql
-- ------------------------------------------------------------
-- Roteiro de Materiais: um material pode vir de VÁRIOS materiais
-- (por exemplo, uma transformação que usa várias matérias-primas, ou uma
-- matéria-prima que nasce de resíduos de outra publicação).
--
-- Até agora só havia materiais_circulares.origem_id (uma única origem).
-- Essa coluna mantém-se — passa a guardar a PRIMEIRA origem escolhida — para
-- não partir as funções de economia que a usam; a lista completa fica nesta
-- tabela de ligação.
--
-- Visibilidade: quem vê um material vê de onde ele vem (a política de leitura
-- reutiliza a RLS de materiais_circulares). Só o dono do material pode
-- acrescentar/remover origens, e só de materiais que ele próprio consegue ver.
--
-- Idempotente: pode ser corrida mais do que uma vez.
-- Executar no editor SQL do Supabase ANTES de publicar o código novo.
-- ============================================================

create table if not exists public.materiais_circulares_origens (
  material_id uuid not null references public.materiais_circulares(id) on delete cascade,
  origem_id   uuid not null references public.materiais_circulares(id) on delete cascade,
  criado_em   timestamptz not null default now(),
  primary key (material_id, origem_id),
  check (material_id <> origem_id)
);

create index if not exists idx_materiais_origens_origem
  on public.materiais_circulares_origens (origem_id);

alter table public.materiais_circulares_origens enable row level security;

drop policy if exists "Origens visíveis com o material" on public.materiais_circulares_origens;
create policy "Origens visíveis com o material"
  on public.materiais_circulares_origens for select
  using (exists (select 1 from public.materiais_circulares m where m.id = material_id));

drop policy if exists "Dono do material cria origens" on public.materiais_circulares_origens;
create policy "Dono do material cria origens"
  on public.materiais_circulares_origens for insert
  with check (
    exists (select 1 from public.materiais_circulares m where m.id = material_id and m.user_id = auth.uid())
    and exists (select 1 from public.materiais_circulares o where o.id = origem_id)
  );

drop policy if exists "Dono do material remove origens" on public.materiais_circulares_origens;
create policy "Dono do material remove origens"
  on public.materiais_circulares_origens for delete
  using (exists (select 1 from public.materiais_circulares m where m.id = material_id and m.user_id = auth.uid()));

-- Permissões de tabela (esta base de dados usa grants explícitos): leitura para
-- visitantes e utilizadores (como os materiais), escrita só com sessão.
-- Não há UPDATE: para mudar uma origem apaga-se e volta a criar-se.
grant select on public.materiais_circulares_origens to anon, authenticated;
grant insert, delete on public.materiais_circulares_origens to authenticated;

-- Copia as origens que já existiam (uma por material).
insert into public.materiais_circulares_origens (material_id, origem_id)
select id, origem_id
from public.materiais_circulares
where origem_id is not null and origem_id <> id
on conflict do nothing;

-- ------------------------------------------------------------
-- VERIFICAÇÃO (correr à parte, depois de aplicar):
--   select count(*) from public.materiais_circulares_origens;
--   select polname from pg_policy
--   where polrelid = 'public.materiais_circulares_origens'::regclass;   -- 3 políticas
-- Teste manual: com a sessão de A, tentar inserir uma origem num material
-- de B tem de falhar (violates row-level security policy).
-- ------------------------------------------------------------
