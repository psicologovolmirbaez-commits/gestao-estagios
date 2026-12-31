-- O que o estagiário preenche e vê: ficha, novo estágio, "Meus dados" e a semana.
set check_function_bodies = off; -- uma função pode usar outra que vem depois

-- Contato: as mesmas regras no cadastro por convite, no novo estágio e em "Meus dados".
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

-- Preferência de supervisão, só do estágio específico: tudo opcional, cada dia com o seu horário. No cadastro e em "Meus dados".
create or replace function privado.preferencia_conferida(p jsonb, p_tipo text) returns jsonb language plpgsql immutable set search_path = '' as $$
declare k text; v jsonb := '{}';
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Confira os dados.'; end if;
  foreach k in array array['supDia','supHora','supDia2','supHora2','supForma'] loop
    v := v || jsonb_build_object(k, case when p_tipo = 'Estágio específico' then coalesce(p->>k, '') else '' end);
  end loop;
  if v->>'supDia' <> all (array['','Segunda','Terça','Quarta','Quinta','Sexta']) or v->>'supDia2' <> all (array['','Segunda','Terça','Quarta','Quinta','Sexta'])
    or v->>'supForma' <> all (array['','Presencial','On-line','Indiferente'])
    or v->>'supHora' !~ '^(([01]\d|2[0-3]):[0-5]\d)?$' or v->>'supHora2' !~ '^(([01]\d|2[0-3]):[0-5]\d)?$'
    or (v->>'supDia' = '') <> (v->>'supHora' = '') or (v->>'supDia2' = '') <> (v->>'supHora2' = '')
    or (v->>'supDia2' <> '' and v->>'supDia' in ('', v->>'supDia2')) then raise exception 'Confira os dias e horários da supervisão.'; end if;
  return v;
end $$;

-- A ficha inteira, como o aluno preenche.
create or replace function privado.ficha_do_aluno(p_dados jsonb, p_ampliada boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
    ('tipo', array['Estágio básico','Estágio específico'], false)) x loop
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
  return v_d || privado.preferencia_conferida(p_dados, v_d->>'tipo');
end $$;

-- O que o formulário precisa. As observações do administrador nunca entram aqui.
create or replace function public.novo_estagio_ver() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.ficha_minha('Aguardando o aluno');
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'ficha', (select privado.so_campos(dados, privado.campos_da_pessoa() || array['faculdade','semestre','modalidade','tipo','clinica','ampliada']) from privado.fichas where id = v_est),
    'faculdades', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by lower(dados->>'nome')), '[]') from public.registros where colecao = 'faculdades'),
    'politica', (select jsonb_build_object('versao', versao, 'texto', texto) from public.politicas where versao = privado.politica_atual()));
end $$;

-- Grava a ficha e o aceite juntos e libera o acesso. Tipo, clínica, e-mail e observações ficam como o administrador deixou.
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

create or replace function public.meus_dados() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_est text := privado.meu_estagio();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  return (select privado.so_campos(r.dados, privado.campos_da_pessoa() || array['semestre','modalidade','tipo','clinica','inicio','fim','encerrado','meta','semanal','dias','ampliada','conferido','mudou','novoInicio','novoFim','novoMeta','novoSemanal','novoDias','supDia','supHora','supDia2','supHora2','supForma'])
      || jsonb_build_object('faculdade', (select f.dados->>'nome' from public.registros f where f.colecao = 'faculdades' and f.id = r.dados->>'faculdade'),
        'pediuExclusao', (select quando from public.pedidos_exclusao where estagiario = v_est),
        'versao', privado.versao_de('pessoas', privado.dados_de('estagiarios', v_est)->>'pessoa'))
    from privado.fichas r where r.id = v_est);
end $$;

-- O estagiário não apaga nada: pede, e o administrador encerra o estágio e apaga os dados pessoais. Até lá, nada muda e dá para desistir.
create or replace function public.exclusao_pedir() returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('exclusao:' || v_est, 10, 86400) then raise exception 'Muitos pedidos em um dia. Tente amanhã.'; end if;
  insert into public.pedidos_exclusao (estagiario) values (v_est) on conflict do nothing;
  return (select quando from public.pedidos_exclusao where estagiario = v_est);
end $$;

create or replace function public.exclusao_desistir() returns void language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario();
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  delete from public.pedidos_exclusao where estagiario = v_est;
end $$;

