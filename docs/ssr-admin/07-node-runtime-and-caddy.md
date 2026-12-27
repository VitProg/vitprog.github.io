# Задача 07 — Nuxt Node runtime, Docker и Caddy

## Цель

Запускать сайт как Nuxt 4 / Nitro SSR service на Node.js 24 и подключить `vikbite.eu` к нему через существующий Caddy. Переход на Nuxt не меняет домен, публичные URL, порт Caddy upstream или расположение SQLite.

## Docker и Compose

- Собирать production image из корня репозитория через `Dockerfile`.
- Nitro использует `node-server`; production entrypoint — `.output/server/index.mjs`.
- Compose-файл: `compose.yml`. Service: `web`; internal network alias: `vikbite-web`; порт внутри сети `4321`, без host port.
- Подключать service к существующей Docker network `web`.
- Публиковать только immutable tag `sha-<40 lowercase hex>`.
- Запускать от непривилегированного пользователя, с restart policy, resource limits, read-only root filesystem, `/tmp` tmpfs, `no-new-privileges` и без Linux capabilities.
- Healthcheck читает `/healthz.json`; он возвращает только состояние готовности и не раскрывает данные или секреты.
- Persistent bind mount `/opt/apps/vikbite/data:/data` хранит SQLite вместе с WAL/SHM. Новый image не перезаписывает этот volume.
- Image содержит начальные `cv/V4_EN.md`, `cv/V4_RU.md`, `cv/V4_ES.md` для seed пустой базы. При существующей БД seed-файлы не заменяют опубликованные данные.
- PDFKit использует DejaVu Sans из системных шрифтов контейнера. Для иных путей задаются `CV_PDF_FONT` и `CV_PDF_FONT_BOLD`.

## Environment и SQLite

Compose читает production `.env` из `/opt/apps/vikbite`. В нём должны быть настроены разрешённый email `vikbite@gmail.com`, `SITE_ORIGIN=https://vikbite.eu`, стабильный `ADMIN_SESSION_SECRET`, `OTP_HASH_SECRET`, SMTP settings и production `MAIL_FROM`.

`DATABASE_PATH=/data/vikbite.sqlite` — постоянный путь БД. Настроить владельца `/opt/apps/vikbite/data` для uid/gid пользователя `node` в контейнере и ограничить права. Не удалять, не заменять и не пересоздавать каталог БД при обновлении image.

Session secret остаётся стабильным между обновлениями image. Его ротация — отдельная операция, которая завершит активные admin sessions. Обычный deploy не очищает таблицу `admin_sessions` и не меняет cookie-секрет.

## Caddy и серверные prerequisites

- Caddy должен проксировать `vikbite.eu` к `vikbite-web:4321` по внутренней сети `web`; приложение не открывает host port.
- Первое переключение Caddy выполняется отдельно, после готовности сервиса и проверки внутреннего health endpoint. Оно не является частью сборки image.
- Server deploy allowlist должен распознавать только проект/service `vikbite:web` и SHA image tag, ждать healthcheck и возвращать предыдущий Nuxt image при неуспехе.
- До production-перехода проверить на сервере forced command, GHCR pull-доступ, Compose project path `/opt/apps/vikbite`, env-файл и корректный owner data volume.

## Приёмка

- Внутренний healthcheck проходит, Caddy видит `vikbite-web:4321`, host port приложения не открыт.
- SSR страницы доступны через HTTPS на `/`, `/ru/`, `/es/` и портфолио-маршрутах.
- Существующая SQLite сохраняет CV, версии, рекомендации, портфолио, assets и сессии после пересоздания контейнера.
- PDF открывается inline для EN/RU/ES, все шрифты встроены в результат.
- Неуспешный healthcheck оставляет предыдущий Nuxt image активным.
