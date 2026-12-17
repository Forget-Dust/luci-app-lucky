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
    'Manual Update': '手动更新',
    'Update Source': '更新源',
    'Check for updates': '检查更新',
    'Select version and install': '选择版本并安装',
    'Version tag': '版本',
    'File': '文件',
    'Install Now': '立即安装',
    'Install Log': '安装日志',
    'Clear Cache': '清除缓存',
    'Run Log': '运行日志',
    'Lucky Version': 'Lucky 版本',
    'Release Tag': '发布标签',
    'LuCI Version': 'LuCI 插件版本',
    'Variant': '变体',
    'Architecture': '架构',
    'Package Format': '包格式',
    'Binary Path': '程序路径',
    'Data Dir': '数据目录',
    'Unknown': '未知',
    'GitHub': 'GitHub',
    'Official': '官方',
    'Found %d release(s)': '发现 %d 个发布版本',
    'No releases found': '未发现可用版本',
    'Please check for updates first': '请先检查更新',
    'Installing...': '正在安装...',
    'Installation complete': '安装完成',
    'Installation failed': '安装失败',
};
const _ = (s) => zh[s] || s;

let luckyVersion = 'Unknown';
let updSource = 'github';
let updReleases = [];
let lastTicks = null;
let updNodes = null;

async function checkProcess() {
    try {
        const res = await fs.exec('/bin/pidof', ['/usr/bin/lucky']);
        if (res.code === 0)
            return { running: true, pid: res.stdout.trim() };
    } catch (err) { }
    return { running: false };
}

