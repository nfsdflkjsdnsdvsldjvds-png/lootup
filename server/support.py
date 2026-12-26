"""Support inside the bot. Players write to @LootUpGame, admins answer in a private Telegram group with topics.

Every request is a topic of its own with its own number, and the whole correspondence stays there: what the player wrote, who answered, what was decided.
Admins just write in the topic, the bot passes it on. A message that starts with // stays between the admins.
Nothing is stored on this server, so a restart loses nothing:
  the number of a request      the number of its topic
  the player of a topic        the name it was created with, and the first line of the player's messages
  the open request of a player the message the bot pinned in the player's chat
  the group                    the end of the address where Telegram sends new messages
  who gets posts               a file in the group, its message is in the same address
  the game's data              another file there, encrypted, see game.py
  the topic "Выводы"           one topic for all withdrawals, its number is in the same address
Admins also have commands, /admin lists them (game.py). Rights: owner, admin, support. Someone with "support" only answers players.
The bot also answers /start with a picture, sets the Play button and sends posts to all players when an admin asks for it with /post (texts: posts.py).
Setting: BOT_TOKEN from @BotFather, as an environment variable. Never put it into this file or on GitHub.
"""
import asyncio, base64, json, logging, os, re, time
from collections import OrderedDict, defaultdict, deque
from datetime import datetime, timezone

from aiohttp import ClientSession, ClientTimeout, FormData

from game import COMMANDS, RANK, TEXT as ADMIN
from posts import GAME, HELLO, POSTS, caption

log = logging.getLogger('support')
SHAPE = r'\d{5,20}:[A-Za-z0-9_-]{30,}'


def find_token(text):
    """The token even when it was pasted with quotes, spaces or the whole message from @BotFather around it"""
    x = re.search(r'(?<!\d)' + SHAPE, text) or re.fullmatch(SHAPE, re.sub(r'[\s\u200b-\u200f\u2060\ufeff]', '', text))
    return x[0] if x else text.strip()


def what_is_wrong(text):
    """A hint for the owner. It never repeats any part of the value"""
    if len(text) > 100:
        return 'this is a long text, maybe TG_SESSION'
    if re.fullmatch(r'@?[A-Za-z]\w*', text) and text.lower().endswith(('bot', 'game', 'token')):
        return 'this is a name'
    if re.fullmatch(r'\d{5,20}:?', text):
        return 'only the numbers before the colon are there'
    if re.fullmatch(r':?[A-Za-z0-9_-]{30,}', text):
        return 'the numbers and the colon at the beginning are missing, or this is another key'
    if re.match(r'\d{5,20}:', text):
        return 'the end is missing'
    return 'copy it again from @BotFather'


TOKEN = find_token(os.environ.get('BOT_TOKEN', ''))
ADDRESS = os.environ.get('RENDER_EXTERNAL_URL', '').strip().rstrip('/')
CASE = r'c_\w{1,20}_\d[0-9a-z]{6,24}_[A-Za-z0-9_-]{0,120}'
SAVE = 15                   # seconds between a change of the player list and its saving
MANY, SPAN = 15, 300        # messages from one player in this many seconds
MEDIA = ('photo', 'video', 'animation', 'audio', 'document', 'voice')      # can carry a caption

CONTENT = ('text', 'sticker', 'video_note', 'location', 'contact') + MEDIA     # what an admin's answer can be

