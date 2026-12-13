# Lucky v2.27.2 构建包清单（按架构分组）

口径：**按架构分组，每组 6 个包位** = 2 个 LuCI 包（ipk / apk）+ 4 个核心包位（`lucky`、`lucky_docker`、`wanji`、`wanji_docker`）。`x86_64` 与 `aarch64_generic` 同理。

- LuCI 包架构无关（`_all`），**两个架构组共享同一对文件**，不重复产出。
- 每个核心包位有 ipk / apk 两份文件，命名统一为 `<包名>_<版本>-<发布号>_<架构>.<ext>`（apk 对齐 ipk）。
- 因此：每组 6 个包位 → 落盘 10 个文件（2 LuCI + 4×2 核心）；全量唯一文件 18 个（2 LuCI + 16 核心）。
- 安装口径仍是 **1 个含中文 LuCI 包 + 1 个核心包**。

## 一、aarch64_generic（6 个包位）

| # | 包位 | 角色 | 文件（统一命名） | 大小 |
| --- | --- | --- | --- | --- |
| ① | `luci-app-lucky` (ipk) | LuCI，含中文 | `ipk/luci-app-lucky_3.0.0-17_all.ipk` | 34.77 KiB |
| ② | `luci-app-lucky` (apk) | LuCI，含中文 | `apk/luci-app-lucky_3.0.0-17_all.apk` | 34.93 KiB |
| ③ | `lucky` | 核心（ipk + apk 两份） | `{ipk,apk}/lucky/aarch64_generic/lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | 8.85 MiB |
| ④ | `lucky_docker` | 核心（ipk + apk 两份） | `{ipk,apk}/lucky_docker/aarch64_generic/lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | 11.81 MiB |
| ⑤ | `wanji` | 核心（ipk + apk 两份） | `{ipk,apk}/wanji/aarch64_generic/lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | 20.40 MiB |
| ⑥ | `wanji_docker` | 核心（ipk + apk 两份） | `{ipk,apk}/wanji_docker/aarch64_generic/lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | 22.47 MiB |

### 六包位速查（aarch64_generic）

| 包位 | 文件 | URL | 大小 |
| --- | --- | --- | --- |
| ① LuCI (ipk) | `luci-app-lucky_3.0.0-17_all.ipk` | https://release.66666.host/v2.27.2/ipk/luci-app-lucky_3.0.0-17_all.ipk | 34.77 KiB |
| ② LuCI (apk) | `luci-app-lucky_3.0.0-17_all.apk` | https://release.66666.host/v2.27.2/apk/luci-app-lucky-3.0.0-r17.apk | 34.93 KiB |
| ③ 核心 lucky | `lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | `https://release.66666.host/v2.27.2/{ipk,apk}/lucky/aarch64_generic/` | 8.85 MiB |
| ④ 核心 lucky_docker | `lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | `https://release.66666.host/v2.27.2/{ipk,apk}/lucky_docker/aarch64_generic/` | 11.81 MiB |
| ⑤ 核心 wanji | `lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | `https://release.66666.host/v2.27.2/{ipk,apk}/wanji/aarch64_generic/` | 20.40 MiB |
| ⑥ 核心 wanji_docker | `lucky_2.27.2-1_aarch64_generic.{ipk,apk}` | `https://release.66666.host/v2.27.2/{ipk,apk}/wanji_docker/aarch64_generic/` | 22.47 MiB |

核心包完整 URL（ipk 侧即为发布站原名；apk 侧官方原名 `lucky-2.27.2-r1.apk`，落地后改名）：

