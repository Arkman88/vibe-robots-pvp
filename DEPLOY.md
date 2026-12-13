# Публикация Ashfall

Игра опубликована на [viberobots.ru](https://viberobots.ru/). На Ubuntu работает Caddy с установленным вручную сертификатом для viberobots.ru и www. HTTP перенаправляется на HTTPS. Node.js на сервере не нужен. GitHub Actions собирает игру и отправляет только содержимое `dist`.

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

Помести сертификат с цепочкой в /etc/caddy/viberobots/fullchain.pem и ключ в /etc/caddy/viberobots/privkey.pem (root:caddy, 0640). Старый домен использует автоматический HTTPS. Замени стандартный сайт в файле конфигурации следующим блоком.

```caddyfile
desert-walker.ru {
    redir https://viberobots.ru{uri} permanent
}

viberobots.ru, www.viberobots.ru {
    tls /etc/caddy/viberobots/fullchain.pem /etc/caddy/viberobots/privkey.pem
    @www host www.viberobots.ru
    redir @www https://viberobots.ru{uri} permanent
    root * /var/www/ashfall/current
    encode gzip

    # Начало статистики
    @visit {
        path /visits/site /visits/game
        method POST
        header Origin https://viberobots.ru
    }
    reverse_proxy @visit 127.0.0.1:18641 {
        header_down -X-Visitor
    }
    # Конец статистики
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

# Журнал статистики
http://:18641 {
    bind 127.0.0.1
    log {
        output file /var/log/caddy/visits.log {
            roll_size 10MiB
            roll_keep 12
        }
        format filter {
            wrap json
            fields {
                request delete
            }
        }
    }
    @identified header_regexp visitor X-Visitor ^[a-f0-9]{32}$
    header @identified X-Visitor {re.visitor.0}
    respond /visits/site 204
    respond /visits/game 202
    respond 404
}
```

Примени конфигурацию и проверь результат.

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl enable --now caddy
sudo systemctl reload caddy
curl -I https://viberobots.ru/
```

При следующих публикациях Caddy перезапускать не нужно. После распаковки скрипт готовит gzip-копии GLB и переключает current. Для вкладок, открытых перед обновлением, отсутствующие JS и CSS берутся из previous. Старые каталоги release.* остаются для отката и занимают около 35 МБ каждый. Периодически проверяй место командой `du -sh /var/www/ashfall` и сохраняй текущий и предыдущий релизы.

## 5. Статистика посещений

На действующем сервере один раз добавь блок между комментариями про статистику из раздела 4 внутрь сайта viberobots.ru после encode gzip. Добавь отдельный блок «Журнал статистики» в конец файла. Сохрани действующие TLS и остальные настройки. Только запросы статистики попадают на локальный порт. Код 204 означает сайт, 202 означает игру. [Фильтр журнала Caddy](https://caddyserver.com/docs/caddyfile/directives/log) удаляет запрос. В заголовках внутреннего ответа сохраняется проверенный X-Visitor.

```sh
sudo install -d -o caddy -g caddy -m 750 /var/log/caddy
sudoedit /etc/caddy/Caddyfile
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Опубликуй сборку с событиями. После первых посещений на Mac из корня проекта запусти команду со своим SSH-адресом администратора с доступом к журналу. У пользователя vibe-deploy доступ ограничен публикацией.

```sh
ssh root@193.233.221.8 'zcat -f /var/log/caddy/visits*.log*' | python3 scripts/visits.py
```

Отчёт за доступные журналы показывает дни по Москве и итог. Нужен Python 3.9+ с базой часовых поясов. В столбце «Сайт» учитывается каждая загрузка страницы с запуском приложения, включая обновление. В «Игре» учитывается каждый успешный вход после «Играть», когда доступна сцена в разрешённой ориентации. Возврат на сайт без перезагрузки не добавляет просмотр. Повторный вход с сайта добавляет вход в игру. Пауза и смена боёв не учитываются.

Браузер сохраняет случайный идентификатор в localStorage под ключом vibe-robots-pvp.visitor.v1. Отчёт считает разные идентификаторы отдельно по каждому событию за календарный период по Москве. Без идентификатора событие попадает только в общую сумму. Очистка хранилища или другой браузер дают новый идентификатор. Блокировка запросов и сетевые ошибки могут уменьшить показатели, автоматические запросы могут их увеличить. При ротации удаляются старые архивы. Для длительной истории сохраняй отчёты отдельно.

## 6. Закрытый отчёт

На [странице статистики](https://viberobots.ru/admin) используется HTTP Basic Auth поверх HTTPS. Логин `admin`. На Mac владельца пароль можно скопировать командой `tr -d '\n' < ~/.viberobots-admin-password | pbcopy`. Файл хранится за пределами репозитория с правами 600. Форма /admin отправляет пароль через Basic Auth только при POST /admin/session. После входа Caddy проверяет доступ к /admin/report через локальный Unix-сокет сервиса vibe-sessions. Сессионная cookie Secure, HttpOnly, SameSite=Strict действует на пути /admin. Перезагрузка сохраняет вход. «Выйти» отправляет POST /admin/logout. Сессии живут в памяти сервиса до 12 часов. При смене пароля выполни `sudo systemctl restart vibe-sessions.service` для завершения всех сессий. На чужом компьютере используй приватное окно и закрой его после просмотра.

Серверные файлы устанавливаются отдельно от публикации dist. Для обновления генератора из корня проекта на Mac выполни

```sh
COPYFILE_DISABLE=1 tar -C scripts -czf - visits.py adminReport.py admin | ssh root@193.233.221.8 'install -d /opt/vibe-admin && tar -C /opt/vibe-admin --no-same-owner -xzf -'
```

В конфигурации Caddy 2.6.2 внутри блока viberobots.ru сразу после encode gzip подключён `import /opt/vibe-admin/admin/Caddyfile`. Файл /etc/caddy/vibe-admin.auth содержит одну строку с логином admin и bcrypt-хешем через пробел, владелец root:caddy, права 0640. При смене пароля создай хеш интерактивно командой `caddy hash-password`, обнови файл и локальный пароль. Проверь конфигурацию и перезагрузи Caddy.

На сервере после установки файлов выполни

```sh
sudo install -m 644 /opt/vibe-admin/admin/vibe-admin.* /opt/vibe-admin/admin/vibe-sessions.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now vibe-sessions.service
# При обновлении sessions.py перезапусти vibe-sessions.service
sudo systemctl start vibe-admin.service
sudo systemctl enable --now vibe-admin.timer
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

Раз в минуту сервис от пользователя caddy читает журналы, включая gzip-архивы, и атомарно заменяет /var/lib/vibe-admin/report.html. Если время отчёта перестало меняться, проверь `systemctl status vibe-admin.timer` и `journalctl -u vibe-admin.service -n 20`. В дни до начала сбора и при отсутствии записей отображаются нули.
