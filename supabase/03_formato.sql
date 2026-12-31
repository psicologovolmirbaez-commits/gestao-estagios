-- O formato de cada cadastro e a conferência única: qualquer gravação, de qualquer serviço, passa por privado.conferido.
-- Todo cadastro tem todos os campos, e toda gravação confere todos eles. A tela repete as regras só para avisar antes.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

create or replace function privado.hoje() returns text language sql stable set search_path = '' as $$ select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') $$;

create or replace function privado.saiu(p jsonb) returns boolean language sql immutable set search_path = '' as $$ select coalesce(p->>'status' in ('Concluído', 'Afastado'), false) $$;

create or replace function privado.so_campos(p jsonb, p_campos text[]) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(key, value), '{}') from jsonb_each(p) where key = any (p_campos)
$$;

-- O que é da pessoa fica em "pessoas"; o resto é de cada estágio. A mesma lista está em CAMPOS_DA_PESSOA, de regras/campos.js.
create or replace function privado.campos_da_pessoa() returns text[] language sql immutable set search_path = '' as $$
  select array(select campo from privado.campos('pessoas'))
$$;

-- Telefone, CEP e ramal são texto, só com os números. Telefone: DDD e 8 ou 9 números; os de 9 começam com 9. O DDD nunca é suposto. Mudou aqui, mude também limpaNumero() em regras/numeros.js.
create or replace function privado.numero_valido(p_tipo text, p text) returns boolean language sql immutable set search_path = '' as $$
  select case p_tipo when 'cep' then p ~ '^\d{8}$' when 'ramal' then p ~ '^\d{1,6}$'
    else p ~ '^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-9]\d{7}|9\d{8})$' or (p_tipo = 'telefone0800' and p ~ '^0800\d{7}$') end
$$;

