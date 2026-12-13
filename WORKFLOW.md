# Lucky v2.27.2 构建工作流说明

本包是**可直接推到 GitHub 仓库的完整内容**：`.github/`（工作流 + 脚本）、改动后的 LuCI 源码（`luci-app-lucky/` 与 `lucky/files/lucky.init`）、说明文档。把整个包解压到 `sirpdboy/luci-app-lucky` 类仓库根目录即可，工作流与界面改动一次性到位。

> 之前分开交付过「工作流文件包」和「界面改动包」，本包把两者合并，并增加 `verify_modifications.sh` 让工作流主动校验改动是否就位。

## 一、工作流要复刻的规则

| 规则 | 落地方式 |
| --- | --- |
| 仅 `x86_64` / `aarch64_generic` | `matrix.arch` 两项 |
| 4 条产品线 `lucky` / `lucky_docker` / `wanji` / `wanji_docker` | `matrix.variant`，`prepare-feed.sh` 把 `lucky/Makefile` 的上游 tar.gz 切到 `2.27.2_<variant>/` 对应平台包 |
| 双格式 `ipk` / `apk` | `matrix.fmt`：`openwrt-24.10` → `ipk`（opkg），`SNAPSHOT` → `apk`（apk-tools） |
| 1 个 LuCI 包（含中文）+ 1 个核心包 | `lmo` job 提取 `lucky.zh-cn.lmo` → 放进 `luci-app-lucky/root/usr/lib/luci/i18n/` 随主包一起安装；`postprocess.sh` 丢弃独立 `luci-i18n-lucky-zh-cn` 包 |
| apk 命名跟 ipk 一致 | `postprocess.sh` 统一成 `<包名>_<版本>-<发布号>_<架构>.apk` |
| 发布站同款目录树 | `{ipk\|apk}/{variant}/{arch}/lucky_2.27.2-1_<arch>.<ext>` + `{ipk\|apk}/luci-app-lucky_3.0.0-17_all.<ext>` |
| `MANIFEST.json` / `SHA256SUMS` | `assemble` job 用 `gen_manifest.py` 逐层生成，SHA256SUMS 覆盖各层子树 |
| **按架构分组，每架构 6 个包位** | `group_by_arch.py` 把目录树重组成 `groups/<arch>/`，并校验 `luci=2 / core=4 / total=6`；每组单独打 zip |

**交付口径**：每架构 6 个包位 = 2 个 LuCI 包（ipk/apk，架构无关、**两架构共享**）+ 4 个核心包位（`lucky` / `lucky_docker` / `wanji` / `wanji_docker`，每包位含 ipk + apk 两份）。`x86_64` 同理。每架构落盘 10 个文件，全量 18 个唯一文件（16 核心 + 2 LuCI）。

**构建口径**：矩阵共 2 × 4 × 2 = 16 个构建组合（SDK 必须按架构/格式/产品线分别编译），加上 1 个 lmo 准备 job 与 1 个汇总 job；这 16 个组合最终归并成上面"每架构 6 个包位"的交付视图，两者不矛盾。

## 二、三个 job

1. **`lmo`**：用 `x86_64-openwrt-24.10` SDK 编一次 LuCI，从中文包里 `ar x` 出 `lucky.zh-cn.lmo`，上传 artifact。lmo 架构无关，所以只编一次，16 个组合共用。
2. **`build`**：`verify_modifications.sh` 校验界面改动 → 下载 lmo → `prepare-feed.sh` 注入产品线 tar.gz 与内置中文 → `sbwml/openwrt-gh-action-sdk@go1.25`（沿用源码仓库原有 action 与 `PACKAGES`/`FEEDNAME`/`NO_REFRESH_CHECK` 写法）→ `postprocess.sh` 改名组装 → 每个组合一个 artifact。
3. **`assemble`**：`merge-multiple` 合并 16 个 artifact → `gen_manifest.py` 逐层生成清单 → `group_by_arch.py` 按架构重组并**校验每架构 6 个包位** → 打出 3 个 zip（发布站目录树 + 两个架构各自的 6 包位视图）；tag 推送或 dispatch 指定 `release_tag` 时用 `ncipollo/release-action@v1` 发到 Release。

