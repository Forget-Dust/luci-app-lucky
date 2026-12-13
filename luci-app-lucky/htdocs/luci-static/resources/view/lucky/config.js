//   Copyright (C) 2021-2026 sirpdboy herboy2008@gmail.com https://github.com/sirpdboy/luci-app-lucky

'use strict';
'require form';
'require poll';
'require rpc';
'require uci';
'require ui';
'require view';
'require fs';

async function checkProcess() {
    try {
        const pidofRes = await fs.exec('/bin/pidof', ['lucky']);
        if (pidofRes.code === 0) {
            return {
                running: true,
                pid: pidofRes.stdout.trim()
            };
        }
    } catch (err) {
    }
    try {
        const psRes = await fs.exec('/bin/ps', ['-C', 'lucky', '-o', 'pid=']);
        const pid = psRes.stdout.trim();
        return {
            running: pid !== '',
            pid: pid || null
        };
    } catch (err) {
        return { running: false, pid: null };
    }
}

/* ---- rpcd / luci.lucky ---------------------------------------------------
 * get_Info      : lucky -info -cd <cd>          -> Info.Version（状态栏版本号）
 * set_ConfInfo  : lucky -setconf -key ... -value ... -cd <cd>
 * cancel_SafeURL: lucky -rCancelSafeURL -cd <cd>
 * cd 由「配置入口」(configdir) 提供，默认 /etc/lucky。
 * -------------------------------------------------------------------------- */
const getLuckyConfig = rpc.declare({
    object: 'luci.lucky',
    method: 'get_Info',
    params: [ 'cd' ],
    expect: { 'Info': {} }
});

const setConfInfo = rpc.declare({
    object: 'luci.lucky',
    method: 'set_ConfInfo',
    params: [ 'key', 'value', 'cd' ]
});

const cancelSafeURL = rpc.declare({
    object: 'luci.lucky',
    method: 'cancel_SafeURL',
    params: [ 'cd' ]
});

function getServiceStatus() {
    return L.resolveDefault(checkProcess(), {}).then(function(res) {
        let isRunning = false;
        try {
            if (res && res.running) {
                isRunning = true;
            }
        } catch (e) {
            console.error('Service status error:', e);
        }
        return isRunning;
    }).catch(function(error) {
        console.error('Service status check failed:', error);
        return false;
    });
}

function loadLuckyVer(cd) {
    return L.resolveDefault(getLuckyConfig(cd), {}).then(function(result) {
        return result.Version || 'Unknown';
    });
}

/* 读取表单当前值（用户可能尚未点「保存并应用」），回退到 UCI 已保存值 */
function fieldValue(opt, fallback) {
    const id = 'cbi-lucky-lucky-' + opt;
    let el = document.getElementById(id);
    if (!el) {
        document.querySelectorAll('input[id]').forEach(function(i) {
            if (i.id === id || i.id.slice(-(opt.length + 1)) === '-' + opt) {
                el = i;
            }
        });
    }
    if (el && el.type === 'checkbox') {
        return el.checked ? '1' : '0';
    }
    if (el && el.value !== undefined && el.value !== '') {
        return el.value;
    }
    return uci.get('lucky', 'lucky', opt) || fallback;
}

function renderStatus(isRunning, webport, safe_url, version) {
    let statusText = isRunning ? _('RUNNING') : _('NOT RUNNING');
    let color = isRunning ? 'green' : 'red';
    let icon = isRunning ? '✓' : '✗';
    let html = String.format(
        '<em><span style="color:%s">%s <strong>%s %s - %s</strong></span></em>',
        color, icon, _('Lucky'), version, statusText
    );

    if (isRunning) {
        let buttonUrl = String.format('http://%s:%s/', window.location.hostname, webport);
        if (safe_url && safe_url.trim() !== '') {
            buttonUrl = String.format('%s%s/', buttonUrl, safe_url);
        }
        html += String.format(
            '<input class="cbi-button cbi-button-reload" type="button" style="margin-left: 20px" value="%s" onclick="window.open(\'%s\')">',
            _('Open Web Interface'),
            buttonUrl
        );
    }

    return html;
}

/* 默认同步到 lucky：把当前配置写入核心配置（-setconf / -rCancelSafeURL）。
 * 由「保存」「保存并应用」自动触发，界面不显示任何入口；成功静默，失败仅提示。 */
