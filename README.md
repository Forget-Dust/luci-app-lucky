# luci-app-lucky

[Lucky](https://github.com/gdy666/lucky) 的 LuCI 界面包。本仓库**只提供并构建 `luci-app-lucky/`**，不含 `lucky` 内核包源码；`/usr/bin/lucky` 与 `/etc/init.d/lucky` 由设备侧已安装的 Lucky 内核包提供，Makefile 也不再声明 `+lucky` 构建期依赖。

## 构建

```sh
git clone https://github.com/sirpdboy/luci-app-lucky.git package/lucky
make menuconfig          # LuCI -> Applications -> luci-app-lucky
make package/lucky/luci-app-lucky/compile V=s
```

GitHub Actions 的 `PACKAGES` 固定为 `luci-app-lucky`，tag 触发与手动触发都只编这一个包。

**为什么只编 2 次**：本包 `LUCI_PKGARCH:=all`，界面 JS、菜单、ACL、翻译全是纯文本，产物对 arm64 和 x86_64 完全通用，按架构各编一次只是重复造同一个包。矩阵固定 `x86_64` 作 SDK 载体，仅按 `openwrt-24.10`（ipk）与 `SNAPSHOT`（apk）各出一份，共 2 个 job。产物名/归档名里的 `x86_64` 只是 SDK 标识，包本身是 `all` 架构，两种固件都能装。

**构建流程命名**：job 名、上传产物名、release 归档名统一为 `x86_64-openwrt-24` / `x86_64-openwrt-25`：

| SDK 值（传给构建 action） | 显示名 | 包格式 |
| --- | --- | --- |
| `openwrt-24.10` | `x86_64-openwrt-24` | ipk |
| `SNAPSHOT`（25.x 开发分支） | `x86_64-openwrt-25` | apk |

只做显示名映射，`matrix.sdk` 原值仍通过 `ARCH` 传给 SDK action，不能改。

**手动构建与 Release 上传**：`workflow_dispatch` 的 ref 是 `refs/heads/main`（分支），`ncipollo/release-action` 从 ref 推导不出 tag，直接上传会报 `No tag found in ref or input!`。因此：

| 触发方式 | Release 上传 | 产物获取 |
| --- | --- | --- |
| `push` 了 `v*` tag | 自动，`tag`/`name` 取 `github.ref_name` | Artifacts + Release |
| dispatch，不填 `tag` | 跳过 | 仅 Artifacts（日常测试用这个） |
| dispatch，填 `tag`（如 `v3.0.3`） | 用该 tag 更新/创建 Release | Artifacts + Release |

测试直接手动跑、不填 tag 即可，从 Actions 的 Artifacts 下载包；要发版再打 tag 或填 `tag`。注意多 job 并发更新同一 Release 时 `replacesArtifacts` 是替换同名附件，不同 `LABEL` 的 tar 互不冲突，但同时创建 Release 有竞争可能，发版建议走 tag 触发。

### 验收清单

- 编译产物只有一个 `luci-app-lucky_*.ipk/apk`（无 `luci-i18n-lucky-zh-cn`）；
- 中文界面正常，菜单出现「Lucky操作台」「基本设置」；
- 基本设置里无 SSL、无延时启动，有安全入口与外网可访问；
- 状态栏显示版本、运行/PID 与外网访问真实状态，重启、停止、启动、打开 WEB 界面均生效；
- 安装后默认启用 lucky，改端口/安全入口/外网可访问并「保存并应用」后配置写入 Lucky。

## 只产出一个安装包

原仓库的 `po/zh_Hans/` 会被 `feeds/luci/luci.mk` 额外生成 `luci-i18n-lucky-zh-cn`，一次编译出现两个文件。现已：

- 删除 `po/` 目录，不再生成 i18n 分包；
- 中文翻译由 `i18n/lucky.zh_Hans.po` 编译为 `root/usr/lib/lua/luci/i18n/lucky.zh-cn.lmo` 内置于主包；
- `uci-defaults` 注册 `luci.languages.zh_cn`，中文界面开箱可用。

维护翻译时改 `.po` 后用 `po2lmo`（luci-base 提供）重新生成 `.lmo` 即可。

### UCI 配置路径

`/etc/config/lucky` 原先只由内核包安装，而 `root/usr/share/luci/menu.d/luci-app-lucky.json` 的 `depends.uci.lucky` 与界面的 `uci.load('lucky')` 都依赖它。本仓库不构建内核包，因此由 LuCI 包自带：

- `luci-app-lucky/root/etc/config/lucky` 随包安装，Makefile 声明 `conffiles` 保证升级不丢用户配置；
- `uci-defaults` 再做一次兜底：文件不存在时写同一份默认配置（enabled=1、port=16601、configdir=/etc/lucky、allowinternet=0），已存在则不覆盖；
- 无用的 `logger` 配置项未纳入；`enabled=1` 对应默认启用，`allowinternet` 对应新增的外网开关。

> 若设备上的内核包也提供 `/etc/config/lucky`，两个包会同路径（apk 判冲突、opkg 后装覆盖），必要时删除本包的 `root/etc/config/lucky` 并去掉 Makefile 的 `conffiles` 段，把配置归属交回内核包，`uci-defaults` 的兜底逻辑保留即可。

## 界面

- 删除「开启 SSL」「开机延时启动」两项；
- 保留并明确「安全入口」（`safe`），新增「外网可访问」（`allowinternet`，对应 Lucky 的 `AllowInternetaccess`）；
- 状态栏显示版本、状态 + PID、外网访问真实状态，并提供重启、停止、启动、打开 WEB 界面；
- 默认启用 lucky（`uci-defaults` 写入 `enabled=1` 并 `enable` 开机启动）。

## 配置下发

内核不改，因此 LuCI 侧通过 rpcd 接口 `luci.lucky` 完成配置下发：

| 方法 | 作用 |
| --- | --- |
| `get_status` | 返回版本、运行状态、PID，以及从 `lucky -baseConfInfo` 读到的真实外网访问状态 |
| `apply_settings` | 把 UCI 的端口、安全入口、外网可访问写入 Lucky 配置 |
| `service_ctl` | 白名单动作 `start` / `stop` / `restart`，启动与重启前自动下发配置 |

点「保存并应用」时会先下发配置再走 LuCI 应用流程；点「重启 / 启动」同样会先下发，避免改动不生效。下发失败会弹通知，状态栏的「外网访问」显示从内核回读的真实值（已允许 / 仅内网访问 / 内核未上报该项），可据此判断开关是否真的生效。

### 外网开关通道（对齐官方 LuCI 3.0.0-31）

之前用 `lucky -setconf -key AllowInternetaccess -value true` 下发，这个 key 不在 `-setconf` 的支持范围内，所以开关「保存了但没生效」。官方 3.0.0-31 的通道是：

1. `/usr/libexec/lucky-call set-internet true|false` —— 由内核包提供的 helper，在线时内部转 `-rSetAllowInternetaccess`，离线时写 `lucky_base.lkcf`；
2. 没有 helper 时直接调 `/usr/bin/lucky -rSetAllowInternetaccess true|false -cd /etc/lucky`（内核 ≥ 3.4 的本地控制）；
3. 老内核两者都不支持时，才在 `lucky_base.lkcf` 确为纯文本 JSON 且含 `"AllowInternetaccess"` 键的前提下改写布尔值；否则明确报错，不静默假装成功。

状态回读走 `lucky -baseConfInfo`，取 `BaseConfigure.AllowInternetaccess`，与官方 `lucky_core.lua` 的 `base_fields()` 一致。
