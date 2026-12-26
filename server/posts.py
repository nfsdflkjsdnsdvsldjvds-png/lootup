"""Pictures and texts the bot sends: the answer to /start and the posts an admin sends to all players with /post.

A new post: put a 1280 x 720 picture into the folder bot/ of the site and add it to POSTS.
"""
GAME = 'https://nfsdflkjsdnsdvsldjvds-png.github.io/lootup/'
FOOT = {'en': '18+. Test version: no real money or NFTs', 'ru': '18+. Тестовая версия: без настоящих денег и NFT'}
STOP = {'en': 'No more posts: /stop', 'ru': 'Не присылать такое: /stop'}

# picture, then for each language: headline, line in the frame, last line, button
HELLO = ('open.jpg', {
    'en': ('Open it. Upgrade it. Show it off.', '125 NFT collections. Every prize and its chance is shown before you open a case.', 'The Play button at the bottom left always opens the game. Questions? Just write here, support answers in this chat.', 'Play'),
    'ru': ('Открыл. Улучшил. Похвастался.', '125 коллекций NFT. Все призы и шансы видны до открытия кейса.', 'Кнопка «Играть» слева внизу всегда открывает игру. Есть вопрос? Напишите сюда, поддержка ответит в этом чате.', 'Играть')})
POSTS = [
    ('open.jpg', {
        'en': ('What’s in the trunk?', 'A rare NFT, a simple one or a handful of BRPC. All prizes and chances are written on the case.', 'One tap, and you know.', 'Open a case'),
        'ru': ('Что в сундуке?', 'Редкий NFT, NFT попроще или горсть BRPC. Все призы и шансы написаны на кейсе.', 'Один тап, и узнаете.', 'Открыть кейс')}),
    ('upgrade.jpg', {
        'en': ('From teddy to crown', 'You set the chance yourself. The dearer the prize, the lower the chance.', 'Only stake what you’re fine to lose.', 'Upgrade'),
        'ru': ('Был мишка, стала корона', 'Шанс вы выбираете сами. Чем дороже приз, тем ниже шанс.', 'Ставьте только то, с чем готовы расстаться.', 'Сделать апгрейд')}),
    ('free.jpg', {
        'en': ('Free. Every week.', 'Buy 300 BRPC or add any NFT once, and the Bare Minimum case opens for free every 7 days.', 'The alarm is already set.', 'Get the free case'),
        'ru': ('Бесплатно. Каждую неделю.', 'Купите один раз 300 BRPC или добавьте любой NFT, и кейс «Чем богаты» открывается бесплатно раз в 7 дней.', 'Будильник уже завели.', 'К бесплатному кейсу')}),
    ('own.jpg', {
        'en': ('Your case, your rules', 'Pick the NFTs, name the case and share the link. You get 1% of every opening by other players.', 'Available from level 3. An admin checks every case first.', 'Build a case'),
        'ru': ('Ваш кейс, ваши правила', 'Выберите NFT, придумайте название и поделитесь ссылкой. Вы получаете 1% с каждого открытия другими игроками.', 'Доступно с 3 уровня. Каждый кейс сначала проверяет админ.', 'Собрать кейс')}),
    ('top.jpg', {
        'en': ('The crown is still free', 'Every LootUp case has a top drop worth at least 4 times its price. Its chance is written right under it.', 'Somebody has to wear it.', 'Look at the cases'),
        'ru': ('Корона пока ничья', 'В каждом кейсе LootUp есть топ-дроп минимум в 4 раза дороже кейса. Его шанс написан прямо под ним.', 'Кому-то же она достанется.', 'К кейсам')}),
]


def caption(post, lang, stop=False):
    head, frame, last, _ = post[1][lang]
    return f'<b>{head}</b>\n<blockquote>{frame}</blockquote>\n{last}\n\n<i>{FOOT[lang]}' + (f'\n{STOP[lang]}' if stop else '') + '</i>'
