-- Pessoa e estágio em cadastros separados. "pessoas" guarda quem é o aluno: nome, e-mail, contato e contato de emergência.
-- "estagiarios" guarda cada estágio, com o mesmo código de antes, e aponta para a pessoa. O contato fica em um lugar só.
-- Converte os cadastros e o histórico na mesma transação. Se sobrar um cadastro fora das regras, nada é aplicado.
-- Rodar depois de 28_formato_atual.sql e antes de publicar o site que usa os dois cadastros.
begin;

-- ---------- Formato ----------
alter table public.registros drop constraint registros_colecao_check, add constraint registros_colecao_check
  check (colecao in ('pessoas','estagiarios','faculdades','horas','pacientes','atendimentos','supervisoes','reunioes','estudos','config'));
-- Precisa rodar antes de "campos" mudar: usa a ligação antiga entre as fichas.
create temporary table ficha_antiga on commit drop as
  select id, privado.pessoa(id, dados) as pessoa, dados, atualizado_em from public.registros where colecao = 'estagiarios';
drop trigger email_de_uma_pessoa on public.registros;
drop index public.registros_email_unico, public.registros_um_estagio_aberto;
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
create or replace function privado.campos_da_pessoa() returns text[] language sql immutable set search_path = '' as $$
  select array(select campo from privado.campos('pessoas'))
$$;
create or replace function privado.cadastro_conferido(p_colecao text, p_antes jsonb, p jsonb, p_antigo boolean) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare c record; v jsonb := '{}'; x jsonb; t text; v_ok boolean; i text;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  for c in select * from privado.campos(p_colecao) loop
    x := p->c.campo; t := trim(coalesce(p->>c.campo, ''));
    if t in ('', '[]') and c.obrigatorio then raise exception 'Preencha o campo "%".', c.rotulo; end if;
    if c.tipo = 'marca' then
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
    if nullif(v->>'semanal', '')::numeric > 40 then raise exception 'A carga horária semanal não pode passar de 40 horas.'; end if;
    if nullif(v->>'meta', '')::numeric > 0 and nullif(v->>'semanal', '')::numeric > nullif(v->>'meta', '')::numeric then raise exception 'A carga horária semanal não pode ser maior que a total.'; end if;
    -- Quem saiu tem a data real de término; quem não saiu, não.
    if privado.saiu(v) then perform privado.conferir_termino(v->>'inicio', v->>'encerrado');
    elsif v->>'encerrado' <> '' then raise exception 'Só estágio encerrado tem término real.'; end if;
  end if;
  -- As transferências entre clínicas só mudam por paciente_transferir.
  if p_colecao = 'pacientes' then v := v || jsonb_build_object('transferencias', coalesce(p_antes->'transferencias', '[]')); end if;
  return v;
end $$;
-- A ficha que as telas mostram: o estágio com os dados da pessoa. A versão muda quando qualquer um dos dois muda.
create view privado.fichas as
  select e.id, p.dados || e.dados as dados, greatest(e.atualizado_em, p.atualizado_em) as atualizado_em
  from public.registros e join public.registros p on p.colecao = 'pessoas' and p.id = e.dados->>'pessoa' where e.colecao = 'estagiarios';
revoke all on privado.fichas from public, anon, authenticated;

-- ---------- O que já está gravado ----------
alter table public.registros disable trigger user;
insert into public.registros (colecao, id, dados, atualizado_em)
  select distinct on (pessoa) 'pessoas', pessoa, privado.so_campos(dados, privado.campos_da_pessoa()), atualizado_em from ficha_antiga order by pessoa, id = pessoa desc;
update public.registros r set dados = (r.dados - privado.campos_da_pessoa()) || jsonb_build_object('pessoa', f.pessoa) from ficha_antiga f where r.colecao = 'estagiarios' and r.id = f.id;
do $$ declare r record; begin
  for r in select colecao, id, dados from public.registros where colecao in ('pessoas', 'estagiarios') loop
    begin
      if privado.conferido(r.colecao, r.dados, r.dados, true) <> r.dados then raise exception 'fora do formato'; end if;
    exception when others then raise exception 'Corrija antes de aplicar: %/%: %', r.colecao, r.id, sqlerrm; end;
  end loop;
end $$;
alter table public.registros enable trigger user;
create unique index registros_email_unico on public.registros (lower(trim(dados->>'email'))) where colecao = 'pessoas' and dados->>'email' <> '';
create unique index registros_um_estagio_aberto on public.registros ((dados->>'pessoa')) where colecao = 'estagiarios' and dados->>'status' not in ('Concluído', 'Afastado');

