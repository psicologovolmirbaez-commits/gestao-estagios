-- Serviços dos demais cadastros: salvar, transferir, excluir, desfazer, recuperar e restaurar a cópia.
-- As regras de todos os cadastros ficam aqui e nos serviços da agenda (21). A tela só chama e mostra o aviso.
-- Rodar depois de 21_servicos_agenda.sql e antes de publicar o site que usa estas funções.
begin;

-- ---------- Campos de cada cadastro ----------
-- Só entram os campos desta lista. Mudou aqui, mude também S em app.js ou CAMPOS_FICHA em ficha.js.
create function privado.campos(p_colecao text) returns table (campo text, rotulo text, tipo text, obrigatorio boolean, opcoes text[])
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
    ('estagiarios','status','Situação','opcao',true,array['Ativo','Aguardando autorização','Concluído','Afastado']),
    ('estagiarios','tipo','Tipo de estágio','opcao',true,array['Estágio básico','Estágio específico']), ('estagiarios','inicio','Início','data',false,null), ('estagiarios','fim','Término previsto','data',false,null), ('estagiarios','encerrado','Término real','data',false,null),
    ('estagiarios','meta','Carga horária total','numero',false,null), ('estagiarios','semanal','Carga horária semanal','numero',false,null),
    ('estagiarios','dias','Dias do estágio','lista',false,array['Segunda','Terça','Quarta','Quinta','Sexta','Sábado']),
    ('estagiarios','supDia','Dia da supervisão','opcao',false,array['Segunda','Terça','Quarta','Quinta','Sexta']), ('estagiarios','supHora','Horário da supervisão','hora',false,null),
    ('estagiarios','supDia2','Segundo dia possível','opcao',false,array['Segunda','Terça','Quarta','Quinta','Sexta']), ('estagiarios','supHora2','Horário do segundo dia','hora',false,null),
    ('estagiarios','supForma','Preferência de supervisão','opcao',false,array['Presencial','On-line','Indiferente']),
    ('estagiarios','docs','Documentos já entregues','lista',false,array['Termo de Compromisso de Estágio','Plano de Atividades','Convênio ou termo institucional','Documentação da faculdade','Documentação do local de estágio','Seguro','Nenhum até agora']),
    ('estagiarios','docsOutros','Outros documentos','texto',false,null), ('estagiarios','pendencias','Pendências','texto',false,null),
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
    ('horas','atividade','Atividade','opcao',true,array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']), ('horas','obs','Observações','area',false,null)
  ) v(colecao, campo, rotulo, tipo, obrigatorio, opcoes) where v.colecao = p_colecao
$$;

