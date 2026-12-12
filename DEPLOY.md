# Публикация Ashfall

Игра запускается в корне отдельного домена или поддомена. Ниже команды для Ubuntu/Debian с Nginx и OpenSSH. Node.js на сервере не нужен. GitHub Actions собирает игру и отправляет только содержимое `dist`. Для сервера с другим веб-сервером используй тот же каталог сайта и сохрани существующую конфигурацию HTTPS.

## 1. На Mac

Создай отдельный ключ без пароля. Если файл уже существует, не перезаписывай его.

```sh
ssh-keygen -t ed25519 -N '' -C ashfall-actions -f ~/.ssh/ashfall_actions
cat ~/.ssh/ashfall_actions.pub
```

## 2. На сервере с правами sudo

Выполни один раз для нового пользователя. Вставь целиком строку из файла **.pub** вместо значения PUBLIC_KEY. Приватный ключ остаётся на Mac и в GitHub Secrets.

```sh
PUBLIC_KEY='ssh-ed25519 ВСТАВЬ_ОТКРЫТЫЙ_КЛЮЧ ashfall-actions'
sudo adduser --disabled-password --gecos '' vibe-deploy
sudo install -d -o vibe-deploy -g vibe-deploy -m 755 /var/www/ashfall
sudo install -d -o vibe-deploy -g vibe-deploy -m 700 /home/vibe-deploy/.ssh
sudo tee /usr/local/bin/ashfall-publish >/dev/null <<'SCRIPT'
#!/bin/bash
set -euo pipefail
[[ ${SSH_ORIGINAL_COMMAND:-} == publish ]]
umask 022
cd /var/www/ashfall
release=$(mktemp -d release.XXXXXXXX)
tar -xzf - --no-same-owner -C "$release"
test -s "$release/index.html"
chmod 755 "$release"
ln -s "$release" "$release.next"
mv -Tf "$release.next" current
SCRIPT
sudo chmod 755 /usr/local/bin/ashfall-publish
printf 'restrict,command="/usr/local/bin/ashfall-publish" %s\n' "$PUBLIC_KEY" | sudo tee /home/vibe-deploy/.ssh/authorized_keys >/dev/null
sudo chown vibe-deploy:vibe-deploy /home/vibe-deploy/.ssh/authorized_keys
sudo chmod 600 /home/vibe-deploy/.ssh/authorized_keys
sudo cat /etc/ssh/ssh_host_ed25519_key.pub
```

Последняя команда выводит публичный ключ **сервера**. Скопируй всю строку для DEPLOY_HOST_KEY. Если в SSH настроен AllowUsers, проверь доступ для vibe-deploy.

## 3. GitHub

Открой [Secrets and variables → Actions](https://github.com/Arkman88/vibe-robots-pvp/settings/secrets/actions). Сначала создай два Repository secrets.

- `DEPLOY_HOST_KEY` — строка из ssh_host_ed25519_key.pub на сервере.
- `DEPLOY_KEY` — приватный ключ целиком, включая строки BEGIN и END. На Mac скопируй его командой `pbcopy < ~/.ssh/ashfall_actions`. После вставки очисти буфер командой `pbcopy < /dev/null`.

На вкладке [Variables](https://github.com/Arkman88/vibe-robots-pvp/settings/variables/actions) добавь Repository variables.

- `DEPLOY_PORT` — порт SSH, можно пропустить для 22.
- `DEPLOY_HOST` — IP или SSH-имя сервера без протокола, пользователя и порта. Эта переменная включает деплой.

Запусти [Ashfall → Run workflow](https://github.com/Arkman88/vibe-robots-pvp/actions/workflows/game.yml) для main. Дождись успешных verify и deploy. В дальнейшем каждый push в main запускает проверки и публикацию. Pull request запускает только проверки.

## 4. Nginx после первой публикации

Проверь наличие файлов и найди конфигурацию нужного домена.

```sh
ls -l /var/www/ashfall/current/index.html
sudo nginx -T 2>&1 | grep -E 'configuration file|server_name|root '
```

Если домен уже обслуживается Nginx, открой его файл через `sudoedit /etc/nginx/sites-available/ИМЯ_САЙТА`. В блоке server, который отдаёт сайт, задай следующие директивы. Сохрани SSL и редиректы. Не дублируй существующий location /. Если там работает другое приложение, используй отдельный поддомен.

```nginx
root /var/www/ashfall/current;
index index.html;
location / {
    try_files $uri $uri/ =404;
}
```

Если настроен только DNS и веб-сервера ещё нет, вместо редактирования готового сайта выполни следующие команды, заменив game.example.com на свой домен. Для получения сертификата домен должен указывать на сервер, а порты 80 и 443 должны быть доступны.

```sh
DOMAIN=game.example.com
sudo apt-get update
sudo apt-get install -y nginx certbot python3-certbot-nginx
sudo tee /etc/nginx/sites-available/ashfall >/dev/null <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN;
    root /var/www/ashfall/current;
    index index.html;
    location / { try_files \$uri \$uri/ =404; }
}
NGINX
sudo ln -s /etc/nginx/sites-available/ashfall /etc/nginx/sites-enabled/ashfall
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d "$DOMAIN"
```

После правок существующего сайта примени конфигурацию и проверь ответ, подставив свой домен.

```sh
sudo nginx -t && sudo systemctl reload nginx
curl -I https://game.example.com/
```

При следующих публикациях Nginx перезапускать не нужно. Ссылка current переключается после распаковки. Старые каталоги release.* остаются для отката и занимают около 20 МБ каждый. Периодически проверяй место командой `du -sh /var/www/ashfall` и сохраняй текущий и предыдущий релизы.
