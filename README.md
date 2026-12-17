# luci-app-lucky

OpenWrt 的 LuCI 界面插件，用于管理 [Lucky](https://github.com/gdy666/lucky)（IPv4/IPv6 端口转发、动态域名服务、http/https 反向代理、网络唤醒等）。

仓库采用**双包结构**，由 GitHub Actions 构建：

| 包 | 架构 | 内容 |
|---|---|---|
| `luci-app-lucky` | `all` | LuCI 界面、UCI 配置、init 脚本、rpcd 接口、ACL、菜单 |
| `lucky` | 跟随 SDK 的 `$(ARCH_PACKAGES)` | `/usr/bin/lucky` 核心二进制 |

界面包与架构无关，核心包才跟着架构走；两者由依赖关系 `+luci-base +lucky` 串起来。当前插件版本 `3.0.3-r15`。

## LuCI 界面

![LuCI 界面](luci-preview.png)

单页整合，无页签、无子菜单，从上到下三个区块：

- **服务状态** — 运行中/未运行、版本、PID，右侧「打开WEB界面 / 重启 / 停止」；下方两行行式指标：资源占用（CPU / 内存 / 磁盘使用率）与运行时长（系统运行 / Lucky 运行）。5 秒轮询刷新。
- **进程守护（Respawn）** — 守护重置阈值、崩溃重启等待、最大重试次数，三个参数直接写 UCI。
- **基本设置** — 两列排布：启用 / 外网访问、设置访问端口 / 配置目录、安全入口 / 重置用户密码；「保存并应用 / 保存 / 复位」置于重置用户密码行的末尾列。

> 界面图为设计稿渲染，非实机截图。

### 特性

- **系统级资源统计**：CPU 使用率取 `/proc/stat` 两次采样差值，内存使用率取 `(MemTotal - MemAvailable) / MemTotal`，磁盘使用率取 `df -k /overlay`（回落 `/`）的已用率，三项统一为百分比。CPU 首轮轮询显示 `-`，需两个采样点。
- **进程守护**：基于 procd 的 `respawn`，默认 `3600 5 5`，参数可从界面调整；服务稳定运行时不可见，仅在进程意外退出后被重新拉起时体现。
- **v3 门控**：「外网访问」开关仅在核心版本 ≥ 3 时渲染；v2 下该格留空，不会让端口等字段错位。
- **纯构建期固定二进制**：不含运行时自动更新、定时任务、下载脚本，也不依赖 `curl`。

## 目录结构

```
.github/workflows/main.yml              构建与发布工作流
luci-app-lucky/
├── Makefile                           双包定义、二进制下载与安装
├── htdocs/luci-static/resources/view/lucky/config.js   界面视图
└── root/
    ├── etc/config/lucky               默认 UCI 配置
    ├── etc/init.d/lucky               procd 启动脚本
    ├── etc/uci-defaults/luci-app-lucky
    └── usr/share/
        ├── luci/menu.d/luci-app-lucky.json
        └── rpcd/
            ├── acl.d/luci-app-lucky.json
            └── ucode/luci.lucky       rpcd 接口
```

## 构建

在 GitHub Actions 手动触发 `Build Packages`，主要输入：

| 输入 | 说明 | 默认 |
|---|---|---|
| `variant` | 核心变体，逗号/分号分隔 | `lucky_docker` |
| `version` | 核心版本，逗号/分号分隔 | `2.27.2` |
| `arch` | SDK target：`x86_64` / `aarch64_generic` / `All` | `All` |
| `lucky_arch` | 核心二进制架构；`All` = `x86_64,i386,arm64,armv7` | `x86_64` |
| `format` | 包格式：`ipk` / `apk` / `all` | `all` |
| `publish` | 是否发布到 GitHub Release | `true` |

格式与 SDK 对应：`ipk` → `openwrt-24.10`，`apk` → `SNAPSHOT`。Makefile 在构建期从官方发布站下载对应版本的 `tar.gz`，解出二进制打进核心包。

发布资产为按组合命名的 zip，例如 `V3.8.1_lucky_docker_x86_64_ipk.zip`，内部平铺两个包：

```
lucky_V3.8.1_x86_64.ipk
luci-app-lucky_3.0.3-r15.ipk
```

## 安装

从 Releases 下载与设备匹配的 zip（架构、变体、包格式），解压后**两个包必须在同一条命令里安装**：

```sh
# OpenWrt 24.10 (opkg)
opkg install ./*.ipk

# SNAPSHOT (apk)
apk add --allow-untrusted ./*.apk
```

`luci-app-lucky` 依赖 `lucky`，而核心包不在官方仓库中；只装界面包 apk 会报 `lucky (no such package)`，opkg 同理。`--allow-untrusted` 是本地文件安装无签名/无信任链时必需的。

装完在「服务 → Lucky」打开界面。uci-defaults 会自动 `enable` 并 `start` 服务。

## UCI 配置

`/etc/config/lucky` 默认：

```uci
config lucky 'lucky'
	option port '16601'
	option configdir '/etc/lucky'
	option enabled '1'
	option respawn_threshold '3600'
	option respawn_timeout '5'
	option respawn_retry '5'
```

| 项 | 用途 |
|---|---|
| `enabled` | 是否启用服务 |
| `port` | 后台访问端口（1–65535） |
| `configdir` | 配置目录，需绝对路径 |
| `safe` | 安全入口路径 |
| `allowwan` | 后台外网访问开关，仅核心 v3+ 使用 |
| `delay` | 开机启动延迟（秒，默认 5） |
| `respawn_*` | procd respawn 三参 |

### 进程守护说明

三个参数即 procd `respawn` 的 `threshold / timeout / retry`：

- **守护重置阈值**（默认 3600 秒）：进程存活超过该时长算一次有效运行，失败计数归零。
- **崩溃重启等待**（默认 5 秒）：退出后等待多久再拉起。
- **最大重试次数**（默认 5）：在阈值时间窗内连续失败到该次数，procd 判定 crash 并放弃拉起；`0` = 不限。

改完参数请点「保存并应用」或「重启」，单点是「保存」只提交 UCI，不触发 reload，要等下次服务重启才生效。验证守护是否在拉起：

```sh
ubus call service list '{"name":"lucky"}'   # 查看实际生效的 respawn 三参与 pid
kill -9 $(pidof /usr/bin/lucky)
sleep 6
pidof /usr/bin/lucky                        # 出现新 PID 即守护生效
```

注意 `/etc/init.d/lucky stop` 是删除 procd 实例，不会触发 respawn；procd 自动拉起时只重新执行二进制，不会重跑 init 脚本，因此日志里不会出现 `lucky: lucky is start.`。

## rpcd 接口

`root/usr/share/rpcd/ucode/luci.lucky` 提供两个方法，ACL 中 `luci-app-lucky` 以 `ubus: {"luci.lucky": ["*"]}` 放行：

| 方法 | 返回 |
|---|---|
| `get_Info` | `/usr/bin/lucky -info` 的 JSON 结果（版本等） |
| `get_Stats` | `cpu_total`、`cpu_idle`、`mem_percent`、`disk_percent`、`uptime_seconds`、`sys_uptime_seconds` |

## 致谢

- Lucky 源码：[gdy666/lucky](https://github.com/gdy666/lucky)
- OpenWrt 移植参考：[sirpdboy/luci-app-lucky](https://github.com/sirpdboy/luci-app-lucky)（其 README 说明可随意使用源码，但请注明出处）
- 核心二进制发布站：[release.66666.host](https://release.66666.host/) / [lucky666.cn/release](https://lucky666.cn/release/)
