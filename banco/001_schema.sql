-- Schema do karaokê, para Supabase ou PostgreSQL 13 ou mais novo.
-- Pode rodar mais de uma vez: só cria o que falta, não apaga nada e não mexe em outros schemas.
begin;

create schema if not exists karaoke;

create table if not exists karaoke.musicas (
  id        bigint generated always as identity primary key,
  musica    text not null check (btrim(musica) <> ''),
  artista   text not null check (btrim(artista) <> ''),
  estilo    text not null check (btrim(estilo) <> ''),
  idioma    char(2) not null default 'pt' check (idioma ~ '^[a-z]{2}$'),
  criada_em timestamptz not null default now()
);
-- a mesma música do mesmo artista entra uma vez só, sem diferenciar maiúsculas
create unique index if not exists musicas_sem_repetir on karaoke.musicas (lower(musica), lower(artista));
create index if not exists musicas_por_estilo on karaoke.musicas (estilo);

create table if not exists karaoke.videos (
  youtube_id    text primary key check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  musica_id     bigint not null references karaoke.musicas (id) on delete cascade,
  ordem         smallint not null default 1,          -- 1 é a primeira opção
  ativo         boolean not null default true,        -- false: não existe mais ou não toca fora do YouTube
  verificado_em date not null                         -- conferir de novo em até 30 dias
);
create index if not exists videos_da_musica on karaoke.videos (musica_id, ordem) where ativo;
create index if not exists videos_a_conferir on karaoke.videos (verificado_em) where ativo;

-- o que o app lê: cada música com os vídeos que tocam, em ordem de preferência
create or replace view karaoke.catalogo as
select m.id, m.musica, m.artista, m.estilo, m.idioma,
       coalesce(array_agg(v.youtube_id order by v.ordem) filter (where v.youtube_id is not null), '{}') as videos
from karaoke.musicas m
left join karaoke.videos v on v.musica_id = m.id and v.ativo
group by m.id;

-- No Supabase: o app (anon) só lê; quem grava é o robô, com a chave service_role.
-- Num PostgreSQL comum esses papéis não existem, e este trecho não faz nada.
do $$
begin
  if exists (select from pg_roles where rolname = 'anon')
     and exists (select from pg_roles where rolname = 'authenticated')
     and exists (select from pg_roles where rolname = 'service_role') then
    alter table karaoke.musicas enable row level security;
    alter table karaoke.videos enable row level security;
    drop policy if exists "todos leem" on karaoke.musicas;
    drop policy if exists "todos leem" on karaoke.videos;
    create policy "todos leem" on karaoke.musicas for select to anon, authenticated using (true);
    create policy "todos leem" on karaoke.videos for select to anon, authenticated using (true);
    alter view karaoke.catalogo set (security_invoker = true);
    grant usage on schema karaoke to anon, authenticated, service_role;
    grant select on karaoke.musicas, karaoke.videos, karaoke.catalogo to anon, authenticated;
    grant select, insert, update, delete on karaoke.musicas, karaoke.videos to service_role;
    grant select on karaoke.catalogo to service_role;
  end if;
end $$;

commit;
