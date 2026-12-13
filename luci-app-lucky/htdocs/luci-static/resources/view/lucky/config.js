//   Copyright (C) 2021-2026 sirpdboy herboy2008@gmail.com https://github.com/sirpdboy/luci-app-lucky

'use strict';
'require form';
'require fs';
'require poll';
'require rpc';
'require uci';
'require ui';
'require view';

const getStatus = rpc.declare({
    object: 'luci.lucky',
    method: 'get_status',
    expect: { '': {} }
});

const callService = rpc.declare({
    object: 'luci.lucky',
    method: 'service_ctl',
    params: ['action'],
    expect: { '': {} }
});

const applySettings = rpc.declare({
    object: 'luci.lucky',
    method: 'apply_settings',
    expect: { '': {} }
});

function clean(s) {
    return String(s == null ? '' : s).replace(/[^A-Za-z0-9._:\- ]/g, '');
}

function webUrl() {
    let port = uci.get('lucky', 'lucky', 'port') || '16601';
    let safe = (uci.get('lucky', 'lucky', 'safe') || '').replace(/^\/+|\/+$/g, '');
    let url = String.format('http://%s:%s/', window.location.hostname, port);
    return safe ? String.format('%s%s/', url, safe) : url;
}

function renderStatus(st) {
    let running = !!(st && st.running);
    let version = clean(st && st.version) || 'Unknown';
    let pid = clean(st && st.pid).split(' ')[0] || '-';
    let statusText = running ? _('RUNNING') : _('NOT RUNNING');
    let color = running ? 'green' : 'red';
    let icon = running ? '✓' : '✗';
    let allow = st && st.allowinternet;
    let accessText = allow === null || allow === undefined
        ? _('Not reported by this core')
        : (allow ? _('Allowed') : _('Local access only'));

    return String.format(
        '<em>%s <strong>%s</strong> | %s %s <span style="color:%s">%s %s</span> | %s <strong>%s</strong> | %s <strong>%s</strong></em>',
        _('Version'), version,
        _('Lucky'), _('Status'), color, icon, statusText,
        _('PID'), pid,
        _('Internet Access'), accessText
    );
}

function refreshStatus() {
    return L.resolveDefault(getStatus(), {}).then(function(st) {
        let node = document.getElementById('lucky_status');
        if (node)
            node.innerHTML = renderStatus(st);

        let running = !!(st && st.running);
        ['lucky_btn_stop', 'lucky_btn_open'].forEach(function(id) {
            let btn = document.getElementById(id);
            if (btn) btn.disabled = !running;
        });
        let start = document.getElementById('lucky_btn_start');
        if (start) start.disabled = running;
        return st;
    });
}

function doAction(action) {
    return L.resolveDefault(callService(action), {}).then(function(res) {
        let result = (res && res.result) || {};
        if (result.code && result.code !== 0)
            ui.addNotification(null, E('p', {}, _('Service action failed') + ': ' + clean(result.error)));
        let conf = result.conf || {};
        if (conf.code && conf.code !== 0)
            ui.addNotification(null,
                E('p', {}, _('Configuration apply failed') + ': ' + clean(conf.error)));
        return refreshStatus();
    });
}

return view.extend({
    load: function() {
        return Promise.all([uci.load('lucky')]);
    },

    // 保存后先把 UCI 配置下发到 Lucky，再走 LuCI 的应用流程
    handleSaveApply: function(ev, mode) {
        return this.handleSave(ev)
            .then(function() { return L.resolveDefault(applySettings(), {}); })
            .then(function(res) {
                let r = (res && res.result) || {};
                if (r.code && r.code !== 0)
                    ui.addNotification(null,
                        E('p', {}, _('Configuration apply failed') + ': ' + (clean(r.error) || r.code)));
                return ui.changes.apply(mode == '0');
            });
    },

    handleResetUser: function() {
        return fs.exec('/usr/bin/lucky', ['-rResetUser', '-cd', '/etc/lucky']).then(function(res) {
            if (res.code === 0)
                ui.addNotification(null, E('p', {}, _('SUCCESS:') + ' ' + _('Username and password reset successfully to 666')));
        }).catch(function() {});
    },

    render: function(data) {
        let m, s, o;

        m = new form.Map('lucky', _('Lucky'),
            _('ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666'));

        // 状态栏：版本、状态 + PID、服务控制
        s = m.section(form.TypedSection);
        s.anonymous = true;
        s.addremove = false;

        s.render = function() {
            poll.add(refreshStatus, 5);

            return E('div', { 'class': 'cbi-section', 'id': 'status_bar' }, [
                E('div', { 'id': 'lucky_status' }, E('p', {}, _('Collecting data...'))),
                E('div', { 'style': 'margin-top: 1em' }, [
                    E('input', {
                        'id': 'lucky_btn_restart',
                        'class': 'cbi-button cbi-button-apply',
                        'type': 'button',
                        'value': _('Restart'),
                        'click': function() { doAction('restart'); }
                    }), ' ',
                    E('input', {
                        'id': 'lucky_btn_stop',
                        'class': 'cbi-button cbi-button-remove',
                        'type': 'button',
                        'value': _('Stop'),
                        'click': function() { doAction('stop'); }
                    }), ' ',
                    E('input', {
                        'id': 'lucky_btn_start',
                        'class': 'cbi-button cbi-button-action',
                        'type': 'button',
                        'value': _('Start'),
                        'click': function() { doAction('start'); }
                    }), ' ',
                    E('input', {
                        'id': 'lucky_btn_open',
                        'class': 'cbi-button cbi-button-action',
                        'type': 'button',
                        'value': _('Open Web Interface'),
                        'click': function() { window.open(webUrl()); }
                    })
                ])
            ]);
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

        o = s.option(form.Value, 'safe', _('Safe entrance'),
            _('Set an installation access path, eg:sirpdboy'));
        o.default = '';
        o.datatype = 'string';

        o = s.option(form.Flag, 'allowinternet', _('Allow Internet Access'),
            _('Allow access to the Lucky admin panel from the Internet (AllowInternetaccess)'));
        o.default = o.disabled;
        o.rmempty = false;

        o = s.option(form.Button, '_newpassword', _('ResetUser'),
            _('Reset account and password to initial values'));
        o.inputtitle = _('ResetUser');
        o.inputstyle = 'apply';
        o.onclick = L.bind(this.handleResetUser, this, data);

        return m.render().then(function(node) {
            setTimeout(refreshStatus, 100);
            return node;
        });
    }
});
