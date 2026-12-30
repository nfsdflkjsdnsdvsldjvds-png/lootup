# Constants of MathUP

The bot and the game read these files once when they start. After a change on GitHub the page has it in a minute or two, and the bot restarts by itself in about three minutes. Until both have the same files, players see "MathUP is being updated".

A mistake (a missing comma, a wrong number, chances that don't add up) stops the start: Render keeps the old bot running and writes the file and the reason in its log. The game shows "being updated" until the mistake is fixed.

**Never put tokens or keys here.** This repository is public. They belong in Environment on Render.

| File | What is inside | Read by |
| --- | --- | --- |
| `settings.json` | prices, chances, limits, levels, rewards, times | bot and game |
| `gifts.json` | NFT collections, models, backdrops, rare models | bot and game |
| `prices.json` | prices to start with, until the market answers, and `models`: the model of the cheapest NFT of every collection | bot and game |
| `cases.json` | all cases: names, prizes, colors | bot and game |
| `texts.json` | texts of the game, `en` and `ru`. `inTelegram` replaces some of them inside Telegram | game |
| `documents.json` | terms (`agree`), privacy policy, rules for streamers (`stream`), task rules, fairness, questions. The terms come from `terms-of-service.md` and `terms-of-service.ru.md`; `null` skips a clause number | game |
| `bot.json` | bot name (`oldName` is the one before: the server works with both, so a change in @BotFather does not stop it), address of the game, first admins, limits, deposits in TON and NFTs | bot |
| `bot-texts.json` | texts of the bot. Keep the words in `{}` | bot |
| `posts.json` | the answer to /start and the posts for /post. Their pictures are one folder up, in `assets/` | bot |
| `bot.json`, `market` | seconds before an unused connection to Telegram is closed, requests from one address a minute, and the same for the game itself | bot |
| `bot.json`, `awakeMinutes` | the server asks its own address this often, so that the free plan of Render does not put it to sleep (it does after 15 minutes). At most 14, 0 lets it sleep | bot |
| `bot.json`, `saveAfterSeconds.prices` | seconds between two writings of the prices to the database while nobody plays. 21600 = 6 hours, so the database can sleep. 0 writes every change. The prices in the game are always the newest ones | bot |
| `gift-ids.json` | Telegram's numbers of the collections | bot |

## settings.json

| Key | Meaning |
| --- | --- |
| `prices.starUsd` | what one Star brings when it is withdrawn from the bot, in dollars. `/bot` on the server shows the rate Telegram has now |
| `prices.markup` | the shop's price above the market, 0.11 = 11%. Together with `sellRate` it makes an NFT in a case worth exactly its market price: (1 + 0.1111) × 0.9 = 1 |
| `prices.sellRate` | the price an NFT sells for, part of the shop's price |
| `topUp.brptPerStar` | Stars for one Star |
| `topUp.limits` | smallest and largest top-up, in Stars |
| `topUp.promoBonus` | percent on top with a promo code. The codes themselves are in `config.js` |
| `topUp.gram` | Gram (formerly TON) at the top-up. The bot reads the rate on Fragment. `starUsd`: the price of a Star in dollars there, for when Fragment does not answer. `stars`: Stars for 1 Gram in the browser demo |
| `../avatar.jpg` | the bot's profile picture. After a change the next deploy of the server puts it on the bot once; `/bot` says `avatar: set`. A picture set in @BotFather later stays |
| `cases.on` | `false`: there are no cases, neither on the page nor on the server. Everything about them stays in the files, `true` brings them back |
| `rocket.return` | what the rocket gives back on average, 0.95 = 95%. The page and the documents name this number too |
| `rocket.curve` | the height is y = 1 + x² / this number, x in seconds. Smaller is faster |
| `rocket.maxX` | at this multiplier the money is taken by itself |
| `rocket.maxWin` | the largest win of the rocket and the cow in Stars. NFTs in the stake may be worth half of it at most; a dear stake reaches it at a lower multiplier |
| `rocket.holdSeconds` | the winnings are paid as an NFT and Stars on top. After so many seconds a dearer NFT comes up |
| `rocket.bets` | smallest and largest stake in Stars. The largest win in Stars stakes is the largest stake times `maxX`, but not more than `maxWin` |
| `rocket.quickBets`, `autos` | the six buttons: three stakes and three multipliers for taking the money by itself |
| `cow.return` | what the cow gives back on average, 0.95 = 95% |
| `cow.ratios` | the three ratios q a player can choose: after n steps the multiplier is qⁿ, and every step after the first comes off with the chance 1 / q |
| `cow.maxX` | the last step is the last one whose qⁿ is not above this; there the money is taken by itself. Stakes are those of the rocket |
| `cases.topPrize` | the best prize is worth this many case prices |
| `cases.topChance` | its chance in percent |
| `cases.winShare` | percent of openings with a prize worth more than the case. A case may go down to 90% of it (36 of 40) when its prizes are very dear |
| `cases.averageReturn`, `maxReturn` | what a case returns on average, and the most it may return before it is hidden |
| `cases.cheapReturn` | the same average for the cheap cases (`cheap` in `cases.json`). There the NFTs get as much of the winning side as this allows |
| `cases.winSteps`, `winWeights`, `lossSteps`, `brptSteps`, `cheapBrpt` | the steps of the prizes as parts of the case price, and how the chances are shared |
| `cases.nftOnlyFrom` | from this price a case has only NFTs |
| `cases.pricedAt` | the rates at which the case prices in `cases.json` were set |
| `freeCase` | Stars needed once, days between openings, chance of the NFT and `[Stars, chance]`. All chances together are 100 |
| `upgrade.rate`, `fade` | the player's share of a fair chance: 0.95 pays x1.9 at 50%. `fade` lets it fall as the chance grows, 0 is off |
| `upgrade.maxChance`, `minChance`, `maxNfts` | limits of the wheel |
| `upgrade.quickButtons`, `multipliers` | three percentages and three multipliers, and the range for own multipliers |
| `levels` | `[level, Stars]` from low to high |
| `ownCases` | level needed, `[fewest, most]` NFTs, cases per player |
| `rewards` | share of a friend's top-up, and share of an opening for the author of a case |
| `withdrawals` | NFTs in one request, requests waiting at a time |
| `history` | operations kept per player |
| `times` | length of the animations in milliseconds |
| `casesShown` | cases of a group before "Show all" |
| `demo` | what a visitor has in the browser demo |

In `cases.json`, `single` holds cases with one collection: `mono` is a list of `[look, price multiple]`. `"Angel"` is a model, `"*Black"` a backdrop, `"#Paw"` a symbol, `null` is Stars. The same words work in `rareModels` in `gifts.json`. The multiples count until the server has looked at the market, see MARKET.md.

The chances under the prizes always come from these numbers, so players see what really counts. Some texts and the documents name numbers too (90%, 300 Stars, 7 days, 1%). When you change one of those, change the text as well.