产物：
- `v2.27.2_release_tree.zip` —— 发布站同款目录树
- `v2.27.2_aarch64_generic_6slots.zip` / `v2.27.2_x86_64_6slots.zip` —— 按架构分组的 6 包位视图

## 三、触发方式

```sh
# 手动触发（Actions 页面），可改上游基址、可指定发布 tag
#   upstream_base 默认 https://release.66666.host/v2.27.2
#   release_tag   留空只出 artifact

# tag 推送自动构建并发布
git tag v2.27.2 && git push origin v2.27.2
```

`permissions: contents: write` 用于发布 Release；不需要额外 secrets，用 `GITHUB_TOKEN` 即可。

## 四、落地后的目录树（预期 16 个核心包 + 2 个 LuCI 包）

```
ipk/
├── luci-app-lucky_3.0.0-17_all.ipk
├── MANIFEST.json  SHA256SUMS
├── lucky/{x86_64,aarch64_generic}/lucky_2.27.2-1_<arch>.ipk
├── lucky_docker/{...}/lucky_2.27.2-1_<arch>.ipk
├── wanji/{...}/lucky_2.27.2-1_<arch>.ipk
└── wanji_docker/{...}/lucky_2.27.2-1_<arch>.ipk
apk/
├── luci-app-lucky_3.0.0-17_all.apk
├── MANIFEST.json  SHA256SUMS
└── 同上 4 条产品线，文件名 lucky_2.27.2-1_<arch>.apk
```

按架构分组后的单组视图（以 `aarch64_generic` 为例，`x86_64` 同理）：

```
aarch64_generic/
├── MANIFEST.json                     # slot_count=6, luci_slots=2, core_slots=4
├── luci/
│   ├── ipk/luci-app-lucky_3.0.0-17_all.ipk     # ①
│   └── apk/luci-app-lucky_3.0.0-17_all.apk     # ②
└── core/
    ├── lucky/{ipk,apk}/lucky_2.27.2-1_aarch64_generic.{ipk,apk}          # ③
    ├── lucky_docker/{ipk,apk}/lucky_2.27.2-1_aarch64_generic.{ipk,apk}   # ④
    ├── wanji/{ipk,apk}/lucky_2.27.2-1_aarch64_generic.{ipk,apk}          # ⑤
    └── wanji_docker/{ipk,apk}/lucky_2.27.2-1_aarch64_generic.{ipk,apk}   # ⑥
```

核心包体积应与此前核对的发布站一致（MiB）：

| 产品线 | x86_64 | aarch64_generic |
| --- | --- | --- |
| lucky | 10.39 | 8.85 |
| lucky_docker | 14.13 | 11.81 |
| wanji | 23.75 | 20.40 |
| wanji_docker | 26.40 | 22.47 |

## 五、需要注意的几处可调点

