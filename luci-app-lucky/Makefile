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
# 阶段一（仅 LuCI 测试，测试机已装 lucky）：改成 LUCI_DEPENDS:=
# 阶段二（LuCI 稳定后联合构建 lucky）：恢复 +lucky
LUCI_DEPENDS:=+lucky
LUCI_PKGARCH:=all

# 中文翻译已内置于 root/usr/lib/lua/luci/i18n/lucky.zh-cn.lmo，
# 源码中不再保留 po/ 目录，因此不会额外生成 luci-i18n-lucky-zh-cn 包，
# 一次编译只产出 luci-app-lucky 一个文件。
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
