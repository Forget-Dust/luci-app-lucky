# luci-app-lucky · v2.27.2 构建仓库

OpenWrt 包构建仓库：产 `x86_64` / `aarch64_generic`，4 条产品线（`lucky`、`lucky_docker`、`wanji`、`wanji_docker`），双格式 `ipk` / `apk`。

## 用法

把本目录内容**覆盖**到 `sirpdboy/luci-app-lucky` 类仓库根目录（其余原文件保留：`luci-app-lucky/Makefile`、`menu.d`、`acl.d`、`uci-defaults`、`lucky/files/lucky.config`、`luckyarch.bin` 等），然后推送或打 `v2.27.2` tag 触发 Actions；也可手动 `workflow_dispatch`（可改 `upstream_base`、`release_tag`）。

上游默认 `https://release.66666.host/v2.27.2`，其下 `2.27.2_<variant>/lucky_2.27.2_<Linux_x86_64|Linux_arm64>[_<variant>].tar.gz`。

## 目录

```
.github/workflows/build.yml            lmo → build(16 组合) → assemble
.github/scripts/prepare-feed.sh        按产品线生成 lucky/Makefile、内置中文 lmo
        postprocess.sh                 统一 apk 命名、组装发布站目录树
        gen_manifest.py                逐层生成 MANIFEST.json / SHA256SUMS
        group_by_arch.py               按架构分组、校验每架构 6 包位
        verify_modifications.sh        校验界面改动已就位
luci-app-lucky/.../lucky/config.js     基本设置页（改后）
                /lucky.js              操作台页（改后）
luci-app-lucky/po/zh_Hans/lucky.po     中文文案（21 条）
luci-app-lucky/root/usr/share/rpcd/ucode/luci.lucky
lucky/files/lucky.init                 核心包 init（改后）
```

## 口径

- **交付**：每架构 6 个包位 = 2 个 LuCI（ipk/apk，架构无关共享）+ 4 个核心包位（每包位 ipk + apk）。全量 18 个唯一文件。
- **构建**：2 架构 × 4 产品线 × 2 格式 = 16 组合。`openwrt-24.10` → ipk，`SNAPSHOT` → apk。
- **命名**：apk 统一为 `<包名>_<版本>-<发布号>_<架构>.apk`，与 ipk 对齐。改名不改包内元数据。
- **中文**：`lmo` job 从改后 po 编出 `lucky.zh-cn.lmo`，由 `prepare-feed.sh` 内置进 LuCI 主包，独立语言包在后处理时丢弃。

## 已含的界面改动

去除「开启SSL」「开机延时启动（秒）」；新增「配置入口」（UCI `configdir`，rpcd 与 init 均已支持）；配置同步到 lucky 改为保存时默认自动（`hookAutoSync` / `syncToLucky`），界面无入口。`verify_modifications.sh` 会在 CI 里检查这些改动，缺失即报错。

## 注意

- `lucky.init` 属于**核心包**，只改 LuCI 主包不重跑 16 个组合，改动不会进入已发布核心包。
- `prepare-feed.sh` 把源码 `3.0.3-15` 对齐为发布产物的 `3.0.0-17` / `3.0.0-r17`。
- 产物未签名，apk 安装用 `apk add --allow-untrusted`；自建 apk 源须在改名后生成 index。
