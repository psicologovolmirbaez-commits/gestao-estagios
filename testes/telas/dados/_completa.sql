-- Só nos testes: quem inclui por fora (sem login) pode informar só o que interessa; o resto entra vazio. Um estagiário vira a pessoa e o estágio.
create function public.t_completa() returns trigger language plpgsql as $$ declare p text; begin
 if coalesce(current_setting('request.jwt.claims',true),'')='' then
  if new.colecao='estagiarios' then
    p:=coalesce(new.dados->>'pessoa',new.id);
    if not exists(select 1 from registros where colecao='pessoas' and id=p) then insert into registros(colecao,id,dados) values('pessoas',p,privado.so_campos(new.dados,privado.campos_da_pessoa())); end if;
    new.dados:='{"faculdade":"f1","inicio":"2026-03-02"}'::jsonb||(new.dados-privado.campos_da_pessoa())||jsonb_build_object('pessoa',p);
  elsif new.colecao='pacientes' then new.dados:='{"psicologo":"Volmir Baez"}'::jsonb||new.dados; end if;
  new.dados:=privado.modelo(new.colecao)||new.dados; end if; return new; end $$;
create trigger a_completa before insert on registros for each row execute function public.t_completa();
create function public.t_muda(p_id text, p jsonb) returns void language sql as $$
 update registros set dados=dados||(select coalesce(jsonb_object_agg(key,value),'{}') from jsonb_each(p) where key in (select jsonb_object_keys(privado.modelo(colecao)))) where id=p_id and colecao in ('pessoas','estagiarios') $$;