- **SDK ↔ 格式映射**：`openwrt-24.10` 产 ipk、`SNAPSHOT` 产 apk 是依据源码 workflow 同时上传 `*.apk` 与 `*.ipk`、以及 24.10 仍为 opkg、SNAPSHOT 已转 apk-tools 的事实推定的。若某个 SDK 实际产出相反后缀，`postprocess.sh` 会报"未找到核心包"，此时调整 `matrix.include` 里 `fmt: sdk` 的对应项即可。
- **上游 tar.gz 基址**：默认 `https://release.66666.host/v2.27.2`，其下目录为 `2.27.2_lucky/`、`2.27.2_lucky_docker/`、`2.27.2_wanji/`、`2.27.2_wanji_docker/`；文件名规则 `lucky_2.27.2_<Linux_x86_64|Linux_arm64>[_<variant>].tar.gz`（`lucky` 无后缀）。若改用 GitHub release 或其他镜像，改 `workflow_dispatch.inputs.upstream_base`，或改 `prepare-feed.sh` 里的 `URL` 拼装。
- **中文包若未被产出**：部分 LuCI/SDK 组合下 `lmo` job 的 `PACKAGES: luci-app-lucky` 可能不生成 `luci-i18n-lucky-zh-cn`。此时把该 job 的 `PACKAGES` 改为 `luci-app-lucky luci-i18n-lucky-zh-cn`，或把现成的 `lucky.zh-cn.lmo` 放进仓库 `assets/` 并在 `prepare-feed.sh` 里改成从该文件复制。
- **改名不改元数据**：apk 包内仍为 `lucky-2.27.2-r1` / `luci-app-lucky-3.0.0-r17`，本地 `apk add --allow-untrusted <文件>` 不受影响；若要自建 apk 源，须在 `postprocess.sh` 改名**之后**再生成 index。
- **版本对齐**：上传源码 `luci-app-lucky/Makefile` 为 `3.0.3-15`，发布产物为 `3.0.0-17`（apk 元数据 `3.0.0-r17`），`prepare-feed.sh` 已把主包版本改成 `3.0.0-17` 以对齐发布产物。
- **签名**：本工作流未启用 `KEY_BUILD` / `PRIVATE_KEY`，产物为未签名包，安装用 `--allow-untrusted`；需要签名时给 SDK action 加对应 env。

## 六、已整合的 LuCI 界面改动

本包内 `luci-app-lucky/` 与 `lucky/files/lucky.init` 不是原版源码，而是改后的版本（详见 `改动说明.md`）：

| 改动 | 文件 |
| --- | --- |
| 去除「开启SSL」「开机延时启动（秒）」 | `config.js`、`lucky.js`、po |
| 新增「配置入口」（`configdir`） | `config.js`、po、`lucky.init` |
| 配置同步到 lucky 默认自动、界面无入口 | `config.js`（`hookAutoSync` / `syncToLucky`）、po |
| rpcd 支持自定义目录与取消安全入口 | `root/usr/share/rpcd/ucode/luci.lucky`（`confPath` / `cancel_SafeURL`） |

**工作流如何带上这些改动**：

- `actions/checkout@v4` 直接检出仓库，改后的 `config.js` / `lucky.js` / ucode / po / init 全部进入构建环境，无需额外步骤复制。
- `lmo` job 用改后的 po（21 条 msgid，含 `Config Entry`、补齐的 `Enable`）编译 `lucky.zh-cn.lmo`；`prepare-feed.sh` 把它放进 `luci-app-lucky/root/usr/lib/luci/i18n/`，使主包自带中文。改 po 后重跑工作流即自动生效。
- `prepare-feed.sh` 生成的 `lucky/Makefile` 里 `$(INSTALL_BIN) ./files/lucky.init`，所以改后的 `lucky.init`（读取 UCI `configdir`）会随 **16 个核心包重新构建** 一起进入产物。
- `verify_modifications.sh` 在 `build` job 的 checkout 之后做静态校验：要求 `hookAutoSync`、`configdir`、`Config Entry`、`cancel_SafeURL` 等存在，且 `ssl` / `delay` / `_sync` / `Configuration Sync` 等旧痕迹不存在。若仓库里还是原版源码，CI 会直接报 `::error::界面改动校验失败`，避免"工作流跑了但打的是旧界面"。

**部署顺序**：把本包整个解压覆盖到仓库 → `git add/commit/push` 或打 `v2.27.2` tag → 工作流自动跑 16 个组合 → 产出 18 个唯一文件（16 核心 + 2 LuCI）与 3 个 zip。只改 LuCI 侧文件、不重跑核心包构建的话，`lucky.init` 的改动不会进入已发布的核心包。
