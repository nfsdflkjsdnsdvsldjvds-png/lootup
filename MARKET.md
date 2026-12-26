# Connect Telegram Market prices

The game can read an NFT's model, backdrop and lowest price by itself, and price every gift in the game, from the market inside the Telegram app. Only a signed-in Telegram account can see that market, so a small server does it. It only looks at prices. It never buys, sells or sends anything.

You need a computer, a phone and about 15 minutes. It is free.

1. **Take a spare Telegram account**, not your main one.
2. **Get two keys.** Open https://my.telegram.org with that account, choose **API development tools**, create an app with any name. Keep the page open: you need `api_id` and `api_hash`.
3. **Start the server.** Open https://render.com/deploy?repo=https://github.com/nfsdflkjsdnsdvsldjvds-png/lootup and sign in with GitHub. Paste `api_id` into `TG_API_ID` and `api_hash` into `TG_API_HASH`, then press **Deploy**. Wait for **Live**.
4. **Connect the account.** In Render open the service, then **Environment**, and copy `SETUP_KEY`. Open the server's address with `/setup` at the end, for example `https://lootup-market.onrender.com/setup`, and paste the key. Scan the code from the spare account: Telegram → Settings → Devices → Link Desktop Device.
5. **Save it.** Press **Copy**, go back to Render → **Environment**, add a variable named `TG_SESSION`, paste, press **Save**.
6. **Tell Claude the address**, for example `https://lootup-market.onrender.com`. It goes into `giftApi` in `config.js`.

Keep `api_hash`, `SETUP_KEY` and `TG_SESSION` secret. They belong only in Render: not on GitHub, not in a chat. If one leaks, open Telegram → Settings → Devices on the spare account and end the session.

## Good to know

- The price is the cheapest offer of the same model on Telegram Market right now, in Stars. A Black or Onyx Black backdrop counts instead, minus 10%.
- The player's own offer is ignored. If fewer than 3 others sell the same model, the collection's lowest price counts, so one seller can't set the price.
- The free server sleeps after 15 quiet minutes. The next check can take up to a minute.
- Check it: `https://YOUR-ADDRESS/?gift=durovsglasses-716` should show the model and prices.

---

# Как подключить цены Telegram Market

Игра сама определит модель, фон и цену NFT и возьмёт цены всех подарков с маркета внутри Telegram. Этот маркет видит только аккаунт Telegram, поэтому нужен маленький сервер. Он только смотрит цены, ничего не покупает, не продаёт и не отправляет.

Понадобятся компьютер, телефон и около 15 минут. Это бесплатно.

1. **Возьмите запасной аккаунт Telegram**, не основной.
2. **Получите два ключа.** Откройте https://my.telegram.org с этого аккаунта, выберите **API development tools**, создайте приложение с любым названием. Нужны `api_id` и `api_hash`.
3. **Запустите сервер.** Откройте https://render.com/deploy?repo=https://github.com/nfsdflkjsdnsdvsldjvds-png/lootup и войдите через GitHub. Вставьте `api_id` в `TG_API_ID`, `api_hash` в `TG_API_HASH`, нажмите **Deploy** и дождитесь **Live**.
4. **Подключите аккаунт.** В Render откройте сервис, раздел **Environment**, скопируйте `SETUP_KEY`. Откройте адрес сервера с `/setup` в конце и вставьте ключ. Отсканируйте код с запасного аккаунта: Telegram → Настройки → Устройства → Подключить устройство.
5. **Сохраните.** Нажмите **Copy**, вернитесь в Render → **Environment**, добавьте переменную `TG_SESSION`, вставьте и нажмите **Save**.
6. **Пришлите Claude адрес сервера**, например `https://lootup-market.onrender.com`. Он впишется в `giftApi` в `config.js`.

`api_hash`, `SETUP_KEY` и `TG_SESSION` держите в секрете: только в Render, не на GitHub и не в чатах.

## Players' own cases: who approves them / Кто одобряет кейсы игроков

A case built by a player can't be opened until an admin approves it. The player taps "Send for approval" and sends the message to your support chat. You open the link from the message, look at the case and tap "Approve", then "Send the link to the author". The server checks through Telegram that you really are an admin.

Admins: the Telegram account connected on /setup and the usernames in the line `ADMINS = ()` of `server/server.py`, for example `ADMINS = ('anna', 'max')`. `supportLink` in `config.js` must be a person or a group, because players can't write to a channel.

Кейс игрока нельзя открыть, пока его не одобрит админ. Игрок нажимает «Отправить на проверку» и отправляет сообщение в чат поддержки. Вы открываете ссылку из сообщения, смотрите кейс, нажимаете «Одобрить», затем «Отправить ссылку автору». Сервер через Telegram проверяет, что вы действительно админ.

Админы: аккаунт Telegram, подключённый на /setup, и юзернеймы в строке `ADMINS = ()` файла `server/server.py`. `supportLink` в `config.js` должен вести на человека или группу: в канал игроки писать не могут.
