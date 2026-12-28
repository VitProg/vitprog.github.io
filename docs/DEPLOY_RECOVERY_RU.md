# Откат релиза и восстановление SQLite

## Установка на VPS

GitHub Actions передаёт образ, Compose и переменные окружения. Скрипт на сервере обновляется отдельно. Администратор устанавливает проверенную версию из корня репозитория на VPS под root, за пределами активного деплоя.

```bash
install -o root -g root -m 0755 deploy/vikbite-actions-deploy /opt/platform/bin/vikbite-actions-deploy
```

Команда в существующем SSH-обработчике `deploy/vikbite-actions-wrapper` остаётся прежней. Нужны Bash, flock, Python 3.8+ с модулем sqlite3 и поддержкой JSON в SQLite, Docker с Compose v2, сеть `web`, контейнер `platform-caddy` и существующий файл `/opt/platform/caddy/sites.d/vikbite.caddy`. Проверьте запас места для образа и копии БД.

## Что происходит при сбое

Скрипт загружает образ до изменения конфигурации. Перед пересозданием сервиса он читает SQLite через Backup API с учётом WAL, выполняет `PRAGMA integrity_check` и сохраняет проверенный снимок в `/opt/apps/vikbite/.deploy/backups/`. Каталог доступен только root (0700), файлы принадлежат root (0600). Имя содержит время UTC и тег предыдущего релиза. При первом запуске без базы снимка нет. Если у установленного релиза отсутствует база, деплой прерывается.

После начала замены файлов ошибка или сигнал HUP, INT, TERM запускает восстановление конфигурации и тега. Если уже началась замена контейнера, скрипт запускает предыдущий образ и проверяет его здоровье и три локали. При первом деплое удаляет новый контейнер. Если изменился файл Caddy, скрипт возвращает прежний файл и перезагружает Caddy. База остаётся на месте. Несовместимые миграции могут помешать запуску старого образа.

При сообщении `Rollback incomplete` проверьте состояние Docker и Caddy, тег и сохранённые файлы в указанном каталоге `.deploy/recovery.*`. Там может быть секретный файл `.env`. Не публикуйте его, вывод `docker inspect` без фильтра и развёрнутую конфигурацию Compose. После обрыва питания или SIGKILL автоматический откат не гарантирован. Сверьте фактический образ запущенного контейнера с тегом перед следующим релизом.

Снимки хранятся локально без автоудаления. Планируйте перенос зашифрованных копий на отдельный носитель и контроль места. Рекомендуемый срок хранения локальных копий — 30 дней. Сохраняйте последнюю проверенную копию даже при редких релизах.

## Восстановление данных

1. Определите, нужна ли замена данных. Она удалит из активной базы изменения после момента снимка. Сначала проверьте нужный снимок на отдельной копии и согласуйте допустимую потерю данных. Для команд ниже откройте отдельную Bash-сессию root. Подставьте имя конкретного файла.

   ```bash
   set -euo pipefail
   umask 077
   cd /opt/apps/vikbite
   exec 9>/run/lock/vikbite-site-actions.lock
   flock -n 9
   export IMAGE_TAG="$(cat .deploy/current-image-tag)"
   snapshot='.deploy/backups/ИМЯ_СНИМКА.sqlite'
   work="$(mktemp -d .deploy/restore.XXXXXX)"
   install -m 600 "$snapshot" "$work/candidate.sqlite"
   python3 - "$work/candidate.sqlite" <<'PY'
   import sqlite3, sys
   from pathlib import Path
   db = sqlite3.connect(Path(sys.argv[1]).resolve().as_uri() + '?mode=ro', uri=True)
   if db.execute('PRAGMA integrity_check').fetchall() != [('ok',)]:
       raise SystemExit('Integrity check failed')
   if db.execute('PRAGMA foreign_key_check').fetchone():
       raise SystemExit('Foreign key check failed')
   print(db.execute('SELECT revision, updated_at FROM cv_documents').fetchall())
   db.close()
   PY
   ```

2. Сверьте ревизию, дату и совместимость схемы с выбранным образом. Проверьте содержимое копии в изолированном окружении. Если предыдущий откат не завершился, сначала восстановите согласованные Compose, окружение и тег. Перекройте доступ на запись, остановите сервис, убедитесь в отсутствии других процессов, работающих с БД. Сохраните текущие файлы вместе, включая WAL и SHM.

   ```bash
   docker compose -p vikbite -f compose.yml stop web
   mkdir "$work/original"
   for file in data/vikbite.sqlite{,-wal,-shm,-journal}; do
     if [[ -e "$file" ]]; then mv -- "$file" "$work/original/"; fi
   done
   install -o 1000 -g 1000 -m 600 "$work/candidate.sqlite" data/vikbite.sqlite
   docker compose -p vikbite -f compose.yml up -d web
   docker compose -p vikbite -f compose.yml ps
   ```

3. Дождитесь статуса healthy, проверьте `/healthz.json`, `/`, `/ru/`, `/es/` и данные в админке. При ошибке оставьте доступ на запись закрытым. Остановите сервис, уберите новые файлы SQLite вместе с их WAL и SHM в другой каталог и верните весь комплект из `$work/original`. Не смешивайте файлы разных состояний базы. Если команда завершилась ошибкой, проверьте, какие файлы успели переместиться, и повторно захватите блокировку перед продолжением.
4. После проверки верните доступ и завершите сессию для освобождения блокировки. Храните исходную копию в закрытом каталоге до подтверждения корректности восстановления.
