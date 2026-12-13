#!/usr/bin/env bash
# 在 SDK action 挂载 feed 之前，把当前工作区改造成"指定产品线"的 feed：
#   1. 改写 lucky/Makefile 的 Build/Prepare，指向 2.27.2_<variant>/ 下对应平台 tar.gz
#   2. 把 zh-cn lmo 放进 luci-app-lucky/root/usr/lib/luci/i18n/，使主包自带中文
#
# 用法: prepare-feed.sh <variant> <tar_arch> <upstream_base>
#   variant: lucky | lucky_docker | wanji | wanji_docker
#   tar_arch: Linux_x86_64 | Linux_arm64
set -euo pipefail

VARIANT="${1:?variant required}"
TAR_ARCH="${2:?tar_arch required}"
BASE="${3:-https://release.66666.host/v2.27.2}"
VERSION="2.27.2"

case "$VARIANT" in
  lucky)          SUFFIX="" ;;
  lucky_docker)   SUFFIX="_lucky_docker" ;;
  wanji)          SUFFIX="_wanji" ;;
  wanji_docker)   SUFFIX="_wanji_docker" ;;
  *) echo "::error::未知 variant: $VARIANT"; exit 1 ;;
esac

TARBALL="lucky_${VERSION}_${TAR_ARCH}${SUFFIX}.tar.gz"
URL="${BASE}/2.27.2_${VARIANT}/${TARBALL}"
echo "variant=$VARIANT tarball=$TARBALL"
echo "url=$URL"

# --- 1) 产品线对应的核心包 Makefile -----------------------------------------
mkdir -p lucky
cat > lucky/Makefile <<EOF
# 由 .github/scripts/prepare-feed.sh 生成（variant=${VARIANT}）
# 基于 sirpdboy/luci-app-lucky 的 lucky/Makefile，仅将上游二进制改为
# 2.27.2_${VARIANT}/ 下对应平台的 tar.gz。
include \$(TOPDIR)/rules.mk

PKG_NAME:=lucky
PKG_VERSION:=${VERSION}
PKG_RELEASE:=1
PKGARCH:=all

PKG_LICENSE:=GPL-3.0-only
PKG_LICENSE_FILES:=LICENSE
PKG_MAINTAINER:=GDY666 <gdy666@foxmail.com>

PKG_BUILD_DIR:=\$(BUILD_DIR)/\$(PKG_NAME)-\$(PKG_VERSION)
PKG_HASH:=skip

LUCKY_TARBALL_URL:=${URL}

include \$(INCLUDE_DIR)/package.mk

define Package/\$(PKG_NAME)
	SECTION:=net
	CATEGORY:=Network
	TITLE:=Lucky gdy
	DEPENDS:=@(i386||x86_64||arm||aarch64||mipsel||mips)
	URL:=https://github.com/gdy666/lucky
endef

define Package/\$(PKG_NAME)/description
	Main functions of Lucky: ipv4/ipv6 portforward,ddns,IOT wake on lan ,reverse proxy and more...
endef

define Build/Prepare
	[ ! -f \$(PKG_BUILD_DIR)/lucky.tar.gz ] && wget -q "\$(LUCKY_TARBALL_URL)" -O \$(PKG_BUILD_DIR)/lucky.tar.gz
	tar -xzvf \$(PKG_BUILD_DIR)/lucky.tar.gz -C \$(PKG_BUILD_DIR) || exit 1
endef

define Package/\$(PKG_NAME)/conffiles
/etc/config/lucky
/etc/lucky/*
endef

define Build/Compile
endef

define Package/\$(PKG_NAME)/install
	\$(INSTALL_DIR) \$(1)/usr/bin/
	\$(INSTALL_DIR) \$(1)/etc/init.d/
	\$(INSTALL_DIR) \$(1)/etc/config/
	\$(INSTALL_BIN) \$(PKG_BUILD_DIR)/lucky \$(1)/usr/bin/lucky
	\$(INSTALL_BIN) \$(CURDIR)/files/luckyarch.bin \$(1)/usr/bin/luckyarch
	\$(INSTALL_BIN) ./files/lucky.init \$(1)/etc/init.d/lucky
	\$(INSTALL_CONF) \$(CURDIR)/files/lucky.config \$(1)/etc/config/lucky
endef

\$(eval \$(call BuildPackage,\$(PKG_NAME)))
EOF

# --- 2) 把中文翻译内置进 LuCI 主包 -------------------------------------------
LMO=".lmo_in/lucky.zh-cn.lmo"
if [ -f "$LMO" ]; then
  mkdir -p luci-app-lucky/root/usr/lib/luci/i18n
  cp "$LMO" luci-app-lucky/root/usr/lib/luci/i18n/lucky.zh-cn.lmo
  echo "内置中文: luci-app-lucky/root/usr/lib/luci/i18n/lucky.zh-cn.lmo"
else
  echo "::warning::未找到 .lmo_in/lucky.zh-cn.lmo，主包将回落英文 msgid"
fi

# 主包版本与发布号对齐（源码为 3.0.3-15，发布产物为 3.0.0-17 / 3.0.0-r17）
if [ -f luci-app-lucky/Makefile ]; then
  sed -e 's/^PKG_VERSION:=.*/PKG_VERSION:=3.0.0/' \
      -e 's/^PKG_RELEASE:=.*/PKG_RELEASE:=17/' \
      luci-app-lucky/Makefile > luci-app-lucky/Makefile.tmp
  mv luci-app-lucky/Makefile.tmp luci-app-lucky/Makefile
  echo "LuCI 包版本: 3.0.0-17"
fi

echo "feed prepared."