-- O histórico também se separa: o que mudou na pessoa fica em "pessoas", e o que mudou no estágio, em "estagiarios". Nenhum valor muda.
-- Os números das linhas dobram, para a parte da pessoa entrar logo antes da parte do estágio.
alter table public.historico alter column id set generated by default;
update public.historico set id = -id;
update public.historico set id = -2 * id;
create temporary table parte on commit drop as
  select h.id, h.quando, h.quem, h.acao, h.registro, privado.pessoa(h.registro, coalesce(h.depois, h.antes)) as pessoa,
    case when h.antes is not null then privado.so_campos(h.antes, privado.campos_da_pessoa()) end as antes_p, case when h.depois is not null then privado.so_campos(h.depois, privado.campos_da_pessoa()) end as depois_p,
    h.antes - privado.campos_da_pessoa() as antes_e, h.depois - privado.campos_da_pessoa() as depois_e
  from public.historico h where h.colecao = 'estagiarios';
-- A mudança de contato de quem tinha mais de um estágio foi anotada em cada ficha, no mesmo instante: agora é uma só.
insert into public.historico (id, quando, quem, acao, colecao, registro, antes, depois)
  select id - 1, quando, quem, acao, 'pessoas', pessoa, antes_p, depois_p from (
    select distinct on (pessoa, quando, acao) * from parte where (acao = 'alterou' and antes_p <> depois_p) or (acao <> 'alterou' and pessoa = registro) order by pessoa, quando, acao, id) x;
delete from public.historico h using parte p where h.id = p.id and p.acao = 'alterou' and p.antes_e = p.depois_e;
update public.historico h set antes = p.antes_e || jsonb_build_object('pessoa', p.pessoa), depois = p.depois_e || jsonb_build_object('pessoa', p.pessoa) from parte p where h.id = p.id;
alter table public.historico alter column id set generated always;
select setval(pg_get_serial_sequence('public.historico', 'id'), (select coalesce(max(id), 1) from public.historico));

drop function privado.conferir_email(), privado.igualar_pessoa(text);
-- ---------- Gravação ----------
create function privado.versao_de(p_colecao text, p_id text) returns timestamptz language sql stable security definer set search_path = '' as $$
  select case p_colecao when 'estagiarios' then (select atualizado_em from privado.fichas where id = p_id)
    else (select atualizado_em from public.registros where colecao = p_colecao and id = p_id) end
$$;
create or replace function privado.conferir_versao(p_colecao text, p_id text, p_versao timestamptz) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.registros where colecao = p_colecao and id = p_id for update;
  if p_colecao = 'estagiarios' then perform 1 from public.registros where colecao = 'pessoas' and id = privado.dados_de('estagiarios', p_id)->>'pessoa' for update; end if;
  if privado.versao_de(p_colecao, p_id) is distinct from p_versao then raise exception 'Este cadastro mudou depois que você abriu. Feche e abra de novo para ver como está.'; end if;
end $$;
-- Qual regra de unicidade foi quebrada, dito para a pessoa.
create function privado.aviso_repetido(p_regra text) returns text language sql immutable set search_path = '' as $$
  select case p_regra when 'registros_um_estagio_aberto' then 'Este estagiário já tem outro estágio em aberto.' else 'Já existe uma ficha com este e-mail.' end
