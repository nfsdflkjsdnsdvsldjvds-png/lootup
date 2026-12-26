// The constants of the game (prices, chances, cases, texts) are in JSON files, see assets/data/README.md. They start loading before the rest of the page
window.LOOTUP_FILES = ['settings', 'gifts', 'prices', 'cases', 'texts', 'documents'];
window.LOOTUP_LOAD = () => Promise.all(LOOTUP_FILES.map(n => fetch('assets/data/' + n + '.json', { cache: 'no-cache' }).then(r => r.ok ? r.text() : Promise.reject(new Error(n + ' ' + r.status)))));
window.LOOTUP_FIRST = LOOTUP_LOAD(); LOOTUP_FIRST.catch(() => {});
