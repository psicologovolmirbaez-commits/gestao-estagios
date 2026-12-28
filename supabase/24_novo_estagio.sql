-- Mais de um estágio da mesma pessoa e "Meus dados", do estagiário.
-- Cada ficha é um estágio. As fichas da mesma pessoa têm o mesmo código em "pessoa", que é o id da primeira; vazio quer dizer o próprio id.
-- O Volmir abre o estágio com tipo e clínica; o aluno confere e completa a ficha ao entrar, e só então ganha acesso.
-- Datas e horas: o aluno informa e pode mudar, e o Volmir confere. Depois da conferência, o que vale é o conferido: a mudança do aluno espera nos campos "novo...".
-- Rodar depois de 22_servicos_cadastros.sql e antes de publicar o site que usa estas funções. Não depende do 23.
begin;

-- ---------- Quem é a pessoa ----------
create function privado.pessoa(p_id text, p jsonb) returns text language sql immutable set search_path = '' as $$ select coalesce(nullif(p->>'pessoa', ''), p_id) $$;
create function privado.saiu(p jsonb) returns boolean language sql immutable set search_path = '' as $$ select coalesce(p->>'status' in ('Concluído', 'Afastado'), false) $$;

-- Um estágio aberto por pessoa e uma ficha aberta por e-mail. Assim o login sempre leva a uma ficha só.
drop index public.registros_email_unico;
create unique index registros_email_unico on public.registros (lower(trim(dados->>'email')))
  where colecao = 'estagiarios' and trim(dados->>'email') <> '' and coalesce(dados->>'status', '') not in ('Concluído', 'Afastado');
create unique index registros_um_estagio_aberto on public.registros ((coalesce(nullif(dados->>'pessoa', ''), id)))
  where colecao = 'estagiarios' and coalesce(dados->>'status', '') not in ('Concluído', 'Afastado');

-- O e-mail só se repete entre fichas da mesma pessoa, também nas encerradas. Vale para qualquer caminho de gravação.
create function privado.conferir_email() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(new.dados->>'email'));
begin
  if coalesce(v_email, '') = '' then return null; end if;
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email and privado.pessoa(id, dados) <> privado.pessoa(new.id, new.dados)) then
    raise unique_violation using message = 'duplicate key: o e-mail já é de outra pessoa', constraint = 'registros_email_unico'; end if;
  return null;
end $$;
create trigger email_de_uma_pessoa after insert or update on public.registros for each row when (new.colecao = 'estagiarios') execute function privado.conferir_email();

-- Nome, nascimento, e-mail e contato são da pessoa: mudou em uma ficha, muda em todas.
create function privado.campos_da_pessoa() returns text[] language sql immutable set search_path = '' as $$
  select array['nome','email','nascimento','telefone','cep','cidade','endereco','numero','complemento','bairro','urgNome','urgPar','urgTel']
