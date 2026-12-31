-- Recusas que os outros arquivos não provocam: uma verificação para cada mensagem.
\ir preparo.sql
create function t.dia(n integer) returns date language sql as $$ select (now() at time zone 'America/Sao_Paulo')::date + n $$; -- hoje mais n dias
create function t.regra(o jsonb) returns void language sql as $$ select supervisao_regra_salvar('{"dias":["Segunda"],"inicio":"08:00","fim":"18:00","duracao":50}'::jsonb || o, null) $$;
create function t.copia(c text, o jsonb) returns jsonb language sql as $$ select copia_restaurar(jsonb_build_array(jsonb_build_object('colecao', c, 'id', 'c1', 'dados', t.modelo(c) || o))) $$;
create function t.fi(o jsonb default '{}') returns jsonb language sql as $$ select '{"nome":"Três da Silva","nascimento":"2000-01-02","telefone":"51988880001","cep":"","cidade":"Canoas","endereco":"Rua A","numero":"1","complemento":"Casa","bairro":"Centro",
  "urgNome":"Mãe","urgPar":"Mãe","urgTel":"51988880002","faculdade":"f0","semestre":"9º","modalidade":"EAD","clinica":"Canoas","tipo":"Estágio básico","inicio":"2027-01-04","fim":"2027-06-30","meta":120,"semanal":6,
  "dias":["Terça"],"supDia":"","supHora":"","supDia2":"","supHora2":"","supForma":"","docs":["Seguro"],"docsOutros":"","pendencias":"","info":""}'::jsonb || o $$;
create function t.concluir(o jsonb default '{}', manual text default '2026-12-25') returns void language sql as $$ select novo_estagio_concluir(case when jsonb_typeof(o) = 'object' then t.fi(o) else o end, 1, true, true, manual) $$;
create function t.convida(versao integer default 1, aceita boolean default true, manual text default '2026-12-25') returns jsonb language sql as $$ select convite_concluir(current_setting('t.token'), t.fi(), versao, true, aceita, manual) $$;
create function t.envia(rel uuid default null, tipo text default 'Relatório', siglas boolean default true, ext text default 'pdf') returns jsonb language sql as $$ select relatorio_reservar(rel, tipo, 'Título', 'x', siglas, ext, 'application/pdf', 10) $$;
-- Deixa um limite de uso no máximo; e o contrário.
create function t.cheio(c text) returns void language sql security definer as $$ insert into privado.uso (chave, n) values (c, 1000) on conflict (chave) do update set n = 1000, inicio = now() $$;
create function t.livre(c text) returns void language sql security definer as $$ delete from privado.uso where chave = c $$;
grant execute on all functions in schema t to authenticated, anon;
insert into t.cadastro values ('estagiarios','e5','{"nome":"Cinco","email":"","status":"Concluído","encerrado":"2026-07-10","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'),
  ('estagiarios','e6','{"nome":"Seis","email":"e6@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}'),
  ('horas','h2','{"estagiario":"e2","data":"2026-05-01","horas":2,"atividade":"Observação da rotina"}');
insert into relatorios (id, estagiario, tipo, titulo, periodo, situacao) values
  ('00000000-0000-0000-0000-0000000000a1','e1','Relatório','Aprovado','x','Aprovado'), ('00000000-0000-0000-0000-0000000000a2','e1','Relatório','Subindo','x','Enviado');
insert into relatorio_versoes (relatorio, numero, nome, mime, tamanho) values ('00000000-0000-0000-0000-0000000000a2', 1, 'a.pdf', 'application/pdf', 10);

