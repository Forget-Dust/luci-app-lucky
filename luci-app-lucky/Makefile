# SPDX-License-Identifier: GPL-3.0-only
#
# Copyright (C) 2021-2026  sirpdboy  <herboy2008@gmail.com> https://github.com/sirpdboy/luci-app-lucky
#
# This is free software, licensed under the Apache License, Version 2.0 .
#
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-lucky
PKG_VERSION:=3.0.3
PKG_RELEASE:=16

LUCI_TITLE:=LuCI Support for Dynamic lucky Client
# 本仓库只提供 LuCI 界面包：无 +lucky 构建期依赖。
# 内核二进制 /usr/bin/lucky 与 /etc/init.d/lucky 由设备上已安装的 Lucky 内核包提供。
LUCI_DEPENDS:=
LUCI_PKGARCH:=all

# 中文翻译已内置于 root/usr/lib/lua/luci/i18n/lucky.zh-cn.lmo，
# 源码中不再保留 po/ 目录，因此不会额外生成 luci-i18n-lucky-zh-cn 包，
# 一次编译只产出 luci-app-lucky 一个文件。
#
# UCI 配置路径 /etc/config/lucky 由 root/etc/config/lucky 提供：
# menu.d 的 depends.uci.lucky 与界面 uci.load('lucky') 都依赖它，
# 因此即便本仓库不构建内核包，界面也不会因缺少配置而失效。
define Package/$(PKG_NAME)/conffiles
/etc/config/lucky
endef

define Package/$(PKG_NAME)/postinst
[ -n "$${IPKG_INSTROOT}" ] || { \
	rm -f /tmp/luci-indexcache.*; \
	rm -rf /tmp/luci-modulecache/; \
	/etc/init.d/rpcd reload 2>/dev/null; \
	[ -f /etc/uci-defaults/luci-app-lucky ] && /etc/uci-defaults/luci-app-lucky; \
	exit 0; \
}
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
