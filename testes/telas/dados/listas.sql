insert into privado.administradores values ('adm@x.com','Volmir Baez',true); update privado.ajustes set ligado=true;
insert into public.politicas values (1,repeat('x',300),now(),'adm');
insert into registros (colecao,id,dados) values ('faculdades','f1','{"nome":"Universidade Exemplo","estudo":true}'),
('estagiarios','e1','{"nome":"Larissa Prado","email":"e1@x.com","telefone":"51900000001","cidade":"Canoas","status":"Ativo","clinica":"Canoas","tipo":"Estágio específico","faculdade":"f1","meta":80,"inicio":"2026-03-02"}'),
('estagiarios','e2','{"nome":"Bruno Alves","email":"e2@x.com","telefone":"51900000002","status":"Ativo","clinica":"Cachoeirinha","tipo":"Estágio básico","faculdade":"f1","meta":120}');
insert into registros (colecao,id,dados) select 'pacientes','p'||i,jsonb_build_object('nome','Paciente '||lpad(i::text,3,'0'),'clinica',case when i%2=0 then 'Canoas' else 'Cachoeirinha' end,'psicologo','Volmir Baez','status','Em tratamento','inicio','2026-03-01') from generate_series(1,45) i;
insert into registros (colecao,id,dados) select 'atendimentos','a'||i,jsonb_build_object('paciente','p'||(1+i%45),'clinica','Canoas','estagiario',case when i%2=0 then 'e1' else 'e2' end,'data',(current_date+(i-60))::text,'hora','10:00','duracao',50,'psicologo','Volmir Baez','participa',true,'situacao','Agendado','obs','') from generate_series(1,95) i;
insert into registros (colecao,id,dados) select 'supervisoes','s'||i,jsonb_build_object('estagiario','e1','clinica','Canoas','data',(current_date+(i-3))::text,'hora','16:00','duracao',50,'forma','Presencial','situacao',case when i=5 then 'Pedida' else 'Confirmada' end,'obs','','resposta','') from generate_series(1,6) i;
insert into registros (colecao,id,dados) select 'reunioes','r'||i,jsonb_build_object('tipo','Semanal','clinica','Canoas','data',(current_date-i*7)::text,'hora','09:00','pauta','Casos','presentes',jsonb_build_array('e1'),'encaminhamentos','') from generate_series(1,3) i;
insert into registros (colecao,id,dados) select 'horas','h'||i,jsonb_build_object('estagiario','e1','data',(current_date-i)::text,'horas',2,'atividade','Observação da rotina','obs','') from generate_series(1,25) i;
insert into convites (resumo,email,criado_em,expira_em,concluido_em) select sha256(i::text::bytea),'c'||i||'@x.com',now()-i*interval '1 day',now()+interval '5 days',case when i>2 then now() end from generate_series(1,23) i;
insert into relatorios (estagiario,tipo,titulo,periodo,situacao,nota,enviado_em,avaliado_em) select case when i%2=0 then 'e1' else 'e2' end,'Relatório','Relatório número '||i,'dezembro',case when i<=3 then 'Enviado' when i<=5 then 'Devolvido' else 'Aprovado' end,case when i>5 then 9 end,now()-i*interval '1 day',case when i>3 then now()-i*interval '1 day' end from generate_series(1,55) i;
insert into relatorio_versoes (relatorio,numero,nome,mime,tamanho,drive_id) select id,1,'r.pdf','application/pdf',1000,'d' from relatorios;
select t_muda('e1','{"telefone":"51977770123"}');
select t_muda('e1',jsonb_build_object('obs','Início '||repeat('texto comprido de observação ',20)||'prefere mensagem a telefone','cidade','Porto Alegre','meta',100,'semestre','8º','modalidade','EAD'));
update registros set dados=dados||'{"estagiario":"e2"}' where id='a2';
delete from registros where id='p45';
update registros set dados=dados||'{"nome":"<b>Oi</b> & Cia"}' where id='f1';
