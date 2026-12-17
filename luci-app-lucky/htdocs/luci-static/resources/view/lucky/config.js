'use strict';
'require form';
'require poll';
'require rpc';
'require uci';
'require view';
'require fs';

const zh = {
    'ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666': 'IPv4/IPv6端口转发,动态域名服务,http/https反向代理，默认用户名密码666..',
    'Collecting data...': '收集数据...',
    'Service Status': '服务状态',
    'Basic Settings': '基本设置',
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
    'WAN switch for the admin panel (core v3+ only)': '后台外网访问开关（仅核心 v3 以上支持）',
    'CPU usage': 'CPU 使用率',
    'Memory': '内存使用率',
    'Disk': '磁盘使用率',
    'Resource Usage': '资源占用',
    'Uptime': '运行时长',
    'Process Guard (Respawn)': '进程守护（Respawn）',
    'Respawn threshold (s)': '守护重置阈值 (秒)',
    'Respawn timeout (s)': '崩溃重启等待 (秒)',
    'Respawn retry': '最大重试次数',
};
const _ = (s) => zh[s] || s;

let luckyVersion = 'Unknown';
let lastTicks = null;
let statNodes = null;
let actions = null;

async function checkProcess() {
    const res = await L.resolveDefault(fs.exec('/bin/pidof', ['/usr/bin/lucky']), {});
    return res.code === 0 ? { running: true, pid: (res.stdout || '').trim() } : { running: false };
}

const getLuckyInfo = rpc.declare({ object: 'luci.lucky', method: 'get_Info', expect: { 'Info': {} } });
const getStats = rpc.declare({ object: 'luci.lucky', method: 'get_Stats', expect: { 'Stats': {} } });

function fmtUptime(s) {
    if (!s) return '-';
    const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
    return (d ? d + '天 ' : '') + (h ? h + '小时 ' : '') + (d || h ? '' : m + '分钟');
}

function renderStatus(info, webport, safe_url) {
    const isRunning = info.running;
    const color = isRunning ? 'green' : 'red';
    const icon = isRunning ? '✓' : '✗';
    const statusText = isRunning ? _('RUNNING') : _('NOT RUNNING');
    let html = String.format(
        '<em><span style="color:%s">%s <strong>%s - %s %s - %s</strong></span></em>',
        color, icon, 'Lucky', _('Version'), luckyVersion, statusText
    );

    if (isRunning && info.pid)
        html += String.format('<em> - <strong>PID: %s</strong></em>', info.pid);

    let buttons = '';
    if (isRunning) {
        let url = String.format('http://%s:%s/', window.location.hostname, webport);
        if (safe_url && safe_url.trim() !== '')
            url += safe_url.trim().replace(/^\/+|\/+$/g, '') + '/';
        buttons += String.format(
            '<input class="cbi-button cbi-button-reload" type="button" value="%s" onclick="window.open(\'%s\')">',
            _('Open Web Interface'), url
        );
    }

    buttons += String.format(
        '<input class="cbi-button cbi-button-apply" type="button" data-action="restart" value="%s">',
        _('Restart')
    );
    buttons += String.format(
        '<input class="cbi-button cbi-button-remove" type="button" data-action="stop" value="%s"%s>',
        _('Stop'), isRunning ? '' : ' disabled'
    );
    return String.format(
        '<div style="display:flex;align-items:center;justify-content:space-between">' +
        '<span>%s</span><span style="display:inline-flex;gap:8px">%s</span></div>',
        html, buttons);
}

function renderStats(st) {
    if (!statNodes) return;
    let cpu = '-';
    if (st && st.cpu_total > 0) {
        if (lastTicks && st.cpu_total > lastTicks.total) {
            let dt = st.cpu_total - lastTicks.total;
            cpu = ((dt - (st.cpu_idle - lastTicks.idle)) / dt * 100).toFixed(1) + '%';
        }
        lastTicks = { total: st.cpu_total, idle: st.cpu_idle };
    }
    statNodes.cpu.textContent = cpu;
    statNodes.mem.textContent = st && st.mem_percent ? st.mem_percent + '%' : '-';
    statNodes.disk.textContent = st && st.disk_percent ? st.disk_percent + '%' : '-';
    statNodes.lucky.textContent = st ? fmtUptime(st.uptime_seconds) : '-';
    statNodes.sys.textContent = st ? fmtUptime(st.sys_uptime_seconds) : '-';
}

function refreshStatus() {
    return Promise.all([
        checkProcess(), L.resolveDefault(getStats(), {})
    ]).then(function(res) {
        const el = document.getElementById('service_status');
        if (el)
            el.innerHTML = renderStatus(res[0],
                uci.get('lucky', 'lucky', 'port') || '16601',
                uci.get('lucky', 'lucky', 'safe') || '');
        renderStats(res[1]);
    }).catch(function(err) {
        console.error('Poll error:', err);
    });
}

const lineStyle = '1px solid #eef1f4';
const rowStyle = 'display:flex;flex-wrap:wrap;border-top:' + lineStyle;
const statRowStyle = 'display:grid;grid-template-columns:110px repeat(3,1fr);border-top:' + lineStyle + ';border-bottom:' + lineStyle;
const statCellStyle = 'display:flex;align-items:center;gap:8px;padding:8px 10px;min-width:0';
const groupCellStyle = statCellStyle + ';font-size:12px;color:#6b7a88;font-weight:600';
const cellStyle = statCellStyle + ';border-bottom:' + lineStyle + ';flex:1 1 25%;flex-wrap:wrap';
const mutedStyle = 'font-size:11px;color:#8a97a3';
const labelStyle = mutedStyle + ';flex:none;min-width:5.2em;text-align:right';
const valueStyle = 'font-size:15px;font-weight:600;color:#243746';

