insert into privado.administradores values ('adm@x.com','Volmir Baez',true); update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}'),
('estagiarios','e1','{"nome":"Larissa Prado","email":"larissa@x.com","nascimento":"2002-05-14","telefone":"51988880001","cep":"92010000","cidade":"Canoas","endereco":"Rua Exemplo","numero":"100","complemento":"Casa","bairro":"Centro","urgNome":"Marta Prado","urgPar":"Mãe","urgTel":"51988880002","status":"Concluído","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1","semestre":"5º","inicio":"2026-03-02","fim":"2026-12-11","encerrado":"2026-12-11","meta":80,"supDia":"Segunda"}'),
('estagiarios','e2','{"nome":"Bruno Alves","email":"bruno@x.com","telefone":"51988880003","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1"}'),
('estagiarios','e3','{"nome":"Carla Nunes","email":"carla@x.com","telefone":"51988880005","status":"Aguardando autorização","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1"}'),
('pacientes','p1','{"nome":"Paciente Um","clinica":"Canoas","status":"Em tratamento","inicio":"2026-01-05"}'),
('atendimentos','a1','{"clinica":"Canoas","paciente":"p1","estagiario":"e2","data":"2041-01-10","hora":"10:00","duracao":50,"psicologo":"Volmir Baez","participa":true,"situacao":"Agendado","obs":""}'),
('horas','h1','{"estagiario":"e1","data":"2026-06-01","horas":80,"atividade":"Observação da rotina"}');
insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica,manual) values ('bruno@x.com','e2',1,true,true,'2026-12-25');
