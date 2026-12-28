-- Telefone, CEP e ramal gravados como texto, só com os números. A máscara e a limpeza do que a pessoa digita ou cola são da tela (ficha.js).
begin;
-- Telefone: DDD e 8 ou 9 números; os de 9 começam com 9. O DDD nunca é suposto. Mudou aqui, mude também limpaNumero() em ficha.js.
create function privado.numero_valido(p_tipo text, p text) returns boolean language sql immutable set search_path = '' as $$
  select case p_tipo when 'cep' then p ~ '^\d{8}$' when 'ramal' then p ~ '^\d{1,6}$'
    else p ~ '^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])([2-9]\d{7}|9\d{8})$' or (p_tipo = 'telefone0800' and p ~ '^0800\d{7}$') end
$$;

-- Igual à versão da 24, com os tipos novos e o ramal da coordenação.
create or replace function privado.campos(p_colecao text) returns table (campo text, rotulo text, tipo text, obrigatorio boolean, opcoes text[])
  language sql immutable set search_path = '' as $$
  select v.campo, v.rotulo, v.tipo, v.obrigatorio, v.opcoes from (values
    ('estagiarios','nome','Nome','texto',true,null::text[]), ('estagiarios','email','E-mail','email',false,null), ('estagiarios','nascimento','Data de nascimento','data',false,null),
    ('estagiarios','telefone','Telefone','telefone',false,null), ('estagiarios','cep','CEP','cep',false,null), ('estagiarios','cidade','Cidade','texto',false,null),
    ('estagiarios','endereco','Endereço','texto',false,null), ('estagiarios','numero','Número','texto',false,null), ('estagiarios','complemento','Complemento','texto',false,null),
    ('estagiarios','bairro','Bairro','texto',false,null), ('estagiarios','urgNome','Nome do contato','texto',false,null),
    ('estagiarios','urgPar','Parentesco','opcao',false,array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro']),
    ('estagiarios','urgTel','Telefone do contato','telefone',false,null), ('estagiarios','faculdade','Instituição de ensino','faculdade',true,null),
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

-- Igual à versão da 22, com os tipos novos.
create or replace function privado.cadastro_conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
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
    -- Vale para toda gravação, inclusive ao restaurar uma cópia.
    if t <> '' and c.tipo in ('telefone','telefone0800','cep','ramal') and not privado.numero_valido(c.tipo, t) then
      raise exception 'Confira o campo "%".', c.rotulo || case c.tipo when 'cep' then ': 8 números' when 'ramal' then ': até 6 números' else ': DDD e número' end; end if;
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

-- Igual à versão da 24, com os números sem pontuação.
create or replace function privado.contato_conferido(p jsonb) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  foreach k in array array['telefone','cep','cidade','endereco','numero','complemento','bairro','urgNome','urgPar','urgTel'] loop
    if length(coalesce(p->>k, '')) > 300 then raise exception 'Um dos campos está longo demais.'; end if;
    v := v || jsonb_build_object(k, trim(coalesce(p->>k, '')));
    if v->>k = '' and k <> 'cep' then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  end loop;
  if not privado.numero_valido('telefone', v->>'telefone') then raise exception 'Confira o seu telefone: DDD e número.'; end if;
  if not privado.numero_valido('telefone', v->>'urgTel') then raise exception 'Confira o telefone do contato: DDD e número.'; end if;
  if v->>'cep' <> '' and not privado.numero_valido('cep', v->>'cep') then raise exception 'Confira o CEP.'; end if;
  if v->>'urgPar' <> all (array['Mãe','Pai','Cônjuge ou companheiro(a)','Filho(a)','Irmão ou irmã','Avó ou avô','Tio(a)','Primo(a)','Amigo(a)','Outro']) then raise exception 'Preencha todos os campos obrigatórios.'; end if;
  return v;
end $$;

-- ---------- O que já está gravado ----------
-- Tira a pontuação e o +55 dos cadastros e do histórico, para haver um formato só. Se sobrar um número inválido em um cadastro, nada é aplicado.
create function privado.converter_numeros(p_colecao text, p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select p || coalesce(jsonb_object_agg(c.campo, regexp_replace(regexp_replace(p->>c.campo, '\D', '', 'g'), '^55(\d{10,11})$', '\1')), '{}')
  from privado.campos(p_colecao) c where c.tipo in ('telefone','telefone0800','cep') and p ? c.campo
$$;
alter table public.registros disable trigger user;
update public.registros set dados = privado.converter_numeros(colecao, dados) where colecao in ('estagiarios','faculdades');
alter table public.registros enable trigger user;
update public.historico set antes = privado.converter_numeros(colecao, antes), depois = privado.converter_numeros(colecao, depois) where colecao in ('estagiarios','faculdades');
do $$ declare v text; begin
  select string_agg(r.colecao || '/' || r.id || '/' || c.campo, ', ') into v from public.registros r cross join lateral privado.campos(r.colecao) c
    where c.tipo in ('telefone','telefone0800','cep') and r.dados->>c.campo <> '' and not privado.numero_valido(c.tipo, r.dados->>c.campo);
  if v is not null then raise exception 'Corrija antes de aplicar: %', v; end if;
end $$;
drop function privado.converter_numeros(text, jsonb);

revoke all on function privado.numero_valido(text, text) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
