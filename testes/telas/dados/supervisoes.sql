-- Um estagiário com a ficha completa e término em 31/12/2026, uma supervisão confirmada em 01/03/2040 e pacientes nas duas clínicas.
insert into privado.administradores values ('adm@x.com','Volmir Baez',true) on conflict do nothing; update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}'),
('estagiarios','e1','{"nome":"Larissa Prado","email":"e1@x.com","telefone":"51999990000","cep":"94900000","cidade":"Cachoeirinha","bairro":"Centro","endereco":"Rua A","numero":"1","complemento":"casa","nascimento":"2000-01-01","urgNome":"Dois","urgPar":"Mãe","urgTel":"51999990001","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1","meta":200,"semanal":20,"inicio":"2026-08-03","fim":"2026-12-31","dias":["Segunda","Terça","Quarta","Quinta"]}'),
('estagiarios','e2','{"nome":"Bruno Alves","email":"e2b@x.com","telefone":"51999990002","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1","meta":120,"inicio":"2026-08-03","fim":"2027-06-30"}'),
('pacientes','p1','{"nome":"Ana Souza","clinica":"Canoas","status":"Em tratamento","inicio":"2026-08-10"}'),
('pacientes','p4','{"nome":"Davi Rocha","clinica":"Cachoeirinha","status":"Em tratamento","inicio":"2026-08-10"}'),
('supervisoes','s1','{"estagiario":"e1","clinica":"Canoas","data":"2040-03-01","hora":"14:00","duracao":50,"forma":"Presencial","situacao":"Confirmada"}'),
('reunioes','r1','{"tipo":"Semanal","clinica":"Canoas","data":"2026-12-29","hora":"10:00","pauta":"Casos","presentes":["e1"],"encaminhamentos":""}');
insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica) values ('e1@x.com','e1',1,true,true),('e2b@x.com','e2',1,true,true);
