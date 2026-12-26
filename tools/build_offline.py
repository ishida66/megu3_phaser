#!/usr/bin/env python3
"""Build a standalone offline copy of MEGU (PC + Mobile + PWA) into dist-offline/."""
import hashlib
import json
import os
import re
import shutil
import stat
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist-offline"

COPY_DIRS = ["js", "assets", "vendor"]


def _force_remove(func, path, exc_info):
    os.chmod(path, stat.S_IWRITE)
    func(path)


def remove_dir(path: Path) -> None:
    if path.exists():
        shutil.rmtree(path, onerror=_force_remove)


def patch_index_html(html: str, has_local_fonts: bool) -> str:
    # 1. Force offline flag, hide auth screen, and add PWA manifest/iOS tags.
    offline_head = (
        '<script>window.MEGU_OFFLINE = true;</script>\n'
        '<style>#megu-auth-screen{display:none!important}</style>\n'
        '<link rel="manifest" href="./manifest.json">\n'
        '<meta name="apple-mobile-web-app-capable" content="yes">\n'
        '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">\n'
        '<meta name="apple-mobile-web-app-title" content="Kawaii Pet MEGU!">\n'
        '<meta name="theme-color" content="#1f2a44">\n'
    )
    if "apple-touch-icon" not in html:
        offline_head += '<link rel="apple-touch-icon" href="./assets/icon/Megu_icon.png">\n'

    html = html.replace("</head>", offline_head + "</head>", 1)

    # 2. Replace Google Fonts CDN link with local vendor/fonts.css if present, else remove.
    font_link = r'<link[^>]+href="https://fonts\.googleapis\.com/[^"]*"[^>]*>\s*'
    if has_local_fonts:
        html = re.sub(font_link, '<link rel="stylesheet" href="vendor/fonts.css">\n', html)
    else:
        html = re.sub(font_link, "", html)

    # 3. Remove Supabase CDN script.
    html = re.sub(
        r'<script[^>]+src="https://cdn\.jsdelivr\.net/npm/@supabase/supabase-js@[^"]*"[^>]*></script>\s*',
        "",
        html,
    )

    # 4. Swap Phaser CDN script for bundled vendor/phaser.min.js.
    phaser_cdn = r'<script[^>]+src="https://cdnjs\.cloudflare\.com/ajax/libs/phaser/[^"]*"[^>]*></script>'
    if not re.search(phaser_cdn, html):
        raise SystemExit("ERROR: Could not find Phaser CDN <script> tag in index.html.")
    html = re.sub(phaser_cdn, '<script src="vendor/phaser.min.js"></script>', html)

    # 5. Disable the per-launch Phaser asset cache-buster (?__megu_reload=...).
    html = html.replace(
        "const withFreshAssetURL = value => {",
        "const withFreshAssetURL = value => { return value;",
    )

    # 6. Strip ?__megu_js_reload=... query tokens from classic JS script URLs.
    html = html.replace(
        "?__megu_js_reload=${encodeURIComponent(launchToken)}",
        "",
    )

    # 7. Inject MeguOfflineShim.js right before js/boot.js.
    boot_entry = '"js/boot.js"'
    if boot_entry not in html:
        raise SystemExit('ERROR: Could not find "js/boot.js" in index.html script list.')
    if '"js/core/MeguOfflineShim.js"' not in html:
        html = html.replace(
            boot_entry,
            '"js/core/MeguOfflineShim.js",\n    "js/boot.js"',
            1,
        )

    # 8. Register Service Worker only when served over http(s) in a browser (skip Electron & Capacitor).
    sw_register = (
        "<script>\n"
        "if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.Capacitor) {\n"
        "  window.addEventListener('load', () => {\n"
        "    navigator.serviceWorker.register('./sw.js')\n"
        "      .catch(err => console.warn('[MEGU PWA] Service worker failed:', err));\n"
        "  });\n"
        "}\n"
        "</script>\n"
        "</body>"
    )
    html = html.replace("</body>", sw_register, 1)

    return html


def write_manifest(out_dir: Path) -> None:
    manifest = {
        "name": "Kawaii Pet MEGU!",
        "short_name": "MEGU",
        "start_url": "./",
        "scope": "./",
        "display": "standalone",
        "orientation": "portrait",
        "background_color": "#1f2a44",
        "theme_color": "#1f2a44",
        "icons": [
            {
                "src": "./assets/icon/Megu_icon.png",
                "sizes": "any",
                "type": "image/png",
                "purpose": "any maskable",
            }
        ],
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )


