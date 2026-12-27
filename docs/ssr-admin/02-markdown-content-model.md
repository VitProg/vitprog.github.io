# Задача 02 — Единая CV-модель, Markdown import и SQLite

## Цель

Хранить одно общее CV в SQLite. У каждой сущности и каждого текстового поля есть значения EN/RU/ES. Markdown — формат импорта/редактирования, а публичные Astro SSR страницы рендерятся из нормализованного JSON-документа; React используется только для интерактивных islands.

## Одна CV-сущность, три локали

Таблица не содержит по отдельной независимой CV-записи на язык. В SQLite одна запись `cv_documents.id = 'main'`; её JSON содержит все языки рядом в полях:

```json
{
  "schemaVersion": 1,
  "profile": {
    "name": { "en": "Viktor Zhokhov", "ru": "Виктор Жохов", "es": "Viktor Zhokhov" },
    "role": { "en": "Senior Product Engineer / Feature Lead", "ru": "...", "es": "..." }
  },
  "about": {
    "paragraphs": [
      { "id": "about-1", "text": { "en": "...", "ru": "...", "es": "..." } }
    ]
  },
  "experience": [
    {
      "id": "fundraise-up",
      "company": { "en": "Fundraise Up", "ru": "Fundraise Up", "es": "Fundraise Up" },
      "roles": [
        {
          "id": "fundraise-up-feature-lead",
          "title": { "en": "Feature Lead", "ru": "...", "es": "..." },
          "dates": { "en": "Jul 2026 – Dec 2026", "ru": "...", "es": "..." },
          "summary": { "en": "...", "ru": "...", "es": "..." },
          "bullets": { "en": ["..."], "ru": ["..."], "es": ["..."] }
        }
      ]
    }
  ]
}
```

Остальные известные сущности: `contact`, `about`, `experience`, `projects`, `education`, `certifications`, `languages`, `skills`. У сущностей есть стабильный `id`, sort order и localized fields. Список компаний/ролей/проектов — сущности, bullets и абзацы — локализованные поля этих сущностей. Общие для языков URL, email, phone и даты можно хранить один раз, если значение идентично; форматируемый/локализуемый текст хранить как `{en, ru, es}`.

## Таблицы SQLite

- `cv_documents(id PRIMARY KEY CHECK(id = 'main'), schema_version, content_json, updated_at, revision)` — единая активная CV-запись со всеми локалями.
- `cv_sources(locale PRIMARY KEY, source_markdown, updated_at, revision)` — последние загруженные Markdown-исходники по языкам.
- `portfolio_pages(id PRIMARY KEY, slug UNIQUE, content_json, status, sort_order, updated_at, revision)` — единая сущность страницы со всеми языковыми полями и JSON-блоками.
- `recommendations(id PRIMARY KEY, content_json, visible, sort_order, updated_at)` — единая рекомендация с оригиналом и optional переводами в JSON.
- `assets(id PRIMARY KEY, owner_type, owner_id, filename, mime_type, content BLOB, sha256, size_bytes, created_at)` — скриншоты и медиа.
- `content_revisions(id PRIMARY KEY, entity_type, entity_id, content_json, source_markdown, created_at, actor_email)` — предыдущие версии.
- `otp_challenges`, `admin_sessions`, `login_rate_limits` — OTP challenge state, sessions и throttling.

## Markdown import и merge языков

1. Начальная инициализация читает три текущих файла `cv/V4_EN.md`, `cv/V4_RU.md`, `cv/V4_ES.md`, разбирает каждый в locale projection и объединяет их в одну CV JSON-сущность.
2. Сопоставлять сущности по stable IDs/явным keys и структуре секций, не по переведённой строке компании. Для начальных файлов проверить совпадение типов/порядка entities и вложенных roles.
3. Загрузка одного языка обновляет только значения этой locale в общей JSON-записи; EN/RU/ES не дублируют всё CV целиком в разных рядах.
4. Если меняется структура списка — добавить/удалить/переместить компанию, role или project — импортировать пакет всех трёх языков или дать явный mapping stable IDs. Не привязывать сущности молча только по позиции.
5. Preview показывает, какие entities/fields изменятся, какие останутся прежними, пропущенные поля и ошибки сопоставления.
6. Markdown парсер распознаёт headings, paragraphs, bullet lists, контактные записи и вложенные role blocks. Raw HTML/MDX не исполняется.
7. Перед публикацией проверять Zod/runtime schema: обязательные поля, locale map, даты, стабильные IDs, ссылки и допустимые block types.
8. Одной SQLite-транзакцией сохранить CV JSON, source Markdown и revision.

## Долгий SSR cache

- Сервер загружает единую CV запись из SQLite и выбирает нужные поля по route locale.
- Astro server routes задают долгий route cache через `Astro.cache.set({ maxAge, tags })`; CV routes используют общий tag `cv:main`, потому что все языки хранятся в одной сущности.
- Настроить официальный Astro in-memory cache provider. В этой версии запускается один Node-инстанс; кеш — только ускорение SSR, SQLite остаётся источником истины.
- После публикации защищённый Astro endpoint/action инвалидирует `cv:main` через Cache API. После завершения инвалидации следующий запрос рендерится из SQLite и получает свежий HTML.
- Не включать `stale-while-revalidate` для опубликованного контента, если он может вернуть старую версию после публикации. Admin/auth routes кеш не используют.
- Добавить аналогичные tags для общих данных и страниц: `recommendations`, `portfolio:list`, `portfolio:<stable-id>`; главная тегируется и для CV, и для рекомендаций.
- Долгий TTL применяется только внутри Node. На выходе Caddy публичный HTML и sitemap получают `Cache-Control: no-cache`, чтобы новый запрос после публикации доходил до сервера. Админка и preview получают `no-store`. Sitemap формируется напрямую из опубликованных записей SQLite.
- Cache очищается при рестарте контейнера; это безопасно, потому что новые ответы читаются из постоянной SQLite. При будущих нескольких Node instances потребуется общий cache provider или явная межпроцессная invalidation.

## SQLite эксплуатация

- Использовать SQLite через `better-sqlite3`, один Node.js instance, prepared statements, foreign keys, WAL и busy timeout.
- DB file: persistent host volume вне writable layer контейнера.
- Версионируемые migrations выполняются перед запуском приложения; migration не должна удалять контент.
- Assets хранить как BLOB с лимитами и MIME allowlist.
- Backup делать SQLite backup API/`VACUUM INTO` с учётом WAL; проверить восстановление.

## Приёмка

- Начальный импорт создаёт одну CV запись с полями EN/RU/ES, все факты и список сущностей соответствуют трём V4 Markdown-файлам.
- У каждого company/role/project ID один на всех языках; у каждого локализованного поля есть EN/RU/ES значение.
- Импорт одного языка изменяет только эту locale и не затирает две другие.
- Изменение структуры entity list требует сопоставления и не применяется молча.
- Ошибка import/schema validation не меняет active JSON.
- CV routes рендерят выбранный язык из одной общей записи.
- Изменение одной локали инвалидирует общий CV cache; следующий запрос показывает новую версию.
- Перезапуск контейнера и восстановление backup сохраняют JSON, Markdown source, assets и revisions.
