"""Build a self-contained Windows x64 ZIP after npm run build."""

import argparse
import shutil
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
PYTHON = "https://www.python.org/ftp/python/3.13.17/python-3.13.17-embed-amd64.zip"
DIGEST = "9e35319bffedab8b36ad44d8f377cb4f1733bcec257a0b6d04d94f01486ddb38"


def package(directory: Path, cached: Path | None):
    archive = directory / "python.zip"
    if cached:
        shutil.copyfile(cached, archive)
    else:
        with urlopen(PYTHON, timeout=60) as source:
            archive.write_bytes(source.read())
    if sha256(archive.read_bytes()).hexdigest() != DIGEST:
        raise ValueError("Embedded Python checksum mismatch")
    base = directory / "JBTick"
    runtime = base / "runtime"
    with ZipFile(archive) as z:
        z.extractall(runtime)
    (runtime / "python313._pth").write_text("python313.zip\n.\nLib/site-packages\n..\n")
    requirements = directory / "requirements.txt"
    run(
        [
            "uv",
            "export",
            "--locked",
            "--no-dev",
            "--no-emit-project",
            "--output-file",
            requirements,
            "--quiet",
        ],
        cwd=ROOT,
        check=True,
    )
    packages = runtime / "Lib/site-packages"
    run(
        [
            "uv",
            "pip",
            "install",
            "--target",
            packages,
            "--python-platform",
            "x86_64-pc-windows-msvc",
            "--python-version",
            "3.13",
            "--require-hashes",
            "--only-binary",
            ":all:",
            "-r",
            requirements,
        ],
        cwd=ROOT,
        check=True,
    )
    if not (packages / "pydantic_core/_pydantic_core.cp313-win_amd64.pyd").exists():
        raise ValueError("Missing native Windows extension")
    for file in (
        "Start JBTick.cmd",
        "Check installation.cmd",
        "Start with paper data.cmd",
        "launch.py",
        "README.md",
        "DECISIONS.md",
        "ROADMAP.md",
    ):
        shutil.copy(ROOT / file, base)
    # Only distribute reviewed public examples, never arbitrary local exports.
    for folder, patterns in {
        "backend": ["*.py"],
        "frontend/dist": [
            "index.html",
            "mark.svg",
            "assets/*.woff2",
            "assets/*.js",
            "assets/*.css",
        ],
        "docs": [
            "ARCHITECTURE.md",
            "CASE_STUDY.md",
            "DATA.md",
            "INTERVIEW.md",
            "METHODOLOGY.md",
            "VALIDATION.md",
            "hedge-results.csv",
            "JBTick-Hedge-Study.pdf",
            "JBTick-Walkthrough.mp4",
            "comparison.png",
            "heatmap.png",
            "learning.png",
            "market-overview.png",
            "options-chain.png",
            "portfolio.png",
            "pricing-lab.png",
            "research.png",
            "strategy.png",
            "surface.png",
        ],
    }.items():
        for pattern in patterns:
            files = list((ROOT / folder).glob(pattern))
            if not files:
                raise ValueError(f"Missing release files for {folder}/{pattern}")
            for source in files:
                target = base / source.relative_to(ROOT)
                target.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy(source, target)
    (base / "scripts").mkdir()
    shutil.copy(ROOT / "scripts/hedge_study.py", base / "scripts")
    notices = base / "licenses"
    notices.mkdir()
    for dep in [
        "react",
        "react-dom",
        "scheduler",
        "lucide-react",
        "@fontsource-variable/inter",
        "@fontsource-variable/jetbrains-mono",
        "tailwindcss",
    ]:
        shutil.copy(
            ROOT / "frontend/node_modules" / dep / "LICENSE",
            notices / (Path(dep).name + ".txt"),
        )
    dest = ROOT / "JBTick-1.0.0-Windows-x64.zip"
    with ZipFile(dest, "w", ZIP_DEFLATED) as out:
        for path in sorted(base.rglob("*")):
            if path.is_file() and packages / "bin" not in path.parents:
                out.write(path, path.relative_to(directory))
    with ZipFile(dest) as out:
        if out.testzip() is not None:
            raise ValueError("Damaged Windows ZIP")
        for rel in (
            "runtime/python.exe",
            "runtime/python313._pth",
            "runtime/sqlite3.dll",
            "runtime/Lib/site-packages/reportlab/fonts/Vera.ttf",
            "frontend/dist/index.html",
            "backend/diagnostics.py",
            "Check installation.cmd",
            "Start JBTick.cmd",
            "runtime/LICENSE.txt",
            "runtime/Lib/site-packages/reportlab/fonts/bitstream-vera-license.txt",
        ):
            out.getinfo("JBTick/" + rel)
    print(dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--python-zip", type=Path)
    with TemporaryDirectory(dir=ROOT) as tmp:
        package(Path(tmp), parser.parse_args().python_zip)
