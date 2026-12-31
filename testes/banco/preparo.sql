-- Funções de apoio e dados inventados, usados por todos os testes do banco.
\pset format unaligned
\pset tuples_only on
\set ON_ERROR_STOP 1
insert into privado.administradores values ('adm@x.com','Volmir Baez',true);
update privado.ajustes set ligado = true;
insert into public.politicas values (1, repeat('x', 300), now(), 'adm');

create schema t; grant usage on schema t to authenticated;
create function t.como(e text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', md5(e)::uuid, 'email', e, 'app_metadata', '{"providers":["google"]}'::jsonb)::text, false) $$;
create function t.ok(nome text, certo boolean) returns text language plpgsql as $$
begin if certo is not true then raise exception 'FALHOU: %', nome; end if; return 'ok  ' || nome; end $$;
-- Confere que o comando é recusado, e com o aviso esperado.
create function t.recusa(nome text, comando text, aviso text) returns text language plpgsql as $$
declare m text; begin
  begin execute comando; exception when others then m := sqlerrm; end;
  if m is null then raise exception 'FALHOU: % (foi aceito)', nome; end if;
  if m !~ aviso then raise exception 'FALHOU: % (aviso: %)', nome, m; end if;
  return 'ok  ' || nome; end $$;
create function t.at(o jsonb default '{}') returns jsonb language sql as $$
  select '{"clinica":"Canoas","paciente":"p1","estagiario":"e1","data":"2040-01-10","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Agendado","obs":"","serie":""}'::jsonb || o $$;
create function t.su(o jsonb default '{}') returns jsonb language sql as $$
  select '{"clinica":"Canoas","estagiario":"e1","data":"2040-02-10","hora":"10:00","duracao":50,"forma":"Presencial","situacao":"Confirmada","obs":"","resposta":""}'::jsonb || o $$;
-- De um estagiário, a ficha inteira: o estágio com os dados da pessoa.
create function t.dado(c text, i text) returns jsonb language sql security definer as $$ select dados from public.registros where colecao = c and id = i and c <> 'estagiarios' union all select dados from privado.fichas where c = 'estagiarios' and id = i $$;
create function t.versao(c text, i text) returns timestamptz language sql security definer as $$ select privado.versao_de(c, i) $$;

create function t.avaliado(i uuid) returns timestamptz language sql security definer as $$ select avaliado_em from public.relatorios where id = i $$;

create function t.modelo(c text) returns jsonb language sql security definer as $$ select privado.modelo(c) $$;
-- Inclui cadastros por fora, completando com vazio os campos que o teste não informa. O banco recusa cadastro incompleto.
-- Um estagiário vira dois cadastros: a pessoa, com o mesmo código do estágio, e o estágio.
create view t.cadastro as select colecao, id, dados from public.registros;
create function t.completa() returns trigger language plpgsql security definer as $$ begin
  if new.colecao = 'estagiarios' then
    insert into public.registros (colecao, id, dados) values ('pessoas', new.id, privado.modelo('pessoas') || privado.so_campos(new.dados, privado.campos_da_pessoa()));
    new.dados := (new.dados - privado.campos_da_pessoa()) || jsonb_build_object('pessoa', new.id); end if;
  insert into public.registros (colecao, id, dados) values (new.colecao, new.id, privado.modelo(new.colecao) || new.dados); return new; end $$;
create trigger completa instead of insert on t.cadastro for each row execute function t.completa();

-- Muda os dados por fora, como outro aparelho ou o painel do Supabase, sem passar pelos serviços.
create function t.fora(comando text) returns void language plpgsql security definer as $$ begin execute comando; end $$;
create function t.hist(c text, i text, a text) returns bigint language sql security definer as $$ select max(id) from public.historico where colecao = c and registro = i and acao = a $$;
grant execute on all functions in schema t to authenticated, anon;

insert into t.cadastro values
  ('faculdades','f0','{"nome":"F0"}'),
  ('estagiarios','e1','{"nome":"Um","email":"e1@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f0"}'),
  ('estagiarios','e2','{"nome":"Dois","email":"e2@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f0"}'),
  ('estagiarios','e3','{"nome":"Três","email":"e3@x.com","status":"Concluído","encerrado":"2026-07-10","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'),
  ('estagiarios','e4','{"nome":"Quatro","email":"e4@x.com","status":"Ativo","clinica":"Cachoeirinha","tipo":"Estágio específico","faculdade":"f0"}'),
  ('pacientes','p1','{"nome":"P1","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01","psicologo":"Volmir Baez"}'),
  ('pacientes','p2','{"nome":"P2","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01","psicologo":"Volmir Baez"}'),
  ('pacientes','p3','{"nome":"P3","clinica":"Canoas","status":"Alta","inicio":"2026-01-01","psicologo":"Volmir Baez"}'),
  ('pacientes','p4','{"nome":"P4","clinica":"Cachoeirinha","status":"Em tratamento","inicio":"2026-01-01","psicologo":"Volmir Baez"}'),
  ('reunioes','r1','{"tipo":"Semanal","clinica":"Canoas","data":"2040-03-01","hora":"14:00","pauta":"x","presentes":["e1"]}');
insert into aceites (email, estagiario, versao, confirmou_envio, aceitou_politica) values ('e1@x.com','e1',1,true,true), ('e2@x.com','e2',1,true,true);

