# Задача 07 — Node.js runtime, Docker и Caddy

## Цель

Развернуть Astro standalone SSR server как внутренний Docker service платформы и подключить `vikbite.eu` через существующий Caddy.

## Compose и image

- Добавить приложение в `/opt/apps/vikbite` по принятым соглашениям платформы.
- Service name: `web`; container/network alias для Caddy — согласованный стабильный адрес, например `vikbite-web`. В контейнере запускается Node.js standalone server из Astro build.
- Подключить service к уже существующей Docker network `web`.
- Публиковать внутренний порт приложения только внутри Docker network; не добавлять host `ports`.
- Использовать immutable image tag вида `sha-<40 lowercase hex>`.
- Запускать процесс не от root, задать restart policy, разумные resource limits и production Node environment.
- Добавить health endpoint, который проверяет готовность приложения, но не возвращает секреты или содержимое приватной конфигурации.
- Настроить persistent bind mount для `/data`, где хранятся SQLite DB, WAL/shm файлы и backups.
- Создать каталог с корректным owner и правами для пользователя контейнера; не делать весь каталог world-writable.
- Не перезаписывать DB volume при обновлении image. Версионируемые SQLite migrations выполнять перед app startup.
- Проверить SQLite WAL/shm файлы и права пользователя приложения; хранить DB и WAL в одном persistent directory.
- Screenshots/media хранить как SQLite BLOB с ограничением размера и MIME allowlist.
- Добавить DejaVu Sans и DejaVu Sans Bold в образ для серверного PDF. Если шрифты лежат по нестандартным путям, задать `CV_PDF_FONT` и `CV_PDF_FONT_BOLD`.
- Создавать согласованный DB backup через SQLite API, а не произвольное копирование активного файла.

## Caddy

- Изменить текущий `vikbite.eu` site block с `root/file_server` на reverse proxy к внутреннему Astro Node service.
- Сохранить HTTPS, существующие security headers и редирект `www` на canonical domain.
- Проверить, что Caddy и Astro Node service находятся в общей сети `web` и имя сервиса разрешается Docker DNS.
- Не проксировать Node.js-порт наружу напрямую.
- Убедиться, что upload limits и нужный размер request body подходят для лимита Markdown-файлов.
- Настроить отдельные rate limits для `/api/admin/auth/*` и upload endpoint, сохраняя app-level checks.

## Secrets и env

Хранить только в `/opt/apps/vikbite/.env` с owner deploy/root по платформенным правилам и mode `600`:

- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` для Nodemailer; production `MAIL_FROM` — подтверждённый отправляющий адрес;
- `ADMIN_ALLOWED_EMAIL=vikbite@gmail.com` — единственная разрешённая почта;
- `SITE_ORIGIN=https://vikbite.eu` для проверки `Origin`;
- `ADMIN_SESSION_SECRET` и `OTP_HASH_SECRET`, оба случайные и не короче 32 символов;
- `NODE_ENV`, порт и параметры приложения.

Не передавать эти secrets в Docker build args, публичный image, git или workflow logs. Локально почту принимает Mailpit; конкретный production SMTP provider выбирается отдельно, формат конфигурации остаётся стандартным.

Session secret должен оставаться стабильным между обновлениями image. Его ротация — отдельная операция, которая явно завершает все активные admin sessions; обычный deploy не должен менять secret или очищать `admin_sessions`.

## Deployment allowlist платформы

- Добавить `vikbite:web` в `/opt/platform/bin/deploy` с отдельным Compose-файлом и tag variable.
- Добавить project/service pair в `/opt/platform/bin/deploy-wrapper`.
- Изменить только нужные allowlist cases; не расширять SSH-key до произвольной команды.
- Использовать существующие lock, health wait и rollback функции deployment tool.
- Проверить rollback на предыдущий image tag, когда новая версия не healthy.

## Приёмка

- Node service healthy и доступен Caddy по internal network.
- Внешние `/`, `/ru/`, `/es/` возвращают SSR HTML через HTTPS.
- `vikbite.eu:3000` (и host-порт приложения) не открыт из интернета.
- Перезапуск Node service не теряет единую CV-сущность со всеми локалями, страницы, рекомендации, assets и revisions.
- Обновление image не завершает активные admin sessions; после redeploy валидный cookie продолжает работать до штатного expiry/revoke.
- Caddy продолжает обслуживать остальные проекты без перезапуска/изменения их конфигурации.
- Ошибка health check откатывает приложение к предыдущему image.
