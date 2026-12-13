#!/usr/bin/env bash
# 构建后处理：
#   1. 丢弃独立语言包（中文已内置主包）、索引与无关产物
#   2. 统一命名 —— apk 侧采用与 ipk 相同的 <包名>_<版本>-<发布号>_<架构>.apk
#   3. 组装成发布站同款目录树 dist/{fmt}/{variant}/{arch}/ 与 dist/{fmt}/<LuCI 包>
#
# 用法: postprocess.sh <fmt> <variant> <arch> <bindir> <outdir>
set -euo pipefail

FMT="${1:?fmt required}"
VARIANT="${2:?variant required}"
ARCH="${3:?arch required}"
BINDIR="${4:?bindir required}"
OUT="${5:-dist}"
VERSION="2.27.2"
CORE="lucky_${VERSION}-1_${ARCH}.${FMT}"
LUCI="luci-app-lucky_3.0.0-17_all.${FMT}"

test -d "$BINDIR" || { echo "::error::产物目录不存在: $BINDIR"; exit 1; }
echo "扫描: $BINDIR (fmt=$FMT variant=$VARIANT arch=$ARCH)"
ls -l "$BINDIR"

mkdir -p "$OUT/$FMT/$VARIANT/$ARCH"

CORE_SRC=""
LUCI_SRC=""
for f in "$BINDIR"/*."$FMT"; do
  [ -e "$f" ] || continue
  b=$(basename "$f")
  case "$b" in
    luci-app-lucky*)                 LUCI_SRC="$f" ;;
    lucky-*|lucky_*)                CORE_SRC="$f" ;;
    luci-i18n-*)                    echo "丢弃独立语言包: $b（中文已内置主包）" ;;
    *)                              echo "忽略: $b" ;;
  esac
done

[ -n "$CORE_SRC" ] || { echo "::error::未找到核心包 (fmt=$FMT)"; exit 1; }

# 核心包：ipk 与 apk 统一为同一命名，仅后缀不同
cp "$CORE_SRC" "$OUT/$FMT/$VARIANT/$ARCH/$CORE"
echo "核心包 -> $OUT/$FMT/$VARIANT/$ARCH/$CORE"

# LuCI 主包：架构无关，每个格式只保留一份（16 个 job 内容一致，后来的覆盖即可）
if [ -n "$LUCI_SRC" ]; then
  if [ ! -f "$OUT/$FMT/$LUCI" ]; then
    cp "$LUCI_SRC" "$OUT/$FMT/$LUCI"
  fi
  echo "LuCI 包 -> $OUT/$FMT/$LUCI"
else
  echo "::warning::未找到 LuCI 主包，assemble 阶段会由其他组合补齐"
fi

find "$OUT" -type f | sort