const getLuckyInfo = rpc.declare({ object: 'luci.lucky', method: 'get_Info', expect: { 'Info': {} } });
const getStats = rpc.declare({ object: 'luci.lucky', method: 'get_Stats', expect: { 'Stats': {} } });
const getInstallInfo = rpc.declare({ object: 'luci.lucky', method: 'get_InstallInfo', expect: { 'Info': {} } });
const listUpdates = rpc.declare({ object: 'luci.lucky', method: 'list_updates', params: ['source'], expect: { 'Updates': {} } });
const runUpdate = rpc.declare({ object: 'luci.lucky', method: 'run_update', params: ['source', 'url', 'name'], expect: { '': {} } });
const getUpdateStatus = rpc.declare({ object: 'luci.lucky', method: 'get_update_status', expect: { 'Status': {} } });
const cleanUpdate = rpc.declare({ object: 'luci.lucky', method: 'clean_update', expect: { '': {} } });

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

    if (isRunning) {
        if (info.pid)
            html += String.format('<em> - <strong>PID: %s</strong></em>', info.pid);

        let url = String.format('http://%s:%s/', window.location.hostname, webport);
        if (safe_url && safe_url.trim() !== '')
            url += safe_url.trim().replace(/^\/+|\/+$/g, '') + '/';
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

function renderStats(st) {
    if (!updNodes) return;
    let cpu = '-';
    if (st && st.cpu_total > 0) {
        if (lastTicks && st.cpu_total > lastTicks.total) {
            let dt = st.cpu_total - lastTicks.total;
            cpu = ((dt - (st.cpu_idle - lastTicks.idle)) / dt * 100).toFixed(1) + '%';
        }
        lastTicks = { total: st.cpu_total, idle: st.cpu_idle };
    }
    updNodes.cpu.textContent = cpu;
    updNodes.mem.textContent = st && st.mem_percent ? st.mem_percent + '%' : '-';
    updNodes.disk.textContent = st && st.disk_percent ? st.disk_percent + '%' : '-';
    updNodes.lucky.textContent = st ? fmtUptime(st.uptime_seconds) : '-';
    updNodes.sys.textContent = st ? fmtUptime(st.sys_uptime_seconds) : '-';
}

function renderUpdateStatus(st) {
    if (!updNodes || !st) return;
    if (st.log) updNodes.log.textContent = st.log;
    const code = st.code || 'idle';
    updNodes.prog.style.width = { downloading: '30%', installing: '70%',
        done: '100%', error: '100%' }[code] || '0';
    if (code === 'done' || code === 'error') {
        const ok = code === 'done';
        updNodes.state.textContent = ok ? _('Installation complete') : _('Installation failed');
        updNodes.state.style.color = ok ? 'green' : 'red';
        updNodes.install.disabled = false;
    } else if (code === 'downloading' || code === 'installing') {
        updNodes.state.textContent = _('Installing...');
        updNodes.state.style.color = '';
        updNodes.install.disabled = true;
    }
}

function refreshStatus() {
    return Promise.all([
        checkProcess(), L.resolveDefault(getStats(), {}), L.resolveDefault(getUpdateStatus(), {})
    ]).then(function(res) {
        const el = document.getElementById('service_status');
        if (el)
            el.innerHTML = renderStatus(res[0],
                uci.get('lucky', 'lucky', 'port') || '16601',
                uci.get('lucky', 'lucky', 'safe') || '');
        renderStats(res[1]);
        renderUpdateStatus(res[2]);
    }).catch(function(err) {
        console.error('Poll error:', err);
    });
}

function multiCard(title, labels) {
    const vals = labels.map(() => E('div', { 'style': 'font-size:15px;font-weight:600;color:#243746' }, '-'));
    const cell = (label, val) => E('div', { 'style': 'flex:1;min-width:0' }, [
        E('div', { 'style': 'font-size:11px;color:#7c8894' }, label), val
    ]);
    const card = E('div', { 'class': 'cbi-value', 'style': 'border:1px solid #e1e6eb;border-radius:4px;padding:10px 14px;background:#fcfdfe;flex:1' }, [
        E('div', { 'style': 'font-size:11px;color:#7c8894' }, title),
        E('div', { 'style': 'display:flex;gap:12px;margin:4px 0' }, labels.map((l, i) => cell(l, vals[i])))
    ]);
    return { card: card, vals: vals };
}

const listStyle = 'display:flex;flex-wrap:wrap;border-top:1px solid #eef1f4';
const itemStyle = 'display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #eef1f4;flex:1 1 25%;min-width:0;flex-wrap:wrap';
const mutedStyle = 'font-size:11px;color:#8a97a3';
const labelStyle = mutedStyle + ';flex:none';
const stateStyle = 'font-size:12px;color:#8a97a3';

function tile(k, v) {
    return E('div', { 'style': itemStyle }, [
        E('span', { 'style': labelStyle }, k),
        E('span', { 'style': 'font-size:12px;font-weight:600;color:#243746' }, v)
    ]);
}

const UPD_SOURCES = [
    ['github', _('GitHub') + ' · Forget-Dust/luci-app-lucky',
        '成品 ipk/apk 压缩包，每个 zip 含核心包 + LuCI 插件包'],
    ['official', _('Official') + ' · release.66666.host',
        '官方发布站成品 ipk/apk 核心包，按 版本 / 格式 / 变体 / 架构 分目录（备用 lucky666.cn/release）']
];

function renderUpdateSources() {
    const box = updNodes.sources, desc = updNodes.srcDesc;
    box.innerHTML = '';
    UPD_SOURCES.forEach(function(x) {
        box.appendChild(E('option', { 'value': x[0] }, x[1]));
    });
    box.value = updSource;
    const cur = UPD_SOURCES.filter(x => x[0] === updSource)[0];
    desc.textContent = cur ? cur[2] : '';
    updNodes.installHint.textContent = updSource === 'official'
        ? '安装方式：安装官方成品核心包（不替换 LuCI 插件）'
        : '安装方式：解压 zip 后安装核心包与 LuCI 插件包';
}

function fillTags() {
    const tag = updNodes.tag, file = updNodes.file;
    tag.innerHTML = '';
    file.innerHTML = '';
    if (!updReleases.length) {
        tag.appendChild(E('option', { 'value': '' }, '—'));
        file.appendChild(E('option', { 'value': '' }, '—'));
        return;
    }
    updReleases.forEach(function(r) {
        tag.appendChild(E('option', { 'value': r.tag }, r.tag));
    });
    fillFiles();
}

function fillFiles() {
    const tag = updNodes.tag, file = updNodes.file;
    file.innerHTML = '';
    const rel = updReleases.filter(r => r.tag === tag.value)[0];
    if (!rel) return;
    rel.files.forEach(function(f) {
        file.appendChild(E('option', { 'value': f.name, 'data-url': f.url }, f.name));
    });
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
    ['enabled', 'allowwan', 'port', 'configdir', 'safe', '_newpassword'].forEach(function(k, i) {
        const el = node.querySelector('#cbi-lucky-lucky-' + k);
        if (el) el.style.order = i + 1;
    });
}

function hoistActions(node, n) {
    const acts = document.querySelector('.cbi-page-actions');
    const row = node.querySelector('#cbi-lucky-lucky-_newpassword');
    if (row && acts) {
        row.style.display = 'flex';
        row.style.alignItems = 'center';
        acts.style.marginLeft = 'auto';
        acts.style.textAlign = 'right';
        row.appendChild(acts);
    } else if (n > 0)
        setTimeout(() => hoistActions(node, n - 1), 100);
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
            const res = multiCard(_('Resource Usage'), [_('CPU usage'), _('Memory'), _('Disk')]);
            const up = multiCard(_('Uptime'), ['Lucky 运行', '系统运行']);
            const cards = E('div', { 'style': 'display:flex;gap:12px;margin-top:12px' }, [res.card, up.card]);
            const bar = E('div', { 'class': 'cbi-section', id: 'status_bar' }, [
                E('div', { id: 'service_status' }, E('p', {}, _('Collecting data...'))),
                cards,
                E('div', { 'style': 'text-align: right; font-style: italic;' },
                    E('span', {}, [
                        '© github ',
                        E('a', { 'href': 'https://github.com/sirpdboy', 'target': '_blank',
                                 'style': 'text-decoration: none;' }, 'by sirpdboy')
                    ]))
            ]);
            bar.addEventListener('click', handleAction);
            updNodes = { cpu: res.vals[0], mem: res.vals[1], disk: res.vals[2], lucky: up.vals[0], sys: up.vals[1] };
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
            try {
                const res = await fs.exec('/usr/bin/lucky',
                    ['-rResetUser', '-cd', uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky']);
                if (res.code === 0)
                    alert(_('SUCCESS:') + '\n' + _('Username and password reset successfully to 666'));
            } catch (err) { }
        };

        s = m.section(form.TypedSection);
        s.title = _('Process Guard (Respawn)');
        s.render = function() {
            const c = E('div', { 'class': 'cbi-section' }, [
                E('h3', {}, this.title)
            ]);
            const grid = E('div', { 'style': listStyle });
            [['respawn_threshold', _('Respawn threshold (s)'), '3600'],
             ['respawn_timeout', _('Respawn timeout (s)'), '5'],
             ['respawn_retry', _('Respawn retry'), '5']].forEach(function(x) {
                const inp = E('input', { 'type': 'text', 'style': 'width:110px;padding:5px 8px;border:1px solid #cdd6de;border-radius:3px;font-size:12px' });
                inp.value = uci.get('lucky', 'lucky', x[0]) || x[2];
                inp.addEventListener('change', function() {
                    uci.set('lucky', 'lucky', x[0], inp.value);
                });
                grid.appendChild(E('div', { 'style': itemStyle }, [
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

        s = m.section(form.TypedSection);
        s.title = _('Manual Update');
        s.render = function() {
            const state = E('span', { 'style': stateStyle }, '');
            const tag = E('select', { 'style': 'padding:5px 8px;border:1px solid #cdd6de;border-radius:3px;min-width:170px' });
            tag.addEventListener('change', fillFiles);
            const file = E('select', { 'style': 'padding:5px 8px;border:1px solid #cdd6de;border-radius:3px;min-width:330px' });
            const install = E('button', { 'class': 'cbi-button cbi-button-apply', 'type': 'button' }, _('Install Now'));
            const log = E('pre', { 'style': 'background:#243746;color:#c7d4de;border-radius:3px;padding:10px 12px;font-family:monospace;font-size:11px;white-space:pre-wrap;min-height:70px' }, '');
            const sources = E('select', { 'style': 'padding:5px 8px;border:1px solid #cdd6de;border-radius:3px;font-size:12px;color:#243746;background:#fff;min-width:280px' });
            const srcDesc = E('span', { 'style': mutedStyle }, '');
            sources.addEventListener('change', function() {
                updSource = sources.value;
                updReleases = [];
                fillTags();
                updNodes.state.textContent = _('Please check for updates first');
                updNodes.state.style.color = '';
                filterHint.textContent = '';
                renderUpdateSources();
            });
            const infoGrid = E('div', { 'style': listStyle });
            const prog = E('div', { 'style': 'height:6px;background:#e8edf1;border-radius:3px;overflow:hidden;margin-top:12px;width:420px' },
                E('i', { 'style': 'display:block;height:100%;width:0;background:#2b7bc4' }));
            const filterHint = E('span', { 'style': stateStyle }, '');
            const installHint = E('span', { 'style': stateStyle }, '');
            Object.assign(updNodes, { sources: sources, srcDesc: srcDesc, tag: tag, file: file, install: install,
                state: state, log: log, prog: prog.firstChild, installHint: installHint });
            renderUpdateSources();

            L.resolveDefault(getInstallInfo(), {}).then(function(i) {
                const d = [
                    [_('Lucky Version'), i.version], [_('Release Tag'), i.tag],
                    [_('LuCI Version'), i.luci_version], [_('Variant'), i.variant],
                    [_('Architecture'), i.arch], [_('Package Format'), i.format],
                    [_('Binary Path'), i.binpath], [_('Data Dir'), i.configdir]
                ];
                d.forEach(x => infoGrid.appendChild(tile(x[0], x[1] || _('Unknown'))));
            });

            const check = E('button', { 'class': 'cbi-button cbi-button-apply', 'type': 'button' }, _('Check for updates'));
            check.addEventListener('click', function() {
                state.textContent = '...';
                L.resolveDefault(listUpdates(updSource), {}).then(function(u) {
                    updReleases = u.releases || [];
                    fillTags();
                    state.textContent = updReleases.length
                        ? (updSource === 'official' ? _('Official') : _('GitHub')) + ' 源：' +
                          _('Found %d release(s)').format(updReleases.length) +
                          '（' + updReleases.map(r => r.tag).join(' / ') + '）'
                        : _('No releases found');
                    state.style.color = updReleases.length ? 'green' : 'red';
                    filterHint.textContent = '已按当前设备过滤：' +
                        [u.arch, u.format, u.variant].filter(Boolean).join(' · ');
                }).catch(function() { state.textContent = _('No releases found'); });
            });

            install.addEventListener('click', function() {
                const opt = file.options[file.selectedIndex];
                if (!opt || !opt.value) {
                    state.textContent = _('Please check for updates first');
                    return;
                }
                L.resolveDefault(runUpdate(updSource, opt.getAttribute('data-url'), opt.value), {}).then(function(r) {
                    if (r && r.result === 'ok') {
                        state.textContent = _('Installing...');
                        install.disabled = true;
                    } else {
                        state.textContent = _('Installation failed');
                    }
                });
            });

            const runlog = E('button', { 'class': 'cbi-button', 'type': 'button' }, _('Run Log'));
            runlog.addEventListener('click', function() {
                L.resolveDefault(getUpdateStatus(), {}).then(renderUpdateStatus);
            });
            const clear = E('button', { 'class': 'cbi-button cbi-button-remove', 'type': 'button' }, _('Clear Cache'));
            clear.addEventListener('click', function() {
                L.resolveDefault(cleanUpdate(), {}).then(function() { log.textContent = ''; });
            });

            return E('div', { 'class': 'cbi-section' }, [
                E('h3', {}, this.title),
                infoGrid,
                E('h4', { 'style': 'margin:16px 0 8px' }, _('Update Source')),
                E('div', { 'style': 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' }, [sources, srcDesc]),
                E('div', { 'style': 'display:flex;gap:12px;align-items:center;flex-wrap:wrap' }, [check, state]),
                E('h4', { 'style': 'margin:16px 0 8px' }, _('Select version and install')),
                E('div', { 'style': listStyle }, [
                    E('div', { 'style': itemStyle }, [
                        E('span', { 'style': labelStyle }, _('Version tag')), tag
                    ]),
                    E('div', { 'style': itemStyle }, [
                        E('span', { 'style': labelStyle }, _('File')), file, install
                    ])
                ]),
                E('div', { 'style': 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px' }, [filterHint]),
                E('div', { 'style': 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px' }, [installHint]),
                prog,
                E('h4', { 'style': 'margin:16px 0 8px' }, _('Install Log')),
                E('div', { 'style': 'display:flex;gap:10px' }, [runlog, clear]),
                log
            ]);
        };

        return m.render().then(function(node) {
            layoutBasic(node);
            hoistActions(node, 10);
            return node;
        });
    }
});