-- Confere um cadastro e devolve só os campos conhecidos. p_antes são os dados que ele já tinha: o que já estava assim pode continuar.
-- p_antigo marca dados que já estiveram no sistema (histórico e cópia): aí não se exige que os cadastros ligados a eles ainda existam.
create function privado.cadastro_conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare c record; v jsonb := '{}'; x jsonb; t text; v_igual boolean; v_ok boolean; i text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  for c in select * from privado.campos(p_colecao) loop
    x := p->c.campo; t := trim(coalesce(p->>c.campo, '')); v_igual := coalesce(p_antes->c.campo = x, false);
    if t in ('', '[]') and c.obrigatorio and not (p_antes <> '{}' and trim(coalesce(p_antes->>c.campo, '')) in ('', '[]')) then raise exception 'Preencha o campo "%".', c.rotulo; end if;
    if c.tipo = 'marca' then
      v := v || jsonb_build_object(c.campo, x is distinct from 'false'::jsonb); continue;
    elsif c.tipo in ('lista', 'presentes') then
      x := coalesce(nullif(x, 'null'), '[]');
      if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 200 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      for i in select * from jsonb_array_elements_text(x) loop
        if jsonb_typeof(p_antes->c.campo) = 'array' and p_antes->c.campo ? i then continue; end if;
        if c.tipo = 'lista' then v_ok := i = any (c.opcoes);
        else v_ok := exists (select 1 from public.registros where colecao = 'estagiarios' and id = i and dados->>'status' = 'Ativo' and dados->>'clinica' = p->>'clinica'); end if;
        if not v_ok then raise exception '%', case c.tipo when 'lista' then format('Confira o campo "%s".', c.rotulo) else 'Só estagiários ativos desta clínica podem ser marcados como presentes.' end; end if;
      end loop;
      v := v || jsonb_build_object(c.campo, x); continue;
    elsif c.tipo = 'arquivo' then
      if x is null or x = 'null' then continue; end if;
      if jsonb_typeof(x) <> 'object' or coalesce(x->>'tipo', '') <> all (array['application/pdf','video/mp4','video/webm']) or length(coalesce(x->>'nome', '')) not between 1 and 300 then raise exception 'Confira o arquivo.'; end if;
      if exists (select 1 from storage.objects where bucket_id = 'materiais' and name = x->>'id') then
        v := v || jsonb_build_object(c.campo, jsonb_build_object('id', x->>'id', 'nome', x->>'nome', 'tipo', x->>'tipo'));
      elsif not p_antigo and not v_igual then raise exception 'O arquivo não chegou ao sistema. Envie de novo.'; end if;
      continue;
    elsif c.tipo = 'numero' then
      if t = '' then v := v || jsonb_build_object(c.campo, ''); continue; end if;
      if jsonb_typeof(x) <> 'number' or (p->>c.campo)::numeric not between 0 and 5000 then raise exception 'Confira o campo "%".', c.rotulo; end if;
      v := v || jsonb_build_object(c.campo, x); continue;
    end if;
    -- Daqui em diante, tudo é texto.
    if x is not null and jsonb_typeof(x) not in ('string', 'null') then raise exception 'Confira o campo "%".', c.rotulo; end if;
    if length(t) > (case when c.tipo = 'area' then 5000 else 300 end) then raise exception 'O campo "%" está longo demais.', c.rotulo; end if;
    if t <> '' and not v_igual then
      v_ok := case c.tipo
        when 'data' then t ~ '^(19|20)\d\d-\d\d-\d\d$' and pg_input_is_valid(t, 'date')
        when 'hora' then t ~ '^([01]\d|2[0-3]):[0-5]\d$'
        when 'opcao' then t = any (c.opcoes)
        when 'link' then t ~ '^https://[^\s]+$'
        when 'email' then t ~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[A-Za-z]{2,}$'
        when 'faculdade' then p_antigo or exists (select 1 from public.registros where colecao = 'faculdades' and id = t)
        when 'estagiario' then p_antigo or exists (select 1 from public.registros where colecao = 'estagiarios' and id = t)
        else true end;
      if not v_ok then raise exception 'Confira o campo "%".', c.rotulo; end if;
    end if;
    -- Data e horário errados não passam nem quando já estavam assim, porque quebram as contas.
    if t <> '' and v_igual and ((c.tipo = 'data' and not (t ~ '^\d{4}-\d\d-\d\d$' and pg_input_is_valid(t, 'date'))) or (c.tipo = 'hora' and t !~ '^([01]\d|2[0-3]):[0-5]\d$')) then
      raise exception 'Confira o campo "%".', c.rotulo; end if;
    v := v || jsonb_build_object(c.campo, t);
  end loop;
  -- Mesmas contas de confereTempo() em ficha.js. Quem já estava fora da regra só é cobrado quando mexe nesses campos.
  if p_colecao = 'estagiarios' and exists (select 1 from unnest(array['inicio','fim','meta','semanal']) k where coalesce(v->>k, '') <> coalesce(p_antes->>k, '')) then
    if v->>'inicio' <> '' and v->>'fim' <> '' and v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
    if nullif(v->>'semanal', '')::numeric > 40 then raise exception 'A carga horária semanal não pode passar de 40 horas.'; end if;
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
  end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' and jsonb_typeof(p_antes->'transferencias') = 'array' then v := v || jsonb_build_object('transferencias', p_antes->'transferencias'); end if;
  return v;
end $$;

