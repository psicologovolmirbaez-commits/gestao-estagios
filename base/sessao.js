// Saída automática por falta de uso: avisa 5 minutos antes e desconecta com 1 hora.
// O prazo fica no navegador e vale para todas as abas abertas do sistema.
export const sessao = (() => {
  const MIN = 60000,
    LIMITE = 60 * MIN,
    AVISO = 5 * MIN,
    VIDEO = 120 * MIN;
  let memoria = null,
    semGuardar = false; // para quando o navegador não deixa guardar nada
  const le = () => {
    let t;
    if (semGuardar) return memoria;
    try {
      t = localStorage.uso;
    } catch (_) {
      return memoria;
    }
    try {
      const u = JSON.parse(t);
      return u && u.id && Number.isFinite(u.ate) ? u : null;
    } catch (_) {
      return null;
    }
  };
  const grava = u => {
    memoria = u;
    try {
      localStorage.uso = JSON.stringify(u);
      semGuardar = false;
    } catch (_) {
      semGuardar = true;
    }
  };
  // Sem prazo guardado não está vencida: é o primeiro acesso depois do login.
  const vencida = () => {
    const u = le();
    return !!u && u.ate <= Date.now();
  };
  const limpa = () => {
    memoria = null;
    try {
      delete localStorage.uso;
    } catch (_) {}
  };

  // sair(true) encerra a sessão por falta de uso; sair(false) só recarrega, porque outra aba já saiu ou mudou de conta.
  function vigia(id, sair) {
    let fim = false,
      meu = false,
      ultimo = 0,
      relogio,
      antes,
      x,
      y;
    const titulo = document.title,
      cx = document.createElement('dialog');
    cx.id = 'aviso';
    cx.setAttribute('role', 'alertdialog');
    cx.setAttribute('aria-labelledby', 'avisot');
    cx.setAttribute('aria-describedby', 'avisop');
    cx.innerHTML = '<div><h2 id="avisot"></h2><p id="avisop"></p><div class="act"><button type="button" class="pri r">Continuar conectado</button></div></div>';
    document.body.append(cx);
    const [h, p, botao] = ['h2', 'p', 'button'].map(s => cx.querySelector(s));
    const diz = (e, t) => {
      if (e.textContent !== t) e.textContent = t;
    };
    const fecha = () => {
      if (cx.open) cx.close();
    };

    const encerra = porTempo => {
      fim = true;
      clearInterval(relogio);
      fecha();
      document.title = titulo;
      sair(porTempo);
      return false;
    };
    // Confere antes de contar qualquer uso: ao acordar o computador, mexer o mouse não pode reviver uma sessão vencida.
    function confere() {
      if (fim) return false;
      const agora = Date.now(),
        u = le();
      if (!u || u.id !== id) return encerra(!u && antes <= agora);
      antes = u.ate;
      const falta = u.ate - agora;
      if (falta <= 0) return encerra(true);
      if (falta <= AVISO) {
        const s = Math.ceil(falta / 1000),
          form = document.querySelector('#dlg[open] form, #porta form');
        meu = false;
        diz(h, 'Você ainda está aí?');
        diz(
          p,
          `O sistema vai desconectar em ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} por falta de uso.` +
            (form?.hasAttribute('data-guardado')
              ? ' O que você preencheu fica guardado neste navegador: depois, entre de novo com a mesma conta para continuar.'
              : form
                ? ' O que ainda não foi salvo no formulário aberto será perdido.'
                : ''),
        );
        document.title = `Desconecta em ${Math.ceil(s / 60)} min · ${titulo}`;
        if (!cx.open) {
          cx.showModal();
          botao.focus();
        }
      } else {
        document.title = titulo;
        // Quem mexeu nesta aba fecha o aviso no botão, para o clique não cair no que está por baixo.
        if (meu) {
          diz(h, 'Você continua conectado');
          diz(p, 'A contagem recomeçou. Pode voltar ao que estava fazendo.');
        } else fecha();
      }
      return true;
    }
    function usa(tempo = LIMITE) {
      if (!confere()) return;
      const agora = Date.now(),
        u = le(),
        ate = Math.min(Math.max(u.ate, agora + tempo), agora + VIDEO);
      if (cx.open) meu = true;
      if (cx.open || Math.abs(ate - u.ate) > 5000) grava({ id, ate });
      if (cx.open) confere();
    }
    const uso = e => {
      if (e.type === 'pointermove') {
        // O navegador repete o movimento quando a tela muda sob um mouse parado.
        if (e.screenX === x && e.screenY === y) return;
        x = e.screenX;
        y = e.screenY;
      }
      const agora = Date.now();
      if (!cx.open && agora - ultimo >= 0 && agora - ultimo < 1000) return;
      ultimo = agora;
      usa();
    };
    for (const t of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'touchmove', 'input'])
      addEventListener(t, uso, { capture: true, passive: true });
    // O PDF abre em um quadro que não repassa os movimentos: o clique nele aparece aqui como perda de foco.
    addEventListener('blur', () =>
      setTimeout(() => {
        if (document.activeElement?.tagName === 'IFRAME') usa();
      }),
    );
    // O vídeo de estudo abre em outra aba, onde não dá para ver o uso: abrir um garante 2 horas.
    for (const t of ['click', 'auxclick'])
      addEventListener(
        t,
        e => {
          if (e.button < 2 && e.target.closest?.('a[data-video]')) usa(VIDEO);
        },
        true,
      );
    botao.onclick = e => {
      e.stopPropagation();
      usa();
      meu = false;
      if (!fim) fecha();
    };
    cx.addEventListener('close', () => {
      meu = false;
    });
    addEventListener('storage', e => {
      if (e.key === 'uso' || e.key === null) confere();
    });
    document.addEventListener('visibilitychange', confere);
    addEventListener('pageshow', confere);

    const u = le(),
      agora = Date.now();
    grava({ id, ate: Math.min(Math.max(u?.id === id ? u.ate : 0, agora + LIMITE), agora + VIDEO) });
    confere();
    relogio = setInterval(confere, 1000);
  }
  return { vencida, limpa, vigia };
})();
