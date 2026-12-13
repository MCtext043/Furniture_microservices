import json
import re
from pathlib import Path

SOURCE = Path(r"C:\Users\user\Documents\Obsidian Vault\Банк аргументов.md")
OUT = Path(__file__).with_name("data.js")

# Only phrases explicitly present in the source are used as theme labels.
THEMES = [
    ["милосердие", "доброта", "контраст внутреннего и внешного миров персонажа", "человек и природа"],
    ["Милосердие", "чудо в людях", "сострадание"],
    ["разрушительное влияние войны на жизнь человека", "отважность", "мужество", "патриотизм", "доброта"],
    ["поддержка близкого", "самопожертвование для близкого человека", "любовь в жизни человека"],
    ["самопожертвование"],
    ["равнодушие родитьелей", "вред прогресса", "подмена ценностей"],
    ["меркантильность", "безнравствие", "ценность человеческой жизни"],
    ["ценность искусства", "цель в жизни"],
    [],
    [],
]

lines = SOURCE.read_text(encoding="utf-8-sig").splitlines()
blocks = []
for line in lines[1:]:
    if not line.strip():
        continue
    if line.startswith("\t"):
        if blocks:
            blocks[-1][1].append(line.strip())
    else:
        blocks.append([line.strip(), []])

assert len(blocks) == len(THEMES), (len(blocks), len(THEMES))
works = []
for index, ((heading, paragraphs), themes) in enumerate(zip(blocks, THEMES), 1):
    match = re.fullmatch(r'(.+?)\s+"([^"]+)"\.?\s*(?:Герои:\s*(.*))?', heading)
    if not match:
        raise ValueError(f"Cannot parse heading: {heading}")
    author, title, heroes = match.groups()
    if not heroes and title == "Парикмахер Леонард":
        heroes = "Леонард"
    works.append({
        "id": index,
        "author": author,
        "title": title,
        "heroes": heroes or "",
        "themes": themes,
        "text": "\n".join(paragraphs),
    })

OUT.write_text("window.WORKS = " + json.dumps(works, ensure_ascii=False, indent=2) + ";\n", encoding="utf-8")