select t.como('adm@x.com') \g /dev/null
set role authenticated;
\echo --- Cadastros e agenda
select t.recusa('dados que não são uma ficha', $$select faculdade_salvar('x', '[]', null)$$, '^Confira os dados\.$');
select t.recusa('participantes fora de lista', $$select reuniao_salvar('x', t.modelo('reunioes') || '{"tipo":"Semanal","clinica":"Canoas","data":"2040-01-01","pauta":"x","presentes":"e1"}', null)$$, 'Confira o campo "Estagiários participantes"');
select t.recusa('nome longo demais', $$select faculdade_salvar('x', t.modelo('faculdades') || jsonb_build_object('nome', repeat('a', 301), 'estudo', true), null)$$, 'O campo "Nome.*" está longo demais');
select t.recusa('término real em estágio aberto', $$select t.copia('estagiarios', '{"pessoa":"e3","status":"Ativo","encerrado":"2026-01-01","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}')$$, 'Só estágio encerrado tem término real');
select t.recusa('duração quebrada', $$select atendimento_salvar('x', t.at('{"duracao":50.5}'), null)$$, 'em minutos inteiros');
select t.recusa('observação longa demais', $$select atendimento_salvar('x', t.at() || jsonb_build_object('obs', repeat('a', 5001)), null)$$, '5\.000 letras');
select t.recusa('sem paciente, na cópia', $$select t.copia('atendimentos', t.at('{"paciente":""}'))$$, 'Escolha um paciente cadastrado');
select t.recusa('sem dizer se o psicólogo participa', $$select atendimento_salvar('x', t.at('{"participa":"sim"}'), null)$$, 'Informe se o psicólogo participa');
select t.recusa('repetição inventada, na cópia', $$select t.copia('atendimentos', t.at('{"serie":"x"}'))$$, 'Confira a repetição');
select t.recusa('situação de supervisão inexistente', $$select supervisao_salvar('x', t.su('{"situacao":"Outra"}'), null)$$, 'Escolha a situação');
select t.recusa('resposta longa demais', $$select supervisao_salvar('x', t.su() || jsonb_build_object('resposta', repeat('a', 5001)), null)$$, '5\.000 letras');
select t.recusa('horário de supervisão inválido', $$select t.regra('{"fim":"25:00"}')$$, 'Confira os horários');
select t.recusa('duração de supervisão em texto', $$select t.regra('{"duracao":"50"}')$$, 'Confira a duração');
select t.recusa('duração de supervisão curta demais', $$select t.regra('{"duracao":14}')$$, 'Confira a duração');
select t.recusa('transferir paciente que não existe', $$select paciente_transferir('nada', 'Cachoeirinha', t.dia(0))$$, 'não está mais cadastrado');
select t.recusa('transferir paciente com alta', $$select paciente_transferir('p3', 'Cachoeirinha', t.dia(0))$$, 'Só pacientes em tratamento');
select t.recusa('excluir sem dizer a versão', $$select cadastro_excluir('pacientes', 'p1', null)$$, 'mudou depois que você abriu');
select atendimento_salvar('a1', t.at(), null) \g /dev/null
select t.recusa('situação de atendimento inexistente', $$select atendimento_situacao('a1', 'Outra', t.versao('atendimentos','a1'))$$, 'Escolha a situação');
select t.recusa('recado longo demais', $$select supervisao_responder('x', 'Confirmada', repeat('a', 501), null)$$, 'Use até 500 letras no recado');
select t.recusa('responder a pedido que não existe', $$select supervisao_responder('x', 'Confirmada', '', null)$$, 'não existe mais');