function value() {
    return E('div', { 'style': valueStyle }, '-');
}

function statRow(group, labels, vals) {
    return E('div', { 'style': statRowStyle },
        [E('div', { 'style': groupCellStyle }, group)].concat(
            labels.map((l, i) => E('div', { 'style': statCellStyle },
                [E('span', { 'style': labelStyle }, l), vals[i]]))));
}

function layoutBasic(node) {
    const box = node.querySelector('#cbi-lucky-lucky');
    if (!box) return;
    box.style.display = 'grid';
    box.style.gridTemplateColumns = '1fr 1fr';
    box.style.gap = '0 24px';
    for (const el of box.children) {
        el.style.minWidth = '0';
        const label = el.querySelector('.cbi-value-title');
        if (label) {
            label.style.width = 'auto';
            label.style.minWidth = '110px';
        }
    }
    [['enabled', 1, 1], ['allowwan', 1, 2],
     ['port', 2, 1], ['configdir', 2, 2],
     ['safe', 3, 1], ['_newpassword', 3, 2]].forEach(function(x) {
        const el = node.querySelector('#cbi-lucky-lucky-' + x[0]);
        if (el) {
            el.style.gridRow = x[1];
            el.style.gridColumn = x[2];
        }
    });
}

function hoist(node, n) {
    const row = node.querySelector('#cbi-lucky-lucky-_newpassword');
    if (!row) return;
    if (!actions) actions = document.querySelector('.cbi-page-actions');
    if (!actions) {
        if (n > 0) setTimeout(() => hoist(node, n - 1), 100);
        return;
    }
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    actions.style.marginLeft = 'auto';
    actions.style.textAlign = 'right';
    row.appendChild(actions);
}

return view.extend({
    load: async function() {
        const [, info] = await Promise.all([
            uci.load('lucky'), L.resolveDefault(getLuckyInfo(), {})
        ]);
        luckyVersion = info.Version || 'Unknown';
    },

    render: function() {
        let m, s, o;
        const handleAction = function(ev) {
            const action = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-action') : null;
            if (action !== 'restart' && action !== 'stop')
                return;
            ev.target.disabled = true;
            fs.exec('/etc/init.d/lucky', [action])
                .catch(err => console.error('Lucky action failed:', err))
                .then(refreshStatus);
        };

        m = new form.Map('lucky', 'Lucky',
            _('ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666'));

        s = m.section(form.TypedSection);
        s.render = function() {
            poll.add(refreshStatus, 5);
            const v = [value(), value(), value(), value(), value()];
            const bar = E('div', { 'class': 'cbi-section' }, [
                E('h3', {}, _('Service Status')),
                E('div', { id: 'service_status' }, E('p', {}, _('Collecting data...'))),
                statRow(_('Resource Usage'), [_('CPU usage'), _('Memory'), _('Disk')], v.slice(0, 3)),
                statRow(_('Uptime'), ['系统运行', 'Lucky 运行'], [v[4], v[3]])
            ]);
            bar.addEventListener('click', handleAction);
            statNodes = { cpu: v[0], mem: v[1], disk: v[2], lucky: v[3], sys: v[4] };
            return bar;
        };

        s = m.section(form.TypedSection);
        s.title = _('Process Guard (Respawn)');
        s.render = function() {
            const c = E('div', { 'class': 'cbi-section' }, [E('h3', {}, this.title)]);
            const grid = E('div', { 'style': rowStyle });
            [['respawn_threshold', _('Respawn threshold (s)'), '3600'],
             ['respawn_timeout', _('Respawn timeout (s)'), '5'],
             ['respawn_retry', _('Respawn retry'), '5']].forEach(function(x) {
                const inp = E('input', { 'type': 'text', 'style': 'width:110px;padding:5px 8px;border:1px solid #cdd6de;border-radius:3px;font-size:12px' });
                inp.value = uci.get('lucky', 'lucky', x[0]) || x[2];
                inp.addEventListener('change', function() {
                    uci.set('lucky', 'lucky', x[0], inp.value);
                });
                grid.appendChild(E('div', { 'style': cellStyle }, [
                    E('span', { 'style': labelStyle }, x[1]),
                    inp,
                    E('span', { 'style': mutedStyle },
                        x[0] === 'respawn_threshold' ? '进程存活超过该秒数后重试计数归零' :
                        x[0] === 'respawn_timeout' ? '意外退出后等待该秒数再拉起' : '连续失败达到该次数后放弃拉起（0 = 不限）')
                ]));
            });
            c.appendChild(grid);
            return c;
        };

        s = m.section(form.NamedSection, 'lucky', 'lucky');
        s.title = _('Basic Settings');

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

        if (parseInt(luckyVersion, 10) >= 3) {
            o = s.option(form.Flag, 'allowwan', _('Allow Internet Access'),
                    _('WAN switch for the admin panel (core v3+ only)'));
            o.rmempty = false;
        }

        o = s.option(form.Button, '_newpassword', _('ResetUser'),
                _('Reset account and password to initial values'));
        o.inputtitle = _('ResetUser');
        o.inputstyle = 'apply';
        o.onclick = async function() {
            const res = await L.resolveDefault(fs.exec('/usr/bin/lucky',
                ['-rResetUser', '-cd', uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky']), {});
            if (res.code === 0)
                alert(_('SUCCESS:') + '\n' + _('Username and password reset successfully to 666'));
        };

        const renderContents = m.renderContents.bind(m);
        m.renderContents = function() {
            return renderContents().then(function(node) {
                layoutBasic(node);
                hoist(node, 10);
                return node;
            });
        };

        return m.render();
    }
});
