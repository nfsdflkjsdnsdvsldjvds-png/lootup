# Connect the server

A small server keeps the game, reads prices from Getgems and checks NFT gifts through a signed-in Telegram account. Telegram says what an NFT is and whether it has arrived, all prices come from Getgems (see "Prices from Getgems"). The account never buys, sells or sends anything.

You need a computer, a phone and about 15 minutes. It is free.

1. **Take a spare Telegram account**, not your main one.
2. **Get two keys.** Open https://my.telegram.org with that account, choose **API development tools**, create an app with any name. Keep the page open: you need `api_id` and `api_hash`.
3. **Start the server.** Open https://render.com/deploy?repo=https://github.com/nfsdflkjsdnsdvsldjvds-png/lootup and sign in with GitHub. Paste `api_id` into `TG_API_ID` and `api_hash` into `TG_API_HASH`, then press **Deploy**. Wait for **Live**.
4. **Connect the account.** In Render open the service, then **Environment**, and copy `SETUP_KEY`. Open the server's address with `/setup` at the end, for example `https://lootup-market.onrender.com/setup`, and paste the key. Scan the code from the spare account: Telegram → Settings → Devices → Link Desktop Device.
5. **Save it.** Press **Copy**, go back to Render → **Environment**, add a variable named `TG_SESSION`, paste, press **Save**.
6. **Tell Claude the address**, for example `https://lootup-market.onrender.com`. It goes into `giftApi` in `config.js`.

Keep `api_hash`, `SETUP_KEY` and `TG_SESSION` secret. They belong only in Render: not on GitHub, not in a chat. If one leaks, open Telegram → Settings → Devices on the spare account and end the session.

## Good to know

- The free server would sleep after 15 quiet minutes, so it asks its own address every 10 (`awakeMinutes` in `bot.json`). Render's free plan has 750 hours a month for all free services together, and one that never sleeps takes up to 744: a second free service in the same workspace does not fit. `/bot` shows since when the server is awake.
- Check it: `https://YOUR-ADDRESS/?gift=durovsglasses-716` should show the model and the backdrop.

---

# Как подключить сервер

Маленький сервер ведёт игру, берёт цены с Getgems и проверяет NFT-подарки через аккаунт Telegram. Telegram говорит, что это за NFT и пришёл ли он, все цены идут с Getgems (раздел «Цены с Getgems»). Аккаунт ничего не покупает, не продаёт и не отправляет.

Понадобятся компьютер, телефон и около 15 минут. Это бесплатно.

1. **Возьмите запасной аккаунт Telegram**, не основной.
2. **Получите два ключа.** Откройте https://my.telegram.org с этого аккаунта, выберите **API development tools**, создайте приложение с любым названием. Нужны `api_id` и `api_hash`.
3. **Запустите сервер.** Откройте https://render.com/deploy?repo=https://github.com/nfsdflkjsdnsdvsldjvds-png/lootup и войдите через GitHub. Вставьте `api_id` в `TG_API_ID`, `api_hash` в `TG_API_HASH`, нажмите **Deploy** и дождитесь **Live**.
4. **Подключите аккаунт.** В Render откройте сервис, раздел **Environment**, скопируйте `SETUP_KEY`. Откройте адрес сервера с `/setup` в конце и вставьте ключ. Отсканируйте код с запасного аккаунта: Telegram → Настройки → Устройства → Подключить устройство.
5. **Сохраните.** Нажмите **Copy**, вернитесь в Render → **Environment**, добавьте переменную `TG_SESSION`, вставьте и нажмите **Save**.
6. **Пришлите Claude адрес сервера**, например `https://lootup-market.onrender.com`. Он впишется в `giftApi` в `config.js`.

`api_hash`, `SETUP_KEY` и `TG_SESSION` держите в секрете: только в Render, не на GitHub и не в чатах.

## Support inside the bot / Поддержка внутри бота

Players write to @MathUpGame. Every request becomes a topic with its own number in your private Telegram group, and the whole correspondence stays in that topic.

Setup, one time:

1. @BotFather → /mybots → @MathUpGame → API Token → copy it. Never show it to anyone, also not on a screenshot.
2. Render → lootup-market → Environment → Add variable. Key: `BOT_TOKEN`, value: the token. Choose "Save, rebuild, and deploy".
3. Create a private group in Telegram, add the other admins, turn on Topics in the group settings.
4. Open @MathUpGame from an admin account, press Start, tap "Add the bot to the group" and choose the group.

Check: https://lootup-market.onrender.com/bot must say `"support": "on"`. The owner sees the rest with `/server` in the bot: `group: ready`.

How to work: write in a topic, and the player gets the answer. A message that starts with `//` stays between the admins. "Close the request" ends it, the next message from the player opens a new one.