$$;
create function privado.so_campos(p jsonb, p_campos text[]) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(p) where key = any (p_campos)
$$;
create function privado.igualar_pessoa(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_p text;
begin
  select privado.so_campos(dados, privado.campos_da_pessoa()), privado.pessoa(id, dados) into v, v_p from public.registros where colecao = 'estagiarios' and id = p_id;
  update public.registros set dados = dados || v, atualizado_em = clock_timestamp()
    where colecao = 'estagiarios' and id <> p_id and privado.pessoa(id, dados) = v_p and dados is distinct from dados || v;
end $$;
create function privado.conferir_sem_aberto(p_id text, p jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.registros where colecao = 'estagiarios' and id <> p_id and privado.pessoa(id, dados) = privado.pessoa(p_id, p) and not privado.saiu(dados)) then
    raise exception 'Este estagiário já tem outro estágio em aberto.'; end if;
end $$;

-- ---------- Campos da ficha ----------
-- Igual à versão da 22, com a situação "Aguardando o aluno" e o código da pessoa.
create or replace function privado.campos(p_colecao text) returns table (campo text, rotulo text, tipo text, obrigatorio boolean, opcoes text[])
  language sql immutable set search_path = '' as $$
  select v.campo, v.rotulo, v.tipo, v.obrigatorio, v.opcoes from (values
    ('estagiarios','nome','Nome','texto',true,null::text[]), ('estagiarios','email','E-mail','email',false,null), ('estagiarios','nascimento','Data de nascimento','data',false,null),
    ('estagiarios','telefone','Telefone','texto',false,null), ('estagiarios','cep','CEP','texto',false,null), ('estagiarios','cidade','Cidade','texto',false,null),
    ('estagiarios','endereco','Endereço','texto',false,null), ('estagiarios','numero','Número','texto',false,null), ('estagiarios','complemento','Complemento','texto',false,null),
    ('estagiarios','bairro','Bairro','texto',false,null), ('estagiarios','urgNome','Nome do contato','texto',false,null),
    ('estagiarios','urgPar','Parentesco','opcao',false,array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro']),
    ('estagiarios','urgTel','Telefone do contato','texto',false,null), ('estagiarios','faculdade','Instituição de ensino','faculdade',true,null),
    ('estagiarios','semestre','Semestre','opcao',false,array['1º','2º','3º','4º','5º','6º','7º','8º','9º','10º','11º','12º']),
    ('estagiarios','modalidade','Modalidade','opcao',false,array['Presencial','EAD','Híbrido']), ('estagiarios','clinica','Clínica','opcao',true,array['Cachoeirinha','Canoas']),
    ('estagiarios','status','Situação','opcao',true,array['Ativo','Aguardando autorização','Aguardando o aluno','Concluído','Afastado']),
    ('estagiarios','tipo','Tipo de estágio','opcao',true,array['Estágio básico','Estágio específico']), ('estagiarios','inicio','Início','data',false,null), ('estagiarios','fim','Término previsto','data',false,null), ('estagiarios','encerrado','Término real','data',false,null),
    ('estagiarios','meta','Carga horária total','numero',false,null), ('estagiarios','semanal','Carga horária semanal','numero',false,null),
    ('estagiarios','dias','Dias do estágio','lista',false,array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado']),
    ('estagiarios','supDia','Dia da supervisão','opcao',false,array['Segunda','Terça','Quarta','Quinta','Sexta']), ('estagiarios','supHora','Horário da supervisão','hora',false,null),
    ('estagiarios','supDia2','Segundo dia possível','opcao',false,array['Segunda','Terça','Quarta','Quinta','Sexta']), ('estagiarios','supHora2','Horário do segundo dia','hora',false,null),
    ('estagiarios','supForma','Preferência de supervisão','opcao',false,array['Presencial','On-line','Indiferente']),
    ('estagiarios','docs','Documentos já entregues','lista',false,array['Termo de Compromisso de Estágio','Plano de Atividades','Convênio ou termo institucional','Documentação da faculdade','Documentação do local de estágio','Seguro','Nenhum até agora']),
    ('estagiarios','docsOutros','Outros documentos','texto',false,null), ('estagiarios','pendencias','Pendências','texto',false,null),
    ('estagiarios','pessoa','Pessoa','texto',false,null),
    ('estagiarios','conferido','Datas e horas conferidas em','data',false,null), ('estagiarios','mudou','Datas e horas informadas em','data',false,null),
    ('estagiarios','novoInicio','Início, a conferir','data',false,null), ('estagiarios','novoFim','Término previsto, a conferir','data',false,null),
    ('estagiarios','novoMeta','Carga horária total, a conferir','numero',false,null), ('estagiarios','novoSemanal','Carga horária semanal, a conferir','numero',false,null),
    ('estagiarios','novoDias','Dias do estágio, a conferir','lista',false,array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado']),
    ('estagiarios','info','Informações complementares','area',false,null), ('estagiarios','obs','Observações','area',false,null),
    ('faculdades','nome','Nome da instituição','texto',true,null), ('faculdades','portal','Link do portal','link',false,null), ('faculdades','estudo','Aceita estudo','marca',false,null),
    ('faculdades','coord','Nome do coordenador','texto',false,null), ('faculdades','coordEmail','E-mail','email',false,null), ('faculdades','coordTel','Telefone','texto',false,null), ('faculdades','coordObs','Outros contatos','area',false,null),
    ('pacientes','nome','Nome do paciente','texto',true,null), ('pacientes','clinica','Clínica','opcao',true,array['Cachoeirinha','Canoas']), ('pacientes','psicologo','Psicólogo encarregado','texto',true,null),
    ('pacientes','inicio','Início do tratamento','data',true,null), ('pacientes','status','Situação','opcao',true,array['Em tratamento','Alta','Desistência','Transferência externa']), ('pacientes','obs','Observações','area',false,null),
    ('reunioes','tipo','Tipo de reunião','opcao',true,array['Semanal','Mensal']), ('reunioes','clinica','Clínica','opcao',true,array['Cachoeirinha','Canoas']), ('reunioes','data','Data','data',true,null),
    ('reunioes','hora','Horário','hora',false,null), ('reunioes','pauta','Pauta','area',true,null), ('reunioes','presentes','Estagiários presentes','presentes',false,null), ('reunioes','encaminhamentos','Encaminhamentos','area',false,null),
    ('estudos','titulo','Título','texto',true,null), ('estudos','formato','Formato','opcao',true,array['Livro','Tema','Artigo','Vídeo']), ('estudos','autor','Autor','texto',false,null),
    ('estudos','abordagem','Abordagem','opcao',true,array['TCC','Sistêmica','Entrevista motivacional','Prevenção de recaída','Psicanálise','Humanista','Outra']),
    ('estudos','para','Para qual estágio','opcao',true,array['Todos','Estágio básico','Estágio específico']), ('estudos','prazo','Estudar até','data',false,null),
    ('estudos','assunto','Assunto','opcao',true,array['Dependência química','Técnicas da TCC','Família e sistêmica','Avaliação psicológica','Ética e documentos','Outro']),
    ('estudos','link','Link','link',false,null), ('estudos','arquivo','Arquivo','arquivo',false,null), ('estudos','obs','O que observar','area',false,null),
    ('horas','estagiario','Estagiário','estagiario',true,null), ('horas','data','Data','data',true,null), ('horas','horas','Quantidade de horas','numero',true,null),
    ('horas','atividade','Atividade','opcao',true,array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']), ('horas','obs','Observações','area',false,null), ('horas','conferido','Conferido em','data',false,null)
  ) v(colecao, campo, rotulo, tipo, obrigatorio, opcoes) where v.colecao = p_colecao
$$;

-- ---------- Datas e horas do estágio ----------
create function privado.hoje() returns text language sql stable set search_path = '' as $$ select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') $$;
-- As mesmas regras no cadastro, em "Meus dados" e na correção do administrador.
create function privado.tempo_conferido(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb := '{}'; v_l jsonb;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  foreach k in array array['inicio','fim'] loop
    if coalesce(p->>k, '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p->>k, 'date') then raise exception 'Confira as datas.'; end if;
    v := v || jsonb_build_object(k, p->>k);
  end loop;
  if v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
  foreach k in array array['meta','semanal'] loop
    if jsonb_typeof(p->k) is distinct from 'number' or (p->>k)::numeric not between 0.5 and 5000 then raise exception 'Confira as horas.'; end if;
    v := v || jsonb_build_object(k, p->k);
  end loop;
  if (v->>'semanal')::numeric > 40 then raise exception 'A carga horária semanal não pode passar de 40 horas.'; end if;
  if (v->>'semanal')::numeric > (v->>'meta')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
  v_l := coalesce(p->'dias', '[]');
  if jsonb_typeof(v_l) <> 'array' or not '["Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]' @> v_l or jsonb_array_length(v_l) > 6 then raise exception 'Confira os dias do estágio.'; end if;
  return v || jsonb_build_object('dias', v_l);
end $$;
create function privado.tempo_de(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('inicio', coalesce(p->>'inicio', ''), 'fim', coalesce(p->>'fim', ''), 'meta', coalesce(p->'meta', '""'), 'semanal', coalesce(p->'semanal', '""'), 'dias', coalesce(p->'dias', '[]'))
$$;
-- A mudança que espera a conferência, com os nomes dos campos da ficha. Nulo quando não há.
create function privado.tempo_novo(p jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select case when coalesce(p->>'novoInicio', '') <> '' then privado.tempo_de(jsonb_build_object('inicio', p->'novoInicio', 'fim', p->'novoFim', 'meta', p->'novoMeta', 'semanal', p->'novoSemanal', 'dias', p->'novoDias')) end
$$;
create function privado.sem_novo() returns jsonb language sql immutable set search_path = '' as $$ select '{"novoInicio":"","novoFim":"","novoMeta":"","novoSemanal":"","novoDias":[]}'::jsonb $$;

-- ---------- O que o aluno preenche ----------
-- Contato: as mesmas regras no cadastro por convite, no novo estágio e em "Meus dados".
create function privado.contato_conferido(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  foreach k in array array['telefone','cep','cidade','endereco','numero','complemento','bairro','urgNome','urgPar','urgTel'] loop
    if length(coalesce(p->>k, '')) > 300 then raise exception 'Um dos campos está longo demais.'; end if;
    v := v || jsonb_build_object(k, trim(coalesce(p->>k, '')));
    if v->>k = '' and k <> 'cep' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  if v->>'telefone' !~ '^\([1-9]{2}\) 9\d{4}-\d{4}$' or v->>'urgTel' !~ '^\([1-9]{2}\) 9\d{4}-\d{4}$' then raise exception 'Confira os telefones: DDD e 9 dígitos.'; end if;
  if v->>'cep' !~ '^(\d{5}-\d{3})?$' then raise exception 'Confira o CEP.'; end if;
  if v->>'urgPar' <> all (array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro']) then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  return v;
end $$;
-- A ficha inteira. Regras iguais às que estavam em convite_concluir (11).
create function privado.ficha_do_aluno(p_dados jsonb) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  k text; v_d jsonb := '{}'; v_o text[]; v_op boolean; v_l jsonb;
begin
  if jsonb_typeof(p_dados) is distinct from 'object' or length(p_dados::text) > 12000 then raise exception 'Um dos campos está longo demais.'; end if;
  -- Só entram os campos conhecidos. A situação e o e-mail nunca vêm do formulário.
  foreach k in array array['nome','faculdade','docsOutros','pendencias','info'] loop
    if length(coalesce(p_dados->>k, '')) > (case when k = 'info' then 1500 else 300 end) then raise exception 'Um dos campos está longo demais.'; end if;
    v_d := v_d || jsonb_build_object(k, trim(coalesce(p_dados->>k, '')));
  end loop;
  foreach k in array array['nome','faculdade'] loop
    if v_d->>k = '' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  v_d := v_d || privado.contato_conferido(p_dados);
  if not exists (select 1 from public.registros where colecao = 'faculdades' and id = v_d->>'faculdade') then raise exception 'Escolha a faculdade na lista.'; end if;
  -- Listas de escolha: valor fora da lista é recusado; vazio só onde é opcional.
  for k, v_o, v_op in select * from (values
    ('semestre', array['1º','2º','3º','4º','5º','6º','7º','8º','9º','10º','11º','12º'], false),
    ('modalidade', array['Presencial','EAD','Híbrido'], false),
    ('clinica', array['Cachoeirinha','Canoas'], false),
    ('tipo', array['Estágio básico','Estágio específico'], false),
    ('supDia', array['Segunda','Terça','Quarta','Quinta','Sexta'], false),
    ('supDia2', array['Segunda','Terça','Quarta','Quinta','Sexta'], true),
    ('supForma', array['Presencial','On-line','Indiferente'], false)) x loop
    if not (coalesce(p_dados->>k, '') = any (v_o) or (v_op and coalesce(p_dados->>k, '') = '')) then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  for k, v_o, v_op in select * from (values
    ('docs', array['Termo de Compromisso de Estágio','Plano de Atividades','Convênio ou termo institucional','Documentação da faculdade','Documentação do local de estágio','Seguro','Nenhum até agora'], false)) x loop
    v_l := coalesce(p_dados->k, '[]');
    if jsonb_typeof(v_l) <> 'array' or not to_jsonb(v_o) @> v_l or jsonb_array_length(v_l) > cardinality(v_o) or (not v_op and v_l = '[]') then raise exception 'Preencha todos os campos obrigatórios.'; end if;
    v_d := v_d || jsonb_build_object(k, v_l);
  end loop;
  if v_d->'docs' ? 'Nenhum até agora' and jsonb_array_length(v_d->'docs') > 1 then raise exception 'Confira os documentos entregues.'; end if;
  if coalesce(p_dados->>'nascimento', '') !~ '^(19|20)\d\d-\d\d-\d\d$' or not pg_input_is_valid(p_dados->>'nascimento', 'date') then raise exception 'Confira as datas.'; end if;
  v_d := v_d || jsonb_build_object('nascimento', p_dados->>'nascimento');
  if v_d->>'nascimento' > to_char((now() at time zone 'America/Sao_Paulo') - interval '18 years', 'YYYY-MM-DD') then raise exception 'É preciso ter 18 anos ou mais.'; end if;
  v_d := v_d || privado.tempo_conferido(p_dados) || jsonb_build_object('mudou', privado.hoje());
  foreach k in array array['supHora','supHora2'] loop
    if coalesce(p_dados->>k, '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Confira os horários.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'supHora' = '' or (v_d->>'supDia2' = '') <> (v_d->>'supHora2' = '') or v_d->>'supDia2' = v_d->>'supDia' then raise exception 'Confira os dias e horários da supervisão.'; end if;
  return v_d;
end $$;

-- ---------- Convites ----------
-- Um aceite por estágio: o novo não apaga a data do anterior.
alter table public.aceites drop constraint aceites_email_versao_key;
alter table public.aceites add constraint aceites_um_por_estagio unique (email, versao, estagiario);
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text;
  v_d jsonb;
begin
  if not privado.limitar('token:' || coalesce(auth.uid()::text, ''), 20, 900) then
    return jsonb_build_object('erro', 'Muitas tentativas. Aguarde 15 minutos.'); end if;
  select * into v from public.convites where id = privado.convite_valido(p_token) for update;
  if v.id is null or v.concluido_em is not null or v.cancelado_em is not null then
    return jsonb_build_object('erro', 'Este convite não vale para esta conta, já foi usado ou venceu.'); end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual. Se a opção não aparecer, abra o link do convite de novo.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra o link de novo para ler a versão atual.'; end if;
  v_d := privado.ficha_do_aluno(p_dados);
  perform pg_advisory_xact_lock(hashtext('ficha:' || v_email));
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema. Para um novo estágio, peça ao Volmir para abrir pela sua ficha.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, v_d || jsonb_build_object(
    'email', v_email, 'status', v_status));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite, manual)
    values (v_email, v_id, p_versao, true, true, v.id, p_manual);
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;

create or replace function public.convite_criar(p_email text) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_email text := nullif(lower(trim(p_email)), '');
  v_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v public.convites;
begin
  perform privado.so_adm();
  if privado.politica_atual() is null then raise exception 'Publique a política de uso antes de convidar.'; end if;
  if not privado.limitar('convite:' || privado.email_google(), 30, 3600) then raise exception 'Limite de 30 convites por hora atingido. Tente mais tarde.'; end if;
  if v_email !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$' or length(v_email) > 200 then raise exception 'Confira o e-mail do estagiário.'; end if;
  if v_email is not null then
    -- Quem tem um novo estágio aberto pode receber o convite: o link abre a tela dele, com a ficha preenchida.
    if exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email)
      and not exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email and dados->>'status' = 'Aguardando o aluno') then
      raise exception '%', case when exists (select 1 from public.registros where colecao = 'estagiarios' and lower(trim(dados->>'email')) = v_email and not privado.saiu(dados))
        then 'Já existe uma ficha com este e-mail.' else 'Este aluno já fez estágio aqui. Abra a ficha dele e use "Novo estágio".' end; end if;
    update public.convites set cancelado_em = now() where email = v_email and concluido_em is null and cancelado_em is null;
  end if;
  insert into public.convites (resumo, email) values (sha256(convert_to(v_token, 'UTF8')), v_email) returning * into v;
  return jsonb_build_object('id', v.id, 'token', v_token, 'email', v.email, 'expira_em', v.expira_em);
end $$;

-- ---------- Novo estágio ----------
create or replace function public.estagiario_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_fora text[] := array['Concluído','Afastado']; v_era boolean; v jsonb;
begin
  perform privado.so_adm();
  v_antes := coalesce(privado.dados_de('estagiarios', p_id), '{}');
  v_era := coalesce(v_antes->>'status' = any (v_fora), false);
  -- A ligação entre os estágios da mesma pessoa nunca vem da tela.
  -- A conferência também não: mudar datas ou horas por aqui já vale como conferido, e o que o aluno tinha pedido sai.
  if jsonb_typeof(p_dados) = 'object' then
    p_dados := p_dados || privado.sem_novo() || privado.so_campos(v_antes, array['novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('pessoa', coalesce(v_antes->>'pessoa', ''), 'conferido', coalesce(v_antes->>'conferido', ''), 'mudou', coalesce(v_antes->>'mudou', ''));
    if privado.tempo_de(p_dados) <> privado.tempo_de(v_antes) then p_dados := p_dados || privado.sem_novo() || jsonb_build_object('conferido', privado.hoje()); end if;
  end if;
  if p_dados->>'status' = 'Aguardando o aluno' and v_antes->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Para um novo estágio, use "Novo estágio" na ficha encerrada.'; end if;
  if v_era and p_dados->>'status' = 'Ativo' then perform privado.conferir_sem_aberto(p_id, v_antes); end if;
  if p_dados->>'status' = any (v_fora) then
    if not v_era then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if coalesce(p_dados->>'encerrado', '') <> '' or coalesce(v_antes->>'encerrado', '') <> '' then perform privado.conferir_termino(p_dados->>'inicio', p_dados->>'encerrado'); end if;
  else
    if v_antes->>'status' = 'Ativo' and p_dados->>'status' = 'Aguardando autorização' then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if jsonb_typeof(p_dados) = 'object' then p_dados := p_dados || '{"encerrado":""}'; end if;
  end if;
  v := privado.salvar('estagiarios', p_id, p_dados, p_versao);
  -- O convite que foi para o endereço antigo deixa de valer.
  if v_antes->>'status' = 'Aguardando o aluno' and lower(trim(v_antes->>'email')) <> lower(trim(v->'dados'->>'email')) then
    update public.convites set cancelado_em = now() where email = lower(trim(v_antes->>'email')) and concluido_em is null and cancelado_em is null; end if;
  perform privado.igualar_pessoa(p_id);
  return v;
end $$;

-- O Volmir escolhe só tipo e clínica. Os dados da pessoa e da faculdade vêm da ficha encerrada, para o aluno conferir.
create function public.estagiario_novo_estagio(p_de text, p_id text, p_tipo text, p_clinica text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select dados into v from public.registros where colecao = 'estagiarios' and id = p_de for update;
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Encerre o estágio atual antes de abrir outro.'; end if;
  perform privado.conferir_sem_aberto(p_de, v);
  if coalesce(trim(v->>'email'), '') = '' then raise exception 'Preencha o e-mail na ficha antes. É com ele que o aluno entra no sistema.'; end if;
  return privado.gravar_evento('estagiarios', p_id, privado.conferido('estagiarios', v,
    privado.so_campos(v, privado.campos_da_pessoa() || array['faculdade','semestre','modalidade'])
      || jsonb_build_object('tipo', p_tipo, 'clinica', p_clinica, 'status', 'Aguardando o aluno', 'pessoa', privado.pessoa(p_de, v)), true), null);
end $$;

create or replace function public.meu_papel() returns text language sql stable set search_path = '' as $$
  select case
    when privado.eh_adm() then 'adm'
    when privado.eh_estagiario() then 'estagiario'
    when privado.ficha_minha('Ativo') is not null and privado.politica_atual() is not null then 'aceite'
    when privado.ficha_minha('Aguardando o aluno') is not null and privado.politica_atual() is not null then 'novo_estagio'
    when privado.ficha_minha('Aguardando autorização') is not null then 'aguardando' end
$$;

-- O que o formulário precisa. As observações do administrador nunca entram aqui.
create function public.novo_estagio_ver() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno');
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ficha', (select privado.so_campos(dados, privado.campos_da_pessoa() || array['faculdade','semestre','modalidade','tipo','clinica']) from public.registros where colecao = 'estagiarios' and id = v_est),
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;
-- Grava a ficha e o aceite juntos e libera o acesso. Tipo, clínica, e-mail e observações ficam como o administrador deixou.
create function public.novo_estagio_concluir(p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno'); v public.registros;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('novo:' || v_est, 20, 900) then raise exception 'Muitas tentativas. Aguarde 15 minutos.'; end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra a página de novo para ler a versão atual.'; end if;
  if jsonb_typeof(p_dados) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  select * into v from public.registros where colecao = 'estagiarios' and id = v_est for update;
  if v.dados->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Este estágio mudou. Abra a página de novo.'; end if;
  update public.registros set atualizado_em = clock_timestamp(), dados = v.dados || privado.ficha_do_aluno(p_dados || privado.so_campos(v.dados, array['tipo','clinica'])) || '{"status":"Ativo"}'
    where colecao = 'estagiarios' and id = v_est;
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, manual) values (privado.email_google(), v_est, p_versao, true, true, p_manual)
    on conflict (email, versao, estagiario) do nothing;
  update public.convites set concluido_em = now(), estagiario = v_est where email = privado.email_google() and concluido_em is null and cancelado_em is null;
  perform privado.igualar_pessoa(v_est);
end $$;

-- ---------- Conferência ----------
-- Sem p_dados, aceita o que o aluno informou. Com p_dados, grava a correção. Nos dois casos, fica conferido.
create function public.estagiario_conferir(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.so_adm();
  v := privado.dados_de('estagiarios', p_id);
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if privado.saiu(v) or v->>'status' = 'Aguardando o aluno' then raise exception 'Só estágios em andamento podem ser conferidos.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v || privado.sem_novo() || privado.tempo_conferido(coalesce(p_dados, privado.tempo_novo(v), v)) || jsonb_build_object('conferido', privado.hoje()), p_versao);
end $$;
-- p_registros traz a versão de cada registro como a tela mostrou: {"id": "versão"}. Se o aluno mexeu em algum, nada é conferido.
create function public.horas_conferir(p_estagiario text, p_registros jsonb, p_conferido boolean) returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  perform privado.so_adm();
  if jsonb_typeof(p_registros) is distinct from 'object' or p_registros = '{}' or p_conferido is null then raise exception 'Escolha os registros.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || p_estagiario));
  update public.registros r set dados = r.dados || jsonb_build_object('conferido', case when p_conferido then privado.hoje() else '' end), atualizado_em = clock_timestamp()
    from jsonb_each_text(p_registros) x where r.colecao = 'horas' and r.id = x.key and r.atualizado_em = x.value::timestamptz and r.dados->>'estagiario' = p_estagiario;
  get diagnostics v_n = row_count;
  if v_n <> (select count(*) from jsonb_object_keys(p_registros)) then raise exception 'Os registros mudaram depois que você abriu. Veja como estão e confira de novo.'; end if;
  return v_n;
end $$;
-- Iguais às versões da 14, da 15 e da 11, com a trava do que já foi conferido.
create or replace function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid()); v_dia numeric;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_minutos is null or p_minutos not between 5 and 1440 or p_minutos % 5 <> 0 then raise exception 'Confira o tempo. Ele precisa ser maior que zero, de até 24 horas, com minutos de 5 em 5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não muda mais. Se houver erro, fale com Volmir Baez.'; end if;
  -- Um registro antigo pode manter a atividade que já tinha.
  if p_atividade is null or (p_atividade <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios'])
    and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'atividade' = p_atividade)) then raise exception 'Escolha a atividade.'; end if;
  select coalesce(sum(round((dados->>'horas')::numeric * 60)), 0) into v_dia from public.registros
    where colecao = 'horas' and dados->>'estagiario' = v_est and dados->>'data' = p_data::text and id <> v_id;
  if v_dia + p_minutos > 1440 then raise exception 'Os registros deste dia passam de 24 horas.'; end if;
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, ''))))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
create or replace function public.minhas_horas() returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'estudo', not exists (select 1 from public.registros e join public.registros f on f.colecao = 'faculdades' and f.id = e.dados->>'faculdade'
      where e.colecao = 'estagiarios' and e.id = v_est and f.dados->'estudo' = 'false'::jsonb),
    'atendimentos', (select coalesce(sum(case when jsonb_typeof(dados->'duracao') = 'number' then (dados->>'duracao')::numeric end), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and privado.situacao_atendimento(dados) = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', coalesce(dados->>'obs', ''), 'conferido', coalesce(dados->>'conferido', ''))
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;
create or replace function public.horas_excluir(p_id text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não pode ser excluído. Se houver erro, fale com Volmir Baez.'; end if;
  delete from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est and coalesce(dados->>'conferido', '') = '';
  if not found then raise exception 'Registro não encontrado.'; end if;
end $$;

-- ---------- Meus dados ----------
create function public.meus_dados() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return (select privado.so_campos(r.dados, privado.campos_da_pessoa() || array['semestre','modalidade','tipo','clinica','inicio','fim','meta','semanal','dias','conferido','mudou','novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('faculdade', (select f.dados->>'nome' from public.registros f where f.colecao = 'faculdades' and f.id = r.dados->>'faculdade'))
    from public.registros r where r.colecao = 'estagiarios' and r.id = v_est);
end $$;
-- Só o contato. Qualquer outro campo que vier no pedido é ignorado.
create function public.meus_dados_salvar(p_dados jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('dados:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  v := privado.contato_conferido(p_dados);
  update public.registros set dados = dados || v, atualizado_em = clock_timestamp() where colecao = 'estagiarios' and id = v_est and dados is distinct from dados || v;
  perform privado.igualar_pessoa(v_est);
end $$;

-- Datas e horas. Antes da primeira conferência, o que o aluno informa já vale; depois, espera o Volmir. Voltar ao conferido desfaz o pedido.
create function public.meu_tempo_salvar(p_dados jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb; n jsonb;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('tempo:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  n := privado.tempo_conferido(p_dados);
  select dados into v from public.registros where colecao = 'estagiarios' and id = v_est for update;
  if n = coalesce(privado.tempo_novo(v), privado.tempo_de(v)) then return public.meus_dados(); end if;
  update public.registros set atualizado_em = clock_timestamp(), dados = v || privado.sem_novo() || jsonb_build_object('mudou', privado.hoje()) || case
      when coalesce(v->>'conferido', '') = '' then n
      when n = privado.tempo_de(v) then '{}'
      else jsonb_build_object('novoInicio', n->'inicio', 'novoFim', n->'fim', 'novoMeta', n->'meta', 'novoSemanal', n->'semanal', 'novoDias', n->'dias') end
    where colecao = 'estagiarios' and id = v_est;
  return public.meus_dados();
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on all functions in schema privado from public, anon;
revoke all on function privado.conferir_email(), privado.igualar_pessoa(text), privado.conferir_sem_aberto(text, jsonb), privado.contato_conferido(jsonb), privado.ficha_do_aluno(jsonb),
  privado.campos_da_pessoa(), privado.so_campos(jsonb, text[]), privado.pessoa(text, jsonb), privado.saiu(jsonb),
  privado.hoje(), privado.tempo_conferido(jsonb), privado.tempo_de(jsonb), privado.tempo_novo(jsonb), privado.sem_novo() from authenticated;
do $$ declare f text; begin
  foreach f in array array['estagiario_novo_estagio(text,text,text,text)','novo_estagio_ver()','novo_estagio_concluir(jsonb,integer,boolean,boolean,text)','meus_dados()','meus_dados_salvar(jsonb)','meu_tempo_salvar(jsonb)','estagiario_conferir(text,jsonb,timestamptz)','horas_conferir(text,jsonb,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
