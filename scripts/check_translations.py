"""核对静态页面的翻译绑定。

用法：uv run --no-project python scripts/check_translations.py [--base HEAD]
"""

import argparse
import json
import subprocess
import sys
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
PAGES = ("index.html", "pages/about.html")
LOCALES = ("en", "zh-tw", "wyw")
TEXT_ATTRIBUTES = {"alt", "aria-label", "placeholder", "title"}


class SourceBindings(HTMLParser):
    """从 HTML 读取默认文案；同一个键可以出现在多个元素中。"""

    def __init__(self, *, historical=False):
        super().__init__()
        self.historical = historical
        self.values = defaultdict(set)
        self.text_binding = None

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if self.text_binding:
            # 旧版可能给包含子节点的整段富文本绑定一个键。
            if self.historical:
                return
            key, open_tag, _ = self.text_binding
            raise ValueError(f"{key} 的 <{open_tag}> 内包含 <{tag}>，请给纯文本节点单独绑定")
        if "data-translate-key" not in attributes:
            return
        key = attributes["data-translate-key"]
        if not key or not key.strip():
            raise ValueError(f"{self.getpos()[0]} 行的翻译键为空")
        attribute = attributes.get("data-translate-attr")
        if attribute is None:
            self.text_binding = (key, tag, [])
        else:
            if attribute not in TEXT_ATTRIBUTES or attribute not in attributes:
                raise ValueError(f"{key} 的翻译属性无效或缺少中文默认值：{attribute}")
            self.add_value(key, attributes[attribute])

    def handle_data(self, data):
        if self.text_binding:
            self.text_binding[2].append(data)

    def handle_endtag(self, tag):
        if self.text_binding and self.text_binding[1] == tag:
            key, _, parts = self.text_binding
            self.add_value(key, "".join(parts))
            self.text_binding = None

    def add_value(self, key, value):
        if not value or not value.strip():
            raise ValueError(f"{key} 缺少简体中文默认值")
        self.values[key].add(" ".join(value.split()))


def binding_values(read, *, historical=False):
    values = defaultdict(set)
    for page in PAGES:
        content = read(page)
        if content is None:
            continue
        parser = SourceBindings(historical=historical)
        try:
            parser.feed(content)
            parser.close()
            if parser.text_binding:
                raise ValueError(f"{parser.text_binding[0]} 的绑定元素缺少结束标签")
        except ValueError as error:
            raise ValueError(f"{page}：{error}") from error
        for key, text in parser.values.items():
            values[key].update(text)
    return values


def unique_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"重复的 JSON 键：{key}")
        result[key] = value
    return result


def read_locale(read, path):
    content = read(path)
    if content is None:
        return {}
    try:
        values = json.loads(content, object_pairs_hook=unique_keys)
        if not isinstance(values, dict) or any(not isinstance(value, str) for value in values.values()):
            raise ValueError("翻译配置必须是字符串键值组成的 JSON 对象")
        return values
    except ValueError as error:
        raise ValueError(f"{path}：{error}") from error


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8")


def main():
    cli = argparse.ArgumentParser(description="校验简体中文页面与各语言 JSON 的翻译键")
    cli.add_argument("--base", metavar="提交", help="提示已修改中文、译文未修改的字段，例如 HEAD")
    args = cli.parse_args()

    def read(path):
        return (ROOT / path).read_text(encoding="utf-8")

    base = None
    if args.base:
        result = git("rev-parse", "--verify", "--end-of-options", f"{args.base}^{{commit}}")
        if result.returncode:
            cli.error(f"找不到 Git 提交：{args.base}")
        base = result.stdout.strip()

    def read_base(path):
        result = git("show", f"{base}:{path}")
        return result.stdout if result.returncode == 0 else None

    failed = False
    try:
        current = binding_values(read)
        previous = binding_values(read_base, historical=True) if base else {}
        edited = {key for key in current.keys() & previous.keys() if current[key] != previous[key]}
        for language in LOCALES:
            path = f"locales/{language}.json"
            try:
                values = read_locale(read, path)
                old_values = read_locale(read_base, path) if base else {}
            except (OSError, ValueError) as error:
                print(f"错误 {language}：{error}", file=sys.stderr)
                failed = True
                continue
            unknown = sorted(values.keys() - current.keys())
            missing = sorted(key for key in current if not values.get(key, "").strip())
            review = sorted(key for key in edited if values.get(key, "").strip() and values[key] == old_values.get(key))
            if unknown:
                print(f"错误 {language}：未知或废弃的键 {', '.join(unknown)}", file=sys.stderr)
                failed = True
            if missing:
                print(f"提示 {language} 缺译，页面显示简体中文：{', '.join(missing)}")
            if review:
                print(f"提示 {language} 中文已改，译文未改，请复核：{', '.join(review)}")
            if not (unknown or missing or review):
                print(f"{language}：{len(current)} 个绑定键均对齐")
    except (OSError, ValueError) as error:
        print(f"错误：{error}", file=sys.stderr)
        return 1
    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
