-- Tabelas, chaves e índices. O navegador só lê, e só o que as políticas de 14_permissoes.sql deixam; toda gravação passa pelas funções dos outros arquivos.
create schema if not exists privado;

-- Quem administra, incluído à mão: insert into privado.administradores values ('email@gmail.com', 'Nome e Sobrenome', true);
-- "nome" aparece na saudação. O do responsável aparece também nos avisos e nos textos de contato, e é ele quem dá as supervisões.
create table privado.administradores (
  email text primary key check (email = lower(email)),
  nome text not null check (nome = trim(nome) and length(nome) between 1 and 100),
  responsavel boolean not null default false
);
create unique index administradores_um_responsavel on privado.administradores (responsavel) where responsavel;

-- Chaves de funcionamento. Enquanto 'portal_estagiarios' estiver desligada, só o administrador entra.
create table privado.ajustes (chave text primary key, ligado boolean not null);
-- 'avisos_email' só deve ser ligada junto com o envio, no script do Google.
insert into privado.ajustes values ('portal_estagiarios', false), ('avisos_email', false);

-- Contador do limite de uso. Pode se perder em uma queda do banco.
create unlogged table privado.uso (chave text primary key, inicio timestamptz not null default now(), n integer not null default 1);

-- Todos os cadastros. "pessoas" guarda quem é o aluno; "estagiarios", cada estágio dele, com o código da pessoa.
create table public.registros (
  colecao text not null check (colecao in ('pessoas','estagiarios','faculdades','horas','pacientes','atendimentos','supervisoes','reunioes','estudos','config')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and pg_column_size(dados) < 262144),
  atualizado_em timestamptz not null default now(), -- serve de versão: tela desatualizada não grava
  primary key (colecao, id),
  -- Horas registradas e duração dos atendimentos são sempre números maiores que zero.
  constraint registros_horas_positivas check (
    case colecao
      when 'horas' then case when jsonb_typeof(dados->'horas') = 'number' then (dados->>'horas')::numeric > 0 else false end
      when 'atendimentos' then case when jsonb_typeof(dados->'duracao') = 'number' then (dados->>'duracao')::numeric > 0 else false end
      else true
    end)
);
-- Um e-mail por pessoa e um estágio aberto por pessoa: assim o login sempre leva a uma ficha só.
create unique index registros_email_unico on public.registros (lower(trim(dados->>'email'))) where colecao = 'pessoas' and dados->>'email' <> '';
create unique index registros_um_estagio_aberto on public.registros ((dados->>'pessoa')) where colecao = 'estagiarios' and dados->>'status' not in ('Concluído', 'Afastado');

-- A ficha inteira: o estágio com os dados da pessoa.
create view privado.fichas as
  select e.id, p.dados || e.dados as dados, greatest(e.atualizado_em, p.atualizado_em) as atualizado_em
  from public.registros e join public.registros p on p.colecao = 'pessoas' and p.id = e.dados->>'pessoa'
  where e.colecao = 'estagiarios';

-- Quem incluiu, alterou ou excluiu cada cadastro. Só os gatilhos gravam aqui.
create table public.historico (
  id bigint generated always as identity primary key,
  quando timestamptz not null default now(),
  quem text not null,
  acao text not null check (acao in ('incluiu','alterou','excluiu','apagou','baixou','abriu','falhou')),
  colecao text not null,
  registro text not null,
  antes jsonb,
  depois jsonb
);
create index historico_registro on public.historico (colecao, registro);

-- O que foi apagado a pedido da pessoa, sem o conteúdo: só o código do cadastro e os campos. Restaurar uma cópia mais antiga não traz de volta.
-- "campos" nulo quer dizer o cadastro inteiro.
create table privado.apagados (
  colecao text not null,
  id text not null,
  campos text[],
  quando timestamptz not null default clock_timestamp(),
  primary key (colecao, id)
);

-- Pedidos do estagiário para sair e ter os dados pessoais apagados. Ficam aqui até o administrador encerrar o estágio ou o estagiário desistir.
create table public.pedidos_exclusao (
  estagiario text primary key,
  quando timestamptz not null default now()
);

-- Até quando o aluno ainda entra depois do encerramento. Só vale com o estágio encerrado e sem outro em aberto: quem decide é privado.encerrado_de.
create table public.acessos (
  estagiario text primary key,
  ate date not null, -- o último dia, inclusive
  lembrado date -- o "ate" que o aluno já conhece pelo lembrete ou pelo aviso da mudança
);

create table public.politicas (
  versao integer primary key,
  texto text not null check (length(texto) between 200 and 40000),
  publicada_em timestamptz not null default now(),
  publicada_por text not null
);
create table public.convites (
  id uuid primary key default gen_random_uuid(),
  resumo bytea not null unique, -- sha256 do token; o link em si nunca é guardado
  email text check (email = lower(email)),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null default now() + interval '7 days',
  concluido_em timestamptz,
  cancelado_em timestamptz,
  estagiario text
);
-- Um aceite da política por estágio.
create table public.aceites (
  id bigint generated always as identity primary key,
  email text not null,
  estagiario text not null,
  versao integer not null references public.politicas,
  confirmou_envio boolean not null check (confirmou_envio),
  aceitou_politica boolean not null check (aceitou_politica),
  quando timestamptz not null default now(),
  convite uuid references public.convites,
  manual text, -- versão do manual do estagiário que a pessoa confirmou ter lido
  constraint aceites_um_por_estagio unique (email, versao, estagiario)
);

create table public.relatorios (
  id uuid primary key default gen_random_uuid(),
  estagiario text not null,
  tipo text not null check (tipo in ('Semanal','Seminário','Relatório')),
  titulo text not null check (length(titulo) between 3 and 120),
  periodo text not null check (length(periodo) <= 60),
  situacao text not null default 'Enviando' check (situacao in ('Enviando','Enviado','Em avaliação','Devolvido','Aprovado')),
  nota numeric(4,2) check (nota between 0 and 10),
  comentario text check (length(comentario) <= 5000),
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  avaliado_em timestamptz,
  colegas text check (length(colegas) <= 300)
);
create index relatorios_estagiario on public.relatorios (estagiario);
create table public.relatorio_versoes (
  id uuid primary key default gen_random_uuid(),
  relatorio uuid not null references public.relatorios on delete cascade,
  numero integer not null,
  nome text not null,
  mime text not null,
  tamanho integer not null check (tamanho between 1 and 10485760),
  drive_id text,
  comentario text,
  criada_em timestamptz not null default now(),
  unique (relatorio, numero)
);

-- Avisos por e-mail esperando o envio. "para" é o código do estágio ou 'responsavel'. Não guarda e-mail nem dado de paciente.
create table privado.avisos (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('saida','supervisao_cancelada','cadastro','supervisao','atendimento','relatorio','acesso','acesso_fim','falha')),
  registro text not null,
  para text not null,
  antes jsonb, -- como a pessoa conhecia o cadastro antes da mudança
  criado_em timestamptz not null default now(),
  tentativas integer not null default 0,
  proxima timestamptz not null default now()
);
create unique index avisos_um_por_cadastro on privado.avisos (tipo, registro, para) where tentativas = 0;

-- Arquivos do portal de estudos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('materiais','materiais', false, 33554432, array['application/pdf','video/mp4','video/webm']);
