insert into privado.administradores values ('adm@x.com','Volmir Baez',true); update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values
('faculdades','f1','{"nome":"Universidade"}'),
('estagiarios','e1','{"nome":"Um","email":"e1@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico"}'),
('estagiarios','e2','{"nome":"Dois","email":"e2@x.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico"}'),
('pacientes','p1','{"nome":"Pum","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}'),
('pacientes','p2','{"nome":"Pdois","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-01"}');
insert into aceites(email,estagiario,versao,confirmou_envio,aceitou_politica) values('e1@x.com','e1',1,true,true);