Admins: the Telegram account connected on /setup and the usernames in the line `admins` in `assets/data/bot.json`. If an admin changes their username, change it there too.

Игроки пишут в @MathUpGame. Каждое обращение становится темой со своим номером в вашей закрытой группе, вся переписка остаётся в этой теме.

Настройка, один раз:

1. @BotFather → /mybots → @MathUpGame → API Token → скопируйте. Никому его не показывайте, на скриншотах тоже.
2. Render → lootup-market → Environment → Add variable. Key: `BOT_TOKEN`, value: токен. Выберите «Save, rebuild, and deploy».
3. Создайте закрытую группу в Telegram, добавьте других админов, включите «Темы» в настройках группы.
4. Откройте @MathUpGame с аккаунта админа, нажмите «Старт», затем «Добавить бота в группу» и выберите группу.

Проверка: https://lootup-market.onrender.com/bot должен показать `"support": "on"`. Остальное владелец видит по команде `/server` в боте: `group: ready`.

Админы: аккаунт, подключённый на /setup, и юзернеймы в строке `admins` файла `assets/data/bot.json`. Если админ сменит юзернейм, его нужно поменять и там.

## The bot's chat: Play button, pictures and posts / Чат бота: кнопка «Играть», картинки и посты

The bot sets the Play button at the bottom left by itself and answers /start with a picture. To send a picture post to all players, write `/post` in the support group, choose a picture and tap "Send to all players". Players turn posts off with /stop. The list of players is in the file `lootup-players.json` in the group, don't delete it. Texts: `assets/data/posts.json`, pictures: the folder `assets/`.

By hand in @BotFather: /mybots → @MathUpGame → Bot Settings → Menu Button → send the address of the game, then the text of the button.

Бот сам ставит кнопку «Играть» слева внизу и отвечает на /start картинкой. Чтобы отправить пост всем игрокам, напишите `/post` в группе поддержки, выберите картинку и нажмите «Отправить всем игрокам». Игроки отключают посты командой /stop. Список игроков лежит в файле `lootup-players.json` в группе, не удаляйте его.

## Protection

- Keys and passwords are only in Render → Environment, never in this repository, which is public. If one has been shown to anybody, make a new one: `BOT_TOKEN` in @BotFather, the password of `DATABASE_URL` in the Neon console, `SETUP_KEY` in Render (the backup in the group can only be read with the old one, so save the game first).
- `/setup` exists only while no account is connected. To connect another account, delete `TG_SESSION` in Render → Environment.
- Limits: `market.requestsPerMinute` and `market.playsPerMinute` for one address, `players.actionsPerMinute` for one player, `players.messages` for messages to the bot.
- The page works only inside Telegram. `browserDemo: true` in `config.js` brings the demo in a normal browser back.
- `pip install pip-audit`, then `pip-audit -r server/requirements.txt` shows libraries with known holes.

## The game on the server

Inside Telegram every result, balance, item and withdrawal is decided and kept by this server (`game.py`). The page only shows it. In a normal browser the page stays a demo on the device.

- `core.js` holds the rules: how prizes and chances are counted. `python tools/core.py` makes it from `scripts/game.js` and `tools/rules.js`, so don't edit it by hand: change one of those two and run the program again. It comes from the page, so the chances a player sees are the ones that decide. Page and server must come from the same build: after an update players may see "MathUP is being updated" for a minute or two.
- **Payments are in Telegram Stars**, 1 Telegram Star = 1 Star in the game. TON and NFTs can be switched on, see "Deposits in TON and NFTs". The page asks the server for an invoice, Telegram takes the Stars and tells the server, and only then the Stars are credited and written to the database. They need `BOT_TOKEN`, no payment provider. After every start the server also reads Telegram's own list of payments and credits what is missing. After an approved withdrawal an admin sends the NFT by hand.
- `/refund @name` in the bot (owner only) lists a player's payments and gives the Stars back. Telegram requires an answer to `/paysupport`: the bot sends players to support.
- The data are in Postgres at Neon (`db.py`): balances, gifts, payments, and a ledger with every change of a balance. The server finds it through the environment variable `DATABASE_URL`: in Render, open the service, Environment, and paste the **pooled** address from the Neon console (Connect). It is a password, so never commit it.
- Without `DATABASE_URL` the server uses a SQLite file, `server/data/lootup.db` or the path in `LOOTUP_DB`. That is only for trying things out: on Render it is gone after every restart. `/bot` shows which one is in use.
- The database sleeps after five quiet minutes, and Neon's free plan counts the hours it is awake. So the server leaves it alone while nobody plays: prices are written with the actions of players, otherwise every `saveAfterSeconds.prices` (`bot.json`), and open deposits are kept in memory. Payments, deposits and everything players do are written at once.
- The server that has started last owns the data. An older one can't write any more, so don't start one on your computer with the real `DATABASE_URL` while people play. For tests make a branch: `neon checkout test --create`.
- `npm run build` checks that all files fit together, `npm start` runs the server here with the address from `.env.local`.
- The backup is `lootup-game.bin`, an encrypted file in the admins' Telegram group, saved a few seconds after a change. It is read only when the database has no players. Don't delete that message and don't change `SETUP_KEY`: without the key the file can't be read.

