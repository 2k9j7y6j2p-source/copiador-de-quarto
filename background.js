// Service worker mínimo: guarda a versão instalada e abre a página de instruções na primeira instalação.
chrome.runtime.onInstalled.addListener((details) => {
  chrome.storage.local.set({ versao: chrome.runtime.getManifest().version });
  if (details.reason === 'install') {
    chrome.tabs.create({ url: 'https://cobritabot.shardweb.app/assistente' });
  }
});
