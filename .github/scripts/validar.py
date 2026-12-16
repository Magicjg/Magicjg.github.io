"""Offline checks for AJ public files. Run with Python 3.11 or newer."""
import hashlib
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit
import zipfile


def require(ok, message):
    if not ok:
        raise SystemExit(message)


paths = set(subprocess.check_output(["git", "ls-files", "-z"]).decode().strip("\0").split("\0"))
blocked = re.compile(
    r"(^|/)(\.env($|\.)|client_secret|AJ[_-]Brand[_-]Identity|AJ-Revision|AJ-RC\d|AJ-Lanzamiento|"
    r"supabase/\.temp|audit\.json|evidencia/|capturas/|\.npmrc|\.netrc|id_rsa|private/)|"
    r"\.(pem|pfx|key|log|psd|ai|p12|kdbx|sql\.gz)$", re.I
)
for name in sorted(paths):
    p = Path(name)
    require(not blocked.search(name) or name == ".env.example", "Revisar archivo reservado")
    require(not p.is_symlink() and p.is_file(), "Revisar archivo no regular")
    if p.suffix.lower() in {".js",".mjs",".ts",".json",".html",".md",".css",".txt",".sql",".yml"}:
        data = p.read_bytes()
        require(not re.search(rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|sb_secret_[\w-]{16,}|"
                              rb"(?i:[a-z]:[\\/]Users[\\/]|/Users/|/home/[a-z0-9_.-]+/)|"
                              rb'"client_secret"\s*:\s*"[^"]{12,}"', data),
                "Posible secreto o ruta local. Revisar en privado.")
    if p.suffix.lower() in {".zip",".7z",".rar",".tar",".tgz",".gz"}:
        require(name in {"brand/wallpapers/idle.zip", "brand/wallpapers/live.zip"}, "Paquete sin aprobar")
        with zipfile.ZipFile(name) as z:
            expected = {"index.html","preview.jpg","project.json","LEEME.txt","USO-PERSONAL.txt"}
            require(len(z.namelist()) == 5 and set(z.namelist()) == expected, "Contenido ZIP inesperado")
            require(sum(i.file_size for i in z.infolist()) < 10000000 and not z.testzip(), "ZIP dañado")
            require(z.read("index.html") == p.with_suffix(".html").read_bytes(), "Vista previa diferente del ZIP")


def resource(url, base):
    u = urlsplit(url.strip())
    if u.scheme or u.netloc or not u.path:
        return
    path = unquote(u.path)
    target = (Path(path.lstrip("/")) if path.startswith("/") else Path(base).parent / path).resolve()
    require(target.is_relative_to(Path.cwd()), "Ruta externa en " + base)
    if target.is_dir():
        target = target / "index.html"
    require(target.relative_to(Path.cwd()).as_posix() in paths, "Falta un recurso local en " + base)


class Links(HTMLParser):
    def handle_starttag(self, tag, attrs):
        for k, v in attrs:
            if v and k in {"src","href","poster"}:
                resource(v, page)


for page in sorted(p for p in paths if "/" not in p and p.endswith(".html")):
    Links().feed(Path(page).read_text(encoding="utf-8-sig"))
for sheet in sorted(p for p in paths if p.endswith(".css") and "/vendor/" not in p):
    for url in re.findall(r"""url\(['"]?([^'")]+)""", Path(sheet).read_text("utf8")):
        resource(url, sheet)

expected = {}
for line in Path(".github/vendor.sha256").read_text("utf8").splitlines():
    digest, name = line.split("  ", 1)
    expected[name] = digest
vendor = {p for p in paths if "/vendor/" in p or p.startswith("brand/fonts/")}
require(vendor == set(expected), "Actualizar inventario de terceros")
for name in sorted(vendor):
    data = Path(name).read_bytes()
    if name.endswith((".js",".mjs",".css",".txt",".md",".markdown","LICENSE","COPYING")):
        data = data.replace(b"\r\n",b"\n")
    require(hashlib.sha256(data).hexdigest() == expected[name], "Revisar huella de " + name)
for name in ["pdf.min.mjs","pdf.worker.min.mjs"]:
    require(b"6.5.438" in Path("merge/vendor", name).read_bytes(), "Versión inesperada de PDF.js")
    require(name+"?v=6.5.438" in Path("merge/editor.js").read_text("utf8"), "Revisar worker y editor")
print("AJ web OK")
