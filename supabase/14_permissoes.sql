-- Quem pode ler o quê e chamar o quê, os gatilhos e a ligação com a API. Roda por último.
-- Tudo começa fechado. Função nova em "public" só funciona no site depois de entrar na lista daqui.

-- Gatilhos: todo cadastro é conferido antes de entrar, e toda mudança fica no histórico.
create trigger formato_atual before insert or update on public.registros for each row execute function privado.conferir_formato();
create trigger anotar_historico after insert or update or delete on public.registros for each row execute function privado.anotar_historico();
create trigger nome_corrigido after update of nome on privado.administradores for each row when (old.nome <> new.nome) execute function privado.nome_corrigido();
create trigger anotar after insert or update or delete on public.convites for each row execute function privado.anotar_tabela('id');
create trigger anotar after insert or update or delete on public.relatorios for each row execute function privado.anotar_tabela('id');
create trigger anotar after insert or update or delete on public.pedidos_exclusao for each row execute function privado.anotar_tabela('estagiario');
create trigger anotar after update of ate on public.acessos for each row execute function privado.anotar_tabela('estagiario');
create trigger anotar after insert or update or delete on public.politicas for each row execute function privado.anotar_tabela('versao');

-- Avisos por e-mail (13_avisos). O nome começa com "z" para rodar depois do histórico.
create trigger z_avisar after insert or update or delete on public.registros for each row execute function privado.avisar();
create trigger z_avisar after update of situacao on public.relatorios for each row execute function privado.avisar();
create trigger z_avisar after insert or update of ate on public.acessos for each row execute function privado.avisar();
create trigger z_avisar after insert on public.pedidos_exclusao for each row execute function privado.avisar();

-- O que for criado daqui para a frente também nasce fechado.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
alter default privileges for role postgres revoke execute on functions from public;

-- Tabelas: só leitura, e só das linhas que cada um pode ver.
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated, supabase_auth_admin;
revoke all on all tables in schema privado, public from public, anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
grant select on public.registros, public.historico, public.politicas, public.aceites, public.relatorios, public.pedidos_exclusao, public.acessos to authenticated;
-- Ficam de fora o resumo do convite e o código do arquivo no Drive.
grant select (id, email, criado_em, expira_em, concluido_em, cancelado_em, estagiario) on public.convites to authenticated;
grant select (id, relatorio, numero, nome, mime, tamanho, comentario, criada_em) on public.relatorio_versoes to authenticated;

alter table privado.administradores enable row level security;
alter table privado.ajustes enable row level security;
alter table privado.uso enable row level security;
alter table privado.apagados enable row level security;
alter table privado.avisos enable row level security;
alter table public.registros enable row level security;
alter table public.historico enable row level security;
alter table public.politicas enable row level security;
alter table public.convites enable row level security;
alter table public.aceites enable row level security;
alter table public.pedidos_exclusao enable row level security;
alter table public.acessos enable row level security;
alter table public.relatorios enable row level security;
alter table public.relatorio_versoes enable row level security;

create policy "leitura" on public.registros for select to authenticated
  using ((select privado.eh_adm()) or (colecao = 'estudos' and (select privado.eh_estagiario())));
create policy "leitura do adm" on public.historico for select to authenticated using ((select privado.eh_adm()));
create policy "leitura" on public.politicas for select to authenticated using (true);
create policy "leitura do adm" on public.convites for select to authenticated using ((select privado.eh_adm()));
create policy "leitura" on public.aceites for select to authenticated
  using ((select privado.eh_adm()) or email = (select privado.email_google()));
create policy "leitura do adm" on public.pedidos_exclusao for select to authenticated using ((select privado.eh_adm()));
create policy "leitura do adm" on public.acessos for select to authenticated using ((select privado.eh_adm()));
create policy "leitura" on public.relatorios for select to authenticated
  using (situacao <> 'Enviando' and ((select privado.eh_adm()) or estagiario = (select privado.meu_estagio())));
create policy "leitura" on public.relatorio_versoes for select to authenticated
  using (privado.versao_pronta(id) and exists (select 1 from public.relatorios r where r.id = relatorio));
create policy "materiais leitura" on storage.objects for select to authenticated
  using (bucket_id = 'materiais' and ((select privado.eh_adm()) or (select privado.eh_estagiario())));
create policy "materiais inclusao" on storage.objects for insert to authenticated with check (bucket_id = 'materiais' and (select privado.eh_adm()));
create policy "materiais exclusao" on storage.objects for delete to authenticated using (bucket_id = 'materiais' and (select privado.eh_adm()));

-- Funções. As de "privado" são internas; estas o Postgres precisa chamar para aplicar as políticas acima.
revoke all on all functions in schema privado, public from public, anon, authenticated;
grant execute on function
  privado.eh_adm(),
  privado.eh_estagiario(),
  privado.email_google(),
  privado.meu_estagio(),
  privado.portal_ligado(),
  privado.politica_atual(),
  privado.ficha_minha(text),
  privado.ficha_com_acesso(),
  privado.versao_pronta(uuid)
  to authenticated;