-- ---------- Eventos da agenda, agora com os dados antigos ----------
drop function privado.evento_conferido(text, text, jsonb);
create function privado.evento_conferido(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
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

create function privado.atendimento_conferido(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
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
    if coalesce(v_pac->>'inicio', '') = '' then
      raise exception 'Preencha o início do tratamento na ficha de % antes de marcar o atendimento.', v_pac->>'nome'; end if;
    if v->>'data' < v_pac->>'inicio' then
      raise exception 'A data do atendimento não pode ser anterior ao início do tratamento, %.', to_char((v_pac->>'inicio')::date, 'DD/MM/YYYY'); end if;
  end if;
  if coalesce(p->>'paciente', '') = '' then raise exception 'Escolha um paciente cadastrado.'; end if;
  if trim(coalesce(p->>'psicologo', '')) = '' or length(p->>'psicologo') > 300 then raise exception 'Informe o psicólogo encarregado.'; end if;
  if coalesce(p->>'situacao', '') <> all (array['Agendado','Realizado','Faltou','Cancelado']) then raise exception 'Escolha a situação.'; end if;
  v := v || jsonb_build_object('paciente', p->>'paciente', 'psicologo', trim(p->>'psicologo'), 'participa', p->'participa' is distinct from 'false'::jsonb, 'situacao', p->>'situacao');
  -- "Agendado" ou "Realizado" sai do horário, não do que a tela mandou.
  return v || jsonb_build_object('situacao', privado.situacao_atendimento(v));
end $$;

create function privado.supervisao_conferida(p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v jsonb := privado.evento_conferido(p_antes, p, p_antigo);
begin
  if v->>'estagiario' = '' then raise exception 'Escolha o estagiário.'; end if;
  if coalesce(p->>'forma', '') <> all (array['Presencial','On-line']) then raise exception 'Escolha a forma.'; end if;
  if coalesce(p->>'situacao', '') <> all (array['Pedida','Confirmada','Recusada','Cancelada']) then raise exception 'Escolha a situação.'; end if;
  if length(coalesce(p->>'resposta', '')) > 5000 then raise exception 'O texto passa de 5.000 letras.'; end if;
  return v || jsonb_build_object('forma', p->>'forma', 'situacao', p->>'situacao', 'resposta', trim(coalesce(p->>'resposta', '')));
end $$;

create function privado.regra_conferida(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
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
create function privado.conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language sql stable security definer set search_path = '' as $$
  select case p_colecao when 'atendimentos' then privado.atendimento_conferido(p_antes, p, p_antigo) when 'supervisoes' then privado.supervisao_conferida(p_antes, p, p_antigo)
    when 'config' then privado.regra_conferida(p) else privado.cadastro_conferido(p_colecao, p_antes, p, p_antigo) end
$$;

-- Igual à versão da 21, mas olha só os dias vizinhos, para a agenda crescer sem ficar lenta. Um evento dura no máximo 24 horas.
create or replace function privado.choque(p_colecao text, p_id text, p jsonb) returns text language sql stable security definer set search_path = '' as $$
  with eu as (select ini, ini + (p->>'duracao')::numeric * interval '1 minute' as fim, privado.gente(p_colecao, p) as gente,
      case when p_colecao = 'supervisoes' and p->>'forma' = 'On-line' then '' else coalesce(p->>'clinica', '') end as local
    from (select concat(p->>'data', ' ', p->>'hora')::timestamp as ini) t
    where case when p_colecao = 'supervisoes' then p->>'situacao' = 'Confirmada' else p->>'situacao' is distinct from 'Cancelado' end),
  outros as (select r.colecao, r.id, r.dados, t.ini,
      t.ini + case when r.colecao = 'reunioes' then 60 when jsonb_typeof(r.dados->'duracao') = 'number' then (r.dados->>'duracao')::numeric else 0 end * interval '1 minute' as fim,
      case when r.colecao = 'supervisoes' and r.dados->>'forma' = 'On-line' then '' else coalesce(r.dados->>'clinica', '') end as local
    from public.registros r
    cross join lateral (select case when r.dados->>'hora' <> '' and pg_input_is_valid(concat(r.dados->>'data', ' ', r.dados->>'hora'), 'timestamp')
      then concat(r.dados->>'data', ' ', r.dados->>'hora')::timestamp end as ini) t
    where r.dados->>'data' between ((p->>'data')::date - 2)::text and ((p->>'data')::date + 2)::text and t.ini is not null and not (r.colecao = p_colecao and r.id = p_id) and (
      (r.colecao = 'atendimentos' and r.dados->>'situacao' is distinct from 'Cancelado')
      or (r.colecao = 'supervisoes' and r.dados->>'situacao' = 'Confirmada')
      or (r.colecao = 'reunioes' and p_colecao = 'supervisoes'))),
  achado as (select o.*, eu.ini < o.fim and o.ini < eu.fim as cruza,
      p_colecao = 'atendimentos' and o.colecao = 'atendimentos' and coalesce(p->>'paciente', '') <> '' and o.dados->>'paciente' = p->>'paciente' as mesmo_paciente,
      (select g->>1 from jsonb_array_elements(privado.gente(o.colecao, o.dados)) with ordinality x(g, n)
        where exists (select 1 from jsonb_array_elements(eu.gente) m where m->>0 = g->>0) order by n limit 1) as pessoa
    from eu join outros o on true
    cross join lateral (select case when o.local <> '' and eu.local <> '' and o.local <> eu.local then interval '20 minutes' else interval '0' end as folga) t
    where eu.ini < o.fim + t.folga and o.ini < eu.fim + t.folga)
  select case when cruza then 'Conflito de horário: ' else 'Intervalo curto entre as clínicas: ' end
    || case when mesmo_paciente then nome_paciente || ' já tem atendimento com ' || (select string_agg(g->>1, ' e ' order by n) from jsonb_array_elements(privado.gente(colecao, dados)) with ordinality x(g, n))
      else pessoa || ' já está ' || case colecao when 'atendimentos' then 'no atendimento de ' || nome_paciente
        when 'supervisoes' then 'na supervisão de ' || (privado.gente(colecao, dados)->0->>1) else 'na reunião ' || lower(dados->>'tipo') end end
    || ' em ' || to_char(ini, 'DD/MM/YYYY') || ', das ' || to_char(ini, 'HH24:MI') || ' às ' || to_char(fim, 'HH24:MI') || ', ' || case when local = '' then 'on-line' else 'em ' || local end || '.'
    || case when cruza then '' else ' Entre uma clínica e outra, deixe pelo menos 20 minutos.' end
  from (select a.*, coalesce((select dados->>'nome' from public.registros where colecao = 'pacientes' and id = a.dados->>'paciente'), 'Cadastro excluído') as nome_paciente from achado a) a
  where mesmo_paciente or pessoa is not null
  order by array_position(array['atendimentos','supervisoes','reunioes'], colecao), ini desc, id limit 1
$$;

-- ---------- Gravação ----------
create function privado.conferir_versao(p_colecao text, p_id text, p_versao timestamptz) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_atual timestamptz;
begin
  select atualizado_em into v_atual from public.registros where colecao = p_colecao and id = p_id for update;
  if v_atual is distinct from p_versao then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
end $$;

create or replace function privado.gravar_evento(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_nova timestamptz := clock_timestamp(); v_aviso text; v_primeiro text;
begin
  perform privado.conferir_versao(p_colecao, p_id, p_versao);
  if p_colecao in ('atendimentos', 'supervisoes') then v_aviso := privado.choque(p_colecao, p_id, p_dados); end if;
  if v_aviso is not null then raise exception '%', v_aviso; end if;
  if p_colecao = 'pacientes' then
    select min(dados->>'data') into v_primeiro from public.registros where colecao = 'atendimentos' and dados->>'paciente' = p_id and dados->>'data' < p_dados->>'inicio';
    if v_primeiro is not null then raise exception 'O início do tratamento não pode ser depois de um atendimento já registrado. O primeiro é de %.', to_char(v_primeiro::date, 'DD/MM/YYYY'); end if;
  end if;
  insert into public.registros (colecao, id, dados, atualizado_em) values (p_colecao, p_id, p_dados, v_nova)
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
  return jsonb_build_object('dados', p_dados, 'versao', v_nova);
exception when unique_violation then raise exception 'Já existe uma ficha com este e-mail.';
end $$;

create function privado.salvar(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  return privado.gravar_evento(p_colecao, p_id, privado.conferido(p_colecao, coalesce(privado.dados_de(p_colecao, p_id), '{}'), p_dados, false), p_versao);
end $$;

-- ---------- Saída do estagiário ----------
-- O que ele ainda tem pela frente e o que acontece com cada coisa quando sai. A ausência dele não mexe na agenda do psicólogo:
-- o que é em conjunto fica só com o psicólogo, que já estava ocupado naquele horário, e o que era só do estagiário é cancelado.
create function privado.saida(p_id text) returns table (colecao text, id text, dados jsonb, atualizado_em timestamptz, efeito text)
  language sql stable security definer set search_path = '' as $$
  select r.colecao, r.id, r.dados, r.atualizado_em, case r.colecao when 'reunioes' then 'sai' when 'supervisoes' then 'cancela'
      else case when r.dados->'participa' is distinct from 'false'::jsonb then 'fica' else 'cancela' end end
  from public.registros r
  where (r.colecao = 'atendimentos' and r.dados->>'estagiario' = p_id and privado.situacao_atendimento(r.dados) = 'Agendado')
    or (r.colecao = 'supervisoes' and r.dados->>'estagiario' = p_id and r.dados->>'situacao' in ('Pedida', 'Confirmada') and privado.situacao_atendimento(r.dados - 'situacao') = 'Agendado')
    or (r.colecao = 'reunioes' and r.dados->'presentes' ? p_id and r.dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text)
$$;
-- Identifica o que foi mostrado na tela. Se a agenda mudar antes da confirmação, a marca muda e é preciso conferir de novo.
create function privado.saida_marca(p_id text) returns text language sql stable security definer set search_path = '' as $$
  select md5(string_agg(concat_ws('|', colecao, id, atualizado_em, efeito), ';' order by colecao, id)) from privado.saida(p_id)
$$;
-- O que já aconteceu com o estagiário, contado por tipo. Vazio quando a ficha pode ser excluída.
create function privado.saida_historico(p_id text) returns text[] language sql stable security definer set search_path = '' as $$
  with n (ordem, n, um, varios) as (
    select 1, count(*), 'atendimento', 'atendimentos' from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = p_id and privado.situacao_atendimento(dados) in ('Realizado', 'Faltou')
    union all select 2, count(*), 'supervisão', 'supervisões' from public.registros where colecao = 'supervisoes' and dados->>'estagiario' = p_id and dados->>'situacao' = 'Confirmada' and privado.situacao_atendimento(dados - 'situacao') = 'Realizado'
    union all select 3, count(*), 'reunião', 'reuniões' from public.registros where colecao = 'reunioes' and dados->'presentes' ? p_id and dados->>'data' < (now() at time zone 'America/Sao_Paulo')::date::text
    union all select 4, count(*), 'registro de horas', 'registros de horas' from public.registros where colecao = 'horas' and dados->>'estagiario' = p_id
    union all select 5, count(*), 'relatório', 'relatórios' from public.relatorios where estagiario = p_id)
  select coalesce(array_agg(n || ' ' || case n when 1 then um else varios end order by ordem), '{}') from n where n > 0
$$;
-- O que já aconteceu precisa continuar com nome.
create function privado.conferir_exclusao(p_id text) returns void language plpgsql stable security definer set search_path = '' as $$
declare v text[] := privado.saida_historico(p_id);
begin
  if v <> '{}' then raise exception 'Este cadastro tem histórico (%) e não pode ser excluído. Encerre o estágio.', array_to_string(v, ', '); end if;
end $$;
-- Aplica a saída, só depois de confirmada. "p_cancelar" traz os atendimentos em conjunto que o administrador preferiu cancelar.
create function privado.sair(p_id text, p_marca text, p_cancelar text[]) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare r record; v_marca text := privado.saida_marca(p_id); v_ficam integer := 0; v_canc integer := 0; v_sup integer := 0; v_reu integer := 0; v jsonb;
begin
  if v_marca is not null and p_marca is null then raise exception 'Este estagiário tem compromissos pela frente. Confira o que muda e confirme.'; end if;
  if v_marca is distinct from p_marca and p_marca is not null then raise exception 'A agenda deste estagiário mudou. Confira de novo antes de confirmar.'; end if;
  for r in select * from privado.saida(p_id) loop
    if r.colecao = 'reunioes' then v := jsonb_build_object('presentes', (r.dados->'presentes') - p_id); v_reu := v_reu + 1;
    elsif r.colecao = 'supervisoes' then v := '{"situacao":"Cancelada"}'; v_sup := v_sup + 1;
    elsif r.efeito = 'cancela' or r.id = any (coalesce(p_cancelar, '{}')) then v := '{"situacao":"Cancelado"}'; v_canc := v_canc + 1;
    else v := '{"estagiario":""}'; v_ficam := v_ficam + 1; end if;
    update public.registros g set dados = g.dados || v, atualizado_em = clock_timestamp() where g.colecao = r.colecao and g.id = r.id;
  end loop;
  return jsonb_build_object('ficam', v_ficam, 'cancelados', v_canc, 'supervisoes', v_sup, 'reunioes', v_reu);
end $$;

-- ---------- Serviços ----------
-- O que muda se o estagiário sair. Só consulta: a tela mostra e pede a confirmação.
create function public.estagiario_saida(p_id text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  return jsonb_build_object('historico', privado.saida_historico(p_id), 'marca', privado.saida_marca(p_id), 'itens', (
    select coalesce(jsonb_agg(jsonb_build_object('colecao', s.colecao, 'id', s.id, 'efeito', s.efeito, 'data', s.dados->>'data', 'hora', s.dados->>'hora',
      'paciente', (select p.dados->>'nome' from public.registros p where p.colecao = 'pacientes' and p.id = s.dados->>'paciente')) order by s.dados->>'data', s.dados->>'hora', s.id), '[]') from privado.saida(p_id) s));
end $$;
-- A data real de término fica em "encerrado". O campo "fim" continua com o término previsto.
create function privado.conferir_termino(p_inicio text, p_data text) returns void language plpgsql stable set search_path = '' as $$
begin
  if coalesce(p_data, '') !~ '^20\d\d-\d\d-\d\d$' or not pg_input_is_valid(p_data, 'date') then raise exception 'Confira a data de término.'; end if;
  if p_data > (now() at time zone 'America/Sao_Paulo')::date::text then raise exception 'A data de término não pode ser futura.'; end if;
  if p_data < p_inicio then raise exception 'A data de término não pode ser anterior ao início do estágio.'; end if;
end $$;
-- Encerrar tem serviço próprio, porque mexe na agenda. Pela ficha só dá para corrigir um estágio já encerrado; voltar para Ativo apaga a data real.
create function public.estagiario_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_fora text[] := array['Concluído','Afastado']; v_era boolean;
begin
  perform privado.so_adm();
  v_antes := coalesce(privado.dados_de('estagiarios', p_id), '{}');
  v_era := coalesce(v_antes->>'status' = any (v_fora), false);
  if p_dados->>'status' = any (v_fora) then
    if not v_era then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if coalesce(p_dados->>'encerrado', '') <> '' or coalesce(v_antes->>'encerrado', '') <> '' then perform privado.conferir_termino(p_dados->>'inicio', p_dados->>'encerrado'); end if;
  else
    if v_antes->>'status' = 'Ativo' and p_dados->>'status' = 'Aguardando autorização' then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if jsonb_typeof(p_dados) = 'object' then p_dados := p_dados || '{"encerrado":""}'; end if;
  end if;
  return privado.salvar('estagiarios', p_id, p_dados, p_versao);
end $$;
create function public.estagiario_encerrar(p_id text, p_versao timestamptz, p_situacao text, p_data text, p_marca text default null, p_cancelar text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_novo jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  v := privado.dados_de('estagiarios', p_id);
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if v->>'status' is distinct from 'Ativo' then raise exception 'Só estágios ativos podem ser encerrados.'; end if;
  if coalesce(p_situacao, '') <> all (array['Concluído','Afastado']) then raise exception 'Escolha a situação.'; end if;
  perform privado.conferir_termino(v->>'inicio', p_data);
  v_novo := privado.gravar_evento('estagiarios', p_id, v || jsonb_build_object('status', p_situacao, 'encerrado', p_data), p_versao);
  return v_novo || jsonb_build_object('saida', privado.sair(p_id, p_marca, p_cancelar));
end $$;
create or replace function public.atendimento_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('atendimentos', p_id, p_dados, p_versao) $$;
create or replace function public.supervisao_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('supervisoes', p_id, p_dados, p_versao) $$;
create function public.faculdade_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('faculdades', p_id, p_dados, p_versao) $$;
create function public.paciente_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('pacientes', p_id, p_dados, p_versao) $$;
create function public.reuniao_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('reunioes', p_id, p_dados, p_versao) $$;
create function public.estudo_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language sql security definer set search_path = '' as $$ select privado.salvar('estudos', p_id, p_dados, p_versao) $$;

create function public.supervisao_regra_salvar(p_dados jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  insert into public.registros (colecao, id, dados) values ('config', 'supervisao', privado.regra_conferida(p_dados))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;

-- Autorizar e recusar valem só enquanto o cadastro espera a resposta.
create function public.estagiario_autorizar(p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  select * into v from public.registros where colecao = 'estagiarios' and id = p_id for update;
  if v.id is null or v.dados->>'status' is distinct from 'Aguardando autorização' then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v.dados || '{"status":"Ativo"}', v.atualizado_em);
end $$;
create function public.estagiario_recusar(p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.conferir_exclusao(p_id);
  delete from public.registros where colecao = 'estagiarios' and id = p_id and dados->>'status' = 'Aguardando autorização';
  if not found then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
end $$;

-- Muda a clínica do paciente e anota a transferência. Os atendimentos já registrados ficam como estão.
create function public.paciente_transferir(p_id text, p_clinica text, p_data date) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into v from public.registros where colecao = 'pacientes' and id = p_id for update;
  if v.id is null then raise exception 'Este paciente não está mais cadastrado.'; end if;
  if v.dados->>'status' is distinct from 'Em tratamento' then raise exception 'Só pacientes em tratamento podem ser transferidos.'; end if;
  if coalesce(p_clinica, '') <> all (array['Cachoeirinha','Canoas']) or p_clinica = v.dados->>'clinica' then raise exception 'Escolha a nova clínica.'; end if;
  if p_data is null or p_data < date '2000-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  return privado.gravar_evento('pacientes', p_id, v.dados || jsonb_build_object('clinica', p_clinica, 'transferencias',
    case when jsonb_typeof(v.dados->'transferencias') = 'array' then v.dados->'transferencias' else '[]' end || jsonb_build_object('de', v.dados->>'clinica', 'para', p_clinica, 'data', p_data::text)), v.atualizado_em);
end $$;

-- Faculdade com estudantes não sai, em qualquer situação da ficha, porque todo estagiário pertence a uma.
-- Estagiário com histórico também não sai; sem histórico, vale a saída confirmada.
-- Excluir um paciente cancela, na mesma transação, o que ele ainda tem pela frente. Realizados e faltas ficam, porque contam nas horas.
create function public.cadastro_excluir(p_colecao text, p_id text, p_versao timestamptz, p_marca text default null, p_cancelar text[] default '{}') returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_n integer := 0; v_saida jsonb := '{}';
begin
  perform privado.so_adm();
  if coalesce(p_colecao, '') <> all (array['estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos']) then raise exception 'Este cadastro não pode ser excluído aqui.'; end if;
  perform privado.travar_agenda();
  if p_versao is null then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
  perform privado.conferir_versao(p_colecao, p_id, p_versao);
  if p_colecao = 'faculdades' then
    select count(*) into v_n from public.registros where colecao = 'estagiarios' and dados->>'faculdade' = p_id;
    if v_n > 0 then raise exception 'Esta faculdade não pode ser excluída, porque tem %.', case v_n when 1 then '1 estagiário vinculado' else v_n || ' estagiários vinculados' end; end if;
  end if;
  if p_colecao = 'estagiarios' then
    perform privado.conferir_exclusao(p_id);
    v_saida := privado.sair(p_id, p_marca, p_cancelar);
  end if;
  if p_colecao = 'pacientes' then
    update public.registros set dados = dados || '{"situacao":"Cancelado"}', atualizado_em = clock_timestamp()
      where colecao = 'atendimentos' and dados->>'paciente' = p_id and privado.situacao_atendimento(dados) = 'Agendado';
    get diagnostics v_n = row_count;
  end if;
  delete from public.registros where colecao = p_colecao and id = p_id;
  return jsonb_build_object('cancelados', v_n) || v_saida;
end $$;

-- Desfaz a última exclusão de um cadastro. Do paciente e do estagiário, voltam também os compromissos que mudaram com ela, menos os que já não cabem na agenda.
create function public.exclusao_desfazer(p_colecao text, p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; a record; v_volta integer := 0; v_fica integer := 0;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where colecao = p_colecao and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if h.id is null or p_colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos') then raise exception 'Não há exclusão para desfazer.'; end if;
  perform privado.gravar_evento(p_colecao, p_id, privado.conferido(p_colecao, h.antes, h.antes, true), null);
  if p_colecao in ('pacientes', 'estagiarios') then
    -- As mudanças de uma mesma transação têm o mesmo "quando" no histórico.
    for a in select x.colecao, x.registro, x.antes from public.historico x join public.registros r on r.colecao = x.colecao and r.id = x.registro and r.dados = x.depois
      where x.colecao in ('atendimentos', 'supervisoes', 'reunioes') and x.acao = 'alterou' and x.quando = h.quando
        and (x.antes->>'paciente' = p_id or x.antes->>'estagiario' = p_id or x.antes->'presentes' ? p_id) loop
      if a.colecao <> 'reunioes' and privado.choque(a.colecao, a.registro, a.antes) is not null then v_fica := v_fica + 1; continue; end if;
      update public.registros set dados = a.antes || case a.colecao when 'atendimentos' then jsonb_build_object('situacao', privado.situacao_atendimento(a.antes)) else '{}' end, atualizado_em = clock_timestamp() where colecao = a.colecao and id = a.registro;
      v_volta := v_volta + 1;
    end loop;
  end if;
  return jsonb_build_object('atendimentos', v_volta, 'sem_horario', v_fica);
end $$;

-- Volta um cadastro ao que era antes de uma alteração ou exclusão do histórico. Os dados saem do histórico, não da tela.
create function public.historico_recuperar(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; v jsonb; v_atual timestamptz;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where id = p_id;
  if h.antes is null or h.colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas') then raise exception 'Este registro não pode ser recuperado.'; end if;
  select atualizado_em into v_atual from public.registros where colecao = h.colecao and id = h.registro for update;
  v := privado.conferido(h.colecao, h.antes, h.antes, true);
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes ? 'arquivo' and not v ? 'arquivo');
end $$;

-- Restaura a cópia de segurança inteira, ou nada. Choque de horário não impede, para a cópia servir em uma emergência: volta contado, para conferência.
create function public.copia_restaurar(p_registros jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; v_n integer := 0; v_eventos text[] := '{}';
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if jsonb_typeof(p_registros) is distinct from 'array' then raise exception 'Este arquivo não é uma cópia de segurança válida.'; end if;
  for r in select x->>'colecao' as colecao, x->>'id' as id, x->'dados' as dados from jsonb_array_elements(p_registros) x loop
    if r.colecao is null or r.id is null or r.id !~ '^[A-Za-z0-9_-]{1,80}$' or r.colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas','config')
      or (r.colecao = 'config' and r.id <> 'supervisao') then raise exception 'A cópia tem um cadastro que o sistema não reconhece. Nada foi restaurado.'; end if;
    begin
      v := privado.conferido(r.colecao, r.dados, r.dados, true);
      insert into public.registros (colecao, id, dados, atualizado_em) values (r.colecao, r.id, v, clock_timestamp())
        on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
    exception
      when unique_violation then raise exception 'Nada foi restaurado. O e-mail de "%" já está em outra ficha.', r.dados->>'nome';
      when raise_exception or check_violation then raise exception 'Nada foi restaurado. Problema em "%", de %: %', coalesce(r.dados->>'nome', r.dados->>'titulo', r.dados->>'data', r.id), r.colecao, case when sqlstate = 'P0001' then sqlerrm else 'dados inválidos.' end;
    end;
    v_n := v_n + 1;
    if r.colecao in ('atendimentos', 'supervisoes') and v->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text then v_eventos := v_eventos || (r.colecao || '/' || r.id); end if;
  end loop;
  return jsonb_build_object('total', v_n, 'choques', (select count(*) from public.registros where colecao || '/' || id = any (v_eventos) and privado.choque(colecao, id, dados) is not null));
end $$;

-- ---------- Quem pode chamar o quê ----------
revoke all on all functions in schema privado from public, anon;
revoke all on function privado.saida(text), privado.saida_marca(text), privado.saida_historico(text), privado.conferir_exclusao(text), privado.conferir_termino(text, text), privado.sair(text, text, text[]), privado.campos(text), privado.cadastro_conferido(text, jsonb, jsonb, boolean), privado.evento_conferido(jsonb, jsonb, boolean), privado.atendimento_conferido(jsonb, jsonb, boolean),
  privado.supervisao_conferida(jsonb, jsonb, boolean), privado.regra_conferida(jsonb), privado.conferido(text, jsonb, jsonb, boolean), privado.conferir_versao(text, text, timestamptz),
  privado.gravar_evento(text, text, jsonb, timestamptz), privado.salvar(text, text, jsonb, timestamptz) from authenticated;
do $$ declare f text; begin
  foreach f in array array['estagiario_saida(text)','estagiario_salvar(text,jsonb,timestamptz)','estagiario_encerrar(text,timestamptz,text,text,text,text[])','faculdade_salvar(text,jsonb,timestamptz)','paciente_salvar(text,jsonb,timestamptz)','reuniao_salvar(text,jsonb,timestamptz)',
    'estudo_salvar(text,jsonb,timestamptz)','supervisao_regra_salvar(jsonb)','estagiario_autorizar(text)','estagiario_recusar(text)','paciente_transferir(text,text,date)','cadastro_excluir(text,text,timestamptz,text,text[])',
    'exclusao_desfazer(text,text)','historico_recuperar(bigint)','copia_restaurar(jsonb)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
notify pgrst, 'reload schema';
commit;
