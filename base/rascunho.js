// Rascunho do cadastro por convite: fica só neste navegador, cifrado, por até 7 dias sem mudança.
// A chave nasce do código do convite e da conta que entrou, e não é guardada: sem os dois, o rascunho não abre.
export const rascunho = (() => {
  const NOME = 'rascunho',
    PRAZO = 7 * 24 * 60 * 60000;
  const le = () => {
    try {
      return JSON.parse(localStorage[NOME]);
    } catch (_) {
      return null;
    }
  };
  const apaga = () => {
    try {
      delete localStorage[NOME];
    } catch (_) {}
  };
  const b64 = b => btoa(Array.from(new Uint8Array(b), x => String.fromCharCode(x)).join('')),
    bytes = t => Uint8Array.from(atob(t), x => x.charCodeAt(0));
  const vencido = r => !(r && r.ate > Date.now() && r.ate <= Date.now() + PRAZO);
  // O navegador não apaga sozinho: o vencido sai na próxima visita ao site, de quem quer que seja.
  if (vencido(le())) apaga();

  // Devolve o que estava guardado e como guardar de novo. Sem convite, ou se o navegador não deixar, o cadastro segue sem rascunho.
  async function abre(convite, conta) {
    if (!convite) return null;
    try {
      localStorage.testeRascunho = 1;
      delete localStorage.testeRascunho;
    } catch (_) {
      return null;
    }
    let chave,
      guardado = null,
      fim = false,
      gravando = false,
      espera;
    try {
      chave = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', new TextEncoder().encode(convite + ':' + conta)), 'AES-GCM', false, [
        'encrypt',
        'decrypt',
      ]);
    } catch (_) {
      return null;
    }
    try {
      const r = le();
      if (!vencido(r))
        guardado = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(r.iv) }, chave, bytes(r.texto))));
    } catch (_) {} // é de outro convite ou de outra conta
    return {
      guardado,
      // Uma gravação por vez, sempre com a versão mais nova. Avisa se ficou guardado.
      async guarda(dados, avisa) {
        espera = dados;
        if (gravando) return;
        gravando = true;
        while (espera && !fim) {
          const d = espera;
          espera = null;
          let deu = false;
          try {
            const iv = crypto.getRandomValues(new Uint8Array(12)),
              texto = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, chave, new TextEncoder().encode(JSON.stringify(d)));
            if (fim) break;
            localStorage[NOME] = JSON.stringify({ ate: Date.now() + PRAZO, iv: b64(iv), texto: b64(texto) });
            deu = true;
          } catch (_) {}
          avisa(deu);
        }
        gravando = false;
      },
      apaga() {
        fim = true;
        apaga();
      },
    };
  }
  return { abre, apaga };
})();
