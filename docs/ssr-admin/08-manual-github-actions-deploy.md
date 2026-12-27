# Задача 08 — Ручной deploy Nuxt через GitHub Actions

## Цель

Публиковать Nuxt SSR image по кнопке. Обычный push не запускает deployment. Workflow берёт выбранную в GitHub ревизию, собирает её в immutable image и передаёт серверному wrapper только короткую команду с commit SHA.

## Workflow

- `.github/workflows/deploy-vikbite-ssr.yml` запускается только по `workflow_dispatch`.
- Workflow собирает `Dockerfile` из корня репозитория и публикует `ghcr.io/vitprog/vitprog.github.io:sha-<github.sha>`.
- После публикации image workflow вызывает ограниченную SSH-команду `web sha-<40 lowercase hex>`.
- Серверный deployment tool скачивает образ, обновляет Compose service `web`, ждёт healthcheck и возвращает предыдущий Nuxt image, если новый не стал healthy.
- Первый переход переключает Caddy с прежнего статического корня на внутренний Node SSR service. Серверный Caddy и внешний маршрут меняются только во время отдельной ручной выкладки.
- Deployment не заменяет SQLite volume, не отзывает `admin_sessions` и не ротирует session secret.
- Actions summary показывает commit SHA, image tag, результат workflow и URL сайта.

## SSH и permissions

- Используется отдельный dedicated SSH key только для vikbite.eu.
- Forced command принимает строго `web sha-<40 lowercase hex>`, привязывает команду к `vikbite:web` и не предоставляет интерактивную shell или port forwarding.
- Private key хранится в GitHub secret `VIKBITE_SSH_PRIVATE_KEY`. SSH host key закреплён в `deploy/known_hosts`; проверка host key не отключается.
- Workflow permissions минимальны: `contents: read` и `packages: write`.
- Для private GHCR image на сервере хранится ограниченный pull credential; если image public, отдельный pull token не требуется.

## Текущее состояние и prerequisites сервера

- Workflow в репозитории собирает `Dockerfile`, отправляет image с SHA-тегом и сохраняет команду `web sha-<sha>`.
- Нужный серверный deploy wrapper/allowlist для этого контракта, Compose target `vikbite:web`, GHCR pull и health-based rollback ещё должны быть проверены и настроены на платформенном сервере. Локальные файлы репозитория не управляют `/opt/platform/bin/deploy` и не подтверждают его текущую конфигурацию.
- До включения workflow убедиться, что server wrapper запускает Nuxt Compose-файл `compose.yml` из `/opt/apps/vikbite`, передаёт `IMAGE_TAG=sha-<sha>`, сохраняет `.env` mode `600` и persistent `/opt/apps/vikbite/data`.
- Внешняя Docker network `web` должна существовать; Caddy upstream — `vikbite-web:4321`. У сервиса нет host port.
- Environment включает email `vikbite@gmail.com`, `SITE_ORIGIN`, неизменные `ADMIN_SESSION_SECRET`, `OTP_HASH_SECRET`, SMTP settings и production `MAIL_FROM`. Секреты остаются на сервере и не попадают в image, workflow arguments или logs.
- Серверная настройка allowlist, фактическое переключение Caddy и deployment в рамках локальных изменений не выполняются.

## Публикация CV отдельно от приложения

- Markdown-импорт и визуальный редактор сохраняют CV в SQLite. Они не запускают GitHub Actions и не создают commit.
- Workflow нужен при изменениях UI, SSR, API routes, auth или admin logic.
- Новый image не перезаписывает опубликованный документ, версии, assets или сессии из SQLite.

## Приёмка

- На странице Actions есть кнопка запуска Nuxt SSR workflow вручную; обычный push deployment не запускает.
- Успешный запуск публикует выбранный SHA, а не изменяемый `latest` tag.
- Неуспешная сборка не меняет production; неуспешный healthcheck возвращает предыдущий Nuxt image.
- Повторный запуск одного SHA остаётся безопасным.
- После redeploy сохраняются SQLite content и действующие admin sessions.
- SSH host key проверяется; workflow не печатает secrets.