# The commands of the admins as the bot's menu shows them
HINT = {
    'en': {'admin': 'My rights and commands', 'player': 'About a player: @name', 'stats': 'Players and games', 'give': 'Test BRPC: @name 500', 'block': 'Block a player: @name', 'unblock': 'Unblock a player: @name', 'admins': 'Who has rights', 'addadmin': 'Give rights: @name', 'removeadmin': 'Take rights away: @name', 'money': 'Test income and shares', 'split': 'Set shares: @a 50 @b 50', 'forget': 'Delete a player’s data: @name', 'gifts': 'All NFTs players have now'},
    'ru': {'admin': 'Мои права и команды', 'player': 'Об игроке: @ник', 'stats': 'Игроки и игры', 'give': 'Тестовые BRPC: @ник 500', 'block': 'Заблокировать игрока: @ник', 'unblock': 'Разблокировать игрока: @ник', 'admins': 'У кого есть права', 'addadmin': 'Дать права: @ник', 'removeadmin': 'Забрать права: @ник', 'money': 'Тестовый доход и доли', 'split': 'Задать доли: @a 50 @b 50', 'forget': 'Удалить данные игрока: @ник', 'gifts': 'Все NFT, которые сейчас у игроков'}
}
TEXT = {
    'en': {
        'play': 'Play', 'off': 'Okay, no more posts. You can turn them on again with /start.',
        'about': 'Open NFT cases, upgrade your NFTs and build your own cases. Every prize and its chance is shown in advance.\n\nSimulator: no real money or NFTs. 18+', 'short': 'NFT cases and upgrades with open chances. Simulator, 18+',
        'c_start': 'Open LootUp', 'c_support': 'Ask support', 'c_stop': 'No more posts', 'c_terms': 'Terms',
        'p_send': 'Send to all players ({n})', 'p_next': 'Another picture', 'p_none': 'Nobody has started the bot yet, so there is no one to send this to.', 'p_go': 'Sending to {n} players…', 'p_done': 'Sent to {a} players. Not delivered: {b}.', 'p_busy': 'A post is being sent right now.', 'p_wait': 'The player list isn’t loaded yet. Try again in a minute.', 'p_where': 'Send /post in the support group.',
        'list': 'Players who get posts: {n}. The bot keeps the list in this file, please don’t delete it. {d}',
        'ask': 'Write your question in this chat. You can add a screenshot. Support will answer here.\n\nNever send passwords, login codes or seed phrases. We don’t ask for them.',
        'closed': 'Support isn’t available right now. Please try again later.',
        'many': 'That’s a lot of messages. Please wait a few minutes.',
        'opened': 'Your request #{n} is open. Everything you write here goes to support, and the answer comes to this chat.',
        'case': 'Request #{n}: your case “{c}” is with support now. The answer will come here.',
        'again': 'Your request #{n} is open again. Write here, support will answer in this chat.',
        'end': 'Your request #{n} is closed. If you have another question, just write here.',
        'from': 'Support, request #{n}', 'num': '#{n}',
        'yes': 'Your case “{c}” is approved. Open it with the button below, and it is published.', 'open': 'Open my case',
        'no': 'Your case “{c}” wasn’t approved. To find out why, write here.',
        'check': 'Case to check: “{c}”', 'title': 'Case “{c}”', 'look': 'Look at the case', 'ok': 'Approve', 'reject': 'Reject', 'take': 'Remove from the profile', 'back': 'Give back', 'done': 'Approved ✓', 'end_it': 'Close the request',
        'lost': 'Not delivered. The player has blocked the bot or has never started it.',
        'who': 'I don’t know which player this is for. Write in the topic without Reply, or reply to a message that starts with #u.',
        'told': 'Approved by {a}. The player got the link.', 'toldno': 'Rejected by {a}. The player got a message.', 'ended': 'Closed by {a}.',
        'game': 'Case “{c}” was approved in the game by {a}.', 'nocase': 'Open the case and approve it there.',
        'link': 'The player can’t be reached here. The link for the player:',
        'admin': 'Your LootUp rights: {l}. Send /admin to see what you can do. Requests from players come to your support group, each one in its own topic.', 'admin_new': 'Your LootUp rights: {l}. One step is left: a group for requests.\n\n1. Create a private Telegram group and add the other admins.\n2. In the group settings turn on Topics.\n3. Tap the button below and choose this group.', 'add': 'Add the bot to the group',
        'ready': 'Support works here now. Every request gets its own topic with a number.\n\nTo answer, write in the topic. A message that starts with // stays between the admins. To finish, tap “Close the request” or close the topic.\n\nTo send a picture post to all players, write /post.',
        'topics': 'Turn on Topics in the settings of this group, then send /start@{b} here.', 'rights': 'Make me an admin of this group with the right “Manage topics”, then send /start@{b} here.'},
    'ru': {
        'play': 'Играть', 'off': 'Хорошо, постов больше не будет. Включить снова: /start.',
        'about': 'Открывайте NFT-кейсы, улучшайте свои NFT и собирайте свои кейсы. Все призы и шансы видны заранее.\n\nСимулятор: без настоящих денег и NFT. 18+', 'short': 'NFT-кейсы и апгрейды с открытыми шансами. Симулятор, 18+',
        'c_start': 'Открыть LootUp', 'c_support': 'Написать в поддержку', 'c_stop': 'Не присылать посты', 'c_terms': 'Условия',
        'p_send': 'Отправить всем игрокам ({n})', 'p_next': 'Другая картинка', 'p_none': 'Бота ещё никто не запускал, отправлять некому.', 'p_go': 'Отправляю игрокам: {n}…', 'p_done': 'Отправлено игрокам: {a}. Не доставлено: {b}.', 'p_busy': 'Пост сейчас уже отправляется.', 'p_wait': 'Список игроков ещё не загружен. Попробуйте через минуту.', 'p_where': 'Отправьте /post в группе поддержки.',
        'list': 'Игроков, которые получают посты: {n}. Бот хранит список в этом файле, не удаляйте его, пожалуйста. {d}',
        'ask': 'Напишите свой вопрос в этот чат. Можно приложить скриншот. Поддержка ответит здесь.\n\nНикогда не присылайте пароли, коды входа и seed-фразы. Мы их не просим.',
        'closed': 'Поддержка сейчас недоступна. Попробуйте позже.',
        'many': 'Слишком много сообщений. Подождите несколько минут.',
        'opened': 'Ваше обращение №{n} открыто. Всё, что вы напишете сюда, увидит поддержка. Ответ придёт в этот чат.',
        'case': 'Обращение №{n}: ваш кейс «{c}» отправлен в поддержку. Ответ придёт сюда.',
        'again': 'Ваше обращение №{n} снова открыто. Пишите сюда, поддержка ответит в этом чате.',
        'end': 'Ваше обращение №{n} закрыто. Если появится другой вопрос, просто напишите сюда.',
        'from': 'Поддержка, обращение №{n}', 'num': '№{n}',
        'yes': 'Ваш кейс «{c}» одобрен. Откройте его кнопкой ниже, и он будет опубликован.', 'open': 'Открыть мой кейс',
        'no': 'Ваш кейс «{c}» не одобрен. Чтобы узнать почему, напишите сюда.',
        'check': 'Кейс на проверку: «{c}»', 'title': 'Кейс «{c}»', 'look': 'Посмотреть кейс', 'ok': 'Одобрить', 'reject': 'Отклонить', 'take': 'Убрать из профиля', 'back': 'Вернуть игроку', 'done': 'Одобрен ✓', 'end_it': 'Закрыть обращение',
        'lost': 'Не доставлено. Игрок заблокировал бота или ни разу его не запускал.',
        'who': 'Не понимаю, какому игроку это отправить. Напишите в теме без ответа на сообщение или ответьте на сообщение, которое начинается с #u.',
        'told': 'Одобрено: {a}. Игрок получил ссылку.', 'toldno': 'Отклонено: {a}. Игрок получил сообщение.', 'ended': 'Закрыто: {a}.',
        'game': 'Кейс «{c}» одобрен в игре: {a}.', 'nocase': 'Откройте кейс и одобрите его там.',
        'link': 'Написать игроку отсюда нельзя. Ссылка для игрока:',
        'admin': 'Ваши права в LootUp: {l}. Отправьте /admin, чтобы увидеть, что вы можете. Обращения игроков приходят в вашу группу поддержки, каждое в свою тему.', 'admin_new': 'Ваши права в LootUp: {l}. Остался один шаг: группа для обращений.\n\n1. Создайте закрытую группу в Telegram и добавьте других админов.\n2. В настройках группы включите «Темы».\n3. Нажмите кнопку ниже и выберите эту группу.', 'add': 'Добавить бота в группу',
        'ready': 'Поддержка теперь работает здесь. Каждое обращение получает свою тему с номером.\n\nЧтобы ответить, пишите в теме. Сообщение, которое начинается с //, видят только админы. Чтобы закончить, нажмите «Закрыть обращение» или закройте тему.\n\nЧтобы отправить пост с картинкой всем игрокам, напишите /post.',
        'topics': 'Включите «Темы» в настройках этой группы и отправьте сюда /start@{b}.', 'rights': 'Сделайте меня админом группы с правом «Управление темами» и отправьте сюда /start@{b}.'},
}


