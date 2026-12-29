insert into privado.administradores values ('adm@x.com','Volmir Baez',true); update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}'),
('estagiarios','e3','{"nome":"Larissa Prado","email":"larissa@x.com","telefone":"51900000001","cidade":"Canoas","status":"Concluído","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1","obs":"SEGREDO","semestre":"5º","modalidade":"Presencial","inicio":"2026-03-02","fim":"2026-07-10","encerrado":"2026-07-10","meta":80,"semanal":8,"dias":["Segunda","Quarta"]}'),
('estagiarios','e1','{"nome":"Bruno Alves","email":"b@example.com","status":"Ativo","clinica":"Canoas","tipo":"Estágio básico","faculdade":"f1","meta":80,"dias":["Terça","Quinta"]}'),
('estagiarios','e2','{"nome":"Carla Nunes","email":"c@example.com","status":"Ativo","clinica":"Cachoeirinha","tipo":"Estágio específico","faculdade":"f1","meta":120,"dias":["Quarta","Sexta"]}'),
('horas','h1','{"estagiario":"e3","data":"2026-06-01","horas":50,"atividade":"Observação da rotina"}'),('horas','h2','{"estagiario":"e3","data":"2026-07-01","horas":30,"atividade":"Supervisão e reuniões"}'),
('horas','h3','{"estagiario":"e1","data":"2026-12-01","horas":32,"atividade":"Observação da rotina"}'),('horas','h4','{"estagiario":"e2","data":"2026-12-01","horas":61,"atividade":"Grupo de atendimento"}');
insert into aceites (email,estagiario,versao,confirmou_envio,aceitou_politica) values ('larissa@x.com','e3',1,true,true);select t_muda('e1','{"email":"b@x.com","inicio":"2026-08-03"}');
