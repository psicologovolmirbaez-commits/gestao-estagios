-- Limites da Lei 11.788, art. 10: 6 horas por dia e 30 por semana, na carga horária da ficha e nos registros de horas.
-- O administrador pode liberar na ficha 8 horas por dia e 40 por semana (campo "ampliada"), para o caso do § 1º. O aluno vê, mas não muda.
-- Rodar depois de 29_pessoa_e_estagio.sql e antes de publicar o site que usa estes limites.
-- Se um cadastro ou registro já gravado passar dos limites, nada é aplicado e o aviso diz qual é.
begin;

create function privado.tempo_texto(p_minutos numeric) returns text language sql immutable set search_path = '' as $$
  select case when m = 0 then '0 h' else concat_ws(' ', case when m >= 60 then m / 60 || ' h' end, case when m % 60 > 0 then m % 60 || ' min' end) end from (select round(p_minutos)::integer m) x
$$;
-- ---------- Formato ----------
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
create or replace function privado.modelo(p_colecao text) returns jsonb language sql immutable set search_path = '' as $$
  select case p_colecao
    when 'atendimentos' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","paciente":"","psicologo":"","participa":true,"situacao":""}'::jsonb
    when 'supervisoes' then '{"clinica":"","data":"","hora":"","duracao":"","estagiario":"","obs":"","forma":"","situacao":"","resposta":""}'
    when 'config' then '{"dias":[],"inicio":"","fim":"","duracao":""}'
    else (select jsonb_object_agg(campo, case tipo when 'marca' then to_jsonb(campo <> 'ampliada') when 'lista' then '[]' when 'presentes' then '[]' when 'arquivo' then 'null' else '""' end) from privado.campos(p_colecao))
      || case p_colecao when 'pacientes' then '{"transferencias":[]}'::jsonb else '{}' end end
$$;

-- ---------- Limites ----------
-- A carga da ficha. Sem dias marcados, só o limite da semana é conferido. Mesma regra de confereTempo() em ficha.js.
create function privado.conferir_carga(p_semanal numeric, p_dias jsonb, p_ampliada boolean) returns void language plpgsql immutable set search_path = '' as $$
declare v_n integer := (select count(distinct d) from jsonb_array_elements_text(p_dias) d); v_dia integer := case when p_ampliada then 8 else 6 end; v_semana integer := case when p_ampliada then 40 else 30 end;
begin
  if p_semanal > v_semana then raise exception 'A carga horária semanal não pode passar de % horas.', v_semana; end if;
  if v_n > 0 and p_semanal > v_dia * v_n then
    raise exception 'Com % em %, são % por dia, e o limite é de % h. Marque mais dias ou diminua a carga semanal.', privado.tempo_texto(p_semanal * 60), case v_n when 1 then '1 dia' else v_n || ' dias' end, privado.tempo_texto(p_semanal * 60 / v_n), v_dia; end if;
end $$;
-- O que o estagiário já tem no dia e na semana, de segunda a domingo: os registros de horas e os atendimentos realizados.
create function privado.conferir_jornada(p_estagiario text, p_data date, p_id text, p_minutos integer) returns void language plpgsql stable security definer set search_path = '' as $$
declare v_seg date := date_trunc('week', p_data)::date; v_dia numeric; v_semana numeric; v_ampliada boolean := coalesce((select dados->'ampliada' = 'true' from public.registros where colecao = 'estagiarios' and id = p_estagiario), false);
  v_max_dia integer := case when v_ampliada then 8 else 6 end; v_max_semana integer := case when v_ampliada then 40 else 30 end;
begin
  select coalesce(sum(m) filter (where d = p_data), 0), coalesce(sum(m), 0) into v_dia, v_semana from (
    select (dados->>'data')::date d, round((dados->>'horas')::numeric * 60) m from public.registros where colecao = 'horas' and dados->>'estagiario' = p_estagiario and id <> p_id
    union all select (dados->>'data')::date, (dados->>'duracao')::numeric from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = p_estagiario and privado.situacao_atendimento(dados) = 'Realizado') x
    where d between v_seg and v_seg + 6;
  if v_dia + p_minutos > v_max_dia * 60 then raise exception 'O limite é de % h por dia.%', v_max_dia, case when v_dia > 0 then format(' Em %s você já tem %s, contando os atendimentos da agenda.', to_char(p_data, 'DD/MM/YYYY'), privado.tempo_texto(v_dia)) else '' end; end if;
  if v_semana + p_minutos > v_max_semana * 60 then raise exception 'O limite é de % h por semana. Na semana de %, você já tem %, contando os atendimentos da agenda.', v_max_semana, to_char(v_seg, 'DD/MM/YYYY'), privado.tempo_texto(v_semana); end if;
