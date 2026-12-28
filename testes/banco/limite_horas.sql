-- Limites de 6 horas por dia e 30 por semana (SQL 30).
\ir preparo.sql
create function t.fi(o jsonb default '{}') returns jsonb language sql as $$ select '{"inicio":"2026-08-03","fim":"2026-12-18","meta":300,"semanal":12,"dias":["Terça","Quinta"]}'::jsonb || o $$;
create function t.registro(d date) returns text language sql security definer as $$ select id from public.registros where colecao = 'horas' and dados->>'data' = d::text order by atualizado_em desc limit 1 $$;
grant execute on all functions in schema t to authenticated, anon;
-- 2026-11-02 é segunda; 2026-11-08, domingo.
insert into t.cadastro values
  ('atendimentos','a1','{"estagiario":"e1","paciente":"p1","clinica":"Canoas","data":"2026-11-02","hora":"10:00","duracao":60,"psicologo":"Volmir Baez","participa":true,"situacao":"Realizado"}'),
  ('atendimentos','a2','{"estagiario":"e1","paciente":"p1","clinica":"Canoas","data":"2026-11-02","hora":"14:00","duracao":60,"psicologo":"Volmir Baez","participa":true,"situacao":"Faltou"}'),
  ('atendimentos','a3','{"estagiario":"e2","paciente":"p2","clinica":"Canoas","data":"2026-11-02","hora":"16:00","duracao":60,"psicologo":"Volmir Baez","participa":true,"situacao":"Realizado"}');
select t.como('e1@x.com') \g /dev/null
set role authenticated;

\echo --- Carga da ficha
select meu_tempo_salvar(t.fi()) \g /dev/null
select t.ok('6 horas por dia é aceito', t.dado('estagiarios','e1') @> '{"semanal":12}');
select t.recusa('7 horas por dia', $$select meu_tempo_salvar(t.fi('{"semanal":14}'))$$, 'Com 14 h em 2 dias, são 7 h por dia');
select t.recusa('dia repetido não vale por dois', $$select meu_tempo_salvar(t.fi('{"dias":["Terça","Terça"]}'))$$, 'em 1 dia, são 12 h por dia');
select t.recusa('31 horas por semana', $$select meu_tempo_salvar(t.fi('{"semanal":31,"dias":["Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]}'))$$, '30 horas');
select meu_tempo_salvar(t.fi('{"semanal":30,"dias":["Segunda","Terça","Quarta","Quinta","Sexta"]}')) \g /dev/null
select meu_tempo_salvar(t.fi('{"semanal":30,"dias":[]}')) \g /dev/null
select t.ok('sem dias marcados, só vale o limite da semana', t.dado('estagiarios','e1') @> '{"semanal":30,"dias":[]}');
select t.recusa('sem dias, 31 horas', $$select meu_tempo_salvar(t.fi('{"semanal":31,"dias":[]}'))$$, '30 horas');

\echo --- Registros no dia
select t.recusa('mais de 6 horas de uma vez', $$select horas_salvar(null, '2026-11-03', 365, 'Grupo de atendimento', '')$$, '6 h por dia\.$');
select t.recusa('zero', $$select horas_salvar(null, '2026-11-03', 0, 'Grupo de atendimento', '')$$, 'maior que zero');
select t.recusa('o atendimento realizado conta', $$select horas_salvar(null, '2026-11-02', 305, 'Grupo de atendimento', '')$$, 'Em 02/11/2026 você já tem 1 h');
select horas_salvar(null, '2026-11-02', 300, 'Grupo de atendimento', '') \g /dev/null
select t.ok('faltou e o de outro aluno não contam', t.registro('2026-11-02') is not null);
select t.recusa('nem 5 minutos a mais', $$select horas_salvar(null, '2026-11-02', 5, 'Grupo de atendimento', '')$$, 'já tem 6 h');
select horas_salvar(t.registro('2026-11-02'), '2026-11-02', 240, 'Grupo de atendimento', '') \g /dev/null
select horas_salvar(t.registro('2026-11-02'), '2026-11-02', 300, 'Grupo de atendimento', '') \g /dev/null
select t.ok('ao editar, o próprio registro não soma duas vezes', t.dado('horas', t.registro('2026-11-02'))->>'horas' ~ '^5(\.0*)?$');

\echo --- Registros na semana
select horas_salvar(null, d::date, 360, 'Grupo de atendimento', '') from generate_series('2026-11-03'::date, '2026-11-06', '1 day') d \g /dev/null
select t.recusa('sábado passaria de 30 horas', $$select horas_salvar(null, '2026-11-07', 5, 'Grupo de atendimento', '')$$, 'Na semana de 02/11/2026, você já tem 30 h');
select t.recusa('domingo é da mesma semana', $$select horas_salvar(null, '2026-11-08', 5, 'Grupo de atendimento', '')$$, '30 h por semana');
select horas_salvar(null, '2026-11-01', 360, 'Grupo de atendimento', ''), horas_salvar(null, '2026-11-09', 360, 'Grupo de atendimento', '') \g /dev/null
select t.ok('as semanas vizinhas não somam', t.registro('2026-11-01') is not null and t.registro('2026-11-09') is not null);
select t.recusa('trazer um registro de outra semana', $$select horas_salvar(t.registro('2026-11-09'), '2026-11-07', 60, 'Grupo de atendimento', '')$$, '30 h por semana');

\echo --- Recuperar e restaurar
select t.registro('2026-11-06') as velho \gset
select horas_excluir(:'velho') \g /dev/null
select horas_salvar(null, '2026-11-06', 60, 'Grupo de atendimento', '') \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.recusa('recuperar também segue o limite', format('select historico_recuperar(t.hist(''horas'', %L, ''excluiu''))', :'velho'), '6 h por dia');
select t.recusa('cópia com registro acima do limite', $$select copia_restaurar(jsonb_build_array(jsonb_build_object('colecao', 'horas', 'id', 'hx', 'dados', t.modelo('horas') || '{"estagiario":"e1","data":"2026-10-01","horas":7,"atividade":"Grupo de atendimento"}')))$$, '6 h por dia');
\echo --- As funções internas não são chamadas de fora
select t.recusa('conferência interna', $$select privado.conferir_jornada('e1', '2026-11-02', 'x', 5)$$, 'permission denied');
