"""Package the offline rule exercise for GitHub Pages."""
from io import BytesIO
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
lab = root / "monitoring/challenges/ledger"
output = root / "docs/ledger/alert/ledger.zip"
base = "https://github.com/escloseeysss/kube-after-dark/blob/main/monitoring/"
files = ["README.md", "alerts.yml", "test.yml", "solution/README.md",
         "solution/alerts.yml", "solution/check.sh"]
data = BytesIO()
with ZipFile(data, "w") as archive:
    for name in files:
        content = (lab / name).read_text(encoding="utf-8")
        if name == "README.md":
            content = content.replace("](../../", "](" + base)
        entry = ZipInfo(name)
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, content)

if "--check" in sys.argv:
    if not output.exists() or output.read_bytes() != data.getvalue():
        sys.exit("Run python3 scripts/ledger-zip.py to refresh the exercise ZIP.")
else:
    output.write_bytes(data.getvalue())
