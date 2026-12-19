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
    'Set an installation access path, eg:admin': '设置一个安装访问路径，如：admin',
    'Version': '版本',
    'Type': '类型',
    'Arch': '架构',
    'Restart': '重启',
    'Stop': '停止',
    'Allow Internet Access': '外网访问',
    'WAN switch for the admin panel (core v3+ only)': '后台外网访问开关（仅核心 v3 以上支持）',
    'CPU usage': 'CPU 使用率',
    'Memory': '内存使用率',
    'Disk': '磁盘使用率',
    'Resource Usage': '资源占用',
    'Uptime': '运行时长',
};
const _ = (s) => zh[s] || s;

let luckyVersion = 'Unknown';
let luckyMeta = '';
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
    const p = [];
    if (d) p.push(d + 'd');
    if (h) p.push(h + 'h');
    if (!p.length) p.push(m + 'm');
    return p.join(' ');
}

function renderStatus(info, webport, safe_url) {
    const isRunning = info.running;
    const color = isRunning ? 'green' : 'red';
    const icon = isRunning ? '✓' : '✗';
    const statusText = isRunning ? _('RUNNING') : _('NOT RUNNING');
    let html = String.format(
        '<em><span style="color:%s">%s <strong>%s - %s %s%s - %s</strong></span></em>',
        color, icon, 'Lucky', _('Version'), luckyVersion, luckyMeta, statusText
    );

    if (isRunning && info.pid)
        html += String.format('<em> - <strong>PID: %s</strong></em>', info.pid);

    let buttons = '';
    if (isRunning) {
        const safe = safe_url.trim();
        let url = String.format('http://%s:%s/', window.location.hostname, webport);
        if (safe !== '')
            url += safe.replace(/^\/+|\/+$/g, '') + '/';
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
    if (st.cpu_total > 0) {
        if (lastTicks && st.cpu_total > lastTicks.total) {
            const dt = st.cpu_total - lastTicks.total;
            cpu = ((dt - (st.cpu_idle - lastTicks.idle)) / dt * 100).toFixed(1) + '%';
        }
        lastTicks = { total: st.cpu_total, idle: st.cpu_idle };
    }
    statNodes.cpu.textContent = cpu;
    statNodes.mem.textContent = st.mem_percent ? st.mem_percent + '%' : '-';
    statNodes.disk.textContent = st.disk_percent ? st.disk_percent + '%' : '-';
    statNodes.lucky.textContent = fmtUptime(st.uptime_seconds);
    statNodes.sys.textContent = fmtUptime(st.sys_uptime_seconds);
}

function refreshStatus() {
    return Promise.all([
        checkProcess(), L.resolveDefault(getStats(), {})
    ]).then(function([info, st]) {
        const el = document.getElementById('service_status');
        if (el)
            el.innerHTML = renderStatus(info,
                uci.get('lucky', 'lucky', 'port') || '16601',
                uci.get('lucky', 'lucky', 'safe') || '');
        renderStats(st);
    }).catch(function(err) {
        console.error('Poll error:', err);
    });
}

const secPad = '24px';
const rowPad = '8px';
const rowH = '52px';
const colW = '110px';
const headStyle = 'padding:0 0 0 ' + rowPad + ';margin:0 0 ' + rowPad;
const lineStyle = '1px solid #eef1f4';
const statRowStyle = 'display:grid;grid-template-columns:' + colW + ' repeat(3,1fr);box-sizing:border-box;min-height:' + rowH + ';border-bottom:' + lineStyle;
const statCellStyle = 'display:flex;align-items:center;gap:' + rowPad + ';padding:' + rowPad + ';min-width:0';
const groupCellStyle = statCellStyle + ';font-size:12px;color:#6b7a88;font-weight:600';
const labelStyle = 'font-size:11px;color:#8a97a3;flex:none;min-width:5.2em';

function value() {
    return E('div', { 'style': 'font-size:15px;font-weight:600;color:#243746' }, '-');
}

function statRow(group, labels, vals, top) {
    return E('div', { 'style': statRowStyle + (top ? ';border-top:' + lineStyle : '') },
        [E('div', { 'style': groupCellStyle }, group),
            ...labels.map((l, i) => E('div', { 'style': statCellStyle },
                [E('span', { 'style': labelStyle + ';text-align:' + (i ? 'right' : 'left') }, l), vals[i]]))]);
}

function layoutBasic(node) {
    const row = node.querySelector('#cbi-lucky-lucky-_newpassword');
    if (!row) return;
    const box = row.parentNode;
    const sec = box.parentNode;
    if (sec.classList.contains('cbi-section')) {
        sec.style.padding = secPad;
        const h3 = sec.querySelector('h3');
        if (h3) h3.style.cssText = headStyle;
    }
    box.style.display = 'grid';
    box.style.gridTemplateColumns = '1fr 1fr';
    box.style.gap = '0 ' + secPad;
    box.style.padding = '0';
    box.style.margin = '0';
    const slots = [['enabled', 1, 1], ['allowwan', 1, 2],
                   ['port', 2, 1], ['configdir', 2, 2],
                   ['safe', 3, 1], ['_newpassword', 3, 2]];
    for (const el of box.children) {
        el.style.display = 'flex';
        el.style.alignItems = 'center';
        el.style.gap = rowPad;
        el.style.minWidth = '0';
        el.style.margin = '0';
        el.style.padding = rowPad;
        el.style.boxSizing = 'border-box';
        el.style.minHeight = rowH;
        const label = el.querySelector('.cbi-value-title');
        if (label) {
            label.style.flex = '0 0 ' + colW;
            label.style.minWidth = '0';
            label.style.padding = '0';
            label.style.textAlign = 'left';
        }
        const field = el.querySelector('.cbi-value-field');
        if (field) {
            field.style.flex = '1 1 auto';
            field.style.minWidth = '0';
            field.style.margin = '0';
            field.style.display = 'flex';
            field.style.alignItems = 'center';
            field.style.flexWrap = 'wrap';
            field.style.gap = rowPad;
            const desc = field.querySelector('.cbi-value-description');
            if (desc) {
                desc.style.margin = '0';
                desc.style.flex = '1 1 auto';
                desc.style.minWidth = '0';
            }
        }
        const slot = slots.find(x => el.id === 'cbi-lucky-lucky-' + x[0]);
        if (slot) {
            el.style.gridRow = slot[1];
            el.style.gridColumn = slot[2];
        }
    }
}

function hoist(node, n) {
    const row = node.querySelector('#cbi-lucky-lucky-_newpassword');
    if (!row) return;
    if (!actions) actions = document.querySelector('.cbi-page-actions');
    if (!actions) {
        if (n > 0) setTimeout(() => hoist(node, n - 1), 100);
        return;
    }
    actions.style.marginLeft = 'auto';
    actions.style.marginRight = '-' + rowPad;
    actions.style.textAlign = 'right';
    row.appendChild(actions);
}

return view.extend({
    load: async function() {
        const [, info] = await Promise.all([
            uci.load('lucky'), L.resolveDefault(getLuckyInfo(), {})
        ]);
        luckyVersion = info.Version || 'Unknown';
        const variant = info.Variant || info.VersionName;
        luckyMeta = [variant && ' - ' + _('Type') + ' ' + variant,
                     info.ARCH && ' - ' + _('Arch') + ' ' + info.ARCH].filter(Boolean).join('');
    },

    render: function() {
        let s, o;
        const handleAction = function(ev) {
            const action = ev.target && ev.target.getAttribute ? ev.target.getAttribute('data-action') : null;
            if (action !== 'restart' && action !== 'stop')
                return;
            ev.target.disabled = true;
            fs.exec('/etc/init.d/lucky', [action])
                .catch(err => console.error('Lucky action failed:', err))
                .then(refreshStatus);
        };

        const m = new form.Map('lucky', 'Lucky',
            _('ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666'));

        s = m.section(form.TypedSection);
        s.render = function() {
            if (!document.getElementById('lucky-mobile'))
                document.head.appendChild(E('style', { id: 'lucky-mobile' }, [
                    '@media (max-width:700px){',
                    '#service_status>div{flex-wrap:wrap}',
                    '#service_status>div>span:first-child{flex:0 0 100%}',
                    '#service_status>div>span:last-child{margin-left:auto;flex-wrap:wrap}',
                    '#service_status~div{display:flex!important;flex-wrap:wrap}',
                    '#service_status~div>*{box-sizing:border-box}',
                    '#service_status~div>div:first-child{flex:0 0 100%!important}',
                    '#service_status~div>div:not(:first-child){flex:1 1 45%!important}',
                    '#cbi-lucky-lucky{display:flex!important;flex-direction:column}',
                    '#cbi-lucky-lucky input{max-width:100%;min-width:0}',
                    '#cbi-lucky-lucky .cbi-value-description{flex:0 0 100%!important}',
                    '}'
                ].join('')));
            poll.add(refreshStatus, 5);
            statNodes = { cpu: value(), mem: value(), disk: value(), lucky: value(), sys: value() };
            const bar = E('div', { 'class': 'cbi-section', 'style': 'padding:' + secPad }, [
                E('h3', { 'style': headStyle }, _('Service Status')),
                E('div', { id: 'service_status', 'style': 'padding-left:' + rowPad }, E('p', {}, _('Collecting data...'))),
                statRow(_('Resource Usage'), [_('CPU usage'), _('Memory'), _('Disk')],
                    [statNodes.cpu, statNodes.mem, statNodes.disk], true),
                statRow(_('Uptime'), ['系统运行', 'Lucky 运行'], [statNodes.sys, statNodes.lucky])
            ]);
            bar.addEventListener('click', handleAction);
            return bar;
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

        o = s.option(form.Value, 'safe', _('Safe entrance'), _('Set an installation access path, eg:admin'));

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
