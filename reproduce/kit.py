"""Package the public July deliverables. Run from a checkout after the README replay steps."""
import hashlib
import re
import subprocess
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
results = Path(sys.argv[1]) if len(sys.argv) == 2 else root / "replay-output"
subprocess.run(["node", str(root / "reproduce/verify.cjs"), str(root / "observations.js"), str(results), "--july"], check=True)
site = "https://lzehao63-svg.github.io/cold-storage-dispatch/"
files = {}
readme = (root / "README.md").read_text(encoding="utf8").split("## 历史试算")[0]
guide = """解压后打开 index.html 查看项目概览。逐日明细、原表、需求和技术架构均可离线阅读。模型比较、旧试点工具和完整仓库链接需要联网。

- docs 内有 Word、PDF、Markdown 及试点填报说明。三份空白模板放在 templates 下。
- reference 内有三份 JSON 和四份 CSV，可与本次复算的 replay-output 比对。
- 如要重新生成首页，请在解压目录的副本中执行命令。执行最后一步会用面向线上站点的页面覆盖离线 index.html。

"""
files["README.md"] = (guide + readme.replace("从仓库根目录","从解压根目录")).encode()
# Explicit names prevent accidental inclusion of private workbooks or unrelated files.
for name in (
    "observations.js", "highs.js", "highs.wasm", "HIGHS-LICENSE", "CHART-LICENSE.md", "LUCIDE-LICENSE",
    "reproduce/build.cjs", "reproduce/verify.cjs", "reproduce/export.cjs", "reproduce/replay.cjs",
    "reproduce/learning.py", "reproduce/learning.json", "agents-log.csv", "agents-days.csv",
    "reproduce/package.json", "reproduce/solver.js", "reproduce/overview.cjs",
    "docs/architecture.md", "docs/requirements.md", "docs/试点填报说明.md",
    "data/july-power.xlsx", "data/july-in.xlsx", "data/july-out.xlsx", "data/july-tariff.csv",
    "data/july-workbooks.zip", "chart.umd.js", "replay-data.js", "replay.js", "replay.css", "routes.js",
    "july.css", "site.css", "viewer.js", "viewer.css", "books.css", "tabs.css"
):
    files[name] = (root / name).read_bytes()
for stem in ("301库制冷调度技术架构", "冷库节能算法优化需求文档"):
    for ext in ("docx", "pdf"):
        name = stem + "." + ext
        files["docs/" + name] = (root / name).read_bytes()
for name in ("history_template.csv", "plan_template.csv", "permit_template.json"):
    files["templates/" + name] = (root / name).read_bytes()
for name in ("historical-envelope.json", "historical-maximum.json", "unconstrained.json",
             "三组结果汇总.csv", "逐时温度与电费.csv", "逐笔调整.csv", "每日节费.csv"):
    files["reference/" + name] = (results / name).read_bytes()
for name in ("index.html", "details.html", "requirements.html", "architecture.html", "data.html"):
    page = (root / name).read_text(encoding="utf8")
    page = re.sub(r'<a href="technical-kit\.zip[^"]*"[^>]*>.*?</a>', "", page)
    page = re.sub(r'href="([^"/]+\.(?:docx|pdf))', r'href="docs/\1', page)
    page = re.sub(r'href="((?:tools|rhythm)\.html)', 'href="' + site + r'\1', page)
    page = page.replace('href="./?', 'href="index.html?')
    files[name] = page.encode()
files["SHA256SUMS.txt"] = "".join(hashlib.sha256(v).hexdigest() + "  " + k + "\n" for k,v in files.items()).encode()
with zipfile.ZipFile(root / "technical-kit.zip", "w") as z:
    for name, data in files.items():
        if b"/Users/" in data or b"wxid_" in data:
            raise ValueError(name)
        z.writestr(zipfile.ZipInfo(name, (2026,12,18,0,0,0)), data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
print(len(files), "files in technical-kit.zip")