async function syncToLucky() {
    const cd = fieldValue('configdir', '/etc/lucky');
    const port = fieldValue('port', '16601');
    const safe = fieldValue('safe', '');
    try {
        const r1 = await setConfInfo('AdminWebListenPort', port, cd);
        if (!r1 || r1.status !== 0) {
            throw new Error('AdminWebListenPort: ' + JSON.stringify(r1));
        }
        const r2 = (safe.trim() !== '')
            ? await setConfInfo('SafeURL', safe, cd)
            : await cancelSafeURL(cd);
        if (!r2 || r2.status !== 0) {
            throw new Error('SafeURL: ' + JSON.stringify(r2));
        }
    } catch (e) {
        ui.addNotification(null,
            E('p', {}, _('Sync config to Lucky failed') + ': ' + e), 'error');
    }
}

/* 在 form.Map 的保存钩子上挂自动同步，不改变界面控件 */
function hookAutoSync(map) {
    ['handleSave', 'handleSaveApply'].forEach(function(name) {
        if (typeof map[name] !== 'function') return;
        const orig = map[name];
        map[name] = function(ev) {
            syncToLucky();
            return orig.call(this, ev);
        };
    });
}

return view.extend({
    load: function() {
        return Promise.all([
            uci.load('lucky')
        ]);
    },

    handleResetUser: async function () {
    try {
        const stat = await fs.stat('/usr/bin/lucky');
        const result = await fs.exec('/usr/bin/lucky', ['-rResetUser', '-cd', '/etc/lucky']);
        if (result.code === 0) {
            alert(_('SUCCESS:') + '\n' + _('Username and password reset successfully to 666'));
        }
    } catch (error) { }
    },

    render: function(data) {
        let m, s, o;
        let webport = uci.get('lucky', 'lucky', 'port') || '16601';
        let safeurl = uci.get('lucky', 'lucky', 'safe') || '';

        m = new form.Map('lucky', _('Lucky'),
            _('ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666'));

        // 状态显示部分
        s = m.section(form.TypedSection);
        s.anonymous = true;
        s.addremove = false;

        s.render = function() {
            poll.add(function() {
                return Promise.all([
                    L.resolveDefault(getServiceStatus()),
                    L.resolveDefault(loadLuckyVer(uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky'))
                ]).then(function(results) {
                    const [isRunning, version] = results;
                    var view = document.getElementById('service_status');
                    if (view) {
                        view.innerHTML = renderStatus(isRunning, webport, safeurl, version);
                    }
                }).catch(function(error) {
                    console.error('Poll error:', error);
                });
            }, 5);

            return E('div', { class: 'cbi-section', id: 'status_bar' }, [
                E('div', { id: 'service_status' },
                    E('p', {}, _('Collecting data...'))
                ),
                E('div', { 'style': 'text-align: right; font-style: italic;' }, [
                    E('span', {}, [
                        _('© github '),
                        E('a', {
                            'href': 'https://github.com/sirpdboy',
                            'target': '_blank',
                            'style': 'text-decoration: none;'
                        }, 'by sirpdboy')
                    ])
                ])
            ]);
        };

        s = m.section(form.NamedSection, 'lucky', 'lucky');

        o = s.option(form.Flag, 'enabled', _('Enable'));
        o.default = o.disabled;
        o.rmempty = false;

        o = s.option(form.Value, 'port', _('Set the Lucky access port'));
        o.default = '16601';
        o.rmempty = false;
        o.datatype = 'port';
        o.validate = function(section_id, value) {
            if (value < 1 || value > 65535) {
                return _('Port must be between 1 and 65535');
            }
            return true;
        };

        o = s.option(form.Value, 'safe', _('Safe entrance'),
                _('Set an installation access path, eg:sirpdboy'));
        o.default = '';
        o.datatype = 'string';

        /* 配置入口：lucky.config 里已有但未暴露的 configdir */
        o = s.option(form.Value, 'configdir', _('Config Entry'),
                _('Set the lucky configuration directory, eg:/etc/lucky'));
        o.default = '/etc/lucky';
        o.rmempty = false;
        o.datatype = 'string';

        o = s.option(form.Button, '_newpassword', _('ResetUser'),
                _('Reset account and password to initial values'));
        o.inputtitle = _('ResetUser');
        o.inputstyle = 'apply';
        o.onclick = L.bind(this.handleResetUser, this, data);

        /* 保存 / 保存并应用 时默认同步到 lucky，界面不显示入口 */
        hookAutoSync(m);

        return m.render();
    }
});
