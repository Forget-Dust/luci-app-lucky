#!/usr/bin/env python3
"""为汇总目录树生成各层 SHA256SUMS 与 MANIFEST.json。

用法: gen_manifest.py <root>
根目录形如 collected/{ipk,apk}/{variant}/{arch}/...
"""
import hashlib
import json
import os
import sys
from datetime import datetime, timezone

ROOT = sys.argv[1] if len(sys.argv) > 1 else "collected"
SKIP = {"MANIFEST.json", "SHA256SUMS"}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def meta(rel):
    """从路径解析 fmt / variant / arch。"""
    parts = rel.split(os.sep)
    fmt = parts[0] if len(parts) > 0 and parts[0] in ("ipk", "apk") else ""
    variant = parts[1] if len(parts) > 2 and parts[1] in (
        "lucky", "lucky_docker", "wanji", "wanji_docker") else ""
    arch = parts[2] if variant and len(parts) > 3 and parts[2] in (
        "x86_64", "aarch64_generic") else ""
    role = "core" if arch else ("luci" if fmt else "")
    return fmt, variant, arch, role


def main():
    files = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames.sort()
        for name in sorted(filenames):
            if name in SKIP:
                continue
            p = os.path.join(dirpath, name)
            rel = os.path.relpath(p, ROOT)
            fmt, variant, arch, role = meta(rel)
            files.append({
                "path": rel.replace(os.sep, "/"),
                "size": os.path.getsize(p),
                "sha256": sha256(p),
                "format": fmt,
                "variant": variant,
                "arch": arch,
                "role": role,
            })

    # 每一层写 SHA256SUMS（该目录直属文件）+ MANIFEST.json（该目录子树）
    dirs = {ROOT}
    for f in files:
        d = os.path.join(ROOT, f["path"].replace("/", os.sep))
        dirs.add(os.path.dirname(d))
    for d in sorted(dirs):
        prefix = os.path.relpath(d, ROOT).replace(os.sep, "/")
        if prefix == ".":
            prefix = ""
        # 每层 SHA256SUMS 覆盖该层整个子树，路径相对本层目录
        sub = [f for f in files if not prefix or f["path"].startswith(prefix + "/")]
        if sub:
            with open(os.path.join(d, "SHA256SUMS"), "w", encoding="utf-8") as fp:
                for f in sub:
                    rel = f["path"][len(prefix) + 1:] if prefix else f["path"]
                    fp.write(f"{f['sha256']}  {rel}\n")
        manifest = {
            "version": "2.27.2",
            "directory": prefix or "/",
            "generated": datetime.now(timezone.utc).isoformat(),
            "file_count": len(sub),
            "formats": ["ipk", "apk"],
            "arches": ["x86_64", "aarch64_generic"],
            "variants": ["lucky", "lucky_docker", "wanji", "wanji_docker"],
            "files": sub,
        }
        with open(os.path.join(d, "MANIFEST.json"), "w", encoding="utf-8") as fp:
            json.dump(manifest, fp, ensure_ascii=False, indent=2)
            fp.write("\n")

    root_manifest = os.path.join(ROOT, "MANIFEST.json")
    print(f"files={len(files)}, 目录={len(dirs)}, 根清单={root_manifest}")


if __name__ == "__main__":
    main()