## The rocket

Every player launches a rocket of their own. Its height is y = 1 + x²/16, x in seconds, and y is the multiplier of the stake. Where it is gone is decided before the start: 0.95 / (1 − number), with the same provably fair number as everywhere else. So on average 95% comes back, whatever a player waits for.

- The page never hears where the rocket will be gone before the end. The server counts the time, and the moment counts when a request reaches it.
- What the stake has grown to is paid as the dearest NFT it is enough for, plus the rest in Stars. Every 2 seconds the next NFT comes up, meanwhile the Stars on top grow. All NFTs of a flight are chosen at the start, at the prices of that moment. If free Stars were in the stake, the NFT can't be withdrawn.
- A flight is in the database from its start. It ends by itself at the multiplier the player has set, also when the page is closed or the server restarts.
- Stakes, limits and the speed are in `rocket` in `assets/data/settings.json`. Test: `python tools/test_rocket.py`.

## NFTs as the stake

In the rocket and the cow the stake is Stars or up to `upgrade.maxNfts` NFTs. They count with the price they are sold for and leave the items at the start. If that price has changed since the page was drawn, nothing is staked and the page gets the new one. An NFT that can't be withdrawn makes the prize one that can't be withdrawn either. NFTs may be worth more than the largest stake in Stars, so one game never pays more than `rocket.maxWin`.

## The cow

The cow goes step by step along a geometric progression: after n steps the multiplier is qⁿ, and the player chooses q (1.25, 1.5 or 2). After every step the winnings can be taken, as an NFT and Stars on top like with the rocket. How far it gets is decided before the first step: as long as qⁿ is not above 0.95 / (1 − number), so 95% comes back wherever a player stops. The page never hears it before the end. It is drawn as a number line: every step is a hollow point with the NFT it pays inside, or the Stars while they are not enough for one. A walk stays in the database until the player ends it, and a request that comes twice makes one step. The test is in `tools/test_rocket.py`.

## Deposits in TON and NFTs

In the Mini App the top-up page has two tabs, Stars and NFT gift. The second one shows the price of a pasted link, notes the deposit and opens the chat with the account in `giftLink` (`config.js`). Gifts sent without this step are credited by hand.

Players can also write to the bot: `/price` or the link of an NFT shows its last sales on Getgems and what it is worth in Stars, `/deposit` starts a deposit. `/price` always works. Deposits are off until you change `deposits` in `assets/data/bot.json`:

| Key | Meaning |
| --- | --- |
| `ton.wallet` | the address of your TON wallet, `""` is off. Use a wallet of your own, not the deposit address of an exchange. Only the address, never the 24 words |
| `ton.min`, `max`, `minutes`, `buttons` | limits in TON, how long the rate is held, the amounts on the buttons |
| `nft.on`, `nft.account` | `true` accepts NFTs, and the username that gets them. It must be the account connected on `/setup`, otherwise NFT deposits stay closed. `/bot` on the server shows it |
| `nft.share` | 0.9 = the last sale minus 10% |
| `nft.minSales`, `saleDays`, `reviewOver` | with fewer sales, when the last one is older than this many days, or above this price in Stars, an admin has to agree: `/deposits number yes` |

**Before switching on:** Telegram's terms for bots say that digital goods may be sold only for Stars. TON and NFT deposits can cost you the bot and its Stars.

How it is proven that something has arrived: TON by the finished transaction on the blockchain with the comment of this deposit; an NFT by Telegram itself, asked through the connected account. The NFT must belong to that account now, and Telegram's own message about the transfer must be in the chat with this very player and newer than the deposit. Links and screenshots never count. Each transaction and each message counts once. NFTs sent to other admins can't be checked.

`TONCENTER_KEY` (optional, free from toncenter.com) allows more questions to the blockchain.

`/deposits` shows the latest deposits and TON that came without a known comment. Test: `python tools/test_deposits.py`.

## Prices from Getgems

Getgems counts first. It needs a key: open https://getgems.io/public-api, sign in with a TON wallet, buy access (10 GRAM a month, as of December 2026) and put the key into Render as `GETGEMS_KEY`. Without the key, or while Getgems doesn't answer, Telegram Market counts.

**Telegram Market** (needs only the account from /setup):

