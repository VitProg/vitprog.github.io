# Задача 09 — Конструктор портфолио-страниц из JSON-блоков

## Цель

Добавлять кейсы Photo Archive, RitMoney и будущие проекты из админки как структурированные данные. Astro рендерит их на сервере из allowlisted компонентов; React подключается точечно для нужной интерактивности. Полноразмерный HTML-документ и загруженный JavaScript не используются.

## Маршруты

- Список проектов: `/portfolio/`.
- Детальная страница: `/portfolio/<slug>/`.
- Первые slugs: `photo-archive`, `ritmoney`.
- URL и slug постоянные; менять slug можно только с отдельной настройкой redirect.
- Для одного `slug` хранить одну запись страницы с `locales.en`, `locales.ru`, `locales.es`; не создавать отдельную независимую страницу на каждую локаль. Если перевода нет, локализованный URL не публиковать, а переключатель показывает только доступные варианты.

## Модель JSON-страницы

```json
{
  "schemaVersion": 1,
  "slug": "photo-archive",
  "locales": {
    "en": {
      "title": "Photo Archive",
      "description": "A private photo library for organizing and sharing albums.",
      "role": "Product and engineering",
      "blocks": [
        { "type": "hero", "title": "...", "summary": "...", "assetId": "..." },
        { "type": "gallery", "heading": "Screenshots", "assetIds": ["...", "..."] }
      ]
    },
    "ru": null,
    "es": null
  },
  "published": true,
  "sortOrder": 10,
  "canonicalSlug": "photo-archive"
}
```

Each localized title, description, role and block content lives under the corresponding locale key. Editing one locale must preserve the other two. Shared asset IDs, stable page ID, slug, publication state and sort order are stored once. Adding/removing pages or changing their slug requires an explicit stable ID mapping across available locale content.

В первой версии разрешены только типы `hero`, `richText`, `gallery`, `featureList`, `steps`, `quote`, `metrics`, `callToAction`. Для каждого типа определить TypeScript type и server-rendered Astro component. React component использовать только там, где блоку нужна клиентская интерактивность. Неиспользуемый тип не добавлять ради абстрактной гибкости.

## Админский интерфейс

- Создать одну страницу по stable ID и slug, затем заполнять локализованные поля EN/RU/ES.
- При изменении одной локали сохранять остальные locale projections без изменений; preview и diff показывать отдельно по языкам.
- Добавлять, редактировать, удалять и пересортировывать разрешённые блоки.
- Загружать скриншоты в asset library и ссылаться на них по asset ID.
- Сохранять страницу как draft и публиковать после preview.
- Preview показывать теми же Astro components, что и публичный URL, но с `noindex` и только при действующей OTP-сессии.
- Hide/unpublish немедленно исключает URL из публичного списка и sitemap; удалить означает удалить активную запись после подтверждения.
- Создавать content revision перед каждой мутацией; позволить восстановить предыдущую публикацию.
- Не требовать GitHub Actions для изменения текста, блоков, статуса или сортировки.

## SQLite и assets

- `portfolio_pages` хранит одну JSON-сущность на stable page ID/slug со всеми доступными локалями внутри `locales`.
- `assets` хранит screenshot bytes как BLOB вместе с mime type, original filename, dimensions, byte size, checksum и владельцем.
- Применить лимиты на размер отдельного изображения и общий объём страницы; сжимать/валидировать изображения при upload.
- Проверять доступ к скриншоту при выдаче. Публичный asset доступен только пока на него ссылается опубликованная страница. В preview требуется сессия. Публичные ответы используют ETag с обязательной перепроверкой, preview получает `no-store`.
- Проверить MIME по содержимому, а не только по расширению. Reject executable/html/svg в первой версии; разрешённый raster allowlist: JPEG, PNG, WebP.
- Для публичной публикации активировать страницу и все её assets транзакционно.

## Безопасность контента

- Rich text — ограниченный Markdown, не raw HTML и не MDX.
- Валидация URL: HTTPS для внешних ссылок; локальные image refs только по существующему asset ID.
- Не принимать произвольные React component names, CSS, JS, iframe, object/embed или remote script.
- Защищать формы и upload endpoints OTP-сессией + CSRF/origin validation.
- Скриншоты Photo Archive не должны раскрывать реальные личные фотографии, имена/контакты или содержимое частных альбомов без явного одобрения владельца. Не подменять реальные экраны выдуманными данными.
- Для RitMoney использовать только подтверждённые описания и безопасные скриншоты; не публиковать NDA-материалы, реальные финансовые данные или секреты.

## SEO и responsive UI

- Детальная страница получает title/description, canonical, Open Graph image и JSON-LD согласно фактическому содержанию.
- Published pages включены в sitemap и достижимы через внутренние links из списка проектов/навигации.
- Draft/hidden page и preview имеют `noindex`; unpublished pages не входят в sitemap.
- Gallery — responsive, задаёт width/height или aspect ratio, имеет alt/caption, не создаёт CLS и поддерживает lazy loading ниже первого экрана.
- Макет удобен при ширинах 360/390/768/1024 px и desktop, без горизонтального overflow.

## Приёмка

- В админке создаются единые сущности страниц Photo Archive и RitMoney; блоки, текст и скриншоты локализуются в рамках этой сущности.
- Страницы доступны по отдельным стабильным URL и SSR-rendered в HTML.
- Создание/изменение/hide/reorder отражается на следующем запросе без деплоя приложения.
- Превью показывает фактический будущий вид и не индексируется.
- Assets переживают перезапуск и развёртывание нового image.
- Опубликованные страницы индексируемы, а draft/hidden не индексируются и не попадают в sitemap.
- Админка блокирует недопустимые block types, URL, файлы и отсутствие alt text для смысловых изображений.
- Интерфейс адаптивен для телефона, планшета и desktop.
