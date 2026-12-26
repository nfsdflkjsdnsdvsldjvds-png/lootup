// The start: first the data files (data.js), then the game (game.js). If something is missing, the player sees "being updated" and a button
(async () => {
  const stop = why => {
    console.error(why);
    const ru = /^(ru|uk|be|kk)/i.test(((window.Telegram && Telegram.WebApp.initDataUnsafe || {}).user || {}).language_code || navigator.language || ''), el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:99;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:24px;background:#000;color:#fff;text-align:center;font:600 17px/1.4 system-ui,sans-serif';
    el.innerHTML = `<div>${ru ? 'LootUp обновляется.<br>Попробуйте через минуту.' : 'LootUp is being updated.<br>Try again in a minute.'}</div><button type="button" style="border:0;border-radius:12px;padding:14px 28px;background:#eef0f4;color:#000;font:inherit">${ru ? 'Попробовать снова' : 'Try again'}</button>`;
    el.querySelector('button').onclick = () => location.replace(location.pathname + '?r=' + Date.now() + location.hash);
    document.body.append(el); try { Telegram.WebApp.ready(); } catch (e) {}
  };
  for (let i = 0; ; i++) {
    try {
      const raw = await (i ? LOOTUP_LOAD() : LOOTUP_FIRST), data = {};
      LOOTUP_FILES.forEach((n, k) => { data[n] = JSON.parse(raw[k]); });
      data.raw = raw.slice(0, 4).join(''); window.LOOTUP_DATA = data; break;   // the first four decide prices and chances
    } catch (e) { if (i > 2) return stop(e); await new Promise(ok => setTimeout(ok, 1500)); }
  }
  try { if (typeof TRUNKS === 'undefined') throw new Error('scripts/trunks.js did not load'); LOOTUP_RUN(); } catch (e) { stop(e); }
})();
