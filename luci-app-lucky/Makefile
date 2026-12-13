# SPDX-License-Identifier: GPL-3.0-only
#
# Copyright (C) 2021-2026  sirpdboy  <herboy2008@gmail.com> https://github.com/sirpdboy/luci-app-lucky
#
# One source dir, two packages:
#   luci-app-lucky  LuCI view (root/), depends on lucky
#   lucky           core binary, init script and UCI config
# LUCKY_VERSION / LUCKY_VARIANT come from the workflow (or make variables).
#
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-lucky
PKG_VERSION:=3.0.3
PKG_RELEASE:=15

LUCKY_VERSION?=2.27.2
LUCKY_VARIANT?=lucky_docker

# Supported targets (matches the CI arch matrix).
ifeq ($(ARCH),aarch64)
	LUCKY_ARCH:=arm64
endif
ifeq ($(ARCH),i386)
	LUCKY_ARCH:=i386
endif
ifeq ($(ARCH),x86_64)
	LUCKY_ARCH:=x86_64
endif

LUCI_TITLE:=LuCI Support for Lucky
LUCI_DEPENDS:=+luci-base +lucky
LUCI_PKGARCH:=$(ARCH_PACKAGES)

# https://release.66666.host/v<version>/<version>_<variant>/lucky_<version>_Linux_<arch>[_<variant>].tar.gz
# The plain "lucky" variant has no suffix in the archive name.
LUCKY_SUFFIX:=$(if $(filter lucky,$(LUCKY_VARIANT)),,_$(LUCKY_VARIANT))
LUCKY_TARBALL:=lucky_$(LUCKY_VERSION)_Linux_$(LUCKY_ARCH)$(LUCKY_SUFFIX).tar.gz
LUCKY_URL:=https://release.66666.host/v$(LUCKY_VERSION)/$(LUCKY_VERSION)_$(LUCKY_VARIANT)/$(LUCKY_TARBALL)

# luci.mk calls Build/Prepare/$(LUCI_NAME): fetch the arch-specific core into
# PKG_BUILD_DIR, then strip core-owned files from PKG_BUILD_DIR/root because
# Package/luci-app-lucky/install copies root/ as-is.
define Build/Prepare/luci-app-lucky
	[ -n '$(LUCKY_VERSION)' ] || { echo "LUCKY_VERSION is empty" >&2; exit 1; }
	[ -n '$(LUCKY_VARIANT)' ] || { echo "LUCKY_VARIANT is empty" >&2; exit 1; }
	case '$(LUCKY_ARCH)' in arm64|i386|x86_64) ;; *) echo "Unsupported ARCH='$(ARCH)'" >&2; exit 1 ;; esac
	mkdir -p $(PKG_BUILD_DIR)/usr/bin
	[ -f $(PKG_BUILD_DIR)/$(LUCKY_TARBALL) ] || wget \
		$(LUCKY_URL) -O $(PKG_BUILD_DIR)/$(LUCKY_TARBALL)
	tar -xzf $(PKG_BUILD_DIR)/$(LUCKY_TARBALL) -C $(PKG_BUILD_DIR)/usr/bin || exit 1
	rm -f $(PKG_BUILD_DIR)/root/etc/config/lucky \
		$(PKG_BUILD_DIR)/root/etc/init.d/lucky \
		$(PKG_BUILD_DIR)/root/etc/uci-defaults/luci-app-lucky
	rmdir $(PKG_BUILD_DIR)/root/etc/config \
		$(PKG_BUILD_DIR)/root/etc/init.d \
		$(PKG_BUILD_DIR)/root/etc/uci-defaults \
		$(PKG_BUILD_DIR)/root/etc 2>/dev/null || :
endef

define Package/lucky
  SECTION:=net
  CATEGORY:=Network
  TITLE:=Lucky core ($(LUCKY_VARIANT) $(LUCKY_VERSION))
  VERSION:=$(LUCKY_VERSION)
  PKGARCH:=$(ARCH_PACKAGES)
  URL:=https://github.com/gdy666/lucky
endef

define Package/lucky/description
  Lucky core binary, init script and UCI configuration.
endef

define Package/lucky/conffiles
/etc/config/lucky
/etc/lucky/*
endef

define Package/lucky/install
	$(INSTALL_DIR) $(1)/usr/bin $(1)/etc/init.d $(1)/etc/config $(1)/etc/uci-defaults
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/usr/bin/lucky $(1)/usr/bin/lucky
	$(INSTALL_BIN) $(CURDIR)/root/etc/init.d/lucky $(1)/etc/init.d/lucky
	$(INSTALL_BIN) $(CURDIR)/root/etc/uci-defaults/luci-app-lucky $(1)/etc/uci-defaults/luci-app-lucky
	$(INSTALL_CONF) $(CURDIR)/root/etc/config/lucky $(1)/etc/config/lucky
endef

include $(TOPDIR)/feeds/luci/luci.mk

$(eval $(call BuildPackage,lucky))
