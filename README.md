# luci-app-lucky

[Lucky](https://github.com/gdy666/lucky) 的 LuCI 界面包。本次只从 `luci-app-lucky/` 构建，内核包 `lucky/` 保持原样、不参与改动。

## 构建阶段

**阶段一（当前）**：仅从 `luci-app-lucky/` 构建并测试 LuCI 界面，内核 `lucky/` 不改不编。
**阶段二**：LuCI 稳定后，再构建/更新 `lucky/` 内核包。

```sh
git clone https://github.com/sirpdboy/luci-app-lucky.git package/lucky
make menuconfig          # 阶段一：LuCI -> Applications -> luci-app-lucky
make package/lucky/luci-app-lucky/compile V=s
# 阶段二（稳定后）：
# make package/lucky/lucky/compile V=s
```

GitHub Actions 的 `workflow_dispatch` 提供 `target` 选项，默认 `luci-app-lucky`；tag 触发同样只编 LuCI。稳定后手动选择 `lucky` 或 `luci-app-lucky lucky` 即可进入阶段二。

**架构范围**：全仓库已收缩到 arm64（aarch64）与 x86_64 两种架构：

- CI 矩阵只保留 `aarch64_generic` 与 `x86_64`，配合 `openwrt-24.10`、`SNAPSHOT` 两套 SDK，共 4 个构建组合；
- `lucky/Makefile` 的 `LUCKY_ARCH` 分支只保留 `x86_64`/`arm64`，`DEPENDS:=@(x86_64||aarch64)`，`i386`/`mips`/`mipsel`/`arm*`/`bcm53xx`/`kirkwood` 全删除；
- `lucky/files/luckyarch.bin`（安装为 `/usr/bin/luckyarch`）只输出 `arm64` 或 `x86_64`。

本包 `LUCI_PKGARCH:=all`，产物与架构无关，无需再铺开 cortex-a53/a72/a76 等变体。注意这只是收窄源码与构建范围，**不改变阶段策略**：当前仍只编译 `luci-app-lucky/`，`lucky/` 的编译留到阶段二。

> 注意：`LUCI_DEPENDS:=+lucky` 是构建期依赖，SDK 解析依赖时可能连带编译 `lucky`，但这不改动内核源码。若测试机已自带 lucky、只想出纯 LuCI 包，可临时把 Makefile 中该行置空，稳定后恢复。

### 阶段一验收清单

- 编译产物只有一个 `luci-app-lucky_*.ipk/apk`（无 `luci-i18n-lucky-zh-cn`）；
- 中文界面正常，菜单出现「Lucky操作台」「基本设置」；
- 基本设置里无 SSL、无延时启动，有安全入口与外网可访问；
- 状态栏显示版本、运行/PID，重启、停止、启动、打开 WEB 界面均生效；
- 安装后默认启用 lucky，改端口/安全入口/外网可访问并「保存并应用」后配置写入 Lucky。

`lucky/` 内核包提供 `/usr/bin/lucky` 与 `/etc/init.d/lucky`，本包通过 `LUCI_DEPENDS:=+lucky` 依赖它。

## 只产出一个安装包

原仓库的 `po/zh_Hans/` 会被 `feeds/luci/luci.mk` 额外生成 `luci-i18n-lucky-zh-cn`，一次编译出现两个文件。现已：

- 删除 `po/` 目录，不再生成 i18n 分包；
- 中文翻译由 `i18n/lucky.zh_Hans.po` 编译为 `root/usr/lib/lua/luci/i18n/lucky.zh-cn.lmo` 内置于主包；
- `uci-defaults` 注册 `luci.languages.zh_cn`，中文界面开箱可用。

维护翻译时改 `.po` 后用 `po2lmo`（luci-base 提供）重新生成 `.lmo` 即可。

## 界面

- 删除「开启 SSL」「开机延时启动」两项；
- 保留并明确「安全入口」（`safe`），新增「外网可访问」（`allowinternet`，对应 Lucky 的 `AllowInternetaccess`）；
- 状态栏显示版本、状态 + PID，并提供重启、停止、启动、打开 WEB 界面；
- 默认启用 lucky（`uci-defaults` 写入 `enabled=1` 并 `enable` 开机启动）。

## 配置下发

内核 `lucky` 不改，因此 LuCI 侧通过 rpcd 接口 `luci.lucky` 完成配置下发：

| 方法 | 作用 |
| --- | --- |
| `get_status` | 返回版本、运行状态与 PID |
| `apply_settings` | 把 UCI 的端口、安全入口、外网可访问写入 Lucky 配置 |
| `service_ctl` | 白名单动作 `start` / `stop` / `restart`，启动与重启前自动下发配置 |

点「保存并应用」时会先下发配置再走 LuCI 应用流程；点「重启 / 启动」同样会先下发，避免改动不生效。
