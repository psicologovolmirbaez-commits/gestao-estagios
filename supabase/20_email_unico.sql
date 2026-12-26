-- Cada e-mail só pode estar em uma ficha de estagiário, porque é ele que liga a conta Google à ficha.
-- O convite já conferia isso. Aqui a regra passa a valer para qualquer caminho de gravação.
-- Rodar depois de 19_limite_consultas.sql. Se já houver e-mail repetido, o comando falha e nada muda.
begin;
create unique index registros_email_unico on public.registros (lower(trim(dados->>'email')))
  where colecao = 'estagiarios' and trim(dados->>'email') <> '';
commit;
