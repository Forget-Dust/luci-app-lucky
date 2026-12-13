# SPDX-License-Identifier: GPL-3.0-only
# Two packages from one source dir: luci-app-lucky (view) and lucky (core).
include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-lucky
PKG_VERSION:=3.0.3
PKG_RELEASE:=15

LUCKY_VERSION?=2.27.2
LUCKY_VARIANT?=lucky_docker

# LUCKY_ARCH from workflow; derive from SDK target only when unset.
ifeq ($(origin LUCKY_ARCH),undefined)
ifeq ($(ARCH),aarch64)
	LUCKY_ARCH:=arm64
endif
ifeq ($(ARCH),i386)
	LUCKY_ARCH:=i386
endif
ifeq ($(ARCH),x86_64)
	LUCKY_ARCH:=x86_64
endif
endif

LUCI_TITLE:=LuCI Support for Lucky
LUCI_DEPENDS:=+luci-base +lucky
LUCI_PKGARCH:=$(ARCH_PACKAGES)

# Plain "lucky" variant has no suffix in the archive name.
LUCKY_SUFFIX:=$(if $(filter lucky,$(LUCKY_VARIANT)),,_$(LUCKY_VARIANT))
LUCKY_TARBALL:=lucky_$(LUCKY_VERSION)_Linux_$(LUCKY_ARCH)$(LUCKY_SUFFIX).tar.gz
LUCKY_URL:=https://release.66666.host/v$(LUCKY_VERSION)/$(LUCKY_VERSION)_$(LUCKY_VARIANT)/$(LUCKY_TARBALL)

# luci.mk copies PKG_BUILD_DIR/root as-is, so strip core-owned files from it.
define Build/Prepare/luci-app-lucky
	case '$(LUCKY_ARCH)' in ''|*[!A-Za-z0-9_.-]*) echo "Invalid LUCKY_ARCH='$(LUCKY_ARCH)'" >&2; exit 1 ;; esac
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