-- Só o contato. Qualquer outro campo que vier no pedido é ignorado. p_versao é a "versao" de meus_dados: o aluno não grava por cima do que o administrador corrigiu.
create or replace function public.meus_dados_salvar(p_dados jsonb, p_versao timestamptz) returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb; v_pessoa text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('dados:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  v := privado.contato_conferido(p_dados);
  v_pessoa := privado.dados_de('estagiarios', v_est)->>'pessoa';
  perform 1 from public.registros where colecao = 'pessoas' and id = v_pessoa for update;
  if privado.versao_de('pessoas', v_pessoa) is distinct from p_versao then raise exception 'Seus dados mudaram depois que você abriu a página. Confira e salve de novo.'; end if;
  perform privado.pessoa_gravar(v_pessoa, privado.dados_de('pessoas', v_pessoa) || v);
  return privado.versao_de('pessoas', v_pessoa);
end $$;

-- Datas e horas. Antes da primeira conferência, o que o aluno informa já vale; depois, espera o psicólogo. Voltar ao conferido desfaz o pedido.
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

-- Preferência de supervisão. Vale na hora, sem conferência: só orienta quem marca e não reserva horário.
create or replace function public.minha_preferencia_salvar(p_dados jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v jsonb;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if not privado.limitar('preferencia:' || v_est, 20, 86400) then raise exception 'Muitas alterações em um dia. Tente amanhã.'; end if;
  select dados into v from public.registros where colecao = 'estagiarios' and id = v_est for update;
  if v->>'tipo' is distinct from 'Estágio específico' then raise exception 'A preferência de supervisão é só para o estágio específico.'; end if;
  update public.registros set atualizado_em = clock_timestamp(), dados = v || privado.preferencia_conferida(p_dados, v->>'tipo') where colecao = 'estagiarios' and id = v_est;
end $$;

-- A semana do estagiário, só para consulta: os atendimentos dele e as reuniões em que está entre os presentes. Do paciente, só o nome:
-- observações, pauta e encaminhamentos não saem daqui, porque podem citar pacientes de outros.
-- Traz também as supervisões canceladas por outra pessoa e as excluídas, para o aviso. "volatile" deixa a API gravar o contador do limite de uso.
create or replace function public.minha_semana(p_inicio date) returns jsonb
  language plpgsql volatile security definer set search_path = '' as $$
declare v_est text := privado.meu_estagiario(); v_de text; v_ate text;
begin
  if v_est is null then raise exception 'Conta sem acesso.' using errcode = '42501'; end if;
  if p_inicio is null or p_inicio not between date '2020-01-01' and date '2100-01-01' then raise exception 'Confira a data da semana.'; end if;
  v_de := p_inicio::text; v_ate := (p_inicio + 6)::text;
  return jsonb_build_object(
    'tipo', (select dados->>'tipo' from public.registros where colecao = 'estagiarios' and id = v_est),
    'atendimentos', (select coalesce(jsonb_agg(jsonb_build_object('data', a.dados->>'data', 'hora', a.dados->>'hora', 'duracao', a.dados->'duracao',
        'clinica', a.dados->>'clinica', 'situacao', privado.situacao_atendimento(a.dados), 'psicologo', a.dados->>'psicologo',
        'participa', a.dados->'participa', 'paciente', p.dados->>'nome')), '[]')
      from public.registros a left join public.registros p on p.colecao = 'pacientes' and p.id = a.dados->>'paciente'
      where a.colecao = 'atendimentos' and a.dados->>'estagiario' = v_est and a.dados->>'data' between v_de and v_ate),
    'reunioes', (select coalesce(jsonb_agg(jsonb_build_object('data', dados->>'data', 'hora', dados->>'hora', 'duracao', dados->'duracao', 'clinica', dados->>'clinica', 'tipo', dados->>'tipo')), '[]')
      from public.registros where colecao = 'reunioes' and dados->'presentes' ? v_est and dados->>'data' between v_de and v_ate),
    -- As supervisões da semana e todas as que ainda vão acontecer, para acompanhar os pedidos.
    'supervisoes', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'data', dados->>'data', 'hora', dados->>'hora', 'duracao', dados->'duracao', 'clinica', dados->>'clinica',
        'forma', dados->>'forma', 'situacao', dados->>'situacao', 'resposta', dados->>'resposta', 'versao', atualizado_em,
        -- Cancelada por outra pessoa: só essa vira aviso. Quem cancelou sai do histórico.
        'avisar', dados->>'situacao' = 'Cancelada' and coalesce((select h.quem <> privado.quem() from public.historico h where h.colecao = 'supervisoes' and h.registro = s.id
          and h.acao = 'alterou' and h.depois->>'situacao' = 'Cancelada' and h.antes->>'situacao' <> 'Cancelada' order by h.id desc limit 1), false)) order by dados->>'data', dados->>'hora'), '[]')
      from public.registros s where colecao = 'supervisoes' and dados->>'estagiario' = v_est
        and (dados->>'data' between v_de and v_ate or dados->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text))
      -- As que ainda iam acontecer e o psicólogo excluiu, só com data e hora. A tela só avisa se já tinham aparecido para o estagiário. Desfeita a exclusão, saem daqui.
      || (select coalesce(jsonb_agg(jsonb_build_object('id', x.registro, 'data', x.antes->>'data', 'hora', x.antes->>'hora', 'situacao', 'Excluída')), '[]') from (
        select distinct on (h.registro) h.registro, h.antes from public.historico h where h.colecao = 'supervisoes' and h.acao = 'excluiu' and not privado.pedida_pelo_estagiario(h.registro)
          and not exists (select 1 from public.registros s where s.colecao = 'supervisoes' and s.id = h.registro) order by h.registro, h.id desc) x
        where x.antes->>'estagiario' = v_est and x.antes->>'situacao' in ('Pedida', 'Confirmada') and x.antes->>'data' >= (now() at time zone 'America/Sao_Paulo')::date::text));
end $$;
