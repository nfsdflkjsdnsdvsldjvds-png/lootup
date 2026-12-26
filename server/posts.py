"""Pictures and texts the bot sends: the answer to /start and the posts an admin sends to all players with /post. They are in assets/data/posts.json.

A new post: put a 1280 x 720 picture into the folder assets/ and add the post to assets/data/posts.json.
"""
from constants import BOT, load

GAME = BOT['game']
_all = load('posts')
FOOT, STOP = _all['foot'], _all['stop']
LANGS = ('en', 'ru')


def _post(p):
    """picture, then for each language: headline, line in the frame, last line, button"""
    return p['picture'], {lang: tuple(p[lang][k] for k in ('headline', 'frame', 'last', 'button')) for lang in LANGS}


HELLO, POSTS = _post(_all['hello']), [_post(p) for p in _all['posts']]


def caption(post, lang, stop=False):
    head, frame, last, _ = post[1][lang]
    return f'<b>{head}</b>\n<blockquote>{frame}</blockquote>\n{last}\n\n<i>{FOOT[lang]}' + (f'\n{STOP[lang]}' if stop else '') + '</i>'