| 包位 | ipk 完整 URL | apk 官方下载 URL |
| --- | --- | --- |
| lucky | https://release.66666.host/v2.27.2/ipk/lucky/aarch64_generic/lucky_2.27.2-1_aarch64_generic.ipk | https://release.66666.host/v2.27.2/apk/lucky/aarch64_generic/lucky-2.27.2-r1.apk |
| lucky_docker | https://release.66666.host/v2.27.2/ipk/lucky_docker/aarch64_generic/lucky_2.27.2-1_aarch64_generic.ipk | https://release.66666.host/v2.27.2/apk/lucky_docker/aarch64_generic/lucky-2.27.2-r1.apk |
| wanji | https://release.66666.host/v2.27.2/ipk/wanji/aarch64_generic/lucky_2.27.2-1_aarch64_generic.ipk | https://release.66666.host/v2.27.2/apk/wanji/aarch64_generic/lucky-2.27.2-r1.apk |
| wanji_docker | https://release.66666.host/v2.27.2/ipk/wanji_docker/aarch64_generic/lucky_2.27.2-1_aarch64_generic.ipk | https://release.66666.host/v2.27.2/apk/wanji_docker/aarch64_generic/lucky-2.27.2-r1.apk |

## 二、x86_64（6 个包位，同理）

LuCI 两包位与 aarch64_generic **共享**（架构无关，不重复构建）。核心 4 包位体积：

| 包位 | ipk / apk 文件名 | 大小 | 目录 |
| --- | --- | --- | --- |
| lucky | `lucky_2.27.2-1_x86_64.{ipk,apk}` | 10.39 MiB | `{ipk,apk}/lucky/x86_64/` |
| lucky_docker | `lucky_2.27.2-1_x86_64.{ipk,apk}` | 14.13 MiB | `{ipk,apk}/lucky_docker/x86_64/` |
| wanji | `lucky_2.27.2-1_x86_64.{ipk,apk}` | 23.75 MiB | `{ipk,apk}/wanji/x86_64/` |
| wanji_docker | `lucky_2.27.2-1_x86_64.{ipk,apk}` | 26.40 MiB | `{ipk,apk}/wanji_docker/x86_64/` |

核心包完整 URL：

| 包位 | ipk 完整 URL | apk 官方下载 URL |
| --- | --- | --- |
| lucky | https://release.66666.host/v2.27.2/ipk/lucky/x86_64/lucky_2.27.2-1_x86_64.ipk | https://release.66666.host/v2.27.2/apk/lucky/x86_64/lucky-2.27.2-r1.apk |
| lucky_docker | https://release.66666.host/v2.27.2/ipk/lucky_docker/x86_64/lucky_2.27.2-1_x86_64.ipk | https://release.66666.host/v2.27.2/apk/lucky_docker/x86_64/lucky-2.27.2-r1.apk |
| wanji | https://release.66666.host/v2.27.2/ipk/wanji/x86_64/lucky_2.27.2-1_x86_64.ipk | https://release.66666.host/v2.27.2/apk/wanji/x86_64/lucky-2.27.2-r1.apk |
| wanji_docker | https://release.66666.host/v2.27.2/ipk/wanji_docker/x86_64/lucky_2.27.2-1_x86_64.ipk | https://release.66666.host/v2.27.2/apk/wanji_docker/x86_64/lucky-2.27.2-r1.apk |

## 三、汇总核对

| 项 | aarch64_generic | x86_64 | 合计 |
| --- | --- | --- | --- |
| LuCI 包位（共享） | 2（ipk/apk） | 2（同两文件） | 2 个唯一文件 |
| 核心包位 | 4 | 4 | 8 个包位 / 16 个文件 |
| 每架构包位 | 6 | 6 | 12 个包位 |
| 每架构落盘文件 | 10 | 10 | 18 个唯一文件（LuCI 不重复） |

构建侧对应关系（供工作流核对）：16 个构建组合 = 2 架构 × 4 核心包位 × 2 格式，最终归并成"每架构 6 个包位"的交付视图；LuCI 由 1 次 lmo 准备 + 每格式 1 次构建产出 2 个共享文件。

## 四、备注

- "（docker）"按独立产品线处理：`lucky_docker`、`wanji_docker` 与 `lucky`、`wanji` 在发布站是并列目录，核心包均名为 `lucky`，**必须按目录取用**。
- apk 改名不改包内元数据（`lucky-2.27.2-r1` 等）；自建 apk 源须在改名后生成 index。
- 中文由 `lucky.zh-cn.lmo` 内置进 LuCI 主包，独立 `luci-i18n-lucky-zh-cn` 不计入包位。
- 各层目录带 `MANIFEST.json` / `SHA256SUMS`，安装前按对应目录校验。
