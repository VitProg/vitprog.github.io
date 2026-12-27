#!/usr/bin/env python3
"""Build the three static portfolio pages from the full v4 CV sources."""

from __future__ import annotations

import html
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = "https://vikbite.eu"

LANGUAGES = {
    "en": {
        "source": ROOT / "cv" / "V4_EN.md",
        "page": ROOT / "index.html",
        "title": "Viktor Zhokhov — Senior Product Engineer / Feature Lead",
        "description": "Senior Product Engineer and Feature Lead with 15+ years in full-stack development, product delivery and AI-assisted engineering.",
        "tagline": "AI-assisted engineering · Developer productivity · Full-stack TypeScript",
        "about": "About",
        "experience": "Experience",
        "projects": "Selected projects",
        "education": "Education",
        "certifications": "Licenses & certifications",
        "languages": "Languages",
        "skills": "Skills",
        "contact": "Contact",
        "contact_line": "Remote B2B worldwide · Remote in Spain · Hybrid in Valencia",
        "get_in_touch": "Get in touch",
        "print": "Print / PDF",
        "footer": "Viktor Zhokhov · Professional portfolio",
        "lang_name": "English",
    },
    "ru": {
        "source": ROOT / "cv" / "V4_RU.md",
        "page": ROOT / "ru" / "index.html",
        "title": "Viktor Zhokhov — Senior Product Engineer / Feature Lead",
        "description": "Senior Product Engineer и Feature Lead с опытом более 15 лет в full-stack-разработке, продуктовой инженерии и разработке с помощью ИИ.",
        "tagline": "Разработка с ИИ · Эффективность разработки · Full stack TypeScript",
        "about": "О себе",
        "experience": "Опыт",
        "projects": "Избранные проекты",
        "education": "Образование",
        "certifications": "Обучение и сертификаты",
        "languages": "Языки",
        "skills": "Навыки",
        "contact": "Контакты",
        "contact_line": "Удалённые B2B-контракты по всему миру · Удалённая работа из Испании · Гибрид в Валенсии",
        "get_in_touch": "Связаться",
        "print": "Печать / PDF",
        "footer": "Viktor Zhokhov · Профессиональное портфолио",
        "lang_name": "Русский",
    },
    "es": {
        "source": ROOT / "cv" / "V4_ES.md",
        "page": ROOT / "es" / "index.html",
        "title": "Viktor Zhokhov — Senior Product Engineer / Feature Lead",
        "description": "Senior Product Engineer y Feature Lead con más de 15 años de experiencia en desarrollo full stack, ingeniería de producto y desarrollo asistido por IA.",
        "tagline": "Ingeniería asistida por IA · Productividad del desarrollo · TypeScript full stack",
        "about": "Sobre mí",
        "experience": "Experiencia profesional",
        "projects": "Proyectos destacados",
        "education": "Formación académica",
        "certifications": "Formación y certificaciones",
        "languages": "Idiomas",
        "skills": "Competencias",
        "contact": "Contacto",
        "contact_line": "B2B en remoto en todo el mundo · Empleo en remoto desde España · Híbrido en Valencia",
        "get_in_touch": "Contactar",
        "print": "Imprimir / PDF",
        "footer": "Viktor Zhokhov · Portfolio profesional",
        "lang_name": "Español",
    },
}


def split_sections(markdown: str) -> tuple[str, dict[str, str]]:
    matches = list(re.finditer(r"(?m)^##\s+(.+?)\s*$", markdown))
    preamble = markdown[: matches[0].start()] if matches else markdown
    sections: dict[str, str] = {}
    for index, match in enumerate(matches):
        end = matches[index + 1].start() if index + 1 < len(matches) else len(markdown)
        sections[match.group(1).strip()] = markdown[match.end() : end].strip()
    return preamble.strip(), sections


def parse_blocks(source: str) -> list[tuple[str, object]]:
    blocks: list[tuple[str, object]] = []
    paragraph: list[str] = []
    bullets: list[str] = []

    def flush_paragraph() -> None:
        if paragraph:
            blocks.append(("p", " ".join(part.strip() for part in paragraph)))
            paragraph.clear()

    def flush_bullets() -> None:
        if bullets:
            blocks.append(("ul", bullets.copy()))
            bullets.clear()

    for raw_line in source.splitlines():
        line = raw_line.strip()
        if not line:
            flush_paragraph()
            flush_bullets()
            continue
        heading = re.match(r"^(#{3,4})\s+(.+)$", line)
        if heading:
            flush_paragraph()
            flush_bullets()
            blocks.append(("h" + str(len(heading.group(1))), heading.group(2).strip()))
        elif line.startswith("- "):
            flush_paragraph()
            bullets.append(line[2:].strip())
        else:
            flush_bullets()
            paragraph.append(line)
    flush_paragraph()
    flush_bullets()
    return blocks