def write_service_worker(out_dir: Path) -> None:
    core_files = ["./", "./index.html", "./manifest.json"]
    asset_files = []
    digest = hashlib.sha256()

    for path in sorted(out_dir.rglob("*")):
        if not path.is_file():
            continue
        rel = "./" + path.relative_to(out_dir).as_posix()
        if rel in ("./index.html", "./manifest.json", "./sw.js"):
            st = path.stat()
            digest.update(f"{rel}:{st.st_size}:{int(st.st_mtime)}\n".encode("utf-8"))
            continue
        st = path.stat()
        digest.update(f"{rel}:{st.st_size}:{int(st.st_mtime)}\n".encode("utf-8"))
        if (
            rel.startswith("./vendor/")
            or rel.startswith("./js/")
            or rel in (
                "./assets/menus/splash_screen.png",
                "./assets/icon/Megu_icon.png",
                "./assets/icon/favicon.ico",
            )
        ):
            core_files.append(rel)
        else:
            asset_files.append(rel)

    cache_version = digest.hexdigest()[:12]
    sw_code = f"""const CACHE_NAME = 'megu-offline-{cache_version}';
const CORE_FILES = {json.dumps(core_files, indent=2)};
const ASSET_FILES = {json.dumps(asset_files, indent=2)};

async function cacheBatch(cache, urls, batchSize = 10) {{
  for (let i = 0; i < urls.length; i += batchSize) {{
    const slice = urls.slice(i, i + batchSize);
    await Promise.all(slice.map(async url => {{
      try {{
        const req = new Request(url, {{ cache: 'reload' }});
        const res = await fetch(req);
        if (res && res.ok) await cache.put(url, res);
      }} catch (_) {{}}
    }}));
  }}
}}

self.addEventListener('install', event => {{
  event.waitUntil((async () => {{
    const cache = await caches.open(CACHE_NAME);
    await cacheBatch(cache, CORE_FILES, 12);
    self.skipWaiting();
  }})());
}});

self.addEventListener('activate', event => {{
  event.waitUntil((async () => {{
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
    // Quietly cache remaining game assets in the background for 100% offline play.
    const cache = await caches.open(CACHE_NAME);
    cacheBatch(cache, ASSET_FILES, 8);
  }})());
}});

self.addEventListener('fetch', event => {{
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {{
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(event.request, {{ ignoreSearch: true }});
    if (cached) return cached;
    try {{
      const response = await fetch(event.request);
      if (response && response.status === 200) {{
        cache.put(event.request, response.clone());
      }}
      return response;
    }} catch (err) {{
      if (event.request.mode === 'navigate') {{
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }}
      throw err;
    }}
  }})());
}});
"""
    (out_dir / "sw.js").write_text(sw_code, encoding="utf-8")
    print(f"Generated sw.js ({len(core_files)} core + {len(asset_files)} background assets, cache {cache_version})")


def main() -> None:
    phaser_local = ROOT / "vendor" / "phaser.min.js"
    if not phaser_local.exists():
        raise SystemExit(
            "Missing vendor/phaser.min.js\n"
            "Download Phaser 3.80.1 from:\n"
            "  https://cdnjs.cloudflare.com/ajax/libs/phaser/3.80.1/phaser.min.js\n"
            "and save it to vendor/phaser.min.js"
        )

    remove_dir(OUT)
    OUT.mkdir(parents=True)

    for folder in COPY_DIRS:
        src = ROOT / folder
        if src.exists():
            shutil.copytree(src, OUT / folder)
            print(f"Copied {folder}/")

    has_local_fonts = (ROOT / "vendor" / "fonts.css").exists()
    index_src = ROOT / "index.html"
    patched = patch_index_html(index_src.read_text(encoding="utf-8"), has_local_fonts)
    (OUT / "index.html").write_text(patched, encoding="utf-8")
    write_manifest(OUT)
    write_service_worker(OUT)
    print(f"Built offline + PWA bundle at: {OUT}")


if __name__ == "__main__":
    sys.exit(main())