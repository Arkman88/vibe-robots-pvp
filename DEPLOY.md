# Публикация Ashfall

Игра опубликована на [viberobots.ru](https://viberobots.ru/). На Ubuntu работает Caddy с установленным вручную сертификатом для viberobots.ru и www. HTTP перенаправляется на HTTPS. Для статики Node.js на сервере не нужен. Отдельный API профилей описан в разделе 7. GitHub Actions собирает игру и отправляет только содержимое `dist`.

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

Браузер сохраняет случайный идентификатор в localStorage под ключом vibe-robots-pvp.visitor.v1. Отчёт считает разные идентификаторы отдельно по каждому событию за календарный период по Москве. Без идентификатора событие попадает только в общую сумму. Очистка хранилища или другой браузер дают новый идентификатор. Блокировка запросов и сетевые ошибки могут уменьшить показатели, автоматические запросы могут их увеличить. При ротации удаляются старые архивы. Импортированная история остаётся в PostgreSQL после удаления журналов.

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

Для генератора нужен psql. На новой машине сначала создай базу и роль API по разделу 7. Для системного пользователя caddy нужна отдельная одноимённая роль PostgreSQL с локальной аутентификацией peer. Создай её один раз командой `sudo -u postgres createuser caddy`. Из корня релиза API примени схему и права.

```sh
sudo -u postgres psql -X -v ON_ERROR_STOP=1 -1 -d vibe_profiles -f server/schema.sql -f server/deploy/analytics.sql
```

Раз в минуту vibe-admin.service от пользователя caddy читает visits*.log* вместе с gzip-архивами. scripts/adminReport.py загружает события в PostgreSQL через COPY и INSERT ON CONFLICT. Ключ включает время, тип, ID браузера и порядковый номер совпадающей записи. Повторный импорт и ротация не увеличивают счётчики. scripts/admin/report.sql агрегирует данные, scripts/admin/dashboard.py формирует закрытый /var/lib/vibe-admin/report.html с атомарной заменой. Если время отчёта перестало меняться, проверь `systemctl status vibe-admin.timer` и `journalctl -u vibe-admin.service -n 20`. При росте журналов оцени время повторного чтения и агрегации.

На открытой странице данные обновляются раз в минуту с сохранением вкладки и периода. Сегодня показаны часы, за 7 и 30 дней и за всё время — даты по Москве. Пустые интервалы пропускаются. Конверсия считается по пересечению ID браузеров сайта и игры за выбранный период. Онлайн учитывает профили с сигналом за последние 90 секунд на момент отчёта. Клиент отправляет сигнал каждые 30 секунд при видимой игре, при смене видимости и выходе. Вернувшиеся открыли игру в день после даты создания профиля или позже. Среднее время боя считается по открытиям игры, включая нулевые сессии. Сессии и матчи относятся к моменту начала. Быстрый бой сохраняет matchId, возрождение на контрольной точке начинает новую попытку. События /api/profile/activity принимаются с действующей cookie. Это клиентская статистика без гарантии доставки и серверной проверки исхода.

## 7. Гостевые профили

13 декабря 2026 года API и клиент опубликованы на https://viberobots.ru. Сборка сайта работает и при недоступном API. GitHub Actions публикует только клиент. В профиле синхронизируются ник и модель Argus. На первом устройстве выбери «Настройки» → «Профиль» → «Связать устройства» → «Создать код». На втором введи его через «Связать устройства» при первом входе или в профиле. POST /api/profile/link с null выдаёт одноразовый код на 10 минут для действующей сессии. Новый код заменяет предыдущий для этой сессии. POST с кодом в JSON-строке выдаёт отдельную cookie того же игрока. Кампания остаётся локальной. Для доступа к гостю нужна cookie vibe_guest на том же устройстве. Удаление или истечение cookie после 180 дней приведёт к созданию нового ID из локальной копии при следующей синхронизации. Ник может повторяться.

### Локальная разработка

Нужны Node.js 24, npm ci и PostgreSQL с утилитами командной строки. В рабочей папке на Mac кластер, роль и таблицы уже созданы. После перезагрузки запусти кластер, если он остановлен, затем API. В отдельном терминале запусти npm run dev на http://localhost:5173. Для другого адреса задай точный ORIGIN через npm run api.

```sh
pg_ctl -D .tmp/profile-db status
pg_ctl -D .tmp/profile-db -l .tmp/profile-db/server.log -o "-k $PWD/.tmp/profile-db -h ''" start
npm run api:local
```

Для первого запуска в новой рабочей папке сначала создай кластер. Локальная аутентификация trust рассчитана на приватный каталог initdb с правами 0700 и отключённый TCP. Не удаляй .tmp/profile-db при очистке временных файлов.

```sh
mkdir -p .tmp
initdb -D .tmp/profile-db --auth-local=trust --auth-host=reject -E UTF8 --locale=C
pg_ctl -D .tmp/profile-db -l .tmp/profile-db/server.log -o "-k $PWD/.tmp/profile-db -h ''" start
export PGHOST="$PWD/.tmp/profile-db"
createdb vibe_profiles
psql -d vibe_profiles -v ON_ERROR_STOP=1 -f server/schema.sql
psql -d vibe_profiles -v ON_ERROR_STOP=1 -c 'CREATE ROLE vibe_api LOGIN; REVOKE CREATE ON SCHEMA public FROM PUBLIC; GRANT SELECT, INSERT, UPDATE ON players TO vibe_api; GRANT SELECT, INSERT, DELETE, UPDATE(link_hash,link_until) ON guest_sessions TO vibe_api; GRANT SELECT, INSERT, UPDATE ON play_sessions, matches, match_players TO vibe_api;'
```

Интеграционный тест создаёт случайную схему в локальной базе и удаляет её после прогона. Запускай от владельца базы.

```sh
PGHOST="$PWD/.tmp/profile-db" PGDATABASE=vibe_profiles node --test server/profile.integration.mjs
```

Останови API через Ctrl+C, затем кластер через `pg_ctl -D .tmp/profile-db stop`.

### Публикация API отдельно от сайта

На Ubuntu 26.04 установлены PostgreSQL 18 и Node.js 22 из apt. В сборке Node.js отключена поддержка TypeScript. Команда `npm run build:api` создаёт .tmp/profile-build/profileServer.js. В сборку входит общая проверка профиля из src/storage/robotProfile.ts. Драйвер pg устанавливается отдельно. GitHub Actions продолжает публиковать только dist.

1. На новом сервере создай одноимённые системного пользователя без shell и роль PostgreSQL vibe_api. Создай базу vibe_profiles от владельца postgres. Используй локальный Unix-сокет /var/run/postgresql и peer. Примени server/schema.sql и выдай права на таблицы из локального примера. Базу и роли при обновлении не пересоздавай.
2. Подготовь новый каталог release.* под /opt/vibe-profile. Помести в корень profileServer.js, package.json и package-lock.json, сохрани структуру server/deploy и server/schema.sql. Установи зависимости через npm ci --omit=dev --ignore-scripts в отдельной папке сборки. В текущий релиз переданы только pg и его зависимости без React и Three.js. Файлы принадлежат root и доступны для чтения vibe_api. Сохрани старую цель current и атомарно переключи ссылку на новый релиз.
3. Установи файлы server/deploy/vibe-profile* с правами 0644 в /etc/systemd/system. Для /var/backups/vibe-profile задай postgres:postgres и 0700. Выполни systemctl daemon-reload, systemctl enable --now vibe-profile.service vibe-profile-backup.timer. При обновлении перезапусти vibe-profile.service. Проверь локальный порт 127.0.0.1:18642. Сервис ограничивает число запросов за минуту с одного IP до 120, создание гостей до 12 и операции привязки до 20.
4. В блоке viberobots.ru в /etc/caddy/Caddyfile после импорта админки подключён `import /opt/vibe-profile/current/server/deploy/Caddyfile`. Он проксирует оба маршрута и задаёт X-Profile-Address по адресу соединения. Перед перезагрузкой выполни caddy validate --config /etc/caddy/Caddyfile. На сервере сохранён Caddyfile.pre-profile. При откате первого запуска убери только импорт профилей, проверь конфигурацию и перезагрузи Caddy. Для последующих откатов верни ссылку на предыдущую совместимую версию API и перезапусти сервис. Базу сохрани.
5. Проверь POST /api/profile с Origin сайта, Content-Type application/json и телом null. Без cookie ожидается HTTP 200 и null. POST с валидным профилем создаёт гостя или возвращает текущий профиль. PUT записывает изменения для сессии, при её отсутствии создаёт гостя.

### Резервные копии профилей

vibe-profile-backup.timer ежедневно в 03:10 UTC запускает backup.sh. После очистки истёкших сессий создаётся архив pg_dump в /var/backups/vibe-profile на том же сервере. После успешной проверки списка содержимого удаляются архивы старше 14 полных суток по правилу find -mtime +14. Внешняя копия не настроена. Для внеочередной копии используй `systemctl start vibe-profile-backup.service`. Проверяй восстановление через `pg_restore -e -d ИМЯ_ОТДЕЛЬНОЙ_ПУСТОЙ_БАЗЫ ПУТЬ_К_АРХИВУ` от postgres. Первый архив без игроков успешно восстановлен в отдельной тестовой базе 13 декабря.

## Сетевые комнаты PvP

Локально `npm run dev` запускает комнаты внутри Vite. В production нужен отдельный процесс Node.js 22 и маршрут WebSocket на том же домене. Публикация статики через GitHub Actions этот процесс не обновляет. 14 декабря 2026 года на viberobots.ru запущена vibe-pvp.service, текущий релиз rematch-9763c1ef, предыдущий 6f682a3. Клиент и сервер с поддержкой повтора и возврата опубликованы вместе вручную. Caddy импортирует /opt/vibe-pvp/current/server/deploy/pvp.caddy. При обновлении сохранять этот файл в каждом релизе. Резервная копия до подключения маршрута — /etc/caddy/Caddyfile.before-pvp-1797249439.

1. Собрать `npm run build:pvp`. В новый каталог релиза под `/opt/vibe-pvp` скопировать `.tmp/pvp-build/serve.js`, `package.json` и `package-lock.json`. Скопировать также server/deploy/pvp.caddy с сохранением пути. На сервере есть Node.js 22, npm отсутствует. Установить зависимости локально из lock-файла и передать node_modules/ws и node_modules/three в каталог релиза. В релиз 6f682a3 вошли ws 8.23.1 и файлы three 0.187.0 (package.json, LICENSE, build/three.module.js, build/three.core.js). Процесс импортирует ws и three. Каталог должен быть доступен для чтения динамическому пользователю systemd.
2. Переключить `/opt/vibe-pvp/current` на подготовленный релиз. Установить [vibe-pvp.service](server/deploy/vibe-pvp.service) в /etc/systemd/system, выполнить `systemctl daemon-reload` и `systemctl enable --now vibe-pvp`. При обновлении перезапустить службу после завершения активных матчей. Комнаты живут в памяти процесса.
3. Добавить [pvp.caddy](server/deploy/pvp.caddy) в блок viberobots.ru перед обработчиком статики. Проверить конфигурацию через caddy validate и перезагрузить Caddy. Служба слушает 127.0.0.1:18643. ORIGIN должен совпадать с адресом сайта, включая схему.
4. Для проверки открыть соединение с `wss://viberobots.ru/pvp-ws` с основного сайта. Первое сообщение содержит id и list. Проверить вход двух участников, завершение дуэли и удаление пустой комнаты. Перед публичным запуском оценить нагрузку и привязку к сессиям профиля. Сейчас ник и корпус поступают от клиента, результаты не записываются в аккаунт.
