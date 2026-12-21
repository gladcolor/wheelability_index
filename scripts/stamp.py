"""Add one version tag to every local .js/.css reference in a built site folder.

Browsers keep GitHub Pages files for about ten minutes. Without a tag, a visitor
who reloads right after a deploy can get a new page with old modules. One tag for
all files keeps every module URL identical, so no module loads twice.

    python scripts/stamp.py gh/docs
"""
import hashlib, pathlib, re, sys

root = pathlib.Path(sys.argv[1])
code = sorted(p for p in root.rglob('*') if p.suffix in ('.js', '.css', '.html'))
LOCAL = r"((?!https?:)[^'\"?]+\.(?:js|css))(?:\?v=\w+)?"
rules = {'.js': re.compile(r"((?:from\s*|import\s*|new URL\(\s*)(['\"]))" + LOCAL + r"(\2)"),
         '.html': re.compile(r"((?:href|src)=(['\"]))" + LOCAL + r"(\2)")}
strip = lambda s: re.sub(r"\?v=\w+(?=['\"])", '', s)
tag = hashlib.sha1(b''.join(strip(p.read_text(encoding='utf-8')).encode() for p in code)).hexdigest()[:8]
n = 0
for p in code:
    r = rules.get(p.suffix)
    if not r:
        continue
    s = p.read_text(encoding='utf-8')
    t, k = r.subn(lambda m: f"{m.group(1)}{m.group(3)}?v={tag}{m.group(4)}", s)
    if t != s:
        p.write_text(t, encoding='utf-8', newline='\n')
    n += k
print(f'tag {tag}: {n} references')
