from http.cookies import CookieError, SimpleCookie
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from secrets import token_urlsafe
from socketserver import UnixStreamServer
from time import monotonic


TTL_SECONDS = 12 * 60 * 60
COOKIE = '__Secure-vibe-admin'
ATTRIBUTES = 'Path=/admin; Secure; HttpOnly; SameSite=Strict'


class Sessions:
    def __init__(self):
        self.expiry = {}

    def start(self, previous, now):
        token = token_urlsafe(32)

        self.expiry.pop(previous, None)
        self.expiry = {key: end for key, end in self.expiry.items() if end > now}
        self.expiry[token] = now + TTL_SECONDS
        return token

    def active(self, token, now):
        return self.expiry.get(token, 0) > now

    def end(self, token):
        self.expiry.pop(token, None)


class Handler(BaseHTTPRequestHandler):
    timeout = 5

    def token(self):
        try:
            cookies = SimpleCookie(self.headers.get('Cookie', ''))
            if COOKIE in cookies:
                return cookies[COOKIE].value
        except CookieError:
            pass
        return ''

    def reply(self, status, cookie=None):
        self.send_response_only(status)
        if cookie:
            self.send_header('Set-Cookie', cookie)
        self.end_headers()

    def do_GET(self):
        self.reply(204 if self.server.sessions.active(self.token(), monotonic()) else 401)

    def do_POST(self):
        action = self.headers.get('X-Session-Action')
        previous = self.token()

        if self.headers.get('Origin') == 'https://viberobots.ru':
            if action == 'login':
                token = self.server.sessions.start(previous, monotonic())

                self.reply(204, f'{COOKIE}={token}; {ATTRIBUTES}')
                return
            if action == 'logout':
                self.server.sessions.end(previous)
                self.reply(204, f'{COOKIE}=; Max-Age=0; {ATTRIBUTES}')
                return
        self.reply(403)

    def address_string(self):
        return 'caddy'


if __name__ == '__main__':
    socket = Path('/run/vibe-sessions/auth.sock')

    socket.unlink(missing_ok=True)
    with UnixStreamServer(str(socket), Handler) as server:
        server.sessions = Sessions()
        server.serve_forever()
