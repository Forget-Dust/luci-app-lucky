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
    'Lucky': 'Lucky大吉',
    'ipv4/ipv6 portforward,ddns,reverseproxy proxy,wake on lan,IOT and more,Default username and password 666': 'IPv4/IPv6端口转发,动态域名服务,http/https反向代理，默认用户名密码666..',
    'Collecting data...': '收集数据...',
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
    'Set an installation access path, eg:sirpdboy': '设置一个安装访问路径，如:sirpdboy'
};
const _ = (s) => zh[s] || s;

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

const getLuckyConfig = rpc.declare({
    object: 'luci.lucky',
    method: 'get_Info',
    expect: { 'Info': {} }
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

function loadLuckyVer() {
    return L.resolveDefault(getLuckyConfig(), {}).then(function(result) {
        // console.debug('loadLuckyVer');
        return result.Version || 'Unknown';
    });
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

return view.extend({
    load: function() {
        return uci.load('lucky');
    },

    handleResetUser: async function () {
    try {
        // 检查文件权限
        const stat = await fs.stat('/usr/bin/lucky');
        const configdir = uci.get('lucky', 'lucky', 'configdir') || '/etc/lucky';
        const result = await fs.exec('/usr/bin/lucky', ['-rResetUser', '-cd', configdir]);
        if (result.code === 0) {
            alert(_('SUCCESS:') + '\n' + _('Username and password reset successfully to 666'));
        } 
    } catch (error) { }
    },
    render: function() {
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
                    L.resolveDefault(loadLuckyVer())
                ]).then(function(results) {
                    const [isRunning, version] = results;
                    var view = document.getElementById('service_status');
                    if (view) {
                        view.innerHTML = renderStatus(isRunning, webport, safeurl, version);
                    }
                }).catch(function(error) {
                    console.error('Poll error:', error);
                });
            }, 5); // 添加轮询间隔5秒
            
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

        o = s.option(form.Value, 'configdir', _('Config Directory'),
                _('Set the Lucky configuration directory, eg:/etc/lucky'));
        o.default = '/etc/lucky';
        o.rmempty = false;
        o.datatype = 'string';
        o.validate = function(section_id, value) {
            if (value && value.charAt(0) !== '/')
                return _('Config directory must be an absolute path');
            return true;
        };

        o = s.option(form.Value, 'safe', _('Safe entrance'),_('Set an installation access path, eg:sirpdboy'));
        o.default = '';
        o.datatype = 'string';

	o = s.option(form.Button, '_newpassword', _('ResetUser'),
			_('Reset account and password to initial values'));
	o.inputtitle = _('ResetUser');
	o.inputstyle = 'apply';
	o.onclick = L.bind(this.handleResetUser, this);

        return m.render();
    }
});