$$;
create function privado.pessoa_gravar(p_id text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.registros as r (colecao, id, dados, atualizado_em) values ('pessoas', p_id, privado.conferido('pessoas', '{}', p, false), clock_timestamp())
    on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em where r.dados <> excluded.dados;
exception when unique_violation then raise exception 'Já existe uma ficha com este e-mail.';
end $$;
-- A pessoa sai com o último estágio dela e volta com ele.
create function privado.estagio_excluir(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v_pessoa text := privado.dados_de('estagiarios', p_id)->>'pessoa';
begin
  delete from public.registros where colecao = 'estagiarios' and id = p_id;
  delete from public.registros where colecao = 'pessoas' and id = v_pessoa and not exists (select 1 from public.registros where colecao = 'estagiarios' and dados->>'pessoa' = v_pessoa);
end $$;
create function privado.pessoa_voltar(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if privado.dados_de('pessoas', p_id) is not null then return; end if;
  select antes into v from public.historico where colecao = 'pessoas' and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if v is null then raise exception 'Os dados pessoais deste estágio não estão mais no sistema.'; end if;
  perform privado.pessoa_gravar(p_id, v);
end $$;
create or replace function privado.gravar_evento(p_colecao text, p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare v_nova timestamptz := clock_timestamp(); v_aviso text; v_primeiro text; v_regra text;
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
  if p_colecao = 'estagiarios' then return (select jsonb_build_object('dados', dados, 'versao', atualizado_em) from privado.fichas where id = p_id); end if;
  return jsonb_build_object('dados', p_dados, 'versao', v_nova);
exception when unique_violation then
  get stacked diagnostics v_regra = constraint_name;
  raise exception '%', privado.aviso_repetido(v_regra);
end $$;
create or replace function public.cadastro_excluir(p_colecao text, p_id text, p_versao timestamptz, p_marca text default null, p_cancelar text[] default '{}') returns jsonb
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
  if p_colecao = 'estagiarios' then perform privado.estagio_excluir(p_id); else delete from public.registros where colecao = p_colecao and id = p_id; end if;
  return jsonb_build_object('cancelados', v_n) || v_saida;
end $$;
create or replace function public.exclusao_desfazer(p_colecao text, p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h public.historico; a record; v_volta integer := 0; v_fica integer := 0;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select * into h from public.historico where colecao = p_colecao and registro = p_id and acao = 'excluiu' order by id desc limit 1;
  if h.id is null or p_colecao not in ('estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos') then raise exception 'Não há exclusão para desfazer.'; end if;
  if p_colecao = 'estagiarios' then perform privado.pessoa_voltar(h.antes->>'pessoa'); end if;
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
  perform privado.gravar_evento(h.colecao, h.registro, v, v_atual);
  return jsonb_build_object('sem_arquivo', h.antes->>'arquivo' is not null and v->>'arquivo' is null);
end $$;
create or replace function public.copia_restaurar(p_registros jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r record; v jsonb; v_n integer := 0; v_eventos text[] := '{}'; v_regra text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  if jsonb_typeof(p_registros) is distinct from 'array' then raise exception 'Este arquivo não é uma cópia de segurança válida.'; end if;
  -- As pessoas entram antes, porque os estágios apontam para elas.
  for r in select x->>'colecao' as colecao, x->>'id' as id, x->'dados' as dados from jsonb_array_elements(p_registros) x order by x->>'colecao' is distinct from 'pessoas' loop
    if r.colecao is null or r.id is null or r.id !~ '^[A-Za-z0-9_-]{1,80}$' or r.colecao not in ('pessoas','estagiarios','faculdades','pacientes','atendimentos','supervisoes','reunioes','estudos','horas','config')
      or (r.colecao = 'config' and r.id <> 'supervisao') then raise exception 'A cópia tem um cadastro que o sistema não reconhece. Nada foi restaurado.'; end if;
    if jsonb_typeof(r.dados) is distinct from 'object' or not privado.formato_certo(r.colecao, r.dados) then raise exception 'Esta cópia é de outra versão do sistema. Nada foi restaurado.'; end if;
    begin
      v := privado.conferido(r.colecao, r.dados, r.dados, true);
      insert into public.registros (colecao, id, dados, atualizado_em) values (r.colecao, r.id, v, clock_timestamp())
        on conflict (colecao, id) do update set dados = excluded.dados, atualizado_em = excluded.atualizado_em;
    exception
      when unique_violation then
        get stacked diagnostics v_regra = constraint_name;
        if v_regra = 'registros_email_unico' then raise exception 'Nada foi restaurado. O e-mail de "%" já está em outra ficha.', r.dados->>'nome'; end if;
        raise exception 'Nada foi restaurado. %', privado.aviso_repetido(v_regra);
      when raise_exception or check_violation then raise exception 'Nada foi restaurado. Problema em "%", de %: %', coalesce(r.dados->>'nome', r.dados->>'titulo', r.dados->>'data', r.id), r.colecao, case when sqlstate = 'P0001' then sqlerrm else 'dados inválidos.' end;
    end;
    v_n := v_n + 1;
    if r.colecao in ('atendimentos', 'supervisoes') and v->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text then v_eventos := v_eventos || (r.colecao || '/' || r.id); end if;
  end loop;
  return jsonb_build_object('total', v_n, 'choques', (select count(*) from public.registros where colecao || '/' || id = any (v_eventos) and privado.choque(colecao, id, dados) is not null));
end $$;

-- ---------- Estágios ----------
create or replace function privado.conferir_sem_aberto(p_id text, p jsonb) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.registros where colecao = 'estagiarios' and id <> p_id and dados->>'pessoa' = p->>'pessoa' and not privado.saiu(dados)) then
    raise exception 'Este estagiário já tem outro estágio em aberto.'; end if;
end $$;
create or replace function public.estagiario_salvar(p_id text, p_dados jsonb, p_versao timestamptz) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_fora text[] := array['Concluído','Afastado']; v_era boolean; v jsonb; v_pessoa text;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  perform privado.conferir_versao('estagiarios', p_id, p_versao);
  v_antes := coalesce((select dados from privado.fichas where id = p_id), '{}');
  v_pessoa := coalesce(v_antes->>'pessoa', 'p' || gen_random_uuid());
  v_era := coalesce(v_antes->>'status' = any (v_fora), false);
  -- A pessoa do estágio nunca vem da tela.
  -- A conferência também não: mudar datas ou horas por aqui já vale como conferido, e o que o aluno tinha pedido sai.
  if jsonb_typeof(p_dados) = 'object' then
    p_dados := p_dados || privado.sem_novo() || privado.so_campos(v_antes, array['novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('pessoa', v_pessoa, 'conferido', coalesce(v_antes->>'conferido', ''), 'mudou', coalesce(v_antes->>'mudou', ''));
    if privado.tempo_de(p_dados) <> privado.tempo_de(v_antes) then p_dados := p_dados || privado.sem_novo() || jsonb_build_object('conferido', privado.hoje()); end if;
  end if;
  if p_dados->>'status' = 'Aguardando o aluno' and v_antes->>'status' is distinct from 'Aguardando o aluno' then raise exception 'Para um novo estágio, use "Novo estágio" na ficha encerrada.'; end if;
  if v_era and p_dados->>'status' = 'Ativo' then perform privado.conferir_sem_aberto(p_id, v_antes); end if;
  if p_dados->>'status' = any (v_fora) then
    if not v_era then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
  else
    if v_antes->>'status' = 'Ativo' and p_dados->>'status' = 'Aguardando autorização' then raise exception 'Para tirar o acesso, use "Encerrar estágio".'; end if;
    if jsonb_typeof(p_dados) = 'object' then p_dados := p_dados || '{"encerrado":""}'; end if;
  end if;
  perform privado.pessoa_gravar(v_pessoa, p_dados);
  v := privado.salvar('estagiarios', p_id, p_dados, privado.versao_de('estagiarios', p_id));
  -- O convite que foi para o endereço antigo deixa de valer.
  if v_antes->>'status' = 'Aguardando o aluno' and lower(trim(v_antes->>'email')) <> lower(trim(v->'dados'->>'email')) then
    update public.convites set cancelado_em = now() where email = lower(trim(v_antes->>'email')) and concluido_em is null and cancelado_em is null; end if;
  return v;
end $$;
create or replace function public.estagiario_autorizar(p_id text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v public.registros;
begin
  perform privado.so_adm();
  select * into v from public.registros where colecao = 'estagiarios' and id = p_id for update;
  if v.id is null or v.dados->>'status' is distinct from 'Aguardando autorização' then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
  return privado.gravar_evento('estagiarios', p_id, v.dados || '{"status":"Ativo"}', privado.versao_de('estagiarios', p_id));
end $$;
create or replace function public.estagiario_recusar(p_id text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform privado.so_adm();
  perform privado.conferir_exclusao(p_id);
  if privado.dados_de('estagiarios', p_id)->>'status' is distinct from 'Aguardando autorização' then raise exception 'Este cadastro não está mais esperando autorização.'; end if;
  perform privado.estagio_excluir(p_id);
end $$;
create or replace function public.estagiario_novo_estagio(p_de text, p_id text, p_tipo text, p_clinica text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  perform privado.so_adm();
  perform privado.travar_agenda();
  select dados into v from privado.fichas where id = p_de;
  if v is null then raise exception 'Este estagiário não está mais cadastrado.'; end if;
  if not privado.saiu(v) then raise exception 'Encerre o estágio atual antes de abrir outro.'; end if;
  perform privado.conferir_sem_aberto(p_de, v);
  if coalesce(trim(v->>'email'), '') = '' then raise exception 'Preencha o e-mail na ficha antes. É com ele que o aluno entra no sistema.'; end if;
  return privado.gravar_evento('estagiarios', p_id, privado.conferido('estagiarios', v,
    privado.so_campos(v, array['pessoa','faculdade','semestre','modalidade'])
      || jsonb_build_object('tipo', p_tipo, 'clinica', p_clinica, 'status', 'Aguardando o aluno'), true), null);
end $$;

-- ---------- Quem é o aluno ----------
create or replace function privado.antes_de_criar_usuario(event jsonb) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare v_email text := lower(trim(event->'user'->>'email'));
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' and (
    exists (select 1 from privado.administradores a where a.email = v_email)
    or (privado.portal_ligado() and (
      exists (select 1 from privado.fichas r where lower(trim(r.dados->>'email')) = v_email
        and r.dados->>'status' in ('Ativo','Aguardando autorização'))
      -- Convite sem e-mail: a conta pode ser criada, mas não vê nada sem o token e a autorização.
      or exists (select 1 from public.convites c where (c.email is null or c.email = v_email)
        and c.concluido_em is null and c.cancelado_em is null and c.expira_em > now())))
  ) then return '{}'::jsonb; end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Conta sem acesso.'));
end $$;
create or replace function privado.assinar_como_dono(p_relatorio uuid) returns void language sql volatile security definer set search_path = '' as $$
  select set_config('app.quem', coalesce((select r.dados->>'email' from public.relatorios x join privado.fichas r on r.id = x.estagiario where x.id = p_relatorio), ''), true)
$$;
create or replace function privado.ficha_minha(p_status text) returns text language sql stable security definer set search_path = '' as $$
  select r.id from privado.fichas r where privado.portal_ligado()
    and lower(trim(r.dados->>'email')) = privado.email_google() and r.dados->>'status' = p_status order by r.id limit 1
$$;
create or replace function privado.gente(p_colecao text, p jsonb) returns jsonb language sql stable security definer set search_path = '' as $$
  with nomes as (
    select x.id, coalesce((select dados->>'nome' from privado.fichas where id = x.id), 'Cadastro excluído') as nome, x.n
    from (select p->>'estagiario' as id, 1::bigint as n where p_colecao <> 'reunioes' and p->>'estagiario' <> ''
      union all select t.v, t.n from jsonb_array_elements_text(case when p_colecao = 'reunioes' then p->'presentes' else '[]' end) with ordinality t(v, n)) x),
  psi as (select case when p_colecao = 'atendimentos' then p->>'psicologo' else 'Volmir Baez' end as nome
    where p_colecao <> 'atendimentos' or p->>'estagiario' = '' or p->'participa' = 'true')
  select coalesce(jsonb_agg(jsonb_build_array(chave, nome) order by ordem), '[]') from (
    select id as chave, nome, n as ordem from nomes
    union all select 'psi:' || lower(trim(nome)), nome, case when p_colecao = 'reunioes' then 0 else 2 end from psi) t
$$;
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
    if exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email)
      and not exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email and dados->>'status' = 'Aguardando o aluno') then
      raise exception '%', case when exists (select 1 from privado.fichas where lower(trim(dados->>'email')) = v_email and not privado.saiu(dados))
        then 'Já existe uma ficha com este e-mail.' else 'Este aluno já fez estágio aqui. Abra a ficha dele e use "Novo estágio".' end; end if;
    update public.convites set cancelado_em = now() where email = v_email and concluido_em is null and cancelado_em is null;
  end if;
  insert into public.convites (resumo, email) values (sha256(convert_to(v_token, 'UTF8')), v_email) returning * into v;
  return jsonb_build_object('id', v.id, 'token', v_token, 'email', v.email, 'expira_em', v.expira_em);
end $$;
create or replace function public.convite_concluir(p_token text, p_dados jsonb, p_versao integer, p_confirma boolean, p_aceita boolean, p_manual text default null) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v public.convites; v_email text := privado.email_google(); v_id text := 'i' || gen_random_uuid(); v_status text; v_pessoa text := 'p' || gen_random_uuid();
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
  if privado.eh_adm() or exists (select 1 from public.registros where colecao = 'pessoas' and lower(trim(dados->>'email')) = v_email) then
    raise exception 'Esta conta já tem cadastro no sistema. Para um novo estágio, peça ao Volmir para abrir pela sua ficha.'; end if;
  -- Com e-mail pré-cadastrado o acesso é imediato; sem ele, espera a autorização manual.
  v_status := case when v.email is not null then 'Ativo' else 'Aguardando autorização' end;
  v_d := v_d || jsonb_build_object('email', v_email, 'status', v_status, 'pessoa', v_pessoa);
  perform privado.pessoa_gravar(v_pessoa, v_d);
  insert into public.registros (colecao, id, dados) values ('estagiarios', v_id, privado.conferido('estagiarios', '{}', v_d, false));
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, convite, manual)
    values (v_email, v_id, p_versao, true, true, v.id, p_manual);
  update public.convites set concluido_em = now(), estagiario = v_id where id = v.id;
  return jsonb_build_object('status', v_status);
end $$;
create or replace function public.relatorio_reservar(p_relatorio uuid, p_tipo text, p_titulo text, p_periodo text, p_sem_pacientes boolean, p_ext text, p_mime text, p_tamanho integer) returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  v_est text := privado.meu_estagiario(); v public.relatorios; v_f jsonb; v_n integer; v_ver uuid; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_nome text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_relatorio is null and p_tipo is null then raise exception 'Escolha o tipo do relatório.'; end if;
  if p_sem_pacientes is not true then raise exception 'Confirme a orientação sobre citar pacientes.'; end if;
  if p_ext not in ('pdf','doc','docx') then raise exception 'Envie o arquivo em PDF ou Word.'; end if;
  if not privado.limitar('envio:' || v_est || ':' || v_hoje, 10, 86400) then
    return jsonb_build_object('erro', 'Você atingiu o limite de 10 envios por dia. Tente amanhã.'); end if;
  delete from public.relatorio_versoes w using public.relatorios r where w.relatorio = r.id and r.estagiario = v_est and w.drive_id is null and w.criada_em < now() - interval '10 minutes';
  delete from public.relatorios r where r.estagiario = v_est and r.situacao = 'Enviando' and not exists (select 1 from public.relatorio_versoes w where w.relatorio = r.id);
  if p_relatorio is null then
    if p_tipo <> all (case when (select dados->>'tipo' from public.registros where colecao = 'estagiarios' and id = v_est) = 'Estágio básico'
      then array['Semanal','Seminário'] else array['Relatório'] end) then
      raise exception 'Este tipo de relatório não é do seu estágio.'; end if;
    insert into public.relatorios (estagiario, tipo, titulo, periodo) values (v_est, p_tipo, trim(p_titulo), trim(p_periodo)) returning * into v;
  else
    select * into v from public.relatorios where id = p_relatorio and estagiario = v_est for update;
    if v.id is null or v.situacao not in ('Enviado','Devolvido') then raise exception 'Este relatório não aceita uma nova versão agora.'; end if;
    if exists (select 1 from public.relatorio_versoes where relatorio = v.id and drive_id is null) then raise exception 'Já há um envio deste relatório em andamento. Aguarde alguns minutos.'; end if;
  end if;
  select dados into v_f from privado.fichas where id = v_est;
  select coalesce(max(numero), 0) + 1 into v_n from public.relatorio_versoes where relatorio = v.id;
  v_nome := v_hoje || '_' || trim(regexp_replace(v.titulo, '[\\/:*?"<>|[:cntrl:]]', '-', 'g')) || '_v' || v_n || '.' || p_ext;
  insert into public.relatorio_versoes (relatorio, numero, nome, mime, tamanho) values (v.id, v_n, v_nome, p_mime, p_tamanho) returning id into v_ver;
  return jsonb_build_object('versao', v_ver, 'relatorio', v.id, 'nome', v_nome, 'caminho', jsonb_build_array('Relatórios', v_f->>'clinica',
    extract(year from v.criado_em at time zone 'America/Sao_Paulo') || '-' || case when extract(month from v.criado_em at time zone 'America/Sao_Paulo') <= 6 then 1 else 2 end,
    regexp_replace((v_f->>'nome') || ' (' || (v_f->>'email') || ')', '[\\/:*?"<>|[:cntrl:]]', '-', 'g'), v.tipo));
end $$;
create or replace function public.meus_dados() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return (select privado.so_campos(r.dados, privado.campos_da_pessoa() || array['semestre','modalidade','tipo','clinica','inicio','fim','meta','semanal','dias','conferido','mudou','novoInicio','novoFim','novoMeta','novoSemanal','novoDias'])
      || jsonb_build_object('faculdade', (select f.dados->>'nome' from public.registros f where f.colecao = 'faculdades' and f.id = r.dados->>'faculdade'))
    from privado.fichas r where r.id = v_est);
end $$;
create or replace function public.meus_dados_salvar(p_dados jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb; v_pessoa text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('dados:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  v := privado.contato_conferido(p_dados);
  v_pessoa := privado.dados_de('estagiarios', v_est)->>'pessoa';
  perform 1 from public.registros where colecao = 'pessoas' and id = v_pessoa for update;
  perform privado.pessoa_gravar(v_pessoa, privado.dados_de('pessoas', v_pessoa) || v);
end $$;
create or replace function public.novo_estagio_ver() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno');
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ficha', (select privado.so_campos(dados, privado.campos_da_pessoa() || array['faculdade','semestre','modalidade','tipo','clinica']) from privado.fichas where id = v_est),
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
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
  v_d := privado.ficha_do_aluno(p_dados || privado.so_campos(v.dados, array['tipo','clinica']));
  perform 1 from public.registros where colecao = 'pessoas' and id = v.dados->>'pessoa' for update;
  perform privado.pessoa_gravar(v.dados->>'pessoa', privado.dados_de('pessoas', v.dados->>'pessoa') || v_d);
  update public.registros set atualizado_em = clock_timestamp(), dados = v.dados || (v_d - privado.campos_da_pessoa()) || '{"status":"Ativo"}'
    where colecao = 'estagiarios' and id = v_est;
  insert into public.aceites (email, estagiario, versao, confirmou_envio, aceitou_politica, manual) values (privado.email_google(), v_est, p_versao, true, true, p_manual)
    on conflict (email, versao, estagiario) do nothing;
  update public.convites set concluido_em = now(), estagiario = v_est where email = privado.email_google() and concluido_em is null and cancelado_em is null;
end $$;

-- ---------- Pesquisa no histórico ----------
-- O nome do aluno está em "pessoas"; os estágios e o que aponta para eles são achados por essa ligação.
create or replace function public.historico_buscar(p_palavras jsonb, p_de date, p_ate date, p_ancora bigint, p_pagina integer, p_tamanho integer) returns jsonb
  language plpgsql stable security definer set search_path = '' as $$
declare
  v_de timestamptz := p_de::timestamp at time zone 'America/Sao_Paulo';
  v_ate timestamptz := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  v_ancora bigint := coalesce(p_ancora, (select max(id) from public.historico), 0);
  v_pagina integer := greatest(coalesce(p_pagina, 1), 1);
  v_tamanho integer := least(greatest(coalesce(p_tamanho, 20), 1), 50);
  v_ids bigint[]; v_total bigint; v_itens jsonb; v_nomes jsonb;
begin
  perform privado.so_adm();
  if jsonb_typeof(p_palavras) is distinct from 'array' or jsonb_array_length(p_palavras) > 10 or length(p_palavras::text) > 20000 then raise exception 'Pesquise com até 10 palavras.'; end if;
  if p_palavras = '[]' then
    select count(*) into v_total from public.historico h where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate);
    select array_agg(x.id) into v_ids from (select h.id from public.historico h where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate)
      order by h.id desc limit v_tamanho offset (v_pagina - 1)::bigint * v_tamanho) x;
  else
    with palavras as materialized (
      select x.*, array(
          with p as (select r.id from public.registros r where r.colecao = 'pessoas' and privado.sem_acento(r.dados->>'nome') like x.texto
            union select a.registro from public.historico a where a.colecao = 'pessoas' and a.acao <> 'incluiu' and privado.sem_acento(a.antes->>'nome') like x.texto)
          select id from p
          union select r.id from public.registros r where r.colecao = 'estagiarios' and r.dados->>'pessoa' in (select id from p)
          union select a.registro from public.historico a where a.colecao = 'estagiarios' and a.acao = 'excluiu' and a.antes->>'pessoa' in (select id from p)
          union select r.id from public.registros r where r.colecao in ('pacientes','faculdades') and privado.sem_acento(r.dados->>'nome') like x.texto
          union select a.registro from public.historico a where a.colecao in ('pacientes','faculdades') and a.acao <> 'incluiu' and privado.sem_acento(a.antes->>'nome') like x.texto) ids
      from (select '%' || replace(replace(replace(privado.sem_acento(e->>'t'), '\', '\\'), '%', '\%'), '_', '\_') || '%' texto,
          case when e->>'n' ~ '^\d{3,}$' then '%' || (e->>'n') || '%' end numero,
          array(select jsonb_array_elements_text(e->'campos')) campos, array(select jsonb_array_elements_text(e->'colecoes')) colecoes, array(select jsonb_array_elements_text(e->'acoes')) acoes
        from jsonb_array_elements(p_palavras) e) x),
    linhas as materialized (
      select h.id, h.colecao, h.acao, m.campos, m.numeros,
        privado.sem_acento(concat_ws(E'\n', h.quem, d.v->>'nome', d.v->>'titulo', d.v->>'data', case h.colecao when 'convites' then d.v->>'email' when 'reunioes' then d.v->>'tipo' end, m.textos)) texto,
        m.ligados || array_remove(array[h.registro, d.v->>'pessoa', d.v->>'paciente', d.v->>'estagiario'], null) ligados
      from public.historico h cross join lateral (select coalesce(h.depois, h.antes) v) d cross join lateral (
        select array_agg(h.colecao || '.' || c.key) campos,
          string_agg(case c.key when 'arquivo' then c.value->>'nome' else c.value #>> '{}' end, E'\n')
            filter (where c.key not in ('id','pessoa','paciente','estagiario','faculdade','presentes','texto','grupo','criado_em','expira_em','enviado_em')) textos,
          string_agg(c.value #>> '{}', ' ') filter (where c.key in ('telefone','urgTel','coordTel','coordRamal','cep')) numeros,
          coalesce(array_agg(c.value #>> '{}') filter (where c.key in ('paciente','estagiario','faculdade')), '{}')
            || array(select jsonb_array_elements_text(p.value) from (values (h.antes->'presentes'), (h.depois->'presentes')) p(value) where h.colecao = 'reunioes' and jsonb_typeof(p.value) = 'array') ligados
        from (select a.key, a.value from jsonb_each(h.depois) a where coalesce(a.value #>> '{}', '') <> coalesce(h.antes->>a.key, '')
          union all select b.key, b.value from jsonb_each(h.antes) b where coalesce(b.value #>> '{}', '') <> coalesce(h.depois->>b.key, '')) c) m
      where h.id <= v_ancora and (v_de is null or h.quando >= v_de) and (v_ate is null or h.quando < v_ate)),
    achados as materialized (
      select l.id from linhas l where not exists (select 1 from palavras p where not (
        l.texto like p.texto or coalesce(l.numeros like p.numero, false) or l.ligados && p.ids or l.colecao = any (p.colecoes) or l.acao = any (p.acoes)
        or (l.acao = 'alterou' and coalesce(l.campos && p.campos, false)))))
    select (select count(*) from achados), array(select a.id from achados a order by a.id desc limit v_tamanho offset (v_pagina - 1)::bigint * v_tamanho) into v_total, v_ids;
  end if;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.id desc), '[]') into v_itens from public.historico h where h.id = any (v_ids);
  -- Nome de quem já foi excluído, para a linha não ficar sem identificação.
  select coalesce(jsonb_object_agg(x.registro, x.nome), '{}') into v_nomes from (
    select distinct on (e.registro) e.registro, case e.colecao when 'estagiarios' then coalesce(privado.dados_de('pessoas', e.antes->>'pessoa')->>'nome',
        (select p.antes->>'nome' from public.historico p where p.colecao = 'pessoas' and p.registro = e.antes->>'pessoa' and p.acao = 'excluiu' order by p.id desc limit 1))
      else e.antes->>'nome' end nome from public.historico e
    where e.acao = 'excluiu' and e.colecao in ('estagiarios','pacientes','faculdades')
      and e.registro in (select y.i from public.historico h cross join lateral (values (h.antes), (h.depois)) d(v) cross join lateral (
          select h.registro i union all select d.v->>'paciente' union all select d.v->>'estagiario' union all select d.v->>'faculdade'
          union all select jsonb_array_elements_text(case when jsonb_typeof(d.v->'presentes') = 'array' then d.v->'presentes' else '[]' end)) y where h.id = any (v_ids))
      and not exists (select 1 from public.registros r where r.colecao = e.colecao and r.id = e.registro)
    order by e.registro, e.id desc) x where x.nome is not null;
  return jsonb_build_object('total', v_total, 'ancora', v_ancora, 'itens', v_itens, 'nomes', v_nomes);
end $$;

drop function privado.pessoa(text, jsonb);
revoke all on function privado.versao_de(text, text), privado.aviso_repetido(text), privado.pessoa_gravar(text, jsonb), privado.estagio_excluir(text), privado.pessoa_voltar(text) from public, anon, authenticated;
notify pgrst, 'reload schema';
commit;
