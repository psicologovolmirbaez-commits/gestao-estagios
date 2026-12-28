// Roda antes da página aparecer: aplica o tema e o tamanho do menu e impede que outro site abra este dentro de uma moldura.
try {
  if (localStorage.tema === 'escuro') document.documentElement.dataset.tema = 'escuro';
  if (localStorage.menu === 'min') document.documentElement.dataset.menu = 'min';
} catch (_) {
  /* sem armazenamento */
}
if (window.top !== window.self) {
  document.documentElement.hidden = true;
  document.documentElement.style.display = 'none';
  throw new Error('Este site não abre dentro de outra página.');
}
