// Mostra a versão do manifest no popup.
const el = document.getElementById('ver');
if (el) el.textContent = chrome.runtime.getManifest().version;
