# luci-app-lucky · v2.27.2 构建仓库

产 `x86_64` / `aarch64_generic`，4 条产品线（`lucky`、`lucky_docker`、`wanji`、`wanji_docker`），双格式 `ipk` / `apk`。

## 用法

把本目录内容**覆盖**到 `sirpdboy/luci-app-lucky` 类仓库根目录（其余原文件保留：`luci-app-lucky/Makefile`、`menu.d`、`acl.d`、`uci-defaults`、`lucky/files/lucky.config`、`luckyarch.bin` 等），推送或打 `v2.27.2` tag 触发 Actions；也可 `workflow_dispatch`（改 `upstream_base`、`release_tag`）。

上游默认 `https://release.66666.host/v2.27.2`，其下 `2.27.2_<variant>/lucky_2.27.2_<Linux_x86_64|Linux_arm64>[_<variant>].tar.gz`。

## 目录（8 个文件）

```
.github/workflows/build.yml       lmo → build(16 组合) → assemble
.github/scripts/lucky_ci.py       全部本地逻辑，4 个子命令：
    verify                        校验界面改动已就位
    feed <variant> <arch> <base>  生成 lucky/Makefile、内置中文、版本对齐
    post <fmt> <variant> <arch> <bindir> <out>  统一命名并组装目录树
    finalize <collected> <groups> 逐层清单 + 6 包位校验 + 3 个 zip
luci-app-lucky/.../lucky/config.js / lucky.js    改后的两个视图
luci-app-lucky/po/zh_Hans/lucky.po              中文文案（21 条）
luci-app-lucky/root/usr/share/rpcd/ucode/luci.lucky
lucky/files/lucky.init                          改后的核心包 init
README.md
```

## 口径

- **交付**：每架构 6 个包位 = 2 个 LuCI（ipk/apk，架构无关共享）+ 4 个核心包位（每包位 ipk + apk）。全量 18 个唯一文件 + 3 个 zip。
- **构建**：2 架构 × 4 产品线 × 2 格式 = 16 组合。`openwrt-24.10` → ipk，`SNAPSHOT` → apk，沿用 `sbwml/openwrt-gh-action-sdk@go1.25`。
- **命名**：apk 统一为 `<包名>_<版本>-<发布号>_<架构>.apk`，与 ipk 对齐。改名不改包内元数据。
- **中文**：`lmo` job 从改后 po 编出 `lucky.zh-cn.lmo`，由 `feed` 内置进 LuCI 主包；独立语言包在 `post` 丢弃。
- **清单**：`finalize` 逐层生成 `MANIFEST.json` / `SHA256SUMS`（覆盖各层子树），并按架构校验 `luci=2 / core=4 / total=6`。

## 已含的界面改动

去除「开启SSL」「开机延时启动（秒）」；新增「配置入口」（UCI `configdir`，rpcd 与 init 均已支持）；配置同步到 lucky 改为保存时默认自动（`hookAutoSync` / `syncToLucky`），界面无入口。`verify` 会在 CI 里检查这些改动，缺失即报错。

## 注意

- `lucky.init` 属于**核心包**，只改 LuCI 主包不重跑 16 个组合，改动不会进入已发布核心包。
- `feed` 把源码 `3.0.3-15` 对齐为发布产物的 `3.0.0-17` / `3.0.0-r17`。
- SDK↔格式映射（24.10 产 ipk / SNAPSHOT 产 apk）为推定；若实际相反，`post` 会报"未找到核心包"，改 `matrix.include` 两行即可。
- 产物未签名，apk 安装用 `apk add --allow-untrusted`；自建 apk 源须在改名后生成 index。
