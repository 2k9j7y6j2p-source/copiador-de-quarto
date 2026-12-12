// Injeta o userscript no contexto da página (equivalente ao @inject-into page do Tampermonkey).
// Corre em document_start, antes de a página abrir o WebSocket do jogo.
(() => {
  const src = chrome.runtime.getURL('assistente-de-construcao-core.user.js');
  if (document.querySelector(`script[data-cobratools="${src}"]`)) return;

  const script = document.createElement('script');
  script.src = src;
  script.async = false;
  script.dataset.cobratools = src;

  const parent = document.head || document.documentElement;
  if (parent) {
    parent.appendChild(script);
  } else {
    // Documento ainda sem <html> (raro): espera o primeiro nó.
    new MutationObserver((_m, obs) => {
      if (document.documentElement) {
        document.documentElement.appendChild(script);
        obs.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  }
})();
