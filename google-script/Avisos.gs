/**
 * Avisos por e-mail. Busca a fila do sistema e envia o que estiver esperando.
 * Ligue em Acionadores > Adicionar acionador: função enviarAvisos, "Baseado no tempo", "Contador de minutos", "A cada 5 minutos".
 * Os textos ficam aqui. O sistema diz só qual é o aviso, para quem vai e, na supervisão, a data e a hora.
 */
const AVISOS = 'https://tjcirvjfzwlqaqbmzobw.supabase.co/functions/v1/avisos';
const PAGINA = 'https://psicologovolmirbaez-commits.github.io/gestao-estagios/';
const RESERVA = 20; // envios do dia que ficam guardados para os convites

const TEXTOS = {
  // Para o psicólogo
  saida: { assunto: 'Pedido de saída do estágio', tela: '#estagiarios',
    texto: () => 'Um estagiário pediu para sair do estágio e excluir o cadastro. Abra o sistema para ver o pedido e encerrar o estágio.' },
  supervisao_cancelada: { assunto: 'Supervisão cancelada pelo estagiário', tela: '#semana',
    texto: q => 'A supervisão de ' + q + ', foi cancelada pelo estagiário. O horário ficou livre na sua agenda.' },
  cadastro: { assunto: 'Cadastro esperando autorização', tela: '#estagiarios',
    texto: () => 'Um estagiário concluiu o cadastro e só terá acesso ao sistema depois da sua autorização.' },
  falha: { assunto: 'O sistema teve uma falha', tela: '#historico',
    texto: () => 'Uma ação do sistema não foi concluída por uma falha, e não por engano de quem usava. Abra o Histórico para ver o que falhou e quando.' },
  // Para o estagiário
  supervisao_confirmada_aluno: { assunto: 'Supervisão confirmada', tela: '#agenda',
    texto: q => 'Sua supervisão está confirmada para ' + q + '.' },
  supervisao_recusada_aluno: { assunto: 'Supervisão recusada', tela: '#agenda',
    texto: q => 'Seu pedido de supervisão para ' + q + ', não foi aceito. Abra o sistema para escolher outro horário.' },
  supervisao_cancelada_aluno: { assunto: 'Supervisão cancelada', tela: '#agenda',
    texto: q => 'Sua supervisão de ' + q + ', foi cancelada.' },
  atendimento: { assunto: 'Mudança na sua agenda', tela: '#agenda',
    texto: () => 'Um atendimento seu foi marcado, cancelado ou remarcado. Abra a sua agenda para ver como ficou.' },
  encerrado: { assunto: 'Seu estágio foi encerrado', tela: '#meus',
    texto: q => 'Seu estágio foi encerrado no sistema. Até ' + q + ', você ainda pode consultar seus dados e os materiais de estudo, registrar horas que faltaram e enviar relatórios.' },
  acesso: { assunto: 'Nova data do seu acesso', tela: '#meus',
    texto: q => 'Seu acesso ao sistema de estágios agora vai até ' + q + '.' },
  acesso_fim: { assunto: 'Seu acesso termina em breve', tela: '#meus',
    texto: q => 'Seu acesso ao sistema de estágios vai até ' + q + '. Se ainda faltar registrar horas ou enviar um relatório, faça isso até lá.' },
  relatorio: { assunto: 'Relatório devolvido para correção', tela: '#meus',
    texto: () => 'Um relatório seu foi devolvido para correção. Abra o sistema para ler o comentário e enviar uma nova versão.' }
};

function enviarAvisos() {
  const trava = LockService.getScriptLock();
  if (!trava.tryLock(1000)) return; // a vez anterior ainda não terminou
  const enviados = [], cache = CacheService.getScriptCache();
  try {
    JSON.parse(pedirAvisos_({})).forEach(a => {
      // Se a baixa na fila falhar, o aviso volta. Esta marca evita mandar o mesmo e-mail duas vezes.
      const marca = 'aviso_' + a.ids.join('_').slice(0, 200);
      try {
        if (!cache.get(marca)) {
          if (MailApp.getRemainingDailyQuota() <= RESERVA) return; // fica na fila para tentar mais tarde
          const m = mensagem_(a);
          MailApp.sendEmail({ to: a.para, subject: m.assunto, body: m.corpo, name: 'Gestão de Estágios' });
          try { cache.put(marca, '1', 21600); } catch (e) { console.error(e); }
        }
        enviados.push.apply(enviados, a.ids);
      } catch (e) {
        console.error('aviso ' + a.texto + ': ' + e.message); // um aviso com problema não impede os outros
      }
    });
  } finally {
    try { if (enviados.length) pedirAvisos_({ enviados: enviados }); } finally { trava.releaseLock(); }
  }
}

function pedirAvisos_(corpo) {
  const r = UrlFetchApp.fetch(AVISOS, { method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo),
    headers: { 'X-Script-Chave': PropertiesService.getScriptProperties().getProperty('CHAVE') }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('A fila de avisos respondeu ' + r.getResponseCode() + '.');
  return r.getContentText();
}

function mensagem_(a) {
  const t = Object.prototype.hasOwnProperty.call(TEXTOS, a.texto) && TEXTOS[a.texto];
  if (!t) throw new Error('texto desconhecido');
  if (!/^[^\s@<>",;]+@[^\s@<>",;]+$/.test(a.para)) throw new Error('endereço inválido');
  const quando = t.texto.length ? (a.hora ? quando_(a.data, a.hora) : dia_(a.data)) : '';
  return { assunto: t.assunto, corpo: 'Olá!\n\n' + t.texto(quando) + '\n\n' + PAGINA + t.tela + '\n\nEsta é uma mensagem automática.' };
}

// "terça-feira, 5/1"
function dia_(data) {
  const d = /^(\d{4})-(\d\d)-(\d\d)$/.exec(data);
  if (!d) throw new Error('data inválida');
  const dia = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'][new Date(Date.UTC(+d[1], d[2] - 1, +d[3])).getUTCDay()];
  return dia + ', ' + +d[3] + '/' + +d[2];
}

// "terça-feira, 5/1, às 14h"
function quando_(data, hora) {
  const h = /^(\d\d):(\d\d)$/.exec(hora);
  if (!h) throw new Error('hora inválida');
  return dia_(data) + ', às ' + +h[1] + 'h' + (h[2] === '00' ? '' : h[2]);
}