end $$;

-- Iguais às versões da 24, da 28 e da 29, com os limites novos. Quem chama diz se há liberação, para ela nunca vir do pedido do aluno.
drop function privado.tempo_conferido(jsonb), privado.ficha_do_aluno(jsonb);
create function privado.tempo_conferido(p jsonb, p_ampliada boolean) returns jsonb language plpgsql immutable set search_path = '' as $$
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
  if (v->>'semanal')::numeric > (v->>'meta')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
  v_l := coalesce(p->'dias', '[]');
  if jsonb_typeof(v_l) <> 'array' or not '["Segunda","Terça","Quarta","Quinta","Sexta","Sábado"]' @> v_l or jsonb_array_length(v_l) > 6 then raise exception 'Confira os dias do estágio.'; end if;
  perform privado.conferir_carga((v->>'semanal')::numeric, v_l, p_ampliada);
  return v || jsonb_build_object('dias', v_l);
end $$;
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
        if not v_ok then raise exception '%', case c.tipo when 'lista' then format('Confira o campo "%s".', c.rotulo) else 'Só estagiários ativos desta clínica podem ser marcados como presentes.' end; end if;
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
  -- Mesmas contas de confereTempo() em ficha.js.
  if p_colecao = 'estagiarios' then
    if v->>'inicio' <> '' and v->>'fim' <> '' and v->>'fim' <= v->>'inicio' then raise exception 'O término precisa ser depois do início.'; end if;
    perform privado.conferir_carga(nullif(v->>'semanal', '')::numeric, v->'dias', v->'ampliada' = 'true');
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
    -- Quem saiu tem a data real de término; quem não saiu, não.
    if privado.saiu(v) then perform privado.conferir_termino(v->>'inicio', v->>'encerrado');
    elsif v->>'encerrado' <> '' then raise exception 'Só estágio encerrado tem término real.'; end if;
  end if;
  -- A soma do dia e a da semana são conferidas em privado.conferir_jornada. Aqui, o que não vale para ninguém.
  if p_colecao = 'horas' and (v->>'horas')::numeric > 8 then raise exception 'Um registro não pode passar de 8 h.'; end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' then v := v || jsonb_build_object('transferencias', coalesce(p_antes->'transferencias', '[]')); end if;
  return v;
