// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).
window.__ModuleLoader__.load({
  id: 'dsh-gxworks',
  factory(require) {
    const { createElement: h, useEffect, useState, useSyncExternalStore } = require('react')
    const id = 'dsh-gxworks'
    const translate = (cn, en) => (document.documentElement.lang || navigator.language).startsWith('zh') ? cn : en
    const fields = ['toolMode', 'toolLoading', 'mode', 'sourcePath', 'hotReload', 'httpEndpoint',
      'readBudgetTokens', 'toolTimeoutSeconds', 'autoReconnect']

    function Connection({ remote, t }) {
      const [status, setStatus] = useState(null)
      useEffect(() => {
        let active = true
        const stream = remote.$stream({
          name: 'GXWorks MCP',
          open: signal => remote.mcpManager.watch(signal),
          ended: () => new Error('MCP status stream closed'),
        })
        async function follow() {
          try {
            for await (const frame of stream) {
              if (!active) return
              setStatus(frame.value.find(server => server.name === 'gxworks')?.status)
              frame.accept()
            }
          } catch {
            if (active) setStatus(null)
          }
        }
        void follow()
        return () => { active = false; void stream.dispose() }
      }, [remote])
      const state = status?.state
      const labels = {
        connected: t('已连接', 'Connected'), connecting: t('连接中', 'Connecting'),
        reconnecting: t('正在重连', 'Reconnecting'), failed: t('连接失败', 'Connection failed'),
        disabled: t('已停用', 'Disabled'), closed: t('已断开', 'Disconnected'),
        'waiting-credentials': t('等待凭据', 'Credentials required'),
        'waiting-authorization': t('等待授权', 'Authorization required'),
      }
      const count = state === 'connected' && Number.isInteger(status.toolCount)
        ? t('服务提供的工具数为 ', 'Tools offered by the server · ') + status.toolCount : undefined
      return h('span', { role: 'status', title: count, style: { fontSize: 13, color: state === 'failed' ? '#d04a39' : 'inherit' } },
        t('工具服务 · ', 'Service · '), labels[state] || t('状态未知', 'Status unavailable'))
    }

    const layout = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }
    const box = { border: '1px solid color-mix(in srgb, currentColor 19%, transparent)', borderRadius: 8 }
    const control = { ...box, minWidth: 0, width: '100%', font: 'inherit', padding: '7px 10px',
      color: 'inherit', background: 'transparent', boxSizing: 'border-box' }
    const hint = { fontSize: 12, opacity: 0.78, lineHeight: 1.55 }
    const group = { display: 'grid', gap: 12 }
    const button = { ...control, width: 'auto', cursor: 'pointer', padding: '6px 13px' }

    function Settings({ form, remote, t }) {
      const snapshot = useSyncExternalStore(fn => form.subscribe(fn), () => form.getSnapshot())
      const [draft, setDraft] = useState(null)
      const [busy, setBusy] = useState(false)
      const [message, setMessage] = useState('')
      if (snapshot.status !== 'ready') return h('p', { role: 'status' }, snapshot.status === 'loading'
        ? t('正在读取配置…', 'Loading settings…') : t('请先启用 GXWorks 组件。', 'Enable the GXWorks component first.'))
      const current = snapshot.value.runtime
      const native = Object.hasOwn(current, 'toolLoading')
      const values = draft?.values ?? current
      const source = values.mode === 'source'
      const external = values.mode === 'external'
      const selected = values.toolLoading === 'on-demand' ? 'on-demand' : external ? 'direct' : values.toolMode
      const stale = draft != null && draft.revision !== snapshot.revision
      const locked = busy || !snapshot.writable
      const overrides = snapshot.user?.runtime ?? {}
      const edit = changes => {
        setMessage('')
        setDraft({ values: { ...values, ...changes }, revision: draft?.revision ?? snapshot.revision })
      }
      const modes = [
        native && {
          key: 'on-demand', label: t('按需加载', 'On-demand'),
          scenario: t('日常编程、工程查阅、局部修改', 'Everyday programming, project review and small edits'),
        },
        {
          key: 'direct', label: t('直连', 'Direct'),
          scenario: t('集中调试、多模块联调、反复验证', 'Intensive debugging, module integration and repeated checks'),
        },
        !external && {
          key: 'compact', label: t('精简', 'Compact'),
          scenario: t('大型工程分析、跨程序审查、多轮排障', 'Large project analysis, cross-program reviews and extended troubleshooting'),
        },
      ].filter(Boolean)
      const modeChoice = ({ key, label, scenario }) => {
        const active = key === selected
        return h('label', { key, style: { ...box, display: 'flex', flex: '1 1 205px', minWidth: 0, alignItems: 'start', gap: 8,
          padding: 12, cursor: 'pointer', background: active ? 'rgba(32,142,119,.09)' : undefined,
          border: active ? '1px solid #258c79' : box.border } },
          h('input', { type: 'radio', name: 'gxworks-tools', value: key, checked: active,
            style: { margin: '4px 0 0', accentColor: '#21816e' },
            onChange: () => edit({ toolMode: key === 'compact' ? key : 'direct',
              ...(native ? { toolLoading: key === 'on-demand' ? key : 'eager' } : {}) }) }),
          h('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } },
            h('div', { style: { ...layout, gap: '4px 8px' } },
              h('strong', null, label),
              key === 'on-demand' && h('span', { style: { fontSize: 11, fontWeight: 600, lineHeight: 1.6,
                padding: '0 7px', borderRadius: 12, color: '#fff', background: '#157460' } }, t('推荐', 'Recommended'))),
            h('div', { style: { fontSize: 13, lineHeight: 1.55, marginTop: 6, textWrap: 'balance' } }, scenario)))
      }
      const field = (key, label, props = {}) => h('label', { style: { display: 'grid', gap: 4, minWidth: 0 } }, label,
        h('input', { style: control, value: values[key] ?? '', ...props,
          onChange: e => edit({ [key]: props.type === 'number' && e.target.value !== '' ? e.target.valueAsNumber : e.target.value }) }))
      const toggle = (key, label) => h('label', { style: layout },
        h('input', { type: 'checkbox', checked: !!values[key], onChange: e => edit({ [key]: e.target.checked }) }), label)
      const changed = fields.filter(key => current[key] !== values[key])
      const resetKeys = fields.filter(key => Object.hasOwn(overrides, key))
      const canSave = !locked && !stale && (draft?.reset || changed.length > 0)
      async function save(event) {
        event.preventDefault()
        if (!canSave || !draft) return
        const ops = draft.reset ? resetKeys.map(key => ({ op: 'unset', path: ['runtime', key] }))
          : changed.map(key => ({ op: 'set', path: ['runtime', key], value: values[key] }))
        if (!ops.length) return
        setBusy(true)
        setMessage('')
        try {
          if (await form.mutate(ops, draft.revision)) {
            setDraft(null)
            setMessage(t('已保存。工具服务显示“已连接”后即可使用。', 'Saved. You can continue when the service shows Connected.'))
          } else {
            setMessage(t('保存未通过，请检查后端路径、地址或版本，并确认配置未被其他窗口修改。', 'Save rejected. Check the path, endpoint, backend version and concurrent edits.'))
          }
        } catch {
          setMessage(t('未能确认保存结果，请重新打开插件页核对。', 'Save could not be confirmed. Reopen the plugin page to check.'))
        } finally { setBusy(false) }
      }
      return h('form', { id: 'gxworks-settings', onInvalid: e => { const details = e.target.closest('details'); if (details) details.open = true }, onSubmit: save, style: { ...group, padding: '12px 0', fontSize: 14, color: 'inherit' } },
        h('div', { style: { ...layout, justifyContent: 'space-between' } },
          h('strong', { style: { fontSize: 16 } }, t('按使用场景选择模式', 'Choose a mode for your task')),
          h(Connection, { remote, t })),
        h('fieldset', { disabled: locked, style: { ...group, border: 0, margin: 0, padding: 0, minWidth: 0 } },
          h('div', { style: { ...layout, alignItems: 'stretch', gap: 8 } }, modes.map(modeChoice)),
          h('label', { style: { ...group, gap: 4 } }, t('运行方式', 'Backend'),
            h('select', { style: control, value: values.mode, onChange: e => edit({ mode: e.target.value,
              ...(e.target.value === 'external' ? { toolMode: 'direct' } : {}) }) },
              ...[['auto', t('自动选择（沿用启动器设置）', 'Auto (launcher settings)')], ['bundled', t('内置后端', 'Bundled')],
                ['source', t('本地源码', 'Local source')], ['external', 'Streamable HTTP']].map(([value, label]) =>
                  h('option', { key: value, value, style: { background: 'Canvas', color: 'CanvasText' } }, label)))),
          source && field('sourcePath', t('可信源码目录（将执行其中的 Python 入口）', 'Trusted source directory (runs its Python entry point)'), { required: true, placeholder: 'D:/Projects/gxworks-agent' }),
          source && toggle('hotReload', t('开发时热重载源码', 'Reload local source between calls')),
          external && field('httpEndpoint', t('MCP 地址', 'MCP endpoint'), { type: 'url', placeholder: 'http://localhost:8010/mcp' }),
          external && h('div', { style: hint }, t('留空沿用配置文件中的地址及请求头。新地址不携带原请求头，请勿填写密钥。工具由远端提供。', 'Leave empty to use the profile URL and headers. A new endpoint receives no profile headers. Omit credentials. The server supplies the tools.')),
          h('details', null, h('summary', { style: { cursor: 'pointer' } }, t('高级设置', 'Advanced settings')),
            h('div', { style: { ...group, paddingTop: 10 } },
              !external && field('readBudgetTokens', t('读取预算（1,000–128,000 Token）', 'Read budget (1,000–128,000 tokens)'), { type: 'number', required: true, min: 1000, max: 128000, step: 1 }),
              field('toolTimeoutSeconds', t('工具超时（秒）', 'Tool timeout (seconds)'), { type: 'number', required: true, min: 1, max: 2147483, step: 1 }),
              toggle('autoReconnect', t('连接异常时自动重连', 'Reconnect automatically on failure'))))),
        h('div', { style: hint }, t('保存后会重新连接工具服务。请等当前操作完成后再保存。', 'Saving reconnects the service. Wait for the current operation to finish first.')),
        h('div', { style: layout },
          h('button', { type: 'button', disabled: locked || !resetKeys.length, style: button, onClick: () => {
            setDraft({ revision: snapshot.revision, values: snapshot.base?.runtime ?? current, reset: true })
            setMessage(t('保存后将恢复继承的配置。', 'Save to restore inherited values.'))
          } }, t('恢复默认', 'Restore defaults')),
          draft && h('button', { type: 'button', disabled: busy, style: button, onClick: () => { setDraft(null); setMessage('') } }, t('放弃修改', 'Discard')),
          h('button', { type: 'submit', disabled: !canSave,
            style: { ...button, marginLeft: 'auto', color: '#fff', background: '#157460', opacity: canSave ? 1 : .5 } },
            busy ? t('保存中…', 'Saving…') : t('保存并重新连接', 'Save and reconnect'))),
        h('div', { role: 'status', style: hint }, !snapshot.writable ? t('当前配置只读。', 'Settings are read-only.')
          : stale ? t('配置已在其他窗口更改。请放弃修改后重新编辑。', 'Settings changed elsewhere. Discard the draft and edit again.') : message))
    }

    return {
      inject: ['slots', 'configForms', 'remote', 'remote.mcpManager'],
      apply(ctx) {
        const form = ctx.configForms.get(id)
        const render = ({ view }) => {
          return view === 'summary' ? translate('使用场景与连接设置', 'Task modes and connection settings')
            : h(Settings, { form, remote: ctx.remote, t: translate })
        }
        // Long bundle READMEs precede the form in the host's detail view.
        ctx.slots.inject('plugins.detail.actions', () => ctx.slots.register({
          name: 'plugins.detail.actions', id: 'gxworks-settings-link',
        }, ({ subject }) => subject.kind === 'bundle' && subject.pkg.name === id
          ? h('button', { style: button, type: 'button', onClick: () => {
            document.getElementById('gxworks-settings')?.scrollIntoView({ block: 'center' })
          } }, translate('工具设置', 'Tool settings')) : null))
        for (const [name, key] of [['plugins.bundle.config', id], ['plugins.row.config', id + '#' + id]]) {
          ctx.slots.inject(name, () => ctx.slots.register({ name, key }, render))
        }
      },
    }
  },
})

