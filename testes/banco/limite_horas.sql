-- Limites de 6 horas por dia e 30 por semana.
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

\echo --- Só a partir do início do estágio
select t.recusa('véspera do início', $$select horas_salvar(null, '2026-08-02', 60, 'Grupo de atendimento', '')$$, 'anterior ao início do estágio, 03/08/2026');
select horas_salvar(null, '2026-08-03', 60, 'Grupo de atendimento', '') \g /dev/null
select t.recusa('nem mudando a data de um registro', $$select horas_salvar(t.registro('2026-08-03'), '2025-03-01', 60, 'Grupo de atendimento', '')$$, 'anterior ao início');
select t.ok('o registro continua como estava', t.registro('2026-08-03') is not null and t.registro('2025-03-01') is null);
select t.ok('a tela recebe o início e o término', minhas_horas() @> '{"inicio":"2026-08-03","fim":"2026-12-18"}');
select horas_salvar(null, '2026-12-19', 60, 'Grupo de atendimento', '') \g /dev/null
select t.ok('depois do término previsto é aceito', t.registro('2026-12-19') is not null);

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
select t.recusa('cópia com registro que não vale para ninguém', $$select copia_restaurar(jsonb_build_array(jsonb_build_object('colecao', 'horas', 'id', 'hx', 'dados', t.modelo('horas') || '{"estagiario":"e1","data":"2026-10-01","horas":9,"atividade":"Grupo de atendimento"}')))$$, '8 h');
\echo --- Exceção: 8 horas por dia e 40 por semana, liberada pelo administrador
create temporary table x as select '["Segunda","Terça","Quarta","Quinta","Sexta"]'::jsonb as dias; grant select on x to authenticated;
select t.ok('ficha começa sem liberação', t.dado('estagiarios','e1')->'ampliada' = 'false');
select t.recusa('sem liberar, o administrador também não passa', $$select estagiario_conferir('e1', t.fi(jsonb_build_object('semanal', 40, 'dias', (select dias from x))), t.versao('estagiarios','e1'))$$, '30 horas');
select t.recusa('liberação que não é sim ou não', $$select estagiario_conferir('e1', t.fi('{"ampliada":"sim"}'), t.versao('estagiarios','e1'))$$, 'liberação');
select t.como('e1@x.com') \g /dev/null
select t.recusa('o aluno não se libera em "Meus dados"', $$select meu_tempo_salvar(t.fi(jsonb_build_object('semanal', 40, 'dias', (select dias from x), 'ampliada', true)))$$, '30 horas');
select meu_tempo_salvar(t.fi('{"ampliada":true}')) \g /dev/null
select t.ok('e o campo dele é ignorado', t.dado('estagiarios','e1')->'ampliada' = 'false');
select t.recusa('nem pelo serviço do administrador', $$select estagiario_conferir('e1', t.fi('{"ampliada":true}'), t.versao('estagiarios','e1'))$$, 'administrador');
select t.como('adm@x.com') \g /dev/null
select estagiario_conferir('e1', t.fi(jsonb_build_object('semanal', 40, 'dias', (select dias from x), 'ampliada', true)), t.versao('estagiarios','e1')) \g /dev/null
select t.ok('liberado com 40 horas', t.dado('estagiarios','e1') @> '{"semanal":40,"ampliada":true}');
select t.recusa('mais de 40', $$select estagiario_conferir('e1', t.fi('{"semanal":41,"dias":[]}'), t.versao('estagiarios','e1'))$$, '40 horas');
select t.recusa('mais de 8 por dia', $$select estagiario_conferir('e1', t.fi('{"semanal":18}'), t.versao('estagiarios','e1'))$$, '9 h por dia, e o limite é de 8 h');
select t.recusa('tirar a liberação com 40 horas na ficha', $$select estagiario_salvar('e1', t.dado('estagiarios','e1') || '{"ampliada":false}', t.versao('estagiarios','e1'))$$, '30 horas');
select t.como('e1@x.com') \g /dev/null
select t.ok('o aluno vê', meus_dados()->'ampliada' = 'true' and minhas_horas()->'ampliada' = 'true');
select horas_salvar(null, '2026-11-17', 480, 'Grupo de atendimento', '') \g /dev/null
select t.recusa('registro acima de 8 horas', $$select horas_salvar(null, '2026-11-17', 5, 'Grupo de atendimento', '')$$, '8 h por dia');
select horas_salvar(null, d::date, 480, 'Grupo de atendimento', '') from generate_series('2026-11-18'::date, '2026-11-21', '1 day') d \g /dev/null
select t.recusa('semana acima de 40 horas', $$select horas_salvar(null, '2026-11-16', 5, 'Grupo de atendimento', '')$$, 'O limite é de 40 h por semana');
select meu_tempo_salvar(t.fi(jsonb_build_object('semanal', 38, 'dias', (select dias from x)))) \g /dev/null
select t.ok('liberado, o aluno informa até 40 e espera a conferência', t.dado('estagiarios','e1') @> '{"semanal":40,"novoSemanal":38}');
select t.como('adm@x.com') \g /dev/null
select estagiario_conferir('e1', null, t.versao('estagiarios','e1')) \g /dev/null
select t.ok('aceitar o pedido mantém a liberação', t.dado('estagiarios','e1') @> '{"semanal":38,"ampliada":true}');
select estagiario_novo_estagio('e3','e3b','Estágio básico','Canoas') \g /dev/null
select t.ok('novo estágio começa sem liberação', t.dado('estagiarios','e3b')->'ampliada' = 'false');
select estagiario_salvar('e3b', t.dado('estagiarios','e3b') || '{"ampliada":true}', t.versao('estagiarios','e3b')) \g /dev/null
select t.como('e3@x.com') \g /dev/null
select t.ok('liberado antes, o aluno vê ao concluir', novo_estagio_ver()->'ficha'->'ampliada' = 'true');
create function pg_temp.concluir(o jsonb) returns void language sql as $$ select novo_estagio_concluir('{"nome":"Três","nascimento":"2000-01-02","telefone":"51988880001","cep":"","cidade":"Canoas","endereco":"Rua A","numero":"1","complemento":"Casa","bairro":"Centro","urgNome":"Mãe","urgPar":"Mãe","urgTel":"51988880002","faculdade":"f0","semestre":"9º","modalidade":"EAD","inicio":"2027-01-04","fim":"2027-06-30","meta":400,"semanal":40,"dias":[],"supDia":"Sexta","supHora":"14:00","supDia2":"","supHora2":"","supForma":"Presencial","docs":["Seguro"],"docsOutros":"","pendencias":"","info":""}'::jsonb || o, 1, true, true, '2026-12-25') $$;
select pg_temp.concluir('{"ampliada":false}') \g /dev/null
select t.ok('e conclui com 40 horas, sem mexer na liberação', t.dado('estagiarios','e3b') @> '{"semanal":40,"ampliada":true,"status":"Ativo"}');
select t.como('adm@x.com') \g /dev/null
\echo --- As funções internas não são chamadas de fora
select t.recusa('conferência interna', $$select privado.conferir_jornada('e1', '2026-11-02', 'x', 5)$$, 'permission denied');
