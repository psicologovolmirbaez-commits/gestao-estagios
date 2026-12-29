-- O nome do psicólogo responsável vem de privado.administradores, e corrigir o nome não solta a agenda.
\ir preparo.sql
insert into privado.administradores values ('outra@x.com', 'Outra Pessoa', false);
insert into t.cadastro values ('atendimentos','a1', t.at('{"data":"2040-02-10"}')), ('atendimentos','a2', t.at('{"data":"2040-02-10","hora":"15:00","psicologo":"Outra Pessoa"}')),
  ('horas','h1','{"estagiario":"e1","data":"2026-05-04","horas":1,"atividade":"Observação da rotina","conferido":"2026-05-05"}');

\echo --- Quem vê o quê
set role authenticated;
select t.como('adm@x.com');
select t.ok('responsável', nomes() = '{"nome":"Volmir Baez","responsavel":"Volmir Baez"}');
select t.como('outra@x.com');
select t.ok('outro administrador é saudado pelo próprio nome', nomes() = '{"nome":"Outra Pessoa","responsavel":"Volmir Baez"}');
select t.como('e1@x.com');
select t.ok('estagiário só recebe o do responsável', nomes() = '{"nome":"","responsavel":"Volmir Baez"}');
select t.recusa('ninguém lê a tabela', 'select * from privado.administradores', 'permission denied');
select t.recusa('nem chama a função interna', 'select privado.responsavel()', 'permission denied');
reset role;
select t.ok('sem login, nada', not has_function_privilege('anon', 'public.nomes()', 'execute'));

\echo --- Regras da tabela
select t.recusa('um responsável só', $$update privado.administradores set responsavel = true$$, 'administradores_um_responsavel');
select t.recusa('nome vazio', $$update privado.administradores set nome = ''$$, 'check');

\echo --- Corrigir o nome
update privado.administradores set nome = 'Nome Corrigido' where responsavel;
select t.ok('pacientes e atendimentos acompanham', (select count(*) from registros where dados->>'psicologo' = 'Nome Corrigido') = 5 and not exists (select 1 from registros where dados->>'psicologo' = 'Volmir Baez'));
select t.ok('os de outra pessoa ficam', t.dado('atendimentos','a2')->>'psicologo' = 'Outra Pessoa');
select t.ok('fica no histórico', t.hist('atendimentos','a1','alterou') is not null);
set role authenticated;
select t.como('adm@x.com');
select t.recusa('a supervisão ainda vê o atendimento', $$select supervisao_salvar('s1', t.su('{"estagiario":"e2"}'), null)$$, 'Nome Corrigido já está no atendimento');
select t.como('e1@x.com');
select t.recusa('aviso com o nome novo', $$select horas_excluir('h1')$$, 'fale com Nome Corrigido\.');
reset role;
select t.ok('ocupado reconhece o nome novo', exists (select 1 from privado.ocupado('e2', '2040-02-10', '2040-02-10') where ini = '2040-02-10 10:00'));
select t.ok('e não conta o de outra pessoa', not exists (select 1 from privado.ocupado('e2', '2040-02-10', '2040-02-10') where ini = '2040-02-10 15:00'));

\echo --- Trocar o responsável
update privado.administradores set responsavel = false where responsavel;
update privado.administradores set responsavel = true where email = 'outra@x.com';
select t.ok('o que passou continua com quem atendeu', t.dado('atendimentos','a1')->>'psicologo' = 'Nome Corrigido');
select t.ok('a supervisão passa a olhar o novo responsável', (select array_agg(ini::text) from privado.ocupado('e2', '2040-02-10', '2040-02-10')) = array['2040-02-10 15:00:00']);
