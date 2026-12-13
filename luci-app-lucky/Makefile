# SPDX-License-Identifier: GPL-3.0-only
#
# Copyright (C) 2021-2026  sirpdboy  <herboy2008@gmail.com> https://github.com/sirpdboy/luci-app-lucky
#
# Single package: lucky core + LuCI view (no separate lucky / i18n package)
# Both inputs come from the workflow entry (or plain make variables):
#   LUCKY_VERSION   default 2.27.2, any official release version
#   LUCKY_VARIANT   default lucky_docker, any official build variant
#
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-lucky
PKG_VERSION:=3.0.3
PKG_RELEASE:=15

LUCKY_VERSION?=2.27.2
LUCKY_VARIANT?=lucky_docker

# Only aarch64 and x86 are supported (matches the CI arch matrix).
ifeq ($(ARCH),aarch64)
	LUCKY_ARCH:=arm64
endif
ifeq ($(ARCH),i386)
	LUCKY_ARCH:=i386
endif
ifeq ($(ARCH),x86_64)
	LUCKY_ARCH:=x86_64
endif

LUCI_TITLE:=LuCI Support for Lucky ($(LUCKY_VARIANT))
LUCI_DEPENDS:=+luci-base
# Binary is arch-specific, so this package cannot be "all"
LUCI_PKGARCH:=$(ARCH_PACKAGES)

# Official variant release layout:
#   https://release.66666.host/v<version>/<version>_<variant>/lucky_<version>_Linux_<arch>[_<variant>].tar.gz
# The plain "lucky" variant has no suffix in the archive name.
LUCKY_SUFFIX:=$(if $(filter lucky,$(LUCKY_VARIANT)),,_$(LUCKY_VARIANT))
LUCKY_TARBALL:=lucky_$(LUCKY_VERSION)_Linux_$(LUCKY_ARCH)$(LUCKY_SUFFIX).tar.gz
LUCKY_URL:=https://release.66666.host/v$(LUCKY_VERSION)/$(LUCKY_VERSION)_$(LUCKY_VARIANT)/$(LUCKY_TARBALL)

# luci.mk calls Build/Prepare/$(LUCI_NAME): fetch the arch-specific core
# into PKG_BUILD_DIR/root so its Package/install packs it in one ipk.
define Build/Prepare/luci-app-lucky
	[ -n '$(LUCKY_VERSION)' ] || { echo "LUCKY_VERSION is empty" >&2; exit 1; }
	[ -n '$(LUCKY_VARIANT)' ] || { echo "LUCKY_VARIANT is empty" >&2; exit 1; }
	case '$(LUCKY_ARCH)' in arm64|i386|x86_64) ;; *) echo "Unsupported ARCH='$(ARCH)': only aarch64 and x86 (i386/x86_64) are supported" >&2; exit 1 ;; esac
	mkdir -p $(PKG_BUILD_DIR)/root/usr/bin
	[ -f $(PKG_BUILD_DIR)/$(LUCKY_TARBALL) ] || wget \
		$(LUCKY_URL) -O $(PKG_BUILD_DIR)/$(LUCKY_TARBALL)
	tar -xzf $(PKG_BUILD_DIR)/$(LUCKY_TARBALL) -C $(PKG_BUILD_DIR)/root/usr/bin || exit 1
	chmod 755 $(PKG_BUILD_DIR)/root/usr/bin/lucky \
		$(PKG_BUILD_DIR)/root/etc/init.d/lucky \
		$(PKG_BUILD_DIR)/root/usr/bin/luckyarch
endef

define Package/luci-app-lucky/conffiles
/etc/config/lucky
/etc/lucky/*
endef

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
