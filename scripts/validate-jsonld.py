#!/usr/bin/env python3
"""Validate every JSON-LD script in the static CardFair HTML files."""

from __future__ import annotations

import json
import sys
from html.parser import HTMLParser
from pathlib import Path


class JsonLdParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self._active = False
        self._buffer: list[str] = []
        self.blocks: list[str] = []

    def handle_starttag(
        self, tag: str, attrs: list[tuple[str, str | None]]
    ) -> None:
        attributes = dict(attrs)
        if (
            tag.lower() == "script"
            and (attributes.get("type") or "").lower() == "application/ld+json"
        ):
            self._active = True
            self._buffer = []

    def handle_data(self, data: str) -> None:
        if self._active:
            self._buffer.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "script" and self._active:
            self.blocks.append("".join(self._buffer))
            self._active = False


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    html_files = sorted(root.rglob("*.html"))
    errors: list[str] = []
    block_count = 0

    for path in html_files:
        parser = JsonLdParser()
        parser.feed(path.read_text(encoding="utf-8"))

        for index, block in enumerate(parser.blocks, start=1):
            block_count += 1
            try:
                json.loads(block)
            except json.JSONDecodeError as error:
                relative_path = path.relative_to(root)
                errors.append(
                    f"{relative_path}: block {index}, line {error.lineno}, "
                    f"column {error.colno}: {error.msg}"
                )

    if errors:
        print("Invalid JSON-LD:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    print(
        f"Valid JSON-LD: {block_count} blocks across {len(html_files)} HTML files"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