-- Só entram os campos desta lista. Mudou aqui, mude também CADASTROS em base/cadastros.js ou CAMPOS_FICHA em regras/campos.js.
create or replace function privado.campos(p_colecao text) returns table (campo text, rotulo text, tipo text, obrigatorio boolean, opcoes text[])
  language sql immutable set search_path = '' as $$
  select v.campo, v.rotulo, v.tipo, v.obrigatorio, v.opcoes from (values
    ('pessoas','nome','Nome','texto',true,null::text[]), ('pessoas','email','E-mail','email',false,null), ('pessoas','nascimento','Data de nascimento','data',false,null),
    ('pessoas','telefone','Telefone','telefone',false,null), ('pessoas','cep','CEP','cep',false,null), ('pessoas','cidade','Cidade','texto',false,null),
    ('pessoas','endereco','Endereço','texto',false,null), ('pessoas','numero','Número','texto',false,null), ('pessoas','complemento','Complemento','texto',false,null),
    ('pessoas','bairro','Bairro','texto',false,null), ('pessoas','urgNome','Nome do contato','texto',false,null),
    ('pessoas','urgPar','Parentesco','opcao',false,array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro']),
    ('pessoas','urgTel','Telefone do contato','telefone',false,null), ('estagiarios','faculdade','Instituição de ensino','faculdade',true,null),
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
    ('estagiarios','ampliada','Liberado até 8 h por dia e 40 h por semana','marca',false,null),
    ('estagiarios','pessoa','Pessoa','pessoa',true,null),
    ('estagiarios','conferido','Datas e horas conferidas em','data',false,null), ('estagiarios','mudou','Datas e horas informadas em','data',false,null),
    ('estagiarios','novoInicio','Início, a conferir','data',false,null), ('estagiarios','novoFim','Término previsto, a conferir','data',false,null),
    ('estagiarios','novoMeta','Carga horária total, a conferir','numero',false,null), ('estagiarios','novoSemanal','Carga horária semanal, a conferir','numero',false,null),
    ('estagiarios','novoDias','Dias do estágio, a conferir','lista',false,array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado']),
    ('estagiarios','info','Informações complementares','area',false,null), ('estagiarios','obs','Observações','area',false,null),
    ('faculdades','nome','Nome da instituição','texto',true,null), ('faculdades','portal','Link do portal','link',false,null), ('faculdades','estudo','Aceita estudo','marca',false,null),
    ('faculdades','coord','Nome do coordenador','texto',false,null), ('faculdades','coordEmail','E-mail','email',false,null), ('faculdades','coordTel','Telefone','telefone0800',false,null), ('faculdades','coordRamal','Ramal','ramal',false,null), ('faculdades','coordObs','Outros contatos','area',false,null),
    ('pacientes','nome','Nome do paciente','texto',true,null), ('pacientes','clinica','Clínica','opcao',true,array['Cachoeirinha','Canoas']), ('pacientes','psicologo','Psicólogo encarregado','texto',true,null),
    ('pacientes','inicio','Início do tratamento','data',true,null), ('pacientes','status','Situação','opcao',true,array['Em tratamento','Alta','Desistência','Transferência externa']), ('pacientes','obs','Observações','area',false,null),
    ('reunioes','tipo','Tipo de reunião','opcao',true,array['Semanal','Mensal']), ('reunioes','clinica','Clínica','opcao',true,array['Cachoeirinha','Canoas']), ('reunioes','data','Data','data',true,null),
    ('reunioes','hora','Horário','hora',false,null), ('reunioes','duracao','Duração em minutos','numero',false,null), ('reunioes','pauta','Pauta','area',true,null), ('reunioes','presentes','Estagiários participantes','presentes',false,null), ('reunioes','encaminhamentos','Encaminhamentos','area',false,null),
    ('estudos','titulo','Título','texto',true,null), ('estudos','formato','Formato','opcao',true,array['Livro','Tema','Artigo','Vídeo']), ('estudos','autor','Autor','texto',false,null),
    ('estudos','abordagem','Abordagem','opcao',true,array['TCC','Sistêmica','Entrevista motivacional','Prevenção de recaída','Psicanálise','Humanista','Outra']),
    ('estudos','para','Para qual estágio','opcao',true,array['Todos','Estágio básico','Estágio específico']), ('estudos','prazo','Estudar até','data',false,null),
    ('estudos','assunto','Assunto','opcao',true,array['Dependência química','Técnicas da TCC','Família e sistêmica','Avaliação psicológica','Ética e documentos','Outro']),
    ('estudos','link','Link','link',false,null), ('estudos','arquivo','Arquivo','arquivo',false,null), ('estudos','obs','O que observar','area',false,null),
    ('horas','estagiario','Estagiário','estagiario',true,null), ('horas','data','Data','data',true,null), ('horas','horas','Quantidade de horas','numero',true,null),
    ('horas','atividade','Atividade','opcao',true,array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']), ('horas','obs','Observações','area',false,null), ('horas','conferido','Conferido em','data',false,null)
  ) v(colecao, campo, rotulo, tipo, obrigatorio, opcoes) where v.colecao = p_colecao
$$;

-- Um cadastro vazio, com todos os campos. Campo opcional sem valor fica vazio, nunca ausente.
create or replace function privado.modelo(p_colecao text) returns jsonb language sql immutable set search_path = '' as $$
  select case p_colecao
    when 'atendimentos' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","paciente":"","psicologo":"","participa":true,"situacao":"","serie":""}'::jsonb
    when 'supervisoes' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","forma":"","situacao":"","resposta":""}'
    when 'config' then '{"dias":[],"inicio":"","fim":"","duracao":""}'
    else (select jsonb_object_agg(campo, case tipo when 'marca' then to_jsonb(campo <> 'ampliada') when 'lista' then '[]' when 'presentes' then '[]' when 'arquivo' then 'null' else '""' end) from privado.campos(p_colecao))
      || case p_colecao when 'pacientes' then '{"transferencias":[]}'::jsonb else '{}' end end
$$;

-- Confere um cadastro inteiro e devolve só os campos conhecidos.
-- p_antes serve ao que depende do momento: quem já estava na reunião continua, e o material continua sem o arquivo que foi apagado.
-- p_antigo marca dados que já estiveram no sistema (histórico e cópia): aí não se exige que os cadastros ligados a eles ainda existam.
create or replace function privado.cadastro_conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare c record; v jsonb := '{}'; x jsonb; t text; v_ok boolean; i text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  for c in select * from privado.campos(p_colecao) loop
    x := p->c.campo; t := trim(coalesce(p->>c.campo, ''));
    if t in ('', '[]') and c.obrigatorio then raise exception 'Preencha o campo "%".', c.rotulo; end if;
    if c.tipo = 'marca' then
      -- Ficha sem o campo é ficha sem liberação.
      if c.campo = 'ampliada' then x := coalesce(x, 'false'); end if;
      if jsonb_typeof(x) is distinct from 'boolean' then raise exception 'Confira o campo "%".', c.rotulo; end if;
      v := v || jsonb_build_object(c.campo, x); continue;
    elsif c.tipo in ('lista', 'presentes') then
      x := coalesce(nullif(x, 'null'), '[]');
      if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 200 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      for i in select * from jsonb_array_elements_text(x) loop
        if c.tipo = 'presentes' and p_antes->c.campo ? i then continue; end if;
        if c.tipo = 'lista' then v_ok := i = any (c.opcoes);
        else v_ok := exists (select 1 from public.registros where colecao = 'estagiarios' and id = i and dados->>'status' = 'Ativo' and dados->>'clinica' = p->>'clinica'); end if;
        if not v_ok then raise exception '%', case c.tipo when 'lista' then format('Confira o campo "%s".', c.rotulo) else 'Só estagiários ativos desta clínica podem ser marcados como participantes.' end; end if;
      end loop;
      v := v || jsonb_build_object(c.campo, x); continue;
    elsif c.tipo = 'arquivo' then
      v := v || jsonb_build_object(c.campo, null);
      if x is null or x = 'null' then continue; end if;
      if jsonb_typeof(x) <> 'object' or coalesce(x->>'tipo', '') <> all (array['application/pdf','video/mp4','video/webm']) or length(coalesce(x->>'nome', '')) not between 1 and 300 then raise exception 'Confira o arquivo.'; end if;
      if exists (select 1 from storage.objects where bucket_id = 'materiais' and name = x->>'id') then
        v := v || jsonb_build_object(c.campo, jsonb_build_object('id', x->>'id', 'nome', x->>'nome', 'tipo', x->>'tipo'));
      elsif not p_antigo and p_antes->c.campo is distinct from x then raise exception 'O arquivo não chegou ao sistema. Envie de novo.'; end if;
      continue;
    elsif c.tipo = 'numero' then
      if t = '' then v := v || jsonb_build_object(c.campo, ''); continue; end if;
      if jsonb_typeof(x) <> 'number' or (p->>c.campo)::numeric not between 0 and 5000 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      v := v || jsonb_build_object(c.campo, x); continue;
    end if;
    -- Daqui em diante, tudo é texto.
    if x is not null and jsonb_typeof(x) not in ('string', 'null') then raise exception 'Confira o campo "%".', c.rotulo; end if;
    if length(t) > (case when c.tipo = 'area' then 5000 else 300 end) then raise exception 'O campo "%" está longo demais.', c.rotulo; end if;
    if t <> '' then
      v_ok := case c.tipo
        when 'data' then t ~ '^(19|20)\d\d-\d\d-\d\d$' and pg_input_is_valid(t, 'date')
        when 'hora' then t ~ '^([01]\d|2[0-3]):[0-5]\d$'
        when 'opcao' then t = any (c.opcoes)
        when 'link' then t ~ '^https://[^\s]+$'
        when 'email' then t ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[A-Za-z]{2,}$'
        when 'pessoa' then exists (select 1 from public.registros where colecao = 'pessoas' and id = t)
        when 'faculdade' then p_antigo or exists (select 1 from public.registros where colecao = 'faculdades' and id = t)
        when 'estagiario' then p_antigo or exists (select 1 from public.registros where colecao = 'estagiarios' and id = t)
        else true end;
      if not v_ok then raise exception 'Confira o campo "%".', c.rotulo; end if;
    end if;
    if t <> '' and c.tipo in ('telefone','telefone0800','cep','ramal') and not privado.numero_valido(c.tipo, t) then
      raise exception 'Confira o campo "%".', c.rotulo || case c.tipo when 'cep' then ': 8 números' when 'ramal' then ': até 6 números' else ': DDD e número' end; end if;
    v := v || jsonb_build_object(c.campo, t);
  end loop;
  -- Mesmas contas de confereTempo() em regras/tempo.js.
  if p_colecao = 'estagiarios' then
    if v->>'inicio' <> '' and v->>'fim' <> '' and v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
    perform privado.conferir_carga(nullif(v->>'semanal', '')::numeric, v->'dias', v->'ampliada' = 'true');
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
    -- Quem saiu tem a data real de término; quem não saiu, não.
    if privado.saiu(v) then perform privado.conferir_termino(v->>'inicio', v->>'encerrado');
    elsif v->>'encerrado' <> '' then raise exception 'Só estágio encerrado tem término real.'; end if;
  end if;
  -- O limite de cada estágio, de 6 h ou 8 h por registro, está em horas_salvar. Aqui, o que não vale para ninguém.
  if p_colecao = 'horas' and (v->>'horas')::numeric > 8 then raise exception 'Um registro não pode passar de 8 h.'; end if;
  if p_colecao = 'reunioes' and v->>'duracao' <> '' and ((v->>'duracao')::numeric not between 1 and 1440 or (v->>'duracao')::numeric <> trunc((v->>'duracao')::numeric)) then
    raise exception 'Confira a duração, em minutos inteiros.'; end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' then v := v || jsonb_build_object('transferencias', coalesce(p_antes->'transferencias', '[]')); end if;
  return v;
end $$;

-- Confere o que atendimento e supervisão têm em comum e devolve só os campos conhecidos.
create or replace function privado.evento_conferido(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_est jsonb; v_id_est text := coalesce(p->>'estagiario', ''); v_min numeric;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  if coalesce(p->>'clinica', '') <> all (array['Cachoeirinha','Canoas']) then raise exception 'Escolha a clínica.'; end if;
  if coalesce(p->>'data', '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p->>'data', 'date') then raise exception 'Confira a data.'; end if;
  if coalesce(p->>'hora', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Confira o horário.'; end if;
  if jsonb_typeof(p->'duracao') is distinct from 'number' then raise exception 'A duração precisa ser maior que zero.'; end if;
  v_min := (p->>'duracao')::numeric;
  if v_min <= 0 then raise exception 'A duração precisa ser maior que zero.'; end if;
  if v_min > 1440 or v_min <> trunc(v_min) then raise exception 'Confira a duração, em minutos inteiros.'; end if;
  if length(coalesce(p->>'obs', '')) > 5000 then raise exception 'O texto passa de 5.000 letras.'; end if;
  if v_id_est <> '' and not p_antigo then
    select dados into v_est from public.registros where colecao = 'estagiarios' and id = v_id_est;
    if v_est is null then raise exception 'O estagiário não está mais cadastrado.'; end if;
    if v_id_est is distinct from p_antes->>'estagiario' and v_est->>'status' is distinct from 'Ativo' then
      raise exception 'Só estagiários ativos podem ser marcados.'; end if;
    if (v_id_est is distinct from p_antes->>'estagiario' or p->>'clinica' is distinct from p_antes->>'clinica') and v_est->>'clinica' is distinct from p->>'clinica' then
      raise exception 'O estagiário não é desta clínica.'; end if;
  end if;
  return jsonb_build_object('clinica', p->>'clinica', 'data', p->>'data', 'hora', p->>'hora', 'duracao', v_min, 'estagiario', v_id_est, 'obs', trim(coalesce(p->>'obs', '')));
end $$;

-- Se o compromisso ocupa ou espera um horário que ainda não passou.
create or replace function privado.na_agenda(p jsonb) returns boolean language sql stable set search_path = '' as $$
  select p->>'situacao' not in ('Cancelado', 'Cancelada', 'Recusada') and privado.situacao_atendimento(p || '{"situacao":""}') = 'Agendado'
$$;

-- O que ainda vai acontecer precisa de paciente em tratamento e estagiário ativo. O que já passou não é conferido, para continuar podendo ser corrigido.
create or replace function privado.conferir_ativos(p_colecao text, p jsonb) returns void
  language plpgsql stable security definer set search_path = '' as $$
declare v_pac jsonb; v_o text := case p_colecao when 'atendimentos' then 'Este atendimento' else 'Esta supervisão' end;
begin
  if not privado.na_agenda(p) then return; end if;
  if p_colecao = 'atendimentos' then
    v_pac := privado.dados_de('pacientes', p->>'paciente');
    if v_pac is null then raise exception 'O paciente foi excluído. % não pode voltar para a agenda.', v_o; end if;
    if v_pac->>'status' is distinct from 'Em tratamento' then raise exception 'O paciente não está mais em tratamento. % não pode voltar para a agenda.', v_o; end if;
  end if;
  if p->>'estagiario' <> '' and privado.dados_de('estagiarios', p->>'estagiario')->>'status' is distinct from 'Ativo' then
    raise exception 'O estagiário não está mais ativo. % não pode voltar para a agenda com ele.', v_o; end if;
end $$;

-- Vale quando o compromisso volta para a agenda: estava cancelado ou recusado, ou já tinha passado e a data foi para a frente.
-- Mudou aqui, mude também conferePessoas() em regras/conflito.js.
create or replace function privado.conferir_reativacao(p_colecao text, p_antes jsonb, p jsonb) returns void
  language plpgsql stable security definer set search_path = '' as $$
begin
  if p_antes <> '{}' and not privado.na_agenda(p_antes) then perform privado.conferir_ativos(p_colecao, p); end if;
end $$;

create or replace function privado.atendimento_conferido(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.evento_conferido(p_antes, p, p_antigo); v_pac jsonb;
begin
  if not p_antigo then
    select dados into v_pac from public.registros where colecao = 'pacientes' and id = p->>'paciente';
    if v_pac is null then raise exception 'Escolha um paciente cadastrado.'; end if;
    if p->>'paciente' is distinct from p_antes->>'paciente' and v_pac->>'status' is distinct from 'Em tratamento' then
      raise exception 'Só pacientes em tratamento podem ser marcados.'; end if;
    if (p->>'paciente' is distinct from p_antes->>'paciente' or v->>'clinica' is distinct from p_antes->>'clinica') and v_pac->>'clinica' is distinct from v->>'clinica' then
      raise exception 'O paciente não é desta clínica.'; end if;
    if v->>'data' < v_pac->>'inicio' then
      raise exception 'A data do atendimento não pode ser anterior ao início do tratamento, %.', to_char((v_pac->>'inicio')::date, 'DD/MM/YYYY'); end if;
  end if;
  if coalesce(p->>'paciente', '') = '' then raise exception 'Escolha um paciente cadastrado.'; end if;
  if trim(coalesce(p->>'psicologo', '')) = '' or length(p->>'psicologo') > 300 then raise exception 'Informe o psicólogo encarregado.'; end if;
  if coalesce(p->>'situacao', '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  if jsonb_typeof(p->'participa') is distinct from 'boolean' then raise exception 'Informe se o psicólogo participa.'; end if;
  -- A série dos atendimentos que se repetem nunca vem da tela: quem a cria é atendimento_repetir. Vazia quando o atendimento não se repete.
  if p_antigo and coalesce(p->>'serie', '') !~ '^([rd][0-9a-f-]{36})?$' then raise exception 'Confira a repetição do atendimento.'; end if;
  v := v || jsonb_build_object('paciente', p->>'paciente', 'psicologo', trim(p->>'psicologo'), 'participa', p->'participa', 'situacao', p->>'situacao',
    'serie', coalesce(case when p_antigo then p->>'serie' else p_antes->>'serie' end, ''));
  if not p_antigo then
    perform privado.conferir_falta(v);
    perform privado.conferir_reativacao('atendimentos', p_antes, v);
  end if;
  -- "Agendado" ou "Realizado" sai do horário, não do que a tela mandou.
  return v || jsonb_build_object('situacao', privado.situacao_atendimento(v));
end $$;

create or replace function privado.supervisao_conferida(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.evento_conferido(p_antes, p, p_antigo);
begin
  if v->>'estagiario' = '' then raise exception 'Escolha o estagiário.'; end if;
  if coalesce(p->>'forma', '') <> all (array['Presencial','On-line']) then raise exception 'Escolha a forma.'; end if;
  if coalesce(p->>'situacao', '') <> all (array['Pedida','Confirmada','Recusada','Cancelada']) then raise exception 'Escolha a situação.'; end if;
  if length(coalesce(p->>'resposta', '')) > 5000 then raise exception 'O texto passa de 5.000 letras.'; end if;
  v := v || jsonb_build_object('forma', p->>'forma', 'situacao', p->>'situacao', 'resposta', trim(coalesce(p->>'resposta', '')));
  if not p_antigo then perform privado.conferir_reativacao('supervisoes', p_antes, v); end if;
  return v;
end $$;

create or replace function privado.regra_conferida(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_min numeric;
begin
  if jsonb_typeof(p->'dias') is distinct from 'array' or p->'dias' = '[]' or not '["Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]'::jsonb @> (p->'dias') then raise exception 'Marque pelo menos um dia.'; end if;
  if coalesce(p->>'inicio', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or coalesce(p->>'fim', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' then raise exception 'Confira os horários.'; end if;
  if jsonb_typeof(p->'duracao') is distinct from 'number' then raise exception 'Confira a duração.'; end if;
  v_min := (p->>'duracao')::numeric;
  if v_min not between 15 and 240 or v_min <> trunc(v_min) then raise exception 'Confira a duração.'; end if;
  if (p->>'fim')::time - (p->>'inicio')::time < v_min * interval '1 minute' then raise exception 'O período precisa caber pelo menos uma supervisão.'; end if;
  return jsonb_build_object('dias', p->'dias', 'inicio', p->>'inicio', 'fim', p->>'fim', 'duracao', v_min);
end $$;

-- Porta única das regras: qualquer gravação, de qualquer serviço, passa por aqui.
create or replace function privado.conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select case p_colecao when 'atendimentos' then privado.atendimento_conferido(p_antes, p, p_antigo) when 'supervisoes' then privado.supervisao_conferida(p_antes, p, p_antigo)
    when 'config' then privado.regra_conferida(p) else privado.cadastro_conferido(p_colecao, p_antes, p, p_antigo) end
$$;

create or replace function privado.formato_certo(p_colecao text, p jsonb) returns boolean language sql immutable set search_path = '' as $$
  select array(select jsonb_object_keys(p) order by 1) = array(select jsonb_object_keys(privado.modelo(p_colecao)) order by 1)
$$;

-- Última barreira: nada entra em "registros" fora do formato, venha de onde vier.
create or replace function privado.conferir_formato() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not privado.formato_certo(new.colecao, new.dados) then raise exception 'O cadastro não está no formato atual (%).', new.colecao; end if;
  return new;
end $$;
