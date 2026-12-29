-- Dois estagiários do específico, para relatórios, supervisão, horas e convites.
insert into privado.administradores values ('adm@x.com','Volmir Baez',true) on conflict do nothing; update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}'),
('estagiarios','e1','{"nome":"Larissa Prado","email":"e1@x.com","telefone":"51900000001","cidade":"Canoas","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1","meta":80,"semanal":8,"inicio":"2026-08-03","fim":"2027-06-30","dias":["Terça"]}'),
('estagiarios','e2','{"nome":"Bruno Alves","email":"e2b@x.com","telefone":"51900000002","status":"Ativo","clinica":"Cachoeirinha","tipo":"Estágio específico","faculdade":"f1","meta":120}');
insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica) values ('e1@x.com','e1',1,true,true),('e2b@x.com','e2',1,true,true);