end $$;
create or replace function public.horas_salvar(p_id text, p_data date, p_minutos integer, p_atividade text, p_obs text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_id text := coalesce(p_id, 'h' || gen_random_uuid());
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('horas:' || v_est, 100, 3600) then raise exception 'Muitos registros em pouco tempo. Tente de novo em uma hora.'; end if;
  if p_data is null or p_data < date '2020-01-01' or p_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'Confira a data. Ela não pode ser futura.'; end if;
  if p_minutos is null or p_minutos < 5 or p_minutos % 5 <> 0 then raise exception 'Confira o tempo. Ele precisa ser maior que zero, com minutos de 5 em 5.'; end if;
  if length(coalesce(p_obs, '')) > 500 then raise exception 'As observações passam de 500 caracteres.'; end if;
  perform pg_advisory_xact_lock(hashtext('horas:' || v_est));
  if p_id is not null and not exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'estagiario' = v_est) then
    raise exception 'Registro não encontrado.'; end if;
  if exists (select 1 from public.registros where colecao = 'horas' and id = p_id and dados->>'conferido' <> '') then raise exception 'Este registro já foi conferido e não muda mais. Se houver erro, fale com Volmir Baez.'; end if;
  if coalesce(p_atividade, '') <> all (array['Grupo de atendimento','Observação da rotina','Supervisão e reuniões','Estudo e relatórios']) then raise exception 'Escolha a atividade.'; end if;
  perform privado.conferir_jornada(v_est, p_data, v_id, p_minutos);
  insert into public.registros (colecao, id, dados) values ('horas', v_id, jsonb_build_object(
    'estagiario', v_est, 'data', p_data::text, 'horas', p_minutos / 60.0, 'atividade', p_atividade, 'obs', trim(coalesce(p_obs, '')), 'conferido', ''))
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = now();
end $$;
create or replace function public.historico_recuperar(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; v jsonb; v_atual timestamptz;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where id = p_id;
  if h.antes is null or h.colecao not in ('pessoas','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas') then raise exception 'Este registro não pode ser recuperado.'; end if;
  if h.colecao = 'pessoas' and privado.dados_de('pessoas', h.registro) is null then raise exception 'Recupere o estágio desta pessoa. Os dados pessoais voltam junto.'; end if;
  if h.colecao = 'estagiarios' then perform privado.pessoa_voltar(h.antes->>'pessoa'); end if;
  v_atual := privado.versao_de(h.colecao, h.registro);
  v := privado.conferido(h.colecao, h.antes, h.antes, true);
  if h.colecao = 'horas' then
    perform pg_advisory_xact_lock(hashtext('horas:' || (v->>'estagiario')));
    perform privado.conferir_jornada(v->>'estagiario', (v->>'data')::date, h.registro, round((v->>'horas')::numeric * 60)::integer);
  end if;
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes->>'arquivo' is not null and v->>'arquivo' is null);
end $$;
create function privado.ficha_do_aluno(p_dados jsonb, p_ampliada boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
  v_d := v_d || privado.tempo_conferido(p_dados, p_ampliada) || jsonb_build_object('mudou', privado.hoje());
  foreach k in array array['supHora','supHora2'] loop
    if coalesce(p_dados->>k, '') !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' then raise exception 'Confira os horários.'; end if;
    v_d := v_d || jsonb_build_object(k, coalesce(p_dados->>k, ''));
  end loop;
  if v_d->>'supHora' = '' or (v_d->>'supDia2' = '') <> (v_d->>'supHora2' = '') or v_d->>'supDia2' = v_d->>'supDia' then raise exception 'Confira os dias e horários da supervisão.'; end if;
  return v_d;
end $$;
create or replace function public.novo_estagio_concluir(p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text) returns void
  language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno'); v public.registros; v_d jsonb;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('novo:' || v_est, 20, 900) then raise exception 'Muitas tentativas. Aguarde 15 minutos.'; end if;
  if p_confirma is not true or p_aceita is not true then raise exception 'Marque as confirmações para concluir.'; end if;
  if coalesce(p_manual, '') !~ '^\d{4}-\d\d-\d\d$' then raise exception 'Confirme a leitura do manual.'; end if;
  if p_versao is distinct from privado.politica_atual() then raise exception 'A política foi atualizada. Abra a página de novo para ler a versão atual.'; end if;
  if jsonb_typeof(p_dados) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  select * into v from public.registros where colecao = 'estagiarios' and id = v_est for update;
  if v.dados->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Este estágio mudou. Abra a página de novo.'; end if;
  v_d := privado.ficha_do_aluno(p_dados || privado.so_campos(v.dados, array['tipo','clinica']), v.dados->'ampliada' = 'true');
  perform 1 from public.registros where colecao = 'pessoas' and id = v.dados->>'pessoa' for update;
  perform privado.pessoa_gravar(v.dados->>'pessoa', privado.dados_de('pessoas', v.dados->>'pessoa') || v_d);
  update public.registros set atualizado_em = clock_timestamp(), dados = v.dados || (v_d - privado.campos_da_pessoa()) || '{"status":"Ativo"}'
    where colecao = 'estagiarios' and id = v_est;
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, manual) values (privado.email_google(), v_est, p_versao, true, true, p_manual)
    on conflict (email, versao, estagiario) do nothing;
  update public.convites set concluido_em = now(), estagiario = v_est where email = privado.email_google() and concluido_em is null and cancelado_em is null;
