// 版权   Copyright (C) 2021-2026 sirpdboy herboy2008@gmail.com https://github.com/sirpdboy/luci-app-lucky

'use strict';
'require poll';
'require rpc';
'require uci';
'require view';

const getStatus = rpc.declare({
    object: 'luci.lucky',
    method: 'get_status',
    expect: { '': {} }
});

function webUrl() {
    let port = uci.get('lucky', 'lucky', 'port') || '16601';
    let safe = (uci.get('lucky', 'lucky', 'safe') || '').replace(/^\/+|\/+$/g, '');
    let url = String.format('http://%s:%s/', window.location.hostname, port);
    return safe ? String.format('%s%s/', url, safe) : url;
}

return view.extend({
    load: function() {
        return uci.load('lucky');
    },

    render: function() {
        return L.resolveDefault(getStatus(), {}).then(function(st) {
            let running = !!(st && st.running);
            let container = E('div');

            if (!running) {
                container.appendChild(E('div', {
                    'style': 'text-align: center; padding: 2em;'
                }, [
                    E('h3', {}, _('Lucky Service Not Running')),
                    E('p', {}, _('NOT RUNNING'))
                ]));
            } else {
                container.appendChild(E('iframe', {
                    'src': webUrl(),
                    'style': 'width: 100%; min-height: 100vh; border: none;'
                }));
            }

            poll.add(function() {
                return L.resolveDefault(getStatus(), {}).then(function(res) {
                    if (!!(res && res.running) !== running)
                        window.location.reload();
                });
            }, 5);

            return container;
        });
    },

    handleSaveApply: null,
    handleSave: null,
    handleReset: null
});
