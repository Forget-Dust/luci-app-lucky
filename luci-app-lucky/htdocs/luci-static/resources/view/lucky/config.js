//   Copyright (C) 2021-2026 sirpdboy herboy2008@gmail.com https://github.com/sirpdboy/luci-app-lucky

'use strict';
'require form';
'require poll';
'require rpc';
'require uci';
'require view';
'require fs';

/* Translation kept here so luci.mk does not emit a separate i18n package */
const zh = {
    'ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666': 'IPv4/IPv6端口转发,动态域名服务,http/https反向代理，默认用户名密码666..',
    'Collecting data...': '收集数据...',
    'Enable': '启用',
    'Set the Lucky access port': '设置访问端口',
    'Config Directory': '配置目录',
    'Set the Lucky configuration directory, eg:/etc/lucky': '设置 Lucky 配置目录，如：/etc/lucky',
    'Config directory must be an absolute path': '配置目录必须为绝对路径',
    'Safe entrance': '安全入口',
    'Port must be between 1 and 65535': '端口范围1-65535之间',
    'Open Web Interface': '打开WEB界面',
    'RUNNING': '运行中',
    'NOT RUNNING': '未运行',
    'Username and password reset successfully to 666': '重置用户名和密码为666',
    'SUCCESS:': '执行完成：',
    'ResetUser': '重置用户密码',
    'Reset account and password to initial values': '重置帐号和密码为初始值',
    'Set an installation access path, eg:sirpdboy': '设置一个安装访问路径，如:sirpdboy',
    'Version': '版本',
    'Restart': '重启',
    'Stop': '停止',
    'Allow Internet Access': '外网访问',
    'Runtime WAN switch for the admin panel (core v3+ only)': '实时开关后台外网访问（仅核心 v3 以上支持）',
    'Disable 2FA': '禁用2FA验证',
    '2FA verification disabled': '已禁用2FA验证'
};
const _ = (s) => zh[s] || s;

/* Core version from -info; gates flags that exist only in v3+. */
let coreVersion = '';

async function checkProcess() {
    try {
        const res = await fs.exec('/bin/pidof', ['lucky']);
        if (res.code === 0)
            return { running: true, pid: res.stdout.trim() };
    } catch (err) { }
    try {
        const res = await fs.exec('/bin/ps', ['-C', 'lucky', '-o', 'pid=']);
        const pid = res.stdout.trim();
        return { running: pid !== '', pid: pid || null };
    } catch (err) {
        return { running: false, pid: null };
    }
}

const getLuckyInfo = rpc.declare({
    object: 'luci.lucky',
    method: 'get_Info',
    expect: { 'Info': {} }
});

function loadLuckyVer() {
    return L.resolveDefault(getLuckyInfo(), {}).then(function(res) {
        return res.Version || 'Unknown';
    });
}

/* Official -r* flags act on the running core. 2.x lacks -rSetSafeURL and
   -rSetAllowInternetaccess; if any call fails, fall back to a full restart
   so init.d's -setconf still applies the saved values. */
function applyRuntime() {
    const configdir = uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky';
    const port = uci.get('lucky', 'lucky', 'port') || '16601';
    const safe = uci.get('lucky', 'lucky', 'safe') || '';
    const cmds = [
        ['-rSetHttpAdminPort', port, '-cd', configdir],
        ['-rSetSafeURL', safe, '-cd', configdir]
    ];
    if (parseInt(coreVersion, 10) >= 3) {
        const wan = uci.get('lucky', 'lucky', 'allowwan') || '0';
        cmds.push(['-rSetAllowInternetaccess', wan === '1' ? 'true' : 'false', '-cd', configdir]);
    }
    return cmds.reduce(function(chain, args) {
        return chain.then(function(ok) {
            return fs.exec('/usr/bin/lucky', args).then(function(res) {
                return ok && res.code === 0;
            }, function() { return false; });
        });
    }, Promise.resolve(true)).then(function(ok) {
        return ok ? null : fs.exec('/etc/init.d/lucky', ['restart']);
    });
}

function renderStatus(info, webport, safe_url, version) {
    const isRunning = info.running;
    const color = isRunning ? 'green' : 'red';
    const icon = isRunning ? '✓' : '✗';
    const statusText = isRunning ? _('RUNNING') : _('NOT RUNNING');
    let html = String.format(
        '<em><span style="color:%s">%s <strong>%s - %s %s - %s</strong></span></em>',
        color, icon, 'Lucky', _('Version'), version, statusText
    );

    if (isRunning && info.pid)
        html += String.format('<em> - <strong>PID: %s</strong></em>', info.pid);

    if (isRunning) {
        let url = String.format('http://%s:%s/', window.location.hostname, webport);
        if (safe_url && safe_url.trim() !== '')
            url += safe_url.trim().replace(/^\/+/, '') + '/';
        html += String.format(
            '<input class="cbi-button cbi-button-reload" type="button" style="margin-left: 20px" value="%s" onclick="window.open(\'%s\')">',
            _('Open Web Interface'), url
        );
    }

    html += String.format(
        '<input class="cbi-button cbi-button-apply" type="button" style="margin-left: 20px" data-action="restart" value="%s">',
        _('Restart')
    );
    html += String.format(
        '<input class="cbi-button cbi-button-remove" type="button" style="margin-left: 8px" data-action="stop" value="%s"%s>',
        _('Stop'), isRunning ? '' : ' disabled'
    );
    return html;
}

