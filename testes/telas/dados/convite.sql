-- Só o que existe antes do primeiro convite.
insert into privado.administradores values ('adm@x.com','Volmir Baez',true) on conflict do nothing; update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('Texto da política. ',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}');
