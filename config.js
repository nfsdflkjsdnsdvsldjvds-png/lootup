// LootUp settings. Edit this file, not index.html. Leave '' for anything you don't have yet.
window.LOOTUP_CONFIG = {
  // Link to your Mini App from @BotFather. Friends' links and shared cases use it.
  miniAppLink: 'https://t.me/LootUpGame',

  // Bloggers' promo codes. Each one gives the player +5% to a top-up, one time per player.
  // Add a new code in quotes after a comma: ['LOOT5', 'ANNA', 'MAX2027']
  promoCodes: ['LOOT5'],

  // Address of your market server, for example 'https://lootup-market.onrender.com' (how to get it: MARKET.md).
  // With it the game finds the model, the backdrop and the price of an NFT by itself, from Telegram Market inside the Telegram app
  giftApi: 'https://lootup-market.onrender.com',

  // Where the Support button goes. This link opens the chat with the bot, support answers there (how it works: MARKET.md)
  supportLink: 'https://t.me/LootUpGame?start=support',

  // Where players send NFT gifts for a top-up. It must be the account connected on /setup of the market server (assets/data/bot.json, deposits.nft.account)
  giftLink: 'https://t.me/LootUpAdmin',

  // Channel with top drops, for example 'https://t.me/your_channel'
  channelLink: '',

  // Shown in the documents section
  botName: '@LootUpGame',
  owner: '',

  // Only for a later live version with your own server
  storyApi: ''
};
