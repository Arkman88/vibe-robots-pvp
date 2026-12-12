# Публикация Ashfall

Игра опубликована на [desert-walker.ru](https://desert-walker.ru/). На Ubuntu работает Caddy с автоматическим HTTPS. HTTP перенаправляется на HTTPS. Node.js на сервере не нужен. GitHub Actions собирает игру и отправляет только содержимое `dist`.

Сервер и GitHub уже настроены. Для обновления игры достаточно push в main. Для повторной публикации запусти [Ashfall → Run workflow](https://github.com/Arkman88/vibe-robots-pvp/actions/workflows/game.yml). Инструкция ниже предназначена для развёртывания на новом сервере. Не перезаписывай действующие ключи.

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
for model in "$release"/assets/*/*.glb; do
    gzip -6c "$model" > "$model.gz"
done
if [[ -L current ]]; then
    ln -s "$(readlink current)" "$release.previous"
    mv -Tf "$release.previous" previous
fi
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

## 4. Caddy на новом сервере

Домен должен указывать на сервер. Для выпуска сертификата и доступа к игре нужны открытые порты 80 и 443. На сервере без другого веб-сервера выполни следующие команды.

```sh
sudo apt-get update
sudo apt-get install -y caddy
sudoedit /etc/caddy/Caddyfile
```

Замени стандартный сайт в файле конфигурации следующим блоком.

```caddyfile
desert-walker.ru {
    root * /var/www/ashfall/current
    encode gzip
    @oldModule {
        path /assets/*.js /assets/*.css
        not file
    }
    handle @oldModule {
        root * /var/www/ashfall/previous
        file_server
    }
    header / Cache-Control "no-cache"
    header /index.html Cache-Control "no-cache"
    file_server {
        precompressed gzip
    }
}
```

Примени конфигурацию и проверь результат.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
curl -I https://desert-walker.ru/
```

При следующих публикациях Caddy перезапускать не нужно. После распаковки скрипт готовит gzip-копии GLB и переключает current. Для вкладок, открытых перед обновлением, отсутствующие JS и CSS берутся из previous. Старые каталоги release.* остаются для отката и занимают около 35 МБ каждый. Периодически проверяй место командой `du -sh /var/www/ashfall` и сохраняй текущий и предыдущий релизы.