end $$;
create or replace function public.novo_estagio_ver() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno');
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ficha', (select privado.so_campos(dados, privado.campos_da_pessoa() || array['faculdade','semestre','modalidade','tipo','clinica','ampliada']) from privado.fichas where id = v_est),
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;
create or replace function public.meus_dados() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return (select privado.so_campos(r.dados, privado.campos_da_pessoa() || array['semestre','modalidade','tipo','clinica','inicio','fim','meta','semanal','dias','ampliada','conferido','mudou','novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('faculdade', (select f.dados->>'nome' from public.registros f where f.colecao = 'faculdades' and f.id = r.dados->>'faculdade'))
    from privado.fichas r where r.id = v_est);
end $$;
create or replace function public.estagiario_conferir(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_ampliada jsonb;
begin
  perform privado.so_adm();
  v := privado.dados_de('estagiarios', p_id);
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if privado.saiu(v) or v->>'status' = 'Aguardando o aluno' then raise exception 'Só estágios em andamento podem ser conferidos.'; end if;
  v_ampliada := coalesce(p_dados->'ampliada', v->'ampliada');
  if jsonb_typeof(v_ampliada) <> 'boolean' then raise exception 'Confira a liberação de horas.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v || privado.sem_novo() || privado.tempo_conferido(coalesce(p_dados, privado.tempo_novo(v), v), v_ampliada = 'true') || jsonb_build_object('conferido', privado.hoje(), 'ampliada', v_ampliada), p_versao);
end $$;
create or replace function public.meu_tempo_salvar(p_dados jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb; n jsonb;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('tempo:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  select dados into v from public.registros where colecao = 'estagiarios' and id = v_est for update;
  n := privado.tempo_conferido(p_dados, v->'ampliada' = 'true');
  if n = coalesce(privado.tempo_novo(v), privado.tempo_de(v)) then return public.meus_dados(); end if;
  update public.registros set atualizado_em = clock_timestamp(), dados = v || privado.sem_novo() || jsonb_build_object('mudou', privado.hoje()) || case
      when coalesce(v->>'conferido', '') = '' then n
      when n = privado.tempo_de(v) then '{}'
      else jsonb_build_object('novoInicio', n->'inicio', 'novoFim', n->'fim', 'novoMeta', n->'meta', 'novoSemanal', n->'semanal', 'novoDias', n->'dias') end
    where colecao = 'estagiarios' and id = v_est;
  return public.meus_dados();
end $$;
create or replace function public.minhas_horas() returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'meta', (select dados->'meta' from public.registros where colecao = 'estagiarios' and id = v_est),
    'ampliada', (select dados->'ampliada' from public.registros where colecao = 'estagiarios' and id = v_est),
    'estudo', not exists (select 1 from public.registros e join public.registros f on f.colecao = 'faculdades' and f.id = e.dados->>'faculdade'
      where e.colecao = 'estagiarios' and e.id = v_est and f.dados->'estudo' = 'false'::jsonb),
    'atendimentos', (select coalesce(sum((dados->>'duracao')::numeric), 0) / 60
      from public.registros where colecao = 'atendimentos' and dados->>'estagiario' = v_est and privado.situacao_atendimento(dados) = 'Realizado'),
    'registros', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'horas', dados->'horas', 'atividade', dados->>'atividade', 'obs', dados->>'obs', 'conferido', dados->>'conferido')
      order by dados->>'data' desc, atualizado_em desc), '[]') from public.registros where colecao = 'horas' and dados->>'estagiario' = v_est));
end $$;

-- ---------- O que já está gravado ----------
alter table public.registros disable trigger user;
update public.registros set dados = dados || '{"ampliada":false}' where colecao = 'estagiarios';
alter table public.registros enable trigger user;
do $$ declare r record; begin
  for r in select id, dados from public.registros where colecao = 'estagiarios' loop
    begin perform privado.conferir_carga(nullif(r.dados->>'semanal', '')::numeric, r.dados->'dias', false); perform privado.conferir_carga(nullif(r.dados->>'novoSemanal', '')::numeric, r.dados->'novoDias', false);
    exception when others then raise exception 'Corrija antes de aplicar: estagiarios/%: %', r.id, sqlerrm; end;
  end loop;
  select string_agg(distinct x.quem, ', ') as l into r from (
    select dados->>'estagiario' || ' em ' || (dados->>'data') quem from public.registros where colecao = 'horas' group by dados->>'estagiario', dados->>'data' having sum((dados->>'horas')::numeric) > 6
    union all select dados->>'estagiario' || ' na semana de ' || date_trunc('week', (dados->>'data')::date)::date from public.registros where colecao = 'horas' group by dados->>'estagiario', date_trunc('week', (dados->>'data')::date) having sum((dados->>'horas')::numeric) > 30) x;
  if r.l is not null then raise exception 'Corrija antes de aplicar os registros de horas acima do limite: %', r.l; end if;
end $$;
revoke all on function privado.tempo_texto(numeric), privado.conferir_carga(numeric, jsonb, boolean), privado.tempo_conferido(jsonb, boolean), privado.ficha_do_aluno(jsonb, boolean), privado.conferir_jornada(text, date, text, integer) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
