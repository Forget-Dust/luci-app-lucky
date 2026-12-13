#!/usr/bin/env python3
"""把发布站目录树按架构重组成「每架构 6 个包位」的交付视图并校验。

用法: group_by_arch.py <collected_dir> <groups_dir>

每架构 6 个包位 = 2 个 LuCI 包(ipk/apk，架构无关共享) + 4 个核心包位
(lucky / lucky_docker / wanji / wanji_docker，每个含 ipk + apk 两份)。
"""
import hashlib
import json
import os
import shutil
import sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else "collected"
OUT = sys.argv[2] if len(sys.argv) > 2 else "groups"
ARCHES = ["aarch64_generic", "x86_64"]
VARIANTS = ["lucky", "lucky_docker", "wanji", "wanji_docker"]
FMTS = ["ipk", "apk"]
LUCI_NAME = {f: f"luci-app-lucky_3.0.0-17_all.{f}" for f in FMTS}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fp:
        for chunk in iter(lambda: fp.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    errors = []
    groups = {}

    for arch in ARCHES:
        slots = []

        # ① ② LuCI 两个包位（架构无关，两架构共享同一对文件）
        for fmt in FMTS:
            src = os.path.join(ROOT, fmt, LUCI_NAME[fmt])
            if not os.path.isfile(src):
                errors.append(f"缺少 LuCI 包位 {fmt}: {src}")
                continue
            rel = f"luci/{fmt}/{LUCI_NAME[fmt]}"
            dst = os.path.join(OUT, arch, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            slots.append({
                "slot": f"luci-app-lucky ({fmt})",
                "role": "luci", "format": fmt, "arch": "all",
                "path": rel, "size": os.path.getsize(dst), "sha256": sha256(dst),
            })

        # ③-⑥ 4 个核心包位，每位 ipk + apk
        for variant in VARIANTS:
            entry = {"slot": variant, "role": "core", "arch": arch, "packages": []}
            for fmt in FMTS:
                name = f"lucky_2.27.2-1_{arch}.{fmt}"
                src = os.path.join(ROOT, fmt, variant, arch, name)
                if not os.path.isfile(src):
                    errors.append(f"缺少核心包位 {variant}/{fmt}/{arch}: {src}")
                    continue
                rel = f"core/{variant}/{fmt}/{name}"
                dst = os.path.join(OUT, arch, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(src, dst)
                entry["packages"].append({
                    "format": fmt, "path": rel,
                    "size": os.path.getsize(dst), "sha256": sha256(dst),
                })
            slots.append(entry)

        luci_n = sum(1 for s in slots if s["role"] == "luci")
        core_n = sum(1 for s in slots if s["role"] == "core")
        if luci_n != 2 or core_n != 4 or len(slots) != 6:
            errors.append(f"{arch}: 包位数异常 luci={luci_n} core={core_n} total={len(slots)}")

        manifest = {
            "version": "2.27.2", "arch": arch,
            "slot_count": len(slots), "luci_slots": luci_n, "core_slots": core_n,
            "note": "6 个包位 = 2 个 LuCI(ipk/apk，架构无关共享) + 4 个核心包位(每位 ipk+apk)",
            "slots": slots,
        }
        with open(os.path.join(OUT, arch, "MANIFEST.json"), "w", encoding="utf-8") as fp:
            json.dump(manifest, fp, ensure_ascii=False, indent=2)
            fp.write("\n")
        groups[arch] = manifest
        print(f"{arch}: {len(slots)} 包位 (luci {luci_n} + core {core_n}), "
              f"{sum(len(s.get('packages', [])) for s in slots) + luci_n} 文件")

    with open(os.path.join(OUT, "MANIFEST.json"), "w", encoding="utf-8") as fp:
        json.dump({"version": "2.27.2", "arches": ARCHES,
                   "slot_count_per_arch": 6, "groups": groups},
                  fp, ensure_ascii=False, indent=2)
        fp.write("\n")

    if errors:
        for e in errors:
            print(f"::error::{e}")
        sys.exit(1)
    print("按架构分组完成，每架构 6 个包位")


if __name__ == "__main__":
    main()
