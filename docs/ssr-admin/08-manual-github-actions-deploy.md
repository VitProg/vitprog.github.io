# Задача 08 — Ручной deploy через GitHub Actions

## Цель

Сохранить публикацию приложения по кнопке. Git push сам по себе ничего не выкладывает; workflow запускается через GitHub Actions UI и выкатывает выбранную ревизию приложения.

## Workflow

- Триггер только `workflow_dispatch`.
- Пользователь выбирает branch в GitHub UI; workflow фиксирует commit SHA, который GitHub передал для этого запуска.
- Workflow проверяет исходники и собирает production Docker image.
- Image публикуется в GHCR immutable tag `sha-<github.sha>`.
- Workflow вызывает server deploy wrapper ограниченной SSH-командой для `vikbite:web` и этого SHA-тега.
- Серверный deployment tool скачивает образ и обновляет service `web`. При первом deploy он напрямую переключает Caddy с `file_server` на Astro Node reverse proxy; параллельный статический сайт и сохранённая копия старого сайта не предусматриваются.
- Перед переключением Caddy проверить готовность Astro по внутреннему адресу. После переключения проверить публичный HTTPS. Для следующих deploy использовать rollback только на предыдущий Astro image, если он доступен; старую статическую версию не включать в rollback chain.
- Deploy не заменяет SQLite volume, не отзывает `admin_sessions` и не меняет session secret.
- На странице Actions выводятся выбранный commit, image tag, результат health check и итоговый URL.

## SSH и permissions

- Использовать отдельный dedicated SSH key для этого deployment.
- Ключ имеет forced command; нельзя получить shell, port forwarding или произвольную sudo-команду.
- Разрешённая команда валидирует точную пару `web sha-<40 hex>` и жёстко привязывает её к проекту `vikbite`.
- Private key хранить только в repository/environment secret.
- Pin SSH host key в versioned `known_hosts`; не отключать host verification.
- Workflow permissions минимальны: contents read и package write для GHCR.
- Если GHCR image private, серверный pull credential хранить на сервере с ограниченными правами. Если image public, отдельный pull token не нужен.

## Реализация в репозитории и prerequisite сервера

- Для Astro добавлен отдельный manual workflow `.github/workflows/deploy-vikbite-ssr.yml`. Он собирает `astro-site/Dockerfile`, публикует `ghcr.io/vitprog/vitprog.github.io:sha-<github.sha>` и отправляет SSH-команду строго в формате `web sha-<40 lowercase hex>`.
- Workflow использует GitHub secret `VIKBITE_SSH_PRIVATE_KEY` и закреплённый ключ из `deploy/known_hosts`; image push использует `GITHUB_TOKEN` с `packages: write`.
- Существующий `.github/workflows/deploy-vikbite.yml` всё ещё публикует статический архив. До первой production-публикации SSR его нужно отключить, чтобы не оставить кнопку, способную перезаписать сайт статикой. Этот workflow намеренно не изменён при подготовке SSR-пути.
- На сервере необходимо настроить dedicated ключ так, чтобы forced command вызывал `/opt/platform/bin/deploy-wrapper`, а allowlist пропускал только пару `vikbite:web` с SHA-тегом. Wrapper должен передать тег существующему `/opt/platform/bin/deploy`, дождаться container health и выполнить rollback на предыдущий Astro image при неуспехе. Произвольный shell и команды вне allowlist запрещены.
- Платформенный deploy target должен указывать на `astro-site/compose.yml`, задавать `IMAGE_TAG=sha-<sha>` при Compose invocation и работать из `/opt/apps/vikbite`. Файл `.env` там содержит app secrets, имеет mode `600`, сохраняется между deploy и не пересоздаётся workflow; `IMAGE_TAG` передаётся отдельно инструментом deploy, если это нужно текущей платформенной схеме.
- Один раз подготовить `/opt/apps/vikbite/data` с владельцем UID/GID контейнерного `node` (1000:1000) и ограниченными правами, внешнюю Docker network `web` и Caddy reverse proxy на alias `vikbite-web:4321`. У сервиса нет host port. До включения public route проверить внутренний health URL и затем HTTPS URL.
- `.env` должен содержать разрешённый admin email, `SITE_ORIGIN`, неизменный `ADMIN_SESSION_SECRET`, `OTP_HASH_SECRET`, SMTP settings и production `MAIL_FROM`. Секреты не помещать в image или workflow variables.
- Сервер должен иметь доступ к GHCR (настроить pull credential с ограниченными правами, если image не public), Docker Compose и совместимую `linux/amd64` архитектуру.
- Выполнение этих серверных prerequisites и actual deploy требуют доступа к платформенному серверу, которого в локальном проекте нет; они не выполняются этим изменением.

## Публикация CV отдельно от приложения

- Загрузка Markdown через админку не вызывает workflow и не создаёт git commit.
- Workflow нужен при изменениях UI, SSR loader, маршрутов, auth или admin logic.
- Код приложения не должен перетирать persistent CV data при новом image.

## Приёмка

- На вкладке Actions видна кнопка запуска workflow вручную.
- Push commit не запускает deployment.
- Успешный run выкатывает заданный SHA, а не неявно latest.
- Повторный запуск того же SHA допустим и безопасен.
- Неуспешная сборка не меняет production.
- После первого перехода неуспешный health check возвращает предыдущий Astro image, если он существует; возврат к старому статическому сайту не предусмотрен.
- Успешный redeploy сохраняет контент SQLite и действующие admin sessions.
- Проверка SSH host key включена; workflow не печатает private key или secrets.