function refreshStatus(webport, safe_url) {
    return Promise.all([checkProcess(), loadLuckyVer()]).then(function(res) {
        var view = document.getElementById('service_status');
        if (view)
            view.innerHTML = renderStatus(res[0], webport, safe_url, res[1]);
    }).catch(function(err) {
        console.error('Poll error:', err);
    });
}

return view.extend({
    load: function() {
        return Promise.all([
            uci.load('lucky'),
            L.resolveDefault(getLuckyInfo(), {})
        ]).then(function(res) {
            coreVersion = (res[1] && res[1].Version) || '';
        });
    },

    handleResetUser: async function() {
        try {
            const configdir = uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky';
            const res = await fs.exec('/usr/bin/lucky', ['-rResetUser', '-cd', configdir]);
            if (res.code === 0)
                alert(_('SUCCESS:') + '\n' + _('Username and password reset successfully to 666'));
        } catch (err) { }
    },

    handleDisable2FA: async function() {
        try {
            const configdir = uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky';
            const res = await fs.exec('/usr/bin/lucky', ['-rDisable2FA', '-cd', configdir]);
            if (res.code === 0)
                alert(_('SUCCESS:') + '\n' + _('2FA verification disabled'));
        } catch (err) { }
    },

    render: function() {
        let m, s, o;
        const webport = uci.get('lucky', 'lucky', 'port') || '16601';
        const safeurl = uci.get('lucky', 'lucky', 'safe') || '';
        const refresh = () => refreshStatus(
            uci.get('lucky', 'lucky', 'port') || '16601',
            uci.get('lucky', 'lucky', 'safe') || ''
        );
        const handleAction = function(ev) {
            const action = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-action') : null;
            if (action !== 'restart' && action !== 'stop')
                return;
            ev.target.disabled = true;
            fs.exec('/etc/init.d/lucky', [action]).then(refresh).catch(function(err) {
                console.error('Lucky action failed:', err);
                refresh();
            });
        };

        m = new form.Map('lucky', 'Lucky',
            _('ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666'));

        // ucitrack is registered by uci-defaults on first install only; apply
        // the official runtime flags explicitly so saved UCI values always land.
        const origHandleSave = m.handleSave;
        m.handleSave = function(ev) {
            return Promise.resolve(origHandleSave.call(this, ev)).then(function() {
                return applyRuntime().then(refresh);
            });
        };

        s = m.section(form.TypedSection);
        s.render = function() {
            poll.add(refresh, 5);
            const bar = E('div', { class: 'cbi-section', id: 'status_bar' }, [
                E('div', { id: 'service_status' }, E('p', {}, _('Collecting data...'))),
                E('div', { 'style': 'text-align: right; font-style: italic;' },
                    E('span', {}, [
                        '© github ',
                        E('a', { 'href': 'https://github.com/sirpdboy', 'target': '_blank',
                                 'style': 'text-decoration: none;' }, 'by sirpdboy')
                    ]))
            ]);
            bar.addEventListener('click', handleAction);
            return bar;
        };

        s = m.section(form.NamedSection, 'lucky', 'lucky');

        o = s.option(form.Flag, 'enabled', _('Enable'));
        o.default = o.enabled;
        o.rmempty = false;

        o = s.option(form.Value, 'port', _('Set the Lucky access port'));
        o.default = '16601';
        o.rmempty = false;
        o.datatype = 'port';
        o.validate = function(section_id, value) {
            if (value < 1 || value > 65535)
                return _('Port must be between 1 and 65535');
            return true;
        };

        o = s.option(form.Value, 'configdir', _('Config Directory'),
                _('Set the Lucky configuration directory, eg:/etc/lucky'));
        o.default = '/etc/lucky';
        o.rmempty = false;
        o.validate = function(section_id, value) {
            if (value && value.charAt(0) !== '/')
                return _('Config directory must be an absolute path');
            return true;
        };

        o = s.option(form.Value, 'safe', _('Safe entrance'), _('Set an installation access path, eg:sirpdboy'));

        // -rSetAllowInternetaccess exists in v3+ cores only.
        if (parseInt(coreVersion, 10) >= 3) {
            o = s.option(form.Flag, 'allowwan', _('Allow Internet Access'),
                    _('Runtime WAN switch for the admin panel (core v3+ only)'));
            o.rmempty = false;
        }

        o = s.option(form.Button, '_newpassword', _('ResetUser'),
                _('Reset account and password to initial values'));
        o.inputtitle = _('ResetUser');
        o.inputstyle = 'apply';
        o.onclick = L.bind(this.handleResetUser, this);

        o = s.option(form.Button, '_disable2fa', _('Disable 2FA'));
        o.inputtitle = _('Disable 2FA');
        o.inputstyle = 'apply';
        o.onclick = L.bind(this.handleDisable2FA, this);

        return m.render();
    }
});
