insert into privado.administradores values ('adm@x.com','Volmir Baez',true); update privado.ajustes set ligado=true;
insert into registros (colecao,id,dados) values
('pacientes','p1','{"nome":"Paciente Um","clinica":"Canoas","psicologo":"Volmir Baez","status":"Alta","inicio":"2020-01-06","obs":"Recado antigo","transferencias":[]}'),
('pacientes','p2','{"nome":"Paciente Dois","clinica":"Canoas","psicologo":"Volmir Baez","status":"Alta","inicio":"2020-01-06","obs":"","transferencias":[]}'),
('pacientes','p3','{"nome":"Paciente Três","clinica":"Canoas","psicologo":"Volmir Baez","status":"Em tratamento","inicio":"2020-01-06","obs":"","transferencias":[]}'),
('pacientes','p4','{"nome":"Paciente Quatro","clinica":"Canoas","psicologo":"Volmir Baez","status":"Desistência","inicio":"2020-01-06","obs":"","transferencias":[]}'),
('atendimentos','a1','{"clinica":"Canoas","paciente":"p1","estagiario":"","data":"2021-06-01","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Realizado","obs":"Recado antigo","serie":""}'),
('atendimentos','a2','{"clinica":"Canoas","paciente":"p2","estagiario":"","data":"2021-12-28","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Faltou","obs":"","serie":""}');