- The price in TON counts, not the one in Stars. In cases, items and upgrades an NFT counts the full price: the Stars a player pays for it, withdrawn from the bot, buy the same NFT. For deposits Telegram's commission is taken off, how much it is says Telegram itself (`ton_stargift_resale_commission_permille`). TON are turned into Stars at today's rate and `prices.starUsd`.
- For an NFT somebody wants to hand over: the lowest offer of the same model (of the backdrop when it is Black or Onyx Black), minus 10%. Then the history: when this NFT or one of the four cheapest of its kind was bought for less in the last `saleDays` days, that price counts. A purchase never raises the price, because it can be staged. With `minSales` other offers or fewer the lowest price of the collection counts and an admin has to agree.
- For the cases: the collections every hour, then their models, backdrops and symbols, all of one collection and kind in one question. When Telegram asks to wait, the look goes on afterwards, more slowly. `/prices?looks` shows every price, `/bot` how far the look is.

**With Getgems:**

- **Every hour while the server is awake**, and right after a start, `server/looks.py` reads the lowest offers of every model, backdrop and symbol. The cases, their chances and the upgrades follow them. After a restart it looks again. The upgrade has about 500 models as prizes (`rareModels` in `gifts.json`), so that there is one close to every chance. A model nobody sells at the moment is left out until somebody does.
- **For every NFT somebody wants to hand over** it asks for the latest finished sales at that moment. The last sale of the same model counts, minus 10%. With a Black or Onyx Black backdrop the last sale with that backdrop counts. Without a sale of the model it is the lower one of backdrop and collection, and an admin has to agree.
- **A sale can be staged** between two accounts of one person. So an admin also has to agree when the last sale is more than 10% above the lowest offer of the model, half above the sales before it, or three times the lowest price of the collection. Earlier sales of the very same NFT never count.
- A price of a whole collection that jumps more than 2.5 times counts only when the next look finds it again.
- A look that costs more than three times the number in the data files counts only when Telegram Market has a second offer close to it. Otherwise the number in the data files counts. Low prices count as they are.
- In every paid case 36 to 40% of the openings bring a prize worth more than the case. A case that would return more than 86% on average hides until prices settle: an NFT costs the bot what it counts in the case, and friends and promo codes take up to 10% more.
- `/bot` on the server shows the time of the last look and collections that Getgems doesn't have.

Test: `python tools/test_looks.py` and `python tools/test_telegram.py`.

`python tools/check_prices.py --wait` wakes the server, waits until it has read the whole market and checks every price in the cases. It changes nothing.

## Scripts of the page / Скрипты страницы

`index.html` holds only the layout and styles. The scripts are in `scripts/`:

- `data.js` starts loading the JSON files from `assets/data/`
- `trunks.js` has the pictures of the cases
- `game.js` is the whole game: rules, screens, animations, sounds
- `start.js` waits for the data and starts the game

After a change in `scripts/` run `python tools/core.py` and commit all files it changes.

В `index.html` остались только разметка и стили, скрипты лежат в `scripts/`. После изменений в них запустите `python tools/core.py` и закоммитьте все изменённые файлы.

## Constants / Константы

Prices, chances, cases, texts, limits and the list of first admins are in JSON files in `assets/data/`. The bot and the game load them when they start. What each file and key does: [assets/data/README.md](assets/data/README.md).

Цены, шансы, кейсы, тексты, лимиты и список первых админов лежат в JSON-файлах в папке `assets/data/`. Бот и игра загружают их при запуске. Описание: [assets/data/README.md](assets/data/README.md).

## Admin rights

| Level | Can do |
| --- | --- |
| owner | everything, gives and takes rights. It is the Telegram account connected on `/setup` |
| admin | approves withdrawals, blocks players, adds Stars, sends posts |
| support | answers players and looks at their balance |

1. Open @MathUpGame from the account that should have rights and press Start.
2. Send `/admin`. The bot shows the level and the commands.
3. The owner gives rights with `/addadmin @name` or `/addadmin @name support` and takes them away with `/removeadmin @name`.

Commands work in the chat with the bot and in the admins' group. In a player's topic `/player`, `/give 500`, `/block` work without a name.

Stars from `/give` are free Stars. The game counts it apart from paid Stars and spends the paid part first. An NFT that was bought, won or upgraded with free Stars can be played and sold (which gives free Stars back), but not withdrawn. `/player` shows how much of a balance and how many NFTs come from admins. Stars given before December 28, 2026 is not marked.

## Withdrawals

The bot makes one topic in the admins' group, "Выводы", and posts every withdrawal there: the number of the request, the amount in Stars (the price of the NFT in the game, 90% of the shop price), the NFTs and the player. The NFTs are frozen. "Start sending" locks the request, so the player can't cancel any more, and only then the message shows who the NFT goes to. Send it by hand, within 24 hours, and press "Sent" to close the request. "Give back" (before the start) and "Couldn't send" (after it) return the NFTs to the player. A Reply to such a message goes to the player. `/gifts` shows all NFTs players have now.
