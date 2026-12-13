#!/usr/bin/env python3
"""Lucky v2.27.2 构建流水线工具（合并原 5 个脚本，功能不变）。

子命令：
  verify                                   校验界面改动已就位
  feed <variant> <tar_arch> <base>         生成 lucky/Makefile、内置中文、版本对齐
  post <fmt> <variant> <arch> <bindir> <out>  统一命名并组装发布站目录树
  finalize <collected> <groups>           清单 + 按架构分组校验 + 3 个 zip
"""
import hashlib
import json
import os
import re
import shutil
import sys
import zipfile
from datetime import datetime, timezone

VERSION = "2.27.2"
ARCHES = ("aarch64_generic", "x86_64")
VARIANTS = ("lucky", "lucky_docker", "wanji", "wanji_docker")
FMTS = ("ipk", "apk")
LUCI = {f: f"luci-app-lucky_3.0.0-17_all.{f}" for f in FMTS}
CORE = lambda arch, fmt: f"lucky_{VERSION}-1_{arch}.{fmt}"
SKIP = {"MANIFEST.json", "SHA256SUMS"}
CFG = "luci-app-lucky/htdocs/luci-static/resources/view/lucky/config.js"
JS = "luci-app-lucky/htdocs/luci-static/resources/view/lucky/lucky.js"
PO = "luci-app-lucky/po/zh_Hans/lucky.po"
UCODE = "luci-app-lucky/root/usr/share/rpcd/ucode/luci.lucky"
INIT = "lucky/files/lucky.init"