\echo --- Estagiário, pelo administrador
select t.recusa('autorizar quem já está ativo', $$select estagiario_autorizar('e1')$$, 'não está mais esperando autorização');
select t.recusa('conferir quem não existe', $$select estagiario_conferir('nada', null, null)$$, 'não está mais cadastrado');
select t.recusa('correção que não é uma ficha', $$select estagiario_conferir('e1', '"x"', t.versao('estagiarios','e1'))$$, '^Confira os dados\.$');
select t.recusa('encerrar quem não existe', $$select estagiario_encerrar('nada', null, 'Concluído', '2026-01-01')$$, 'não está mais cadastrado');
select t.recusa('mudar o acesso de quem não existe', $$select acesso_salvar('nada', t.dia(1))$$, 'não está mais cadastrado');
select t.recusa('mudar o acesso de quem não tem e-mail', $$select acesso_salvar('e5', t.dia(1))$$, 'Preencha o e-mail na ficha');
select t.recusa('novo estágio de quem não existe', $$select estagiario_novo_estagio('nada', 'x', 'Estágio básico', 'Canoas')$$, 'não está mais cadastrado');
select t.recusa('novo estágio de quem não tem e-mail', $$select estagiario_novo_estagio('e5', 'x', 'Estágio básico', 'Canoas')$$, 'Preencha o e-mail na ficha');
select t.recusa('apagar os dados de quem não existe', $$select estagiario_apagar_dados('nada', null)$$, 'não está mais cadastrado');
select atendimento_salvar('a4', t.at('{"clinica":"Cachoeirinha","paciente":"p4","estagiario":"e4","data":"2040-01-24"}'), null) \g /dev/null
select cadastro_excluir('atendimentos', 'a4', t.versao('atendimentos','a4')), cadastro_excluir('estagiarios', 'e4', t.versao('estagiarios','e4')) \g /dev/null
select t.recusa('atendimento não volta sem o estagiário', $$select historico_recuperar(t.hist('atendimentos','a4','excluiu'))$$, 'recupere antes o estagiário');
select t.fora($$insert into relatorios (estagiario, tipo, titulo, periodo) values ('e4','Relatório','Antigo','x')$$) \g /dev/null
select t.recusa('apagar de vez quem tem histórico', $$select estagiario_apagar_de_vez('e4')$$, 'tem histórico \(1 relatório\) e não pode ser apagado');
select t.fora($$delete from historico where colecao = 'pessoas' and registro = 'e4'$$) \g /dev/null
select t.recusa('estágio cuja pessoa já não existe', $$select exclusao_desfazer('estagiarios', 'e4')$$, 'não estão mais no sistema');
select t.fora($$update registros set dados = dados || '{"email":"outro@x.com"}' where colecao = 'pessoas' and id = 'e2'$$), t.fora($$update registros set dados = dados || '{"email":"e2@x.com"}' where colecao = 'pessoas' and id = 'e5'$$) \g /dev/null
select t.recusa('recuperar um e-mail que agora é de outra pessoa', $$select historico_recuperar(t.hist('pessoas','e2','alterou'))$$, 'Já existe uma ficha com este e-mail');
select t.fora($$update registros set dados = dados || '{"email":""}' where colecao = 'pessoas' and id = 'e5'$$), t.fora($$update registros set dados = dados || '{"email":"e2@x.com"}' where colecao = 'pessoas' and id = 'e2'$$) \g /dev/null

\echo --- Histórico, cópia e falhas
select t.recusa('o código de um cadastro não muda', $$select t.fora('update registros set id = ''p9'' where colecao = ''pacientes'' and id = ''p1''')$$, 'O identificador de um cadastro não muda');
select t.recusa('arquivo que não é uma cópia', $$select copia_restaurar('{}')$$, 'não é uma cópia de segurança');
select t.recusa('cópia com dois estágios abertos da mesma pessoa', $$select t.copia('estagiarios', '{"pessoa":"e1","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f0"}')$$, 'Nada foi restaurado\. .*outro estágio em aberto');
select t.recusa('tipo de falha desconhecido', $$select t.fora('select falha_registrar(''outra'')')$$, 'Tipo de falha desconhecido');