def inline(markup: str) -> str:
    parts = re.split(r"(\[[^\]]+\]\(https?://[^)]+\))", markup)
    rendered: list[str] = []
    link_pattern = re.compile(r"^\[([^\]]+)\]\((https?://[^)]+)\)$")
    for part in parts:
        link = link_pattern.match(part)
        if link:
            label, url = link.groups()
            rendered.append(
                f'<a href="{html.escape(url, quote=True)}" rel="noopener">{html.escape(label)}</a>'
            )
            continue
        text = html.escape(part)
        text = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", text)

        def link_url(match: re.Match[str]) -> str:
            url = match.group(1).rstrip(".,;:")
            suffix = match.group(1)[len(url) :]
            safe_url = html.escape(url, quote=True)
            return f'<a href="{safe_url}" rel="noopener">{url}</a>{suffix}'

        text = re.sub(r"(?<![=\"'])\b(https?://[^\s<]+)", link_url, text)
        rendered.append(text)
    return "".join(rendered)


def render_block(kind: str, value: object) -> str:
    if kind == "p":
        return f"<p>{inline(str(value))}</p>"
    if kind == "ul":
        items = "".join(f"<li>{inline(str(item))}</li>" for item in value)  # type: ignore[union-attr]
        return f"<ul>{items}</ul>"
    if kind == "h3":
        return f"<h3>{inline(str(value))}</h3>"
    if kind == "h4":
        return f"<h4>{inline(str(value))}</h4>"
    raise ValueError(f"Unsupported block type: {kind}")


def section_name(sections: dict[str, str], options: tuple[str, ...]) -> str:
    for option in options:
        if option in sections:
            return option
    raise KeyError(f"Missing CV section: {options}")


def render_articles(source: str, class_name: str) -> str:
    blocks = parse_blocks(source)
    articles: list[str] = []
    current: list[str] = []
    for kind, value in blocks:
        if kind == "h3":
            if current:
                articles.append(f'<article class="{class_name}">' + "".join(current) + "</article>")
            current = [render_block(kind, value)]
        else:
            if not current:
                raise ValueError(f"Content before first ### heading in {class_name}")
            current.append(render_block(kind, value))
    if current:
        articles.append(f'<article class="{class_name}">' + "".join(current) + "</article>")
    return "".join(articles)


def render_about(source: str, label: str) -> str:
    blocks = parse_blocks(source)
    paragraphs = [str(value) for kind, value in blocks if kind == "p"]
    hero_intro = paragraphs[0] if paragraphs else ""
    details = "".join(f"<p>{inline(paragraph)}</p>" for paragraph in paragraphs[1:])
    section = f'<section class="about" id="about"><h2>{label}</h2>{details}</section>'
    return inline(hero_intro), section


def render_details(sections: dict[str, str], cfg: dict[str, str]) -> str:
    aliases = [
        (("Education", "Образование", "Formación académica"), "education", cfg["education"]),
        (("Licenses & certifications", "Обучение и сертификаты", "Formación y certificaciones"), "certifications", cfg["certifications"]),
        (("Languages", "Языки", "Idiomas"), "languages", cfg["languages"]),
        (("Skills", "Навыки", "Competencias"), "skills", cfg["skills"]),
    ]
    result: list[str] = []
    for keys, section_id, label in aliases:
        key = section_name(sections, keys)
        body = "".join(render_block(kind, value) for kind, value in parse_blocks(sections[key]))
        result.append(f'<section id="{section_id}"><h2>{label}</h2>{body}</section>')
    return '<div class="details">' + "".join(result) + "</div>"


def render_contact(source: str, cfg: dict[str, str]) -> str:
    contacts: dict[str, str] = {}
    for kind, value in parse_blocks(source):
        if kind != "ul":
            continue
        for item in value:  # type: ignore[union-attr]
            if ":" in item:
                key, contact_value = item.split(":", 1)
                contacts[key.strip().lower()] = contact_value.strip()

    email = contacts.get("email", "vikbite@gmail.com")
    phone = contacts.get("телефон", contacts.get("teléfono", contacts.get("phone", "+34 665 897 000")))
    links = [
        ("Portfolio", "Портфолио", "Portfolio", "https://vikbite.eu/"),
        ("LinkedIn", "LinkedIn", "LinkedIn", "https://www.linkedin.com/in/viktor-zhokhov/"),
        ("GitHub", "GitHub", "GitHub", "https://github.com/VitProg"),
        ("Telegram", "Telegram", "Telegram", "https://t.me/vitprog"),
    ]
    anchors = [f'<a href="mailto:{html.escape(email)}">{html.escape(email)}</a>']
    anchors.append(f'<a href="tel:{re.sub(r"[^+0-9]", "", phone)}">{html.escape(phone)}</a>')
    language = "ru" if cfg["lang_name"] == "Русский" else "es" if cfg["lang_name"] == "Español" else "en"
    for names in links:
        label = names[1] if language == "ru" else names[2] if language == "es" else names[0]
        anchors.append(f'<a href="{names[3]}" rel="noopener">{label} ↗</a>')
    return (
        f'<section id="contact"><h2>{cfg["contact"]}</h2><p>{cfg["contact_line"]}</p>'
        f'<div class="contact-links">{"".join(anchors)}</div></section>'
    )