grant execute on function privado.antes_de_criar_usuario(jsonb) to supabase_auth_admin;
grant execute on function public.limite_de_uso() to anon, authenticated, service_role;

-- Os serviços que o site chama. Cada um confere por dentro quem está pedindo.
-- 02_acesso
grant execute on function
  public.meu_papel(),
  public.meu_acesso(),
  public.nomes()
  to authenticated;
-- 04_cadastros
grant execute on function
  public.faculdade_salvar(text, jsonb, timestamptz),
  public.paciente_salvar(text, jsonb, timestamptz, integer),
  public.paciente_apagar(text, timestamptz),
  public.paciente_transferir(text, text, date),
  public.reuniao_salvar(text, jsonb, timestamptz),
  public.estudo_salvar(text, jsonb, timestamptz),
  public.cadastro_excluir(text, text, timestamptz, text, text[]),
  public.exclusao_desfazer(text, text)
  to authenticated;
-- 05_agenda
grant execute on function
  public.atendimento_salvar(text, jsonb, timestamptz),
  public.atendimento_situacao(text, text, timestamptz),
  public.atendimento_repetir(jsonb, date[]),
  public.atendimento_serie_salvar(text, jsonb, timestamptz),
  public.atendimento_serie_excluir(text, timestamptz)
  to authenticated;
-- 06_supervisao
grant execute on function
  public.supervisao_regra_salvar(jsonb, timestamptz),
  public.supervisao_horarios(date, boolean),
  public.supervisao_pedir(date, text, boolean, text),
  public.supervisao_cancelar(text, timestamptz),
  public.supervisao_salvar(text, jsonb, timestamptz),
  public.supervisao_responder(text, text, text, timestamptz)
  to authenticated;
-- 07_horas
grant execute on function
  public.minhas_horas(),
  public.horas_salvar(text, date, integer, text, text),
  public.horas_excluir(text),
  public.horas_conferir(text, jsonb, boolean),
  public.estagiario_conferir(text, jsonb, timestamptz)
  to authenticated;
-- 08_estagio
grant execute on function
  public.estagiario_salvar(text, jsonb, timestamptz),
  public.estagiario_autorizar(text),
  public.estagiario_recusar(text),
  public.estagiario_saida(text),
  public.estagiario_encerrar(text, timestamptz, text, text, text, text[], boolean),
  public.acesso_salvar(text, date),
  public.estagiario_reabertura(text),
  public.estagiario_reabrir(text, timestamptz, text, text[]),
  public.estagiario_novo_estagio(text, text, text, text),
  public.estagiario_apagar_dados(text, timestamptz),
  public.estagiario_apagar_de_vez(text)
  to authenticated;
-- 09_estagiario
grant execute on function
  public.novo_estagio_ver(),
  public.novo_estagio_concluir(jsonb, integer, boolean, boolean, text),
  public.meus_dados(),
  public.exclusao_pedir(),
  public.exclusao_desistir(),
  public.meus_dados_salvar(jsonb, timestamptz),
  public.meu_tempo_salvar(jsonb),
  public.minha_preferencia_salvar(jsonb),
  public.minha_semana(date)
  to authenticated;
-- 10_convites
grant execute on function
  public.politica_publicar(text),
  public.politica_aceitar(integer, boolean, boolean),
  public.entrada_ligada(),
  public.entrada_mudar(boolean),
  public.convite_criar(text),
  public.convite_cancelar(uuid),
  public.convite_reenviar(uuid),
  public.convite_ver(text),
  public.convite_concluir(text, jsonb, integer, boolean, boolean, text)
  to authenticated;
-- 11_relatorios
grant execute on function
  public.relatorio_reservar(uuid, text, text, text, boolean, text, text, integer),
  public.arquivo_autorizar(uuid),
  public.relatorio_avaliar(uuid, uuid, text, numeric, text, timestamptz),
  public.relatorio_colegas(uuid, text)
  to authenticated;
-- 12_historico
grant execute on function
  public.historico_buscar(jsonb, date, date, bigint, integer, integer),
  public.historico_recuperar(bigint),
  public.copia_restaurar(jsonb, timestamptz),
  public.download_registrar(text, integer),
  public.copia_ultima()
  to authenticated;
-- Só o servidor.
grant execute on function
  public.relatorio_confirmar(uuid, text),
  public.relatorio_desistir(uuid),
  public.arquivo_local(uuid),
  public.relatorio_apagar(uuid, text),
  public.avisos_pegar(),
  public.avisos_enviados(bigint[]),
  public.falha_registrar(text)
  to service_role;

-- A API confere o limite de uso antes de cada chamada.
alter role authenticator set pgrst.db_pre_request = 'public.limite_de_uso';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