class Refused(Exception):
    """Telegram did not do what the bot asked for"""


class Later(Exception):
    """Not possible right now: Telegram sends the message again a little later"""


def lang_of(user):
    return 'ru' if re.match(r'ru|uk|be|kk', str(user.get('language_code') or ''), re.I) else 'en'


def head(user):
    """The first line of every message to the admin. The number in it says who gets the reply, the last word is the player's language"""
    name = ' '.join(f"{user.get('first_name') or ''} {user.get('last_name') or ''}".split())[:64]
    return f"#u{int(user['id'])} {name}" + (f" @{user['username']}" if user.get('username') else '') + ' ' + lang_of(user).upper()


def sign_of(user):
    return '@' + user['username'] if user.get('username') else ' '.join(str(user.get('first_name') or 'admin').split())[:40]


def size(text):
    return len(text.encode('utf-16-le')) // 2          # Telegram counts this way


def case_name(code):
    raw = code.split('_', 3)[3]
    try:
        name = base64.urlsafe_b64decode(raw + '=' * (-len(raw) % 4)).decode()
    except ValueError:
        name = ''
    return ' '.join(re.sub(r'[^\w &.,!?+-]', '', name).split())[:30] or '?'


class Support:
    def __init__(self, market, approval, secret, name, game, token=TOKEN, address=ADDRESS):
        self.market, self.approval, self.secret, self.name, self.game, self.token, self.address = market, approval, secret, name, game, token, address
        self.box = 0                                         # the message with the game's data
        self.outs = 0                                        # the topic with all withdrawals
        game.support = self
        self.state = 'starting' if token else 'off: no BOT_TOKEN'
        self.id = self.group = 0
        self.web, self.lang, self.lock, self.started = None, 'ru', asyncio.Lock(), asyncio.Event()       # lang: the language of the admins
        self.seen, self.count, self.asked = OrderedDict(), defaultdict(deque), {}
        self.people, self.file, self.loaded, self.dirty, self.saver, self.sending, self.pics = {}, 0, False, False, None, None, {}   # player: language, or '' for no posts
        self.open, self.topics = OrderedDict(), OrderedDict()            # player: (request, pinned message); request: player. Only to ask Telegram less often

    @property
    def on(self):
        return self.state == 'on'

    async def api(self, method, **data):
        """One request to the Bot API. The address holds the token, so errors are never passed on or logged as they are"""
        try:
            if self.web is None:
                self.web = ClientSession(timeout=ClientTimeout(total=20))
            async with self.web.post(f'https://api.telegram.org/bot{self.token}/{method}', json=data) as a:
                d = await a.json(content_type=None)
        except Exception as e:
            log.warning('%s: %s', method, type(e).__name__)
            raise Refused('no answer') from None
        if not isinstance(d, dict) or not d.get('ok'):
            if isinstance(d, dict) and d.get('error_code') == 429:
                raise Later
            raise Refused(str(d.get('description', ''))[:120] if isinstance(d, dict) else 'no answer')
        return d['result']

    async def upload(self, method, name, raw, kind='application/json', **data):
        """A request with a file"""
        form = FormData()
        for k, v in data.items():
            form.add_field(k, v if isinstance(v, str) else json.dumps(v))
        form.add_field('file', raw, filename=name, content_type=kind)
        try:
            async with self.web.post(f'https://api.telegram.org/bot{self.token}/{method}', data=form) as a:
                d = await a.json(content_type=None)
        except Exception as e:
            log.warning('%s: %s', method, type(e).__name__)
            raise Refused('no answer') from None
        if not d.get('ok'):
            raise Refused(str(d.get('description', ''))[:120])
        return d['result']

    async def download(self, file_id):
        path = (await self.api('getFile', file_id=file_id))['file_path']
        try:
            async with self.web.get(f'https://api.telegram.org/file/bot{self.token}/{path}') as a:
                return await a.read() if a.status == 200 else b''
        except Exception as e:
            log.warning('download: %s', type(e).__name__)
            raise Refused('no answer') from None

    async def read_file(self, _, caption):
        """The game's data from the group. A changed caption brings the message back together with its file. Empty when there is none"""
        if not self.box:
            return b''
        try:
            m = await self.api('editMessageCaption', chat_id=self.group, message_id=self.box, caption=caption)
        except Refused as e:
            if 'not found' not in str(e) and "can't be edited" not in str(e):
                raise
            log.error('The message with the game’s data is gone')
            self.box = 0
            return b''
        raw = await self.download(m['document']['file_id'])
        if not raw:
            raise Refused('empty')
        return raw

    async def write_file(self, _, name, raw, caption):
        if self.box:
            try:
                await self.upload('editMessageMedia', name, raw, 'application/octet-stream', chat_id=self.group, message_id=self.box, media={'type': 'document', 'media': 'attach://file', 'caption': caption})
                return
            except Refused as e:
                if 'not found' not in str(e):
                    raise
        self.box = (await self.upload('sendDocument', name, raw, 'application/octet-stream', chat_id=self.group, document='attach://file', caption=caption, disable_notification=True))['message_id']
        await self.listen()

    async def attempt(self, method, **data):
        """For things that are nice to have"""
        try:
            return await self.api(method, **data)
        except (Refused, Later):
            return None

    async def listen(self):
        """Tells Telegram where to send new messages. The address also remembers the group"""
        await self.api('setWebhook', url=f'{self.address}/bot' + (f'?g={self.group}' + (f'&f={self.file}' if self.file else '') + (f'&d={self.box}' if self.box else '') + (f'&w={self.outs}' if self.outs else '') if self.group else ''), secret_token=self.secret, allowed_updates=['message', 'callback_query', 'my_chat_member'])

    async def start(self):
        try:
            await self.begin()
        finally:
            self.started.set()

    async def begin(self):
        if not self.token:
            return
        if not re.fullmatch(SHAPE, self.token):
            self.state = 'off: BOT_TOKEN is not a bot token, ' + what_is_wrong(self.token)
            return
        if not self.address.startswith('https://') or not self.secret:
            self.state = 'off: no address or SETUP_KEY'
            return
        for pause in (2, 5, 10, 30, 60, 0):
            try:
                me = await self.api('getMe')
                if str(me.get('username', '')).lower() != self.name.lower():
                    self.state = f'off: BOT_TOKEN belongs to another bot, not to @{self.name}'
                    return
                now = (await self.api('getWebhookInfo')).get('url', '')
                if now and now.split('?')[0] != self.address + '/bot':          # another program's address is left alone
                    self.state = 'off: another program already answers in this bot'
                    return
                g, x = re.search(r'[?&]g=(-\d+)(?:&|$)', now), re.search(r'&f=(\d+)(?:&|$)', now)
                y, w = re.search(r'&d=(\d+)(?:&|$)', now), re.search(r'&w=(\d+)(?:&|$)', now)
                self.group, self.file, self.box, self.outs = int(g[1]) if g else 0, int(x[1]) if g and x else 0, int(y[1]) if g and y else 0, int(w[1]) if g and w else 0
                await self.listen()
                self.id = self.market.bot = me['id']
                self.state = 'on'
                log.info('Support works in @%s', self.name)
                await self.dress()
                await self.load()
                await self.try_shelf()
                return
            except (Refused, Later) as e:
                self.state = 'off: ' + ('BOT_TOKEN is not valid' if str(e) in ('Unauthorized', 'Not Found') else 'Telegram did not answer')
                await asyncio.sleep(pause)

    async def close(self):
        if self.saver:
            self.saver.cancel()
        if self.dirty:
            try:
                await asyncio.wait_for(self.save(), 5)
            except Exception:
                pass
        if self.web:
            await self.web.close()

    # ------------------------------------------------------------ how the bot looks
    async def dress(self):
        """The Play button at the bottom left, the text before the first Start and the commands. Texts somebody has already written in @BotFather stay"""
        await self.attempt('setChatMenuButton', menu_button=self.menu('en'))
        now = [str(((await self.attempt(f'getMy{x}')) or {k: '?'}).get(k) or '') for x, k in (('Description', 'description'), ('ShortDescription', 'short_description'))]
        long_, short = [not x or re.search(r'(Demo|Test version).*18\+', x) for x in now]      # empty until now, or the text this program wrote while it was a demo
        for code in ('', 'ru', 'uk', 'be', 'kk'):
            t, more = TEXT['ru' if code else 'en'], {'language_code': code} if code else {}
            if long_:
                await self.attempt('setMyDescription', description=t['about'], **more)
            if short:
                await self.attempt('setMyShortDescription', short_description=t['short'], **more)
            await self.attempt('setMyCommands', commands=[{'command': c, 'description': t['c_' + c]} for c in ('start', 'support', 'terms', 'stop')], scope={'type': 'all_private_chats'}, **more)

    def menu(self, lang):
        return {'type': 'web_app', 'text': TEXT[lang]['play'], 'web_app': {'url': GAME}}

    async def post(self, chat, post, lang, stop=False, buttons=None):
        """A picture with a text and a button that opens the game"""
        rows = buttons or [[{'text': post[1][lang][3], 'web_app': {'url': GAME}, 'style': 'danger'}]]
        text, name = caption(post, lang, stop), post[0]
        try:
            m = await self.api('sendPhoto', chat_id=chat, photo=self.pics.get(name) or GAME + 'bot/' + name, caption=text, parse_mode='HTML', reply_markup={'inline_keyboard': rows})
            if m.get('photo'):
                self.pics[name] = m['photo'][-1]['file_id']      # Telegram has the picture now, no need to fetch it again
        except Refused as e:
            if 'photo' not in str(e).lower() and 'file' not in str(e).lower() and 'http' not in str(e).lower() and 'web' not in str(e).lower():
                raise
            await self.api('sendMessage', chat_id=chat, text=text, parse_mode='HTML', reply_markup={'inline_keyboard': rows})

    # ------------------------------------------------------------ who gets posts
    def know(self, user, lang=None):
        """Remembers a player. lang '' means no posts"""
        uid, lang = str(user['id']), lang_of(user) if lang is None else lang
        if self.people.get(uid) != lang:
            self.people[uid] = lang
            self.changed()

    def forget(self, uid):
        if self.people.pop(str(uid), None) is not None:
            self.changed()

    def changed(self):
        self.dirty = True
        if not self.saver or self.saver.done():
            self.saver = asyncio.create_task(self.later())

    async def later(self):
        await asyncio.sleep(SAVE)
        try:
            await self.save()
        except (Refused, Later) as e:
            log.warning('The player list was not saved: %s', e)

    def about_list(self):
        return TEXT[self.lang]['list'].format(n=len([1 for v in self.people.values() if v]), d=datetime.now(timezone.utc).strftime('%d.%m %H:%M:%S'))

    async def load(self):
        """Reads the list back after a restart. Without it nothing is written, so a failure can't empty the list"""
        if self.loaded or not self.group:
            return
        if self.file:
            try:                                             # a changed caption brings the message back together with its file
                m = await self.api('editMessageCaption', chat_id=self.group, message_id=self.file, caption=self.about_list())
                old = json.loads(await self.download(m['document']['file_id']))
                self.people = {**{str(k): v for k, v in old.items() if v in ('en', 'ru', '')}, **self.people}
            except Refused as e:
                if 'not found' not in str(e) and "can't be edited" not in str(e):
                    log.warning('The player list was not loaded: %s', e)
                    return
                self.file = 0                                # somebody deleted the message
            except (Later, ValueError, KeyError, TypeError) as e:
                log.warning('The player list was not loaded: %s', type(e).__name__)
                return
        self.loaded = True

    async def save(self):
        await self.load()
        if not self.loaded or not self.dirty or not self.group:
            return
        raw, self.dirty = json.dumps(self.people).encode(), False
        try:
            if self.file:
                try:
                    await self.upload('editMessageMedia', 'lootup-players.json', raw, chat_id=self.group, message_id=self.file, media={'type': 'document', 'media': 'attach://file', 'caption': self.about_list()})
                    return
                except Refused as e:
                    if 'not found' not in str(e):
                        raise
            self.file = (await self.upload('sendDocument', 'lootup-players.json', raw, chat_id=self.group, document='attach://file', caption=self.about_list(), disable_notification=True))['message_id']
            await self.listen()
        except (Refused, Later):
            self.dirty = True
            raise

    # ------------------------------------------------------------ posts to all players
    async def offer(self, chat, i, lang):
        t = TEXT[lang]
        n = len([1 for v in self.people.values() if v])
        await self.post(chat, POSTS[i], lang, True, [[{'text': POSTS[i][1][lang][3], 'url': self.app()}], [{'text': t['p_send'].format(n=n), 'callback_data': f's:{i}', 'style': 'success'}], [{'text': t['p_next'], 'callback_data': f'n:{(i + 1) % len(POSTS)}'}]])

    async def send_all(self, chat, i, lang):
        """One post to every player, slowly enough for Telegram"""
        good = bad = 0
        for uid, theirs in list(self.people.items()):
            if not theirs:
                continue
            for _ in range(5):
                try:
                    await self.post(int(uid), POSTS[i], theirs, True)
                    good += 1
                    break
                except Later:
                    await asyncio.sleep(5)
                except Refused as e:
                    bad += 1
                    if 'blocked' in str(e) or 'deactivated' in str(e) or 'chat not found' in str(e):
                        self.forget(uid)
                    break
            else:
                bad += 1
            await asyncio.sleep(.05)
        log.info('A post was sent: %s, not delivered: %s', good, bad)
        await self.attempt('sendMessage', chat_id=chat, text=TEXT[lang]['p_done'].format(a=good, b=bad))

    async def is_admin(self, user, least='support'):
        return RANK[await self.game.level(user)] >= RANK[least]

    async def greet(self, uid, text, role):
        """Rights were given or taken away: the person hears about it, and the commands in their chat with the bot change"""
        lang = self.game.players.get(str(uid), {}).get('l') or 'en'
        if text:
            await self.attempt('sendMessage', chat_id=int(uid), text=text.format(l=ADMIN[lang][role]))
        await self.commands(int(uid), lang, role)

    async def commands(self, uid, lang, role):
        scope = {'type': 'chat', 'chat_id': uid}
        if not role:
            await self.attempt('deleteMyCommands', scope=scope)
            return
        mine = [c for c, need in COMMANDS.items() if RANK[role] >= need]
        await self.attempt('setMyCommands', commands=[{'command': c, 'description': HINT[lang][c]} for c in mine] + [{'command': c, 'description': TEXT[lang]['c_' + c]} for c in ('start', 'support', 'stop')], scope=scope)

    async def missing(self, chat, forum):
        """What the group still needs before it can be used"""
        if not forum:
            return 'topics'
        me = await self.attempt('getChatMember', chat_id=chat, user_id=self.id) or {}
        return '' if me.get('status') == 'administrator' and me.get('can_manage_topics') else 'rights'

    async def status(self):
        """For the owner: does support work, and is the group ready"""
        out = {'support': self.state}
        if self.on:
            chat = self.group and await self.attempt('getChat', chat_id=self.group)
            need = await self.missing(self.group, chat.get('is_forum')) if chat else 'group'
            button = await self.attempt('getChatMenuButton') or {}
            out['play button'] = button.get('text', '') if button.get('type') == 'web_app' else 'not set'
            out['posts'] = 'ready' if self.loaded else 'no player list'
            out['game'] = 'ready' if self.game.loaded else self.game.trouble or 'waiting for the first player'
            out['withdrawals'] = 'ready' if self.outs else 'no topic yet'
            out['group'] = {'': 'ready', 'topics': 'turn on Topics', 'rights': 'the bot needs the right Manage topics', 'group': f'not connected: open @{self.name} as an admin and press Start'}[need]
        return out

    # ------------------------------------------------------------ messages from Telegram
    async def update(self, u):
        """False: not possible right now, Telegram may send it again later"""
        n = u.get('update_id')
        if n in self.seen:
            return self.seen[n]
        self.seen[n] = False
        while len(self.seen) > 500:
            self.seen.popitem(last=False)
        try:
            await asyncio.wait_for(self.started.wait(), 25)
            if not self.on:
                raise Later
            async with self.lock:
                await self.handle(u)
        except (Later, asyncio.TimeoutError, asyncio.CancelledError):
            self.seen.pop(n, None)
            return False
        except Exception as e:
            if type(e).__name__ == 'Problem':                # the connected account did not answer, so nobody knows who the admin is
                self.seen.pop(n, None)
                return False
            log.error('A message could not be handled: %s %s', type(e).__name__, e if isinstance(e, Refused) else '')
        self.seen[n] = True
        return True

    async def handle(self, u):
        m, q, joined = u.get('message'), u.get('callback_query'), u.get('my_chat_member')
        if q:
            return await self.tap(q)
        if joined:
            return await self.moved(joined)
        chat, user = (m or {}).get('chat') or {}, (m or {}).get('from')
        if not user:
            return
        if chat.get('type') == 'private':
            if not user.get('is_bot'):
                await self.question(m)
        elif chat.get('id') == self.group:
            if m.get('migrate_to_chat_id'):
                self.group = m['migrate_to_chat_id']
                await self.listen()
            else:
                await self.answer(m)
        elif (m.get('text') or '').startswith('/start') and await self.is_admin(user, 'admin'):
            await self.connect(chat, user)

    async def say(self, chat, text, buttons=None, topic=None, **more):
        if buttons:
            more['reply_markup'] = {'inline_keyboard': buttons}
        if topic:
            more['message_thread_id'] = topic
        return await self.api('sendMessage', chat_id=chat, text=text, link_preview_options={'is_disabled': True}, **more)

    def app(self, code=''):
        return f'https://t.me/{self.name}?startapp' + (f'={code}' if code else '')

    # ------------------------------------------------------------ the group
    async def moved(self, j):
        """The bot was added to a group, got new rights or was removed"""
        chat, user, status = j['chat'], j['from'], (j.get('new_chat_member') or {}).get('status')
        if chat.get('type') == 'private':
            if status == 'kicked':                           # the player has blocked the bot
                self.forget(chat['id'])
            return
        if chat.get('type') not in ('group', 'supergroup'):
            return
        if status in ('left', 'kicked'):
            if chat['id'] == self.group:
                self.group = self.file = self.box = self.outs = 0
                self.loaded = False
                await self.listen()
        elif chat['id'] != self.group:
            if await self.is_admin(user, 'admin'):
                await self.connect(chat, user)
            else:                                            # a stranger can't make their group the support group
                await self.attempt('leaveChat', chat_id=chat['id'])

    async def connect(self, chat, user):
        self.lang = lang_of(user)
        need = await self.missing(chat['id'], chat.get('is_forum'))
        if need:
            await self.say(chat['id'], TEXT[self.lang][need].format(b=self.name))
            return
        await self.attempt_ready()                           # what is saved in the old group moves to the new one
        self.group, self.file, self.box, self.outs, self.loaded = chat['id'], 0, 0, 0, False
        self.dirty = bool(self.people)
        self.open.clear()
        self.topics.clear()
        await self.listen()
        await self.say(self.group, TEXT[self.lang]['ready'])
        await self.try_shelf()
        if self.dirty:
            self.changed()
        self.game.touch()

    async def attempt_ready(self):
        try:
            await self.game.ready()
        except Exception:
            log.warning('The data of the old group could not be read')

    # ------------------------------------------------------------ from a player to the admins
    def busy(self, uid):
        """Too many messages from one player. 1: the first one over the limit"""
        now, q = time.monotonic(), self.count[uid]
        while q and now - q[0] > SPAN:
            q.popleft()
        q.append(now)
        if len(self.count) > 5000:
            for k in [k for k, v in self.count.items() if not v or now - v[-1] > SPAN]:
                del self.count[k]
        return max(0, len(q) - MANY)

    async def question(self, m):
        user, text = m['from'], m.get('text') or m.get('caption') or ''
        uid, t = user['id'], TEXT[lang_of(user)]
        if text.startswith('/start'):
            role = await self.game.level(user)
            if role:
                self.lang = lang_of(user)
                await self.commands(uid, lang_of(user), role)
                await self.say(uid, t['admin' if self.group else 'admin_new'].format(l=ADMIN[lang_of(user)][role]), None if self.group else [[{'text': t['add'], 'url': f'https://t.me/{self.name}?startgroup=support&admin=manage_topics+pin_messages'}]])
            self.know(user)
            await self.attempt('setChatMenuButton', chat_id=uid, menu_button=self.menu(lang_of(user)))
            if 'support' in text:
                await self.say(uid, t['ask'])
            else:
                await self.post(uid, HELLO, lang_of(user))
            return
        if text.startswith('/support'):
            await self.say(uid, t['ask'])
            return
        if text.startswith('/stop'):
            self.know(user, '')
            await self.say(uid, t['off'])
            return
        if re.match(r'/(terms|paysupport)\b', text):
            await self.say(uid, ADMIN[lang_of(user)]['terms' if text.startswith('/terms') else 'pay'])
            return
        out = await self.game.command(user, text, lang_of(user)) if text.startswith('/') else None
        if out:
            await self.say(uid, out)
            return
        if re.match(r'/(' + '|'.join(COMMANDS) + r')\b', text):             # a player tries a command for admins
            await self.say(uid, t['ask'])
            return
        if text.startswith('/post') and await self.is_admin(user, 'admin'):
            await self.say(uid, t['p_where'])
            return
        if not any(k in m for k in CONTENT):
            return
        if str(uid) not in self.people:
            self.know(user)
        over = self.busy(uid)
        if over:
            if over == 1:
                await self.say(uid, t['many'])
            return
        code = re.search(r'startapp=(' + CASE + ')', text, re.ASCII)
        try:
            if not self.group:
                raise Refused('no group')
            n = await self.request_of(uid)
            if n:
                try:
                    await self.deliver(m, n, code and code[1])
                    await self.attempt('setMessageReaction', chat_id=uid, message_id=m['message_id'], reaction=[{'type': 'emoji', 'emoji': '👀'}])
                    return
                except Refused as e:
                    if 'thread not found' not in str(e) and 'TOPIC' not in str(e):
                        raise
            n = await self.new(user, '')
            await self.deliver(m, n, code and code[1], True)
        except Refused as e:
            log.warning('The admins did not get a message: %s', e)
            await self.say(uid, t['closed'])
            return
        await self.pin(uid, n, t['opened'].format(n=n))

    async def request_of(self, uid):
        """The number of the player's open request, or 0"""
        if uid not in self.open:
            p = (await self.attempt('getChat', chat_id=uid) or {}).get('pinned_message') or {}
            x = re.search(r'[#№](\d+)', p.get('text') or '') if (p.get('from') or {}).get('id') == self.id else None
            self.remember(uid, int(x[1]) if x else 0, p.get('message_id', 0))
        return self.open[uid][0]

    def remember(self, uid, n, pinned=0):
        self.open[uid] = (n, pinned)
        self.open.move_to_end(uid)
        if n:
            self.topics[n] = uid
        for d in (self.open, self.topics):
            while len(d) > 5000:
                d.popitem(last=False)

    async def new(self, user, title):
        """A new topic. Its number is the number of the request. The name it is created with stays in Telegram for good and tells the player"""
        n = (await self.api('createForumTopic', chat_id=self.group, name=head(user)[:128]))['message_thread_id']
        name = ' '.join(f"{user.get('first_name') or ''} {user.get('last_name') or ''}".split())[:50] or str(user['id'])
        await self.attempt('editForumTopic', chat_id=self.group, message_thread_id=n, name=TEXT[self.lang]['num'].format(n=n) + ' ' + (f'{title}, ' if title else '') + name)
        self.topics[n] = user['id']
        return n

    async def pin(self, uid, n, text):
        """The player sees the number, and the pinned message remembers it"""
        try:
            sent = await self.say(uid, text)
        except Refused:
            return False
        await self.attempt('pinChatMessage', chat_id=uid, message_id=sent['message_id'], disable_notification=True)
        self.remember(uid, n, sent['message_id'])
        return True

    def buttons(self, code='', first=True):
        t = TEXT[self.lang]
        return ([[{'text': t['look'], 'url': self.app(code)}], [{'text': t['ok'], 'callback_data': 'ok'}, {'text': t['reject'], 'callback_data': 'no'}]] if code else []) + ([[{'text': t['end_it'], 'callback_data': 'end'}]] if first else [])

    async def deliver(self, m, n, code=None, first=False):
        top, body = head(m['from']), m.get('text') or m.get('caption') or ''
        buttons, full = self.buttons(code, first), top + ('\n\n' + body if body else '')
        more = {'reply_markup': {'inline_keyboard': buttons}} if buttons else {}
        copy = dict(chat_id=self.group, message_thread_id=n, from_chat_id=m['chat']['id'], message_id=m['message_id'])
        if m.get('text') and size(full) <= 4096:
            await self.say(self.group, full, buttons, n)
        elif any(k in m for k in MEDIA) and size(full) <= 1024:
            await self.api('copyMessage', caption=full, **copy, **more)
        else:                                                # stickers, round videos and very long texts have no room for the first line
            await self.say(self.group, top + '\n\n↓', buttons, n)
            await self.api('copyMessage', **copy)

    # ------------------------------------------------------------ from the admins to a player
    def player_of(self, m):
        """The player's number: from the first line of the bot's message or from the name the topic was created with"""
        if (m.get('from') or {}).get('id') != self.id:
            return 0
        x = re.search(r'(?m)^#u(\d{1,16})\b', m.get('text') or m.get('caption') or (m.get('forum_topic_created') or {}).get('name') or '', re.ASCII)
        return int(x[1]) if x else 0

    def lang_in(self, m):
        x = re.search(r'(?m)^#u\d.*$', m.get('text') or m.get('caption') or (m.get('forum_topic_created') or {}).get('name') or '')
        return 'ru' if x and x[0].endswith(' RU') else 'en'

    async def answer(self, m):
        if re.match(r'/post(@|\s|$)', m.get('text') or '') and ((m.get('sender_chat') or {}).get('id') == self.group or await self.is_admin(m['from'], 'admin')):
            self.lang = lang_of(m['from']) if m['from'].get('language_code') else self.lang
            await self.load()
            return await (self.offer(self.group, 0, self.lang) if self.loaded else self.say(self.group, TEXT[self.lang]['p_wait']))
        n, back = m.get('message_thread_id'), m.get('reply_to_message') or {}
        if re.match(r'/(' + '|'.join(COMMANDS) + r')(@|\s|$)', m.get('text') or ''):      # a command never goes to the player
            here = str(self.player_of(back) or self.topics.get(n, 0) or '') if m.get('is_topic_message') else ''
            out = await self.game.command(m['from'], m['text'], lang_of(m['from']) if m['from'].get('language_code') else self.lang, here)
            if out:
                await self.say(self.group, out, None, n if m.get('is_topic_message') else None)
            return
        ended, opened = 'forum_topic_closed' in m, 'forum_topic_reopened' in m
        if not n or not m.get('is_topic_message') or not (ended or opened or any(k in m for k in CONTENT)) or (m.get('text') or '').startswith('//'):
            return
        if (m.get('sender_chat') or {}).get('id') != self.group and not await self.is_admin(m['from']):        # admins can write in the name of the group
            return
        if m['from'].get('language_code'):
            self.lang = lang_of(m['from'])
        t = TEXT[self.lang]
        uid = self.player_of(back) or self.topics.get(n, 0)
        if n == self.outs and (ended or opened or not self.player_of(back)):      # admins talk to each other there, a Reply to a withdrawal goes to its player
            return
        if not uid:
            if not (ended or opened):
                await self.say(self.group, t['who'], None, n)
            return
        theirs = TEXT[self.lang_in(back)] if self.player_of(back) else TEXT['en']
        if n != self.outs:
            self.topics[n] = uid
        if ended:
            return await self.finish(uid, n, theirs)
        if opened:
            await self.pin(uid, n, theirs['again'].format(n=n))
            return
        num = re.search(r'[#№](\d+)', back.get('text') or '') if n == self.outs else None
        label = (ADMIN[self.lang_in(back)]['from'].format(n=num[1]) if num else theirs['from'].format(n=n)) + '\n\n'
        try:
            if m.get('text') and size(label + m['text']) <= 4096:
                shift = size(label)
                await self.api('sendMessage', chat_id=uid, text=label + m['text'], entities=[{'type': 'bold', 'offset': 0, 'length': shift - 2}] + [{**e, 'offset': e['offset'] + shift} for e in m.get('entities') or []])
            else:
                await self.api('copyMessage', chat_id=uid, from_chat_id=self.group, message_id=m['message_id'])
        except Refused:
            await self.say(self.group, t['lost'], None, n, reply_parameters={'message_id': m['message_id']})
            return
        await self.attempt('setMessageReaction', chat_id=self.group, message_id=m['message_id'], reaction=[{'type': 'emoji', 'emoji': '👍'}])

    async def finish(self, uid, n, theirs, say=True):
        """The request is closed: the player is told, and the next message opens a new one"""
        at = await self.request_of(uid)
        if at == n and self.open[uid][1]:
            await self.attempt('unpinChatMessage', chat_id=uid, message_id=self.open[uid][1])
        if at == n:
            self.open.pop(uid, None)
        if say:
            await self.attempt('sendMessage', chat_id=uid, text=theirs['end'].format(n=n))

    # ------------------------------------------------------------ cases
    async def ask(self, user, code):
        """A player sent a case from the game: a request of its own. Returns its number and whether the player can be answered in the bot"""
        uid, now, t = user['id'], time.monotonic(), TEXT[lang_of(user)]
        async with self.lock:
            last = self.asked.get((uid, code))
            if last and now - last[0] < 60:                  # the same case within a minute is a second try of the same tap
                return last[1:]
            if not self.group:
                raise Refused('no group')
            if self.busy(uid):
                raise Refused('many')
            c, a = case_name(code), TEXT[self.lang]
            n = await self.new(user, a['title'].format(c=c))
            await self.say(self.group, head(user) + '\n\n' + a['check'].format(c=c), self.buttons(code), n)
            self.asked[uid, code] = (now, n, await self.pin(uid, n, t['case'].format(n=n, c=c)))
            if len(self.asked) > 2000:
                self.asked = {k: v for k, v in self.asked.items() if now - v[0] < 60}
            return self.asked[uid, code][1:]

    # ------------------------------------------------------------ withdrawals
    async def shelf(self):
        """The topic with all withdrawals. It is made once, the address remembers it"""
        if not self.outs:
            self.outs = (await self.api('createForumTopic', chat_id=self.group, name='Выводы', icon_color=0xFFD67E))['message_thread_id']
            await self.listen()
            await self.attempt('sendMessage', chat_id=self.group, message_thread_id=self.outs, text=ADMIN[self.lang]['shelf'])
        return self.outs

    async def try_shelf(self):
        if self.group and not self.outs:
            try:
                await self.shelf()
            except (Refused, Later) as e:                    # tried again with the first withdrawal
                log.warning('The topic for withdrawals was not made: %s', e)

    async def withdrawal(self, user, number, text, buttons, told):
        """A withdrawal goes to the topic for them, the player hears that it was sent. True: the player can be answered in the bot"""
        async with self.lock:
            if not self.group:
                raise Refused('no group')
            if self.busy(user['id']):
                raise Refused('many')
            for last in (False, True):
                try:
                    await self.say(self.group, text(self.lang) + '\n\n' + head(user) + ADMIN[self.lang]['wnote'], buttons(TEXT[self.lang]), await self.shelf())
                    break
                except Refused as e:                         # somebody deleted the topic: a new one is made
                    if last or 'thread not found' not in str(e) and 'TOPIC' not in str(e):
                        raise
                    self.outs = 0
            return bool(await self.attempt('sendMessage', chat_id=user['id'], text=ADMIN[lang_of(user)]['pout'].format(n=number, **told)))

    async def tell(self, uid, code, ok, lang='en'):
        """The result goes to the player"""
        t = TEXT[lang]
        button = [[{'text': t['open'], 'url': self.app(f'k_{self.approval(code)}_{code[2:]}')}]] if ok else None
        await self.say(uid, t['yes' if ok else 'no'].format(c=case_name(code)), button)

    async def in_game(self, uid, code, user):
        """An admin approved a case inside the game. True: the author got the link from the bot"""
        try:
            await self.tell(uid, code, True, 'ru' if re.search('[а-яё]', case_name(code), re.I) else 'en')
            told = True
        except (Refused, Later):
            told = False
        if self.group:
            await self.attempt('sendMessage', chat_id=self.group, text=TEXT[self.lang]['game'].format(c=case_name(code), a=sign_of(user)))
        return told

    async def tap(self, q):
        """The buttons in a request: Approve, Reject, Close"""
        user, m, what = q['from'], q.get('message') or {}, q.get('data')
        hush = lambda **k: self.attempt('answerCallbackQuery', callback_query_id=q['id'], **k)
        x = re.fullmatch(r'([ns]):(\d)', what or '')
        if x and int(x[2]) < len(POSTS) and (m.get('chat') or {}).get('id') == self.group and await self.is_admin(user, 'admin'):
            i, lang = int(x[2]), lang_of(user)
            t, n = TEXT[lang], len([1 for v in self.people.values() if v])
            if x[1] == 's' and (not n or self.sending and not self.sending.done()):
                return await hush(text=t['p_busy' if n else 'p_none'], show_alert=True)
            await hush()
            await self.attempt('editMessageReplyMarkup', chat_id=self.group, message_id=m['message_id'], reply_markup={'inline_keyboard': []})      # so that one post can't be sent twice
            if x[1] == 'n':
                await self.attempt('deleteMessage', chat_id=self.group, message_id=m['message_id'])
                return await self.offer(self.group, i, lang)
            await self.say(self.group, t['p_go'].format(n=n))
            self.sending = asyncio.create_task(self.send_all(self.group, i, lang))
            return
        n, uid, out = m.get('message_thread_id'), self.player_of(m), re.fullmatch(r'w([yn]):(\d{1,20}):(\d{1,9})', what or '')
        if (m.get('chat') or {}).get('id') != self.group or not n or not uid or not (out or what in ('ok', 'no', 'end')):
            return await hush()
        role = await self.game.level(user)
        if not role:
            return await hush()
        self.lang = lang_of(user)
        t, theirs, a = TEXT[self.lang], self.lang_in(m), ADMIN[self.lang]
        if what != 'end' and RANK[role] < RANK['admin']:
            return await hush(text=a['low'].format(l=a['admin']), show_alert=True)
        if out:                                              # a withdrawal
            yes = out[1] == 'y'
            number = await self.game.settle(out[2], int(out[3]), yes)
            if not number:
                await hush(text=a['wold'], show_alert=True)
                await self.attempt('editMessageReplyMarkup', chat_id=self.group, message_id=m['message_id'], reply_markup={'inline_keyboard': []})
                return
            await hush()
            told = await self.attempt('sendMessage', chat_id=int(out[2]), text=ADMIN[theirs]['pyes' if yes else 'pno'].format(n=number))
            note = a['wyes' if yes else 'wno'].format(a=sign_of(user)) + ('' if told else '\n' + t['lost'])
            await self.attempt('editMessageText', chat_id=self.group, message_id=m['message_id'], text=(m.get('text') or '') + '\n\n' + note, link_preview_options={'is_disabled': True}, reply_markup={'inline_keyboard': []})
            return
        links = [b.get('url', '') for row in (m.get('reply_markup') or {}).get('inline_keyboard', []) for b in row]
        code = next((x[1] for u in links if (x := re.search(r'startapp=(' + CASE + ')$', u, re.ASCII))), '')
        if what != 'end' and not code:
            return await hush(text=t['nocase'], show_alert=True)
        if what == 'end':
            note = t['ended']
        else:
            if what == 'ok':
                await self.game.mark(code.split('_')[1], code, ok=self.approval(code))
            try:
                await self.tell(uid, code, what == 'ok', theirs)
                note = t['told' if what == 'ok' else 'toldno']
            except Refused:
                note = t['lost'] if what == 'no' else t['link'] + '\n' + self.app(f'k_{self.approval(code)}_{code[2:]}')
        await hush()
        await self.attempt('sendMessage', chat_id=self.group, message_thread_id=n, text=note.format(a=sign_of(user)), link_preview_options={'is_disabled': True})
        look = [[{'text': t['look'], 'url': self.app(code)}]] if code else []
        rows = look + ([[{'text': t['done'], 'callback_data': 'done'}]] if what == 'ok' else self.buttons(code)[1:] if what == 'no' else [])
        await self.attempt('editMessageReplyMarkup', chat_id=self.group, message_id=m['message_id'], reply_markup={'inline_keyboard': rows})
        if what != 'no':                                     # after a refusal the request stays open, the player may ask why
            await self.finish(uid, n, TEXT[theirs], what == 'end')
            await self.attempt('closeForumTopic', chat_id=self.group, message_thread_id=n)