def make_main(markdown: str, lang: str) -> str:
    cfg = LANGUAGES[lang]
    preamble, sections = split_sections(markdown)
    role_match = re.search(r"(?m)^\*\*(.+?)\*\*\s*$", preamble)
    role = role_match.group(1) if role_match else "Senior Product Engineer / Feature Lead"
    about_key = section_name(sections, ("About", "О себе", "Sobre mí"))
    intro, about_html = render_about(sections[about_key], cfg["about"])
    experience_key = section_name(sections, ("Experience", "Опыт", "Experiencia profesional"))
    projects_key = section_name(sections, ("Selected Projects", "Избранные проекты", "Proyectos destacados"))
    contact_key = section_name(sections, ("Contact", "Контакты", "Contacto"))
    experience_html = render_articles(sections[experience_key], "job")
    project_html = render_articles(sections[projects_key], "project")
    details_html = render_details(sections, cfg)
    contact_html = render_contact(sections[contact_key], cfg)
    location_match = re.search(r"(?m)^(Paterna.+|Патерна.+)$", preamble)
    location = location_match.group(1) if location_match else "Valencia, Spain"
    return f'''<main id="main">
<section class="hero"><div class="hero-inner"><div class="hero-copy">
<div class="eyebrow"><span class="status" aria-hidden="true"></span><span>{html.escape(location)}</span></div>
<h1>Viktor Zhokhov</h1><p class="role">{html.escape(role)}</p>
<p class="tag">{cfg["tagline"]}</p><p class="intro">{intro}</p>
<div class="actions"><a class="primary" href="mailto:vikbite@gmail.com">{cfg["get_in_touch"]} <span aria-hidden="true">↗</span></a><button type="button" class="secondary" id="print">{cfg["print"]}</button></div>
</div><div class="portrait-wrap"><img class="portrait" src="/assets/portrait.jpg" alt="Viktor Zhokhov" width="238" height="238"></div></div></section>
<div class="content">{about_html}
<section id="experience"><div class="section-title"><span>01</span><h2>{cfg["experience"]}</h2></div><div class="timeline">{experience_html}</div></section>
<section id="projects"><div class="section-title"><span>02</span><h2>{cfg["projects"]}</h2></div><div class="projects">{project_html}</div></section>
{details_html}{contact_html}</div></main>'''


def make_head(template: str, lang: str, cfg: dict[str, str]) -> str:
    head = template[: template.index("</head>") + len("</head>")]
    head = re.sub(r'<html lang="[^"]+"', f'<html lang="{lang}"', head, count=1)
    head = re.sub(r"<title>.*?</title>", f"<title>{html.escape(cfg['title'])}</title>", head, count=1, flags=re.S)
    head = re.sub(
        r'<meta name="description" content="[^"]*">',
        f'<meta name="description" content="{html.escape(cfg["description"], quote=True)}">',
        head,
        count=1,
    )
    head = head.replace("/cv/assets/mark.svg", "/assets/mark.svg")
    path = {"en": "/", "ru": "/ru/", "es": "/es/"}[lang]
    block = (
        f'<link rel="canonical" href="{CANONICAL}{path}">'
        f'<link rel="alternate" hreflang="en" href="{CANONICAL}/">'
        f'<link rel="alternate" hreflang="es" href="{CANONICAL}/es/">'
        f'<link rel="alternate" hreflang="ru" href="{CANONICAL}/ru/">'
        f'<link rel="alternate" hreflang="x-default" href="{CANONICAL}/">'
    )
    head = re.sub(r'<link rel="canonical".*?hreflang="x-default"[^>]*>', block, head, count=1, flags=re.S)
    return head


def build_page(lang: str) -> None:
    cfg = LANGUAGES[lang]
    markdown = cfg["source"].read_text(encoding="utf-8-sig")
    path = cfg["page"]
    template = path.read_text(encoding="utf-8-sig")
    head = make_head(template, lang, cfg)
    main_start = template.index('<main id="main">')
    main_end = template.index("</main>", main_start) + len("</main>")
    prefix = template[template.index("</head>") + len("</head>") : main_start]
    suffix = template[main_end:]
    suffix = re.sub(r"<footer>.*?</footer>", f"<footer>{cfg['footer']}</footer>", suffix, count=1, flags=re.S)
    output = head + prefix + make_main(markdown, lang) + suffix
    path.write_text(output, encoding="utf-8", newline="\n")


def main() -> None:
    for lang in ("en", "ru", "es"):
        build_page(lang)
    (ROOT / "cv" / "index.html").write_text((ROOT / "index.html").read_text(encoding="utf-8"), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
