"""The constants of the bot and the game. They are in the JSON files of the folder assets/data/, see the README there, and are read once when the bot starts.

settings, gifts, prices and cases are the same files the page loads, so both sides count the same prices and chances.
Secrets (tokens, keys) are never there, they stay in the environment variables on Render.
"""
import json, logging, os, re, time
from urllib.request import urlopen

FOLDER = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'assets', 'data')
# Render may start the bot without the folders next to server/. Then the files come from GitHub, from the same commit as this program
_repo, _commit = os.environ.get('RENDER_GIT_REPO_SLUG', ''), os.environ.get('RENDER_GIT_COMMIT', '')
ONLINE = f'https://raw.githubusercontent.com/{_repo}/{_commit}/assets/data/' if re.fullmatch(r'[\w.-]+/[\w.-]+', _repo) and re.fullmatch(r'[0-9a-f]{40}', _commit) else ''
SOURCE = 'github' if ONLINE and not os.path.isdir(FOLDER) else 'folder'



def picture(name):
    """A picture from the folder assets/"""
    if SOURCE == 'folder':
        with open(os.path.join(os.path.dirname(FOLDER), name), 'rb') as f:
            return f.read()
    with urlopen(ONLINE.replace('/data/', '/') + name, timeout=15) as f:
        return f.read()


def avatar():
    """The bot's profile picture"""
    return picture('avatar.jpg')


class Broken(SystemExit):
    """A data file is missing or has a mistake. The new version does not start then, and Render keeps the old one running"""


def text(name):
    try:
        if SOURCE == 'folder':
            with open(os.path.join(FOLDER, name + '.json'), 'rb') as f:
                return f.read().decode('utf-8-sig')
        for left in (2, 1, 0):
            try:
                with urlopen(f'{ONLINE}{name}.json', timeout=15) as f:
                    return f.read().decode('utf-8-sig')
            except OSError:
                if not left:
                    raise
                time.sleep(2)
    except (OSError, UnicodeDecodeError) as e:
        raise Broken(f'assets/data/{name}.json can’t be read: {e}') from None


def load(name, raw=None):
    try:
        return json.loads(text(name) if raw is None else raw)
    except json.JSONDecodeError as e:
        raise Broken(f'assets/data/{name}.json has a mistake in line {e.lineno}, column {e.colno}: {e.msg}') from None


def number(d, path, low, high):
    v = d
    for k in path.split('.'):
        v = v.get(k) if isinstance(v, dict) else None
    if isinstance(v, bool) or not isinstance(v, (int, float)) or not low <= v <= high:
        raise Broken(f'assets/data/bot.json: {path} must be a number from {low} to {high}, now it is {v!r}')


# The files the page and the bot share, as they are. The order counts: a mark of their text tells whether both sides have the same ones
SHARED = {n: text(n) for n in ('settings', 'gifts', 'prices', 'cases')}
SETTINGS, GIFTS = load('settings', SHARED['settings']), load('gifts', SHARED['gifts'])
for _n in ('prices', 'cases'):
    load(_n, SHARED[_n])
BOT, TEXTS = load('bot'), load('bot-texts')

for _p, _low, _high in (('market.idleSeconds', 1, 600), ('market.requestsPerMinute', 5, 1000),
                        ('players.actionsPerMinute', 10, 1000), ('players.messages', 1, 1000), ('players.perSeconds', 10, 86400), ('saveAfterSeconds.game', 4, 300), ('saveAfterSeconds.postList', 4, 600), ('saveAfterSeconds.prices', 0, 86400)):
    number(BOT, _p, _low, _high)
number(BOT, 'awakeMinutes', 0, 14)
number(BOT, 'market.playsPerMinute', 60, 100000)
if not re.fullmatch(r'[A-Za-z]\w{3,31}', str(BOT['deposits']['nft'].get('account'))):
    raise Broken('assets/data/bot.json: deposits.nft.account must be a username without @')
for _p, _low, _high in (('deposits.ton.min', .01, 1e6), ('deposits.ton.max', .01, 1e6), ('deposits.ton.minutes', 5, 1440), ('deposits.nft.share', .01, 1), ('deposits.nft.minutes', 5, 1440), ('deposits.nft.minSales', 2, 20), ('deposits.nft.saleDays', 1, 365), ('deposits.nft.reviewOver', 0, 1e9)):
    number(BOT, _p, _low, _high)
if not isinstance(BOT['deposits']['ton'].get('wallet'), str) or not isinstance(BOT['deposits']['nft'].get('on'), bool) or not all(isinstance(n, int) and BOT['deposits']['ton']['min'] <= n <= BOT['deposits']['ton']['max'] for n in BOT['deposits']['ton'].get('buttons') or [.5]):
    raise Broken('assets/data/bot.json: deposits need ton.wallet (an address or ""), ton.buttons (whole numbers between min and max) and nft.on (true or false)')
if not isinstance(BOT.get('admins'), list) or not all(isinstance(a, str) and a for a in BOT['admins']):
    raise Broken('assets/data/bot.json: admins must be a list of usernames')
if not str(BOT.get('game', '')).startswith('https://') or not BOT['game'].endswith('/') or not BOT.get('name'):
    raise Broken('assets/data/bot.json: name and game (an https address with / at the end) are needed')
logging.getLogger('market').info('constants loaded from %s', SOURCE)
