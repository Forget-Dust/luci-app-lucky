#!/usr/bin/env bash
# 校验 LuCI 界面改动是否已随仓库 checkout 就位，避免"工作流跑了但改的是旧文件"。
# 由 build.yml 的 build job 在 checkout 之后调用。
set -euo pipefail

CFG="luci-app-lucky/htdocs/luci-static/resources/view/lucky/config.js"
JS="luci-app-lucky/htdocs/luci-static/resources/view/lucky/lucky.js"
PO="luci-app-lucky/po/zh_Hans/lucky.po"
UCODE="luci-app-lucky/root/usr/share/rpcd/ucode/luci.lucky"
INIT="lucky/files/lucky.init"

fail=0
needle() { # needle <file> <pattern> <说明>
  grep -qF "$2" "$1" 2>/dev/null || { echo "::error::$3 未就位: $1 缺少 '$2'"; fail=1; }
}
forbidden() { # forbidden <file> <pattern> <说明>
  if grep -qF "$2" "$1" 2>/dev/null; then
    echo "::error::$3 仍存在: $1 里还有 '$2'"; fail=1
  fi
}

needle    "$CFG"   "hookAutoSync"                    "默认自动同步"
needle    "$CFG"   "'configdir'"                     "配置入口"
forbidden "$CFG"   "'ssl'"                           "开启SSL"
forbidden "$CFG"   "'delay'"                         "开机延时启动"
forbidden "$CFG"   "'_sync'"                         "同步按钮（应已隐藏）"
forbidden "$JS"    "uci_ssl"                         "操作台 SSL 读取"
needle    "$PO"    '"Config Entry"'                  "配置入口文案"
needle    "$PO"    '"Enable"'                        "补齐 Enable 文案"
forbidden "$PO"    '"Configuration Sync"'            "同步按钮文案"
needle    "$UCODE" "cancel_SafeURL"                  "rpcd 取消安全入口方法"
needle    "$UCODE" "confPath(req)"                   "rpcd 自定义配置目录"
needle    "$INIT"  "configdir"                       "init 读取配置入口"

if [ "$fail" -ne 0 ]; then
  echo "::error::界面改动校验失败：请先覆盖 luci-mod 里的 5 个文件再运行工作流"
  exit 1
fi
echo "界面改动校验通过：默认自动同步 / 配置入口 / 去除 SSL 与延时 均已就位"
