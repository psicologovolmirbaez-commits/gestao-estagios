// A mensagem de erro aparece inteira na tela em todos os formulários.
import { iniciar, celular as CEL } from './apoio.js';

const t = await iniciar('erro-visivel' + (CEL ? '-celular' : ''), 'supervisoes.sql');
const { sql, psql, rpc, ok, calma: esp, foto, texto: txt, sobra: larga } = t,
  entra = (papel, tela, cel) => t.abre(papel, tela, CEL ? { cel: true } : { w: 1347, h: 616 });
// A mensagem precisa estar inteira na tela e não pode ficar atrás da barra de botões.
const ve = async (p, sel) => {
  await esp(p, 900);
  return p.evaluate(sel => {
    const l = [...document.querySelectorAll(sel)].filter(e => !e.hidden && e.textContent && e.getClientRects().length),
      e = l[l.length - 1];
    if (!e) return { sem: 1, inv: [...document.querySelectorAll('dialog[open] :invalid,.md :invalid')].map(x => x.name || x.id).join() };
    const r = e.getBoundingClientRect(),
      no = y => {
        const x = document.elementFromPoint(r.left + Math.min(20, r.width / 2), y);
        return !!x && (x === e || e.contains(x));
      };
    return {
      ok: r.top >= 0 && r.bottom <= innerHeight && no(r.top + 3) && no(r.bottom - 3),
      t: e.textContent.slice(0, 70),
      topo: Math.round(r.top),
      alt: innerHeight,
    };
  }, sel);
};
const cai = p => p.route('**/bd', r => r.abort()),
  volta = p => p.unroute('**/bd');
// Se algo não aparece, a falha mostra também o que estava na janela.
const janelas = async () => (await Promise.all([a, e].map(p => p?.evaluate(() => document.querySelector('#dlg').innerText.slice(0, 200))))).join(' | ');
const caso = async (n, f) => {
  try {
    const r = await f();
    ok(n, r.ok, r);
  } catch (x) {
    ok(n, false, x.message.slice(0, 300) + (await janelas()));
  }
};
let a, e;
a = await entra('adm', 'supervisoes', CEL);
const vai = async (p, t) => {
    await p.evaluate(t => {
      document.querySelectorAll('dialog[open]').forEach(d => d.close());
      location.hash = t;
    }, t);
    await esp(p, 500);
  };
await caso('nova supervisão com conflito', async () => {
  await a.click('[data-novo=supervisoes]');
  await esp(a, 300);
  await a.selectOption('#c_clinica', 'Canoas');
  await a.selectOption('#c_estagiario', 'e1');
  await a.fill('#c_data', '2040-03-01');
  await a.fill('#c_hora', '14:00');
  await a.fill('#c_duracao', '50');
  await a.selectOption('#c_forma', 'Presencial');
  await a.selectOption('#c_situacao', 'Confirmada');
  await a.evaluate(() => {
    document.getElementById('dlg').scrollTop = 0;
  });
  await a.locator('#dlg #ok').click();
  const r = await ve(a, '#ferro');
  await foto(a, 'erro');
  return r;
});
for (const c of ['estagiarios', 'faculdades', 'pacientes', 'reunioes'])
  await caso('sem rede ao salvar: ' + c, async () => {
    await vai(a, c);
    await a.locator(`[data-ver=${c}]`).first().click();
    await esp(a, 400);
    await a
      .locator('#dlg button', { hasText: /^Editar$/ })
      .first()
      .click();
    await esp(a, 400);
    await cai(a);
    try {
      await a.evaluate(() => {
        document.getElementById('dlg').scrollTop = 0;
      });
      await a.locator('#dlg #ok').click();
      return await ve(a, '#ferro');
    } finally {
      await volta(a);
    }
  });
await caso('troca do e-mail pede confirmação', async () => {
  await vai(a, 'estagiarios');
  await a.locator('[data-ver=estagiarios][data-id=e1]').first().click();
  await esp(a, 400);
  await a
    .locator('#dlg button', { hasText: /^Editar$/ })
    .first()
    .click();
  await esp(a, 400);
  await a.fill('#c_email', 'outro@x.com');
  await a.evaluate(() => {
    document.getElementById('dlg').scrollTop = 0;
  });
  await a.locator('#dlg #ok').click();
  const r = await ve(a, '#ferro');
  return { ...r, ok: r.ok && /O acesso passa/.test(r.t) };
});
await caso('corrigir datas acima do limite', async () => {
  await vai(a, 'estagiarios');
  await a.locator('[data-ver=estagiarios][data-id=e1]').first().click();
  await esp(a, 400);
  await a.click('[data-corrige]');
  await esp(a, 300);
  await a.fill('#t_semanal', '40');
  await a.evaluate(() => {
    document.getElementById('dlg2').scrollTop = 0;
  });
  await a.locator('#fcorrige .pri').click();
  return ve(a, '#ferro2');
});
await caso('transferência sem rede', async () => {
  await vai(a, 'pacientes');
  await a.locator('[data-ver=pacientes][data-id=p1]').first().click();
  await esp(a, 400);
  await a
    .locator('#dlg button', { hasText: /Transferir/ })
    .first()
    .click();
  await esp(a, 300);
  if (!(await a.inputValue('#t_para'))) await a.selectOption('#t_para', { index: 1 });
  await cai(a);
  try {
    await a.locator('#dlg #ok').click();
    return await ve(a, '#ferro');
  } finally {
    await volta(a);
  }
});
e = await entra('e1', 'dados', CEL);
await caso('estagiário: contato sem rede', async () => {
  if (!(await e.locator('.md').count())) {
    await e.evaluate(() => {
      const b = [...document.querySelectorAll('a,button')].find(x => /Meus dados/.test(x.textContent));
      b && b.click();
    });
    await esp(e, 900);
  }
  await cai(e);
  try {
    await e.evaluate(() => scrollTo(0, 0));
    await e.evaluate(() => {
      const f = document.querySelector('.md form');
      f.requestSubmit();
    });
    return await ve(e, '.md form .err');
  } finally {
    await volta(e);
  }
});
await caso('estagiário: datas sem mudança', async () => {
  await e.evaluate(() => {
    scrollTo(0, 0);
    document.querySelector('#ftempo').requestSubmit();
  });
  return ve(e, '#ftempo .err');
});
await caso('estagiário: pedido de supervisão recusado pela rede', async () => {
  await vai(e, 'agenda');
  await e.click('[data-sup]');
  await e.waitForSelector('#supdias input:not([disabled])', { state: 'attached' });
  await e.locator('#supdias label:has(input:not([disabled]))').first().click();
  await esp(e, 200);
  await e.locator('#suphoras label').first().click();
  await cai(e);
  try {
    await e.evaluate(() => {
      document.getElementById('dlg').scrollTop = 0;
    });
    await e.locator('#dlg #ok').click();
    return await ve(e, '#ferro');
  } finally {
    await volta(e);
  }
});

await t.termina();