\echo --- Relatório, pelo administrador
select t.recusa('avaliar relatório que não existe', $$select relatorio_avaliar(gen_random_uuid(), null, 'Aprovado', null, null, null)$$, 'Relatório não encontrado');
select t.recusa('situação de relatório inexistente', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Outra', null, null, null)$$, 'Situação inválida');
select t.recusa('devolver sem dizer o que corrigir', $$select relatorio_avaliar('00000000-0000-0000-0000-0000000000a1', null, 'Devolvido', null, ' ', null)$$, 'Escreva o que precisa ser corrigido');

\echo --- Convites
select t.recusa('convite com e-mail errado', $$select convite_criar('sem-arroba')$$, 'Confira o e-mail');
select t.cheio('convite:adm@x.com') \g /dev/null
select t.recusa('convites demais em uma hora', $$select convite_criar('novo@x.com')$$, 'Limite de 30 convites');
select t.livre('convite:adm@x.com') \g /dev/null
select convite_criar('usado@x.com')->>'id' as usado \gset
select t.fora($$update convites set concluido_em = now()$$) \g /dev/null
select t.recusa('novo link para convite já usado', format('select convite_reenviar(%L)', :'usado'), 'Este convite já foi usado');
select set_config('t.token', convite_criar('novo@x.com')->>'token', false) \g /dev/null
select estagiario_novo_estagio('e3', 'e3b', 'Estágio básico', 'Canoas') \g /dev/null

\echo --- O convidado
select t.como('novo@x.com') \g /dev/null
select t.recusa('sem aceitar', $$select t.convida(aceita => false)$$, 'Marque as confirmações');
select t.recusa('sem ler o manual', $$select t.convida(manual => null)$$, 'Confirme a leitura do manual');
select t.recusa('política de outra versão', $$select t.convida(versao => 9)$$, 'política foi atualizada');

\echo --- Conta sem cadastro
select t.recusa('política', $$select politica_aceitar(1, true, true)$$, 'Conta sem acesso');
select t.recusa('horas', $$select horas_excluir('h2')$$, 'Conta sem acesso');
select t.recusa('envio de relatório', $$select t.envia()$$, 'Conta sem acesso');
select t.recusa('desistir da exclusão', $$select exclusao_desistir()$$, 'Conta sem acesso');
select t.recusa('novo estágio', $$select novo_estagio_ver()$$, 'Conta sem acesso');

\echo --- O aluno do novo estágio
select t.como('e3@x.com') \g /dev/null
select t.recusa('sem ler o manual', $$select t.concluir(manual => null)$$, 'Confirme a leitura do manual');
select t.recusa('o que não é uma ficha', $$select t.concluir('[]')$$, '^Confira os dados\.$');
select t.recusa('ficha longa demais', $$select t.concluir(jsonb_build_object('x', repeat('a', 12001)))$$, 'longo demais');
select t.recusa('nome longo demais', $$select t.concluir(jsonb_build_object('nome', repeat('a', 301)))$$, 'longo demais');
select t.recusa('contato longo demais', $$select t.concluir(jsonb_build_object('bairro', repeat('a', 301)))$$, 'longo demais');
select t.recusa('sem ' || c, format('select t.concluir(%L)', jsonb_build_object(c, v::jsonb)), 'Preencha todos os campos') from (values ('nome','""'), ('semestre','"13º"'), ('docs','[]')) x(c, v);
select t.recusa('faculdade que não existe', $$select t.concluir('{"faculdade":"nada"}')$$, 'Escolha a faculdade na lista');
select t.recusa('nenhum documento e um documento', $$select t.concluir('{"docs":["Seguro","Nenhum até agora"]}')$$, 'Confira os documentos');
select t.recusa('nascimento inválido', $$select t.concluir('{"nascimento":"2000-02-30"}')$$, 'Confira as datas');
select t.recusa('menos de 18 anos, por um dia', $$select t.concluir(jsonb_build_object('nascimento', ((t.dia(1)) - interval '18 years')::date))$$, '18 anos ou mais');
select t.cheio('novo:e3b') \g /dev/null
select t.recusa('tentativas demais', $$select t.concluir()$$, 'Muitas tentativas');
select t.livre('novo:e3b') \g /dev/null

\echo --- Supervisão, pelo aluno
select t.como('e1@x.com') \g /dev/null
select t.recusa('horários longe demais', $$select supervisao_horarios(t.dia(61), false)$$, 'próximos dois meses');
select t.recusa('pedido sem dia', $$select supervisao_pedir(null, '10:00', false, '')$$, 'Escolha o dia e o horário');
select t.recusa('assunto longo demais', $$select supervisao_pedir(t.dia(7), '10:00', false, repeat('a', 501))$$, 'Use até 500 letras no assunto');
select t.recusa('horário fora dos livres', $$select supervisao_pedir(t.dia(7), '03:00', false, '')$$, 'não está mais livre');
select t.cheio('supervisao:e1') \g /dev/null
select t.recusa('pedidos demais em um dia', $$select supervisao_pedir(t.dia(7), '10:00', false, '')$$, 'Muitos pedidos em um dia');
select t.livre('supervisao:e1') \g /dev/null
select t.fora(format('insert into t.cadastro values (''supervisoes'', %L, t.su(%L))', 'ped' || n, jsonb_build_object('data', t.dia(n), 'situacao', 'Pedida'))) from generate_series(1, 3) n \g /dev/null
select t.recusa('quarto pedido sem resposta', $$select supervisao_pedir(t.dia(7), '10:00', false, '')$$, 'já tem 3 pedidos');

\echo --- Horas e "Meus dados"
select t.recusa('horas de amanhã', $$select horas_salvar(null, t.dia(1), 60, 'Observação da rotina', '')$$, 'não pode ser futura');
select t.recusa('observação longa demais', $$select horas_salvar(null, t.dia(0), 60, 'Observação da rotina', repeat('a', 501))$$, 'passam de 500');
select t.recusa('mudar o registro de outro aluno', $$select horas_salvar('h2', t.dia(0), 60, 'Observação da rotina', '')$$, 'Registro não encontrado');
select t.recusa('atividade fora da lista', $$select horas_salvar(null, t.dia(0), 60, 'Outra', '')$$, 'Escolha a atividade');
select t.recusa('excluir o registro de outro aluno', $$select horas_excluir('h2')$$, 'Registro não encontrado');
select t.recusa('preferência que não é uma ficha', $$select minha_preferencia_salvar('"x"')$$, '^Confira os dados\.$');
select t.recusa('contato que não é uma ficha', $$select meus_dados_salvar('[]', null)$$, '^Confira os dados\.$');
select t.recusa('semana sem data', $$select minha_semana(null)$$, 'Confira a data da semana');
select t.cheio(c || ':e1') from unnest(array['horas','exclusao','dados','tempo','preferencia']) c \g /dev/null
select t.recusa('limite: ' || c, 'select ' || c, a) from (values ('horas_salvar(null, t.dia(0), 60, ''Observação da rotina'', '''')', 'Muitos registros'), ('exclusao_pedir()', 'Muitos pedidos'),
  ('meus_dados_salvar(''{}'', null)', 'Muitas alterações'), ('meu_tempo_salvar(''{}'')', 'Muitas alterações'), ('minha_preferencia_salvar(''{}'')', 'Muitas alterações')) x(c, a);

\echo --- Relatório e política, pelo aluno
select t.recusa('envio sem tipo', $$select t.envia(tipo => null)$$, 'Escolha o tipo');
select t.recusa('sem confirmar as siglas', $$select t.envia(siglas => false)$$, 'orientação sobre citar pacientes');
select t.recusa('formato proibido', $$select t.envia(ext => 'doc')$$, 'PDF, .docx ou .odt');
select t.recusa('tipo do outro estágio', $$select t.envia(tipo => 'Semanal')$$, 'não é do seu estágio');
select t.recusa('nova versão do que foi aprovado', $$select t.envia('00000000-0000-0000-0000-0000000000a1')$$, 'não aceita uma nova versão');
select t.recusa('dois envios ao mesmo tempo', $$select t.envia('00000000-0000-0000-0000-0000000000a2')$$, 'envio deste relatório em andamento');
select t.recusa('colegas demais', $$select relatorio_colegas('00000000-0000-0000-0000-0000000000a1', repeat('a', 301))$$, 'Use até 300 letras');
select t.recusa('colegas só no semanal', $$select relatorio_colegas('00000000-0000-0000-0000-0000000000a1', 'Dois')$$, 'Relatório não encontrado');
select t.recusa('aceite pela metade', $$select politica_aceitar(1, true, false)$$, 'Marque as duas confirmações');
select t.recusa('aceite de outra versão', $$select politica_aceitar(9, true, true)$$, 'política foi atualizada');

\echo --- Sem política publicada
select t.fora('delete from aceites'), t.fora('delete from politicas') \g /dev/null
select t.como('adm@x.com') \g /dev/null
select t.recusa('ligar a entrada', $$select entrada_mudar(true)$$, 'antes de ligar a entrada');
select t.recusa('convidar', $$select convite_criar('x@x.com')$$, 'antes de convidar');
select t.fora($$insert into politicas values (1, repeat('x', 300), now(), 'adm')$$) \g /dev/null