def die(msg):
    print(f"::error::{msg}")
    sys.exit(1)


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as fp:
        for chunk in iter(lambda: fp.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def text(path):
    with open(path, encoding="utf-8", errors="replace") as fp:
        return fp.read()


def put(path, data):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    with open(path, "w", encoding="utf-8") as fp:
        fp.write(data)


# ---------------------------------------------------------------------------
# verify：防止"工作流跑了但打的是旧界面"
# ---------------------------------------------------------------------------
def cmd_verify(_args):
    need = {
        CFG: ["hookAutoSync", "'configdir'"],
        PO: ['"Config Entry"', '"Enable"'],
        UCODE: ["cancel_SafeURL", "confPath(req)"],
        INIT: ["configdir"],
    }
    forbid = {
        CFG: ["'ssl'", "'delay'", "'_sync'"],
        JS: ["uci_ssl"],
        PO: ['"Configuration Sync"'],
    }
    bad = False
    for f, pats in need.items():
        if not os.path.isfile(f):
            print(f"::error::缺少文件: {f}")
            bad = True
            continue
        s = text(f)
        for p in pats:
            if p not in s:
                print(f"::error::{f} 缺少 '{p}'")
                bad = True
    for f, pats in forbid.items():
        if os.path.isfile(f):
            s = text(f)
            for p in pats:
                if p in s:
                    print(f"::error::{f} 仍存在 '{p}'")
                    bad = True
    if bad:
        die("界面改动校验失败：请先覆盖改后的 5 个文件再运行工作流")
    print("界面改动校验通过：默认自动同步 / 配置入口 / 去除 SSL 与延时 均已就位")


# ---------------------------------------------------------------------------
# feed：产品线 Makefile + 内置中文 + 版本对齐
# ---------------------------------------------------------------------------
MAKEFILE = """# 由 lucky_ci.py feed 生成（variant=__VARIANT__）
# 基于 sirpdboy/luci-app-lucky 的 lucky/Makefile，仅将上游二进制改为
# 2.27.2___VARIANT__/ 下对应平台的 tar.gz。
include $(TOPDIR)/rules.mk

PKG_NAME:=lucky
PKG_VERSION:=__VERSION__
PKG_RELEASE:=1
PKGARCH:=all

PKG_LICENSE:=GPL-3.0-only
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=GDY666 <gdy666@foxmail.com>

PKG_BUILD_DIR:=$(BUILD_DIR)/$(PKG_NAME)-$(PKG_VERSION)
PKG_HASH:=skip

LUCKY_TARBALL_URL:=__URL__

include $(INCLUDE_DIR)/package.mk

define Package/$(PKG_NAME)
\tSECTION:=net
\tCATEGORY:=Network
\tTITLE:=Lucky gdy
\tDEPENDS:=@(i386||x86_64||arm||aarch64||mipsel||mips)
\tURL:=https://github.com/gdy666/lucky
endef

define Package/$(PKG_NAME)/description
\tMain functions of Lucky: ipv4/ipv6 portforward,ddns,IOT wake on lan ,reverse proxy and more...
endef

define Build/Prepare
\t[ ! -f $(PKG_BUILD_DIR)/lucky.tar.gz ] && wget -q "$(LUCKY_TARBALL_URL)" -O $(PKG_BUILD_DIR)/lucky.tar.gz
\ttar -xzvf $(PKG_BUILD_DIR)/lucky.tar.gz -C $(PKG_BUILD_DIR) || exit 1
endef

define Package/$(PKG_NAME)/conffiles
/etc/config/lucky
/etc/lucky/*
endef

define Build/Compile
endef

define Package/$(PKG_NAME)/install
\t$(INSTALL_DIR) $(1)/usr/bin/
\t$(INSTALL_DIR) $(1)/etc/init.d/
\t$(INSTALL_DIR) $(1)/etc/config/
\t$(INSTALL_BIN) $(PKG_BUILD_DIR)/lucky $(1)/usr/bin/lucky
\t$(INSTALL_BIN) $(CURDIR)/files/luckyarch.bin $(1)/usr/bin/luckyarch
\t$(INSTALL_BIN) ./files/lucky.init $(1)/etc/init.d/lucky
\t$(INSTALL_CONF) $(CURDIR)/files/lucky.config $(1)/etc/config/lucky
endef

$(eval $(call BuildPackage,$(PKG_NAME)))
"""


def cmd_feed(args):
    variant, tar_arch, base = args[0], args[1], args[2] if len(args) > 2 else "https://release.66666.host/v2.27.2"
    if variant not in VARIANTS:
        die(f"未知 variant: {variant}")
    suffix = "" if variant == "lucky" else "_" + variant
    tarball = f"lucky_{VERSION}_{tar_arch}{suffix}.tar.gz"
    url = f"{base}/2.27.2_{variant}/{tarball}"
    print(f"variant={variant} tarball={tarball}\nurl={url}")

    mk = (MAKEFILE.replace("__VARIANT__", variant)
                  .replace("__VERSION__", VERSION)
                  .replace("__URL__", url))
    put("lucky/Makefile", mk)

    lmo = ".lmo_in/lucky.zh-cn.lmo"
    if os.path.isfile(lmo):
        dst = "luci-app-lucky/root/usr/lib/luci/i18n/lucky.zh-cn.lmo"
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(lmo, dst)
        print(f"内置中文: {dst}")
    else:
        print("::warning::未找到 .lmo_in/lucky.zh-cn.lmo，主包将回落英文 msgid")

    mf = "luci-app-lucky/Makefile"
    if os.path.isfile(mf):
        s = re.sub(r"^PKG_VERSION:=.*$", "PKG_VERSION:=3.0.0", text(mf), flags=re.M)
        s = re.sub(r"^PKG_RELEASE:=.*$", "PKG_RELEASE:=17", s, flags=re.M)
        put(mf, s)
        print("LuCI 包版本: 3.0.0-17")
    print("feed prepared.")


# ---------------------------------------------------------------------------
# post：统一 apk 命名、丢弃独立语言包、组装发布站目录树
# ---------------------------------------------------------------------------
def cmd_post(args):
    fmt, variant, arch, bindir = args[:4]
    out = args[4] if len(args) > 4 else "dist"
    if not os.path.isdir(bindir):
        die(f"产物目录不存在: {bindir}")
    print(f"扫描: {bindir} (fmt={fmt} variant={variant} arch={arch})")

    core_src = luci_src = None
    for name in sorted(os.listdir(bindir)):
        if not name.endswith("." + fmt):
            continue
        f = os.path.join(bindir, name)
        if name.startswith("luci-app-lucky"):
            luci_src = f
        elif name.startswith(("lucky-", "lucky_")):
            core_src = f
        elif name.startswith("luci-i18n-"):
            print(f"丢弃独立语言包: {name}（中文已内置主包）")
        else:
            print(f"忽略: {name}")
    if not core_src:
        die(f"未找到核心包 (fmt={fmt})")

    name = CORE(arch, fmt)
    dst = os.path.join(out, fmt, variant, arch, name)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copyfile(core_src, dst)
    print(f"核心包 -> {dst}")

    if luci_src:
        luci_dst = os.path.join(out, fmt, LUCI[fmt])
        if not os.path.isfile(luci_dst):   # 架构无关，16 个组合内容一致
            shutil.copyfile(luci_src, luci_dst)
        print(f"LuCI 包 -> {luci_dst}")
    else:
        print("::warning::未找到 LuCI 主包，assemble 阶段会由其他组合补齐")

    for d, _, fs in os.walk(out):
        for f in sorted(fs):
            print(os.path.join(d, f))


# ---------------------------------------------------------------------------
# finalize：逐层清单 + 按架构 6 包位校验与重组 + 3 个 zip
# ---------------------------------------------------------------------------
def gen_manifest(root):
    files = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames.sort()
        for name in sorted(filenames):
            if name in SKIP:
                continue
            p = os.path.join(dirpath, name)
            rel = os.path.relpath(p, root).replace(os.sep, "/")
            parts = rel.split("/")
            fmt = parts[0] if parts[0] in FMTS else ""
            variant = parts[1] if len(parts) > 2 and parts[1] in VARIANTS else ""
            arch = parts[2] if variant and len(parts) > 3 and parts[2] in ARCHES else ""
            files.append({"path": rel, "size": os.path.getsize(p), "sha256": sha256(p),
                          "format": fmt, "variant": variant, "arch": arch,
                          "role": "core" if arch else ("luci" if fmt else "")})

    dirs = {root}
    for f in files:
        dirs.add(os.path.dirname(os.path.join(root, f["path"])))
    for d in sorted(dirs):
        prefix = os.path.relpath(d, root).replace(os.sep, "/")
        if prefix == ".":
            prefix = ""
        sub = [f for f in files if not prefix or f["path"].startswith(prefix + "/")]
        if sub:
            with open(os.path.join(d, "SHA256SUMS"), "w", encoding="utf-8") as fp:
                for f in sub:
                    rel = f["path"][len(prefix) + 1:] if prefix else f["path"]
                    fp.write(f"{f['sha256']}  {rel}\n")
        put(os.path.join(d, "MANIFEST.json"), json.dumps({
            "version": VERSION, "directory": prefix or "/",
            "generated": datetime.now(timezone.utc).isoformat(),
            "file_count": len(sub), "formats": list(FMTS), "arches": list(ARCHES),
            "variants": list(VARIANTS), "files": sub,
        }, ensure_ascii=False, indent=2) + "\n")
    print(f"manifest: files={len(files)}, 目录={len(dirs)}")
    return files


def group_by_arch(root, out):
    errors, groups = [], {}
    for arch in ARCHES:
        slots = []
        for fmt in FMTS:  # ①② LuCI（架构无关，两架构共享）
            src = os.path.join(root, fmt, LUCI[fmt])
            if not os.path.isfile(src):
                errors.append(f"缺少 LuCI 包位 {fmt}: {src}")
                continue
            rel = f"luci/{fmt}/{LUCI[fmt]}"
            dst = os.path.join(out, arch, rel)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
            slots.append({"slot": f"luci-app-lucky ({fmt})", "role": "luci",
                          "format": fmt, "arch": "all", "path": rel,
                          "size": os.path.getsize(dst), "sha256": sha256(dst)})
        for variant in VARIANTS:  # ③-⑥ 核心包位，每位 ipk + apk
            entry = {"slot": variant, "role": "core", "arch": arch, "packages": []}
            for fmt in FMTS:
                name = CORE(arch, fmt)
                src = os.path.join(root, fmt, variant, arch, name)
                if not os.path.isfile(src):
                    errors.append(f"缺少核心包位 {variant}/{fmt}/{arch}: {src}")
                    continue
                rel = f"core/{variant}/{fmt}/{name}"
                dst = os.path.join(out, arch, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copyfile(src, dst)
                entry["packages"].append({"format": fmt, "path": rel,
                                          "size": os.path.getsize(dst), "sha256": sha256(dst)})
            slots.append(entry)
        luci_n = sum(s["role"] == "luci" for s in slots)
        core_n = sum(s["role"] == "core" for s in slots)
        if (luci_n, core_n, len(slots)) != (2, 4, 6):
            errors.append(f"{arch}: 包位数异常 luci={luci_n} core={core_n} total={len(slots)}")
        manifest = {"version": VERSION, "arch": arch, "slot_count": len(slots),
                    "luci_slots": luci_n, "core_slots": core_n,
                    "note": "6 个包位 = 2 个 LuCI(ipk/apk，架构无关共享) + 4 个核心包位(每位 ipk+apk)",
                    "slots": slots}
        put(os.path.join(out, arch, "MANIFEST.json"), json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
        groups[arch] = manifest
        nfiles = sum(len(s.get("packages", [])) for s in slots) + luci_n
        print(f"{arch}: {len(slots)} 包位 (luci {luci_n} + core {core_n}), {nfiles} 文件")
    put(os.path.join(out, "MANIFEST.json"), json.dumps(
        {"version": VERSION, "arches": list(ARCHES), "slot_count_per_arch": 6, "groups": groups},
        ensure_ascii=False, indent=2) + "\n")
    if errors:
        for e in errors:
            print(f"::error::{e}")
        sys.exit(1)
    print("按架构分组完成，每架构 6 个包位")


def pack(src, zip_path):
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
        for d, dirnames, filenames in os.walk(src):
            dirnames.sort()
            for name in sorted(filenames):
                p = os.path.join(d, name)
                z.write(p, os.path.relpath(p, src))
    print(f"打包 -> {zip_path} ({os.path.getsize(zip_path)} B)")


def cmd_finalize(args):
    root = args[0] if args else "collected"
    groups = args[1] if len(args) > 1 else "groups"
    files = gen_manifest(root)
    group_by_arch(root, groups)
    pack(root, "v2.27.2_release_tree.zip")
    for arch in ARCHES:
        pack(os.path.join(groups, arch), f"v2.27.2_{arch}_6slots.zip")
    print("=== 发布站目录树 ===")
    for f in files:
        print("  " + f["path"])
    print(f"=== 汇总: {len(files)} 个唯一文件 + 3 个 zip ===")


def main():
    if len(sys.argv) < 2:
        die("用法: lucky_ci.py <verify|feed|post|finalize> [args...]")
    cmd, args = sys.argv[1], sys.argv[2:]
    cmds = {"verify": (cmd_verify, 0), "feed": (cmd_feed, 2),
            "post": (cmd_post, 4), "finalize": (cmd_finalize, 0)}
    if cmd not in cmds:
        die(f"未知子命令: {cmd}")
    fn, minimum = cmds[cmd]
    if len(args) < minimum:
        die(f"{cmd} 参数不足")
    fn(args)


if __name__ == "__main__":
    main()
