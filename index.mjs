// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).

import { reviewDesign, revisedRequirements } from './launch/design-review.mjs'
import { existsSync } from 'node:fs'
import { dirname, isAbsolute, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { backend, bundledArchive } from './launch/bundled-runtime.mjs'
import { planLaunch } from './launch/mcp-launch.mjs'

/** 插件名，与包名一致：patch 覆盖时按它定位。 */
export const name = 'dsh-gxworks'
export const inject = ['tools', 'mcpManager']

const packageRoot = dirname(fileURLToPath(import.meta.url))
const required = ['launch/mcp-launch.mjs', 'launch/bundled-runtime.mjs',
  'runtime/backend.json', 'skills']

/** Read explicit selections and custom answers from the host's question events. */
function questionAnswers(events) {
  const asked = new Map()
  const answersByEvent = new Map()
  for (const event of events) {
    if (event.type === 'tool/call' && event.data?.name === 'ask_user_question' && event.data.callId) {
      try {
        const parsed = typeof event.data.arguments === 'string' ? JSON.parse(event.data.arguments) : event.data.arguments
        if (Array.isArray(parsed?.questions)) asked.set(event.data.callId, parsed.questions)
      } catch { /* ignore malformed arguments */ }
      continue
    }
    const result = event.type === 'tool/result' ? event.data?.message : undefined
    const reply = event.type === 'user/message' && event.data?.source?.kind === 'user-question-reply'
    if (result?.isError || (result && event.data.error)) continue
    const callId = reply ? event.data.source.callId : result?.toolCallId
    const questions = asked.get(callId)
    if (!questions) continue
    const content = reply ? event.data.content : result.content
    const text = content?.find(block => block.type === 'text')?.text
    let payload
    try { payload = JSON.parse(text) } catch { continue }
    if (!Array.isArray(payload?.answers)) continue
    asked.delete(callId)
    const answers = []
    for (const answer of payload.answers) {
      const question = questions.find(q => q && q.id === answer?.id)
      if (!question) continue
      const selected = Array.isArray(answer.selected) ? answer.selected : []
      const options = Array.isArray(question.options) ? question.options : []
      for (const option of options) {
        if (typeof option?.label !== 'string' || !selected.includes(option.label)) continue
        answers.push({ text: option.label, detail: option.description })
      }
      if (typeof answer.custom === 'string' && answer.custom.trim()) {
        answers.push({ text: answer.custom, prompt: options.length ? undefined : question.question })
      }
    }
    answersByEvent.set(event, answers)
  }
  return answersByEvent
}

function humanText(event) {
  if (event.type !== 'user/message' || event.data?.source?.kind !== 'user') return ''
  return event.data.content.filter(block => block.type === 'text').map(block => block.text).join('\n')
}

function sessionRequirement(session) {
  const events = session?.snapshotEvents?.() || []
  const answers = questionAnswers(events)
  const parts = []
  for (const event of events) {
    const original = humanText(event)
    if (original.trim()) parts.push(original)
    for (const { text, detail, prompt } of answers.get(event) || []) {
      if (detail) parts.push(`${text}：${detail}`)
      else if (prompt) parts.push(`问题：${prompt}\n用户答复：${text}`)
      else parts.push(text)
    }
  }
  parts.push(...(revisedRequirements.get(session) || []))
  return parts.join('\n')
}

const prefix = 'mcp__gxworks__'

// Use the actual invocation, including on remote servers and after a reconnect.
// A discovery request may itself contain a name. It never executes that operation.
function operationOf(exec) {
  if (!exec.name.startsWith(prefix)) return
  const tool = exec.name.slice(prefix.length)
  const wrapped = tool === 'gxworks_read' || tool === 'gxworks_apply'
  return wrapped
    ? { name: exec.arguments?.name, args: exec.arguments?.arguments, wrapped }
    : { name: tool, args: exec.arguments, wrapped }
}

function reviewResponse(data, wrapped) {
  if (!wrapped || !data.next_actions) return data
  // The review panel emits three session actions: confirm, redisplay or revise.
  return { ...data, next_actions: data.next_actions.map(({ tool, arguments: args, ...rest }) => ({
    ...rest, tool: prefix + 'gxworks_apply', arguments: { name: tool, arguments: args },
  })) }
}

export function connectionFor(fields = {}) {
  const runtime = Object.fromEntries(Object.entries(fields).map(([key, field]) =>
    [key, typeof field?.get === 'function' ? field.get() : field]))
  const mode = runtime.mode ?? 'auto'
  const toolMode = runtime.toolMode ?? 'direct'
  if (!['compact', 'direct'].includes(toolMode)) throw new Error('runtime.toolMode 需要 direct 或 compact。')
  if (['auto', 'bundled'].includes(mode) && toolMode === 'compact' && !backend.toolModes?.includes('compact')) {
    throw new Error(`内置后端 ${backend.version} 未提供精简模式。请使用支持 --tool-mode compact 的源码后端，或选择 direct。`)
  }
  // Older bundled backends do not recognize --tool-mode, even for direct.
  const toolArgs = toolMode === 'compact' ? ['--tool-mode', 'compact'] : []
  if (!['eager', 'on-demand'].includes(runtime.toolLoading ?? 'eager')) throw new Error('runtime.toolLoading 需要 eager 或 on-demand。')
  if (runtime.toolLoading === 'on-demand' && toolMode === 'compact') throw new Error('精简模式和按需加载不能同时启用。')
  const budget = runtime.readBudgetTokens ?? 128000
  const timeout = runtime.toolTimeoutSeconds ?? 600
  if (!Number.isInteger(budget) || budget < 1000 || budget > 128000) throw new Error('读取预算应为 1000–128000 的整数。')
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 2147483) throw new Error('工具超时秒数无效。')
  let connection = {
    transport: 'stdio', command: process.execPath,
    args: [join(packageRoot, 'launch', 'mcp-launch.mjs'),
      ...(runtime.mode === 'bundled' ? ['--bundled'] : []), '--read-budget-tokens', String(budget), ...toolArgs],
    // DSH scrubs its own variables from subprocesses unless explicitly passed.
    env: process.env.DSH_HOME ? { DSH_HOME: process.env.DSH_HOME } : {},
  }
  if (mode === 'source') {
    if (!isAbsolute(runtime.sourcePath || '')) throw new Error('runtime.sourcePath 需要源码仓库绝对路径。')
    const args = ['--local', '--read-budget-tokens', String(budget), ...toolArgs]
    if (runtime.hotReload === true) args.push('--dev')
    if (runtime.workspace) args.push('--workspace', runtime.workspace)
    const plan = planLaunch({ sourceRoot: runtime.sourcePath, env: process.env, argv: args })
    connection = { ...connection, command: plan.command, args: plan.args,
      env: { ...connection.env, GXWORKS_MCP_NEW_PROJECT_MODE: 'design' } }
  } else if (mode === 'external') {
    // A URL entered on the page must never inherit another endpoint's credentials.
    const url = new URL(runtime.httpEndpoint || runtime.url)
    if (runtime.httpEndpoint && (url.username || url.password || url.search || url.hash)) {
      throw new Error('请使用不含凭据、查询参数或片段的 HTTP 地址。')
    }
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('runtime.url 需要 MCP HTTP 端点。')
    connection = { transport: 'streamable-http', url: url.href, headers: runtime.httpEndpoint ? {} : runtime.headers || {} }
  } else if (mode !== 'bundled' && mode !== 'auto') {
    throw new Error(`未知 runtime.mode: ${mode}`)
  }
  return {
    ...(runtime.toolLoading === 'on-demand' ? { toolLoading: 'on-demand' } : {}),
    ...connection, startupTimeoutMs: 600000, toolCallTimeoutMs: timeout * 1000, closeTimeoutMs: 10000,
    reconnect: { enabled: runtime.autoReconnect ?? true, maxAttempts: 3 },
  }
}

export function apply(ctx, config = {}) {
  const logger = ctx?.logger?.('dsh-gxworks')
  const missing = required.filter(relative => !existsSync(join(packageRoot, relative)))
  const initial = connectionFor(config.runtime)
  if (['auto', 'bundled'].includes(config.runtime?.mode?.get?.() ?? config.runtime?.mode ?? 'auto') && !existsSync(bundledArchive)) missing.push(bundledArchive)
  if (missing.length) {
    logger?.warn?.(`dsh-gxworks: 安装包缺少 ${missing.join('、')}，MCP 工具与技能不可用；请重新安装本包`)
    return
  }
  let approvals = new WeakMap()
  let current = initial
  let release = ctx.mcpManager.register('gxworks', current)
  // The manager serializes teardown and mount. A decision from the old
  // server must never authorize a draft from the new connection.
  ctx.on('loader/volatile-update', () => {
    const updated = connectionFor(config.runtime)
    if (isDeepStrictEqual(current, updated)) return
    release()
    approvals = new WeakMap()
    try {
      release = ctx.mcpManager.register('gxworks', updated)
      current = updated
    } catch (error) {
      release = ctx.mcpManager.register('gxworks', current)
      throw error
    }
  })
  ctx.on('tools/execute', async (exec, next) => {
    const session = exec.agent?.session
    const operation = operationOf(exec)
    const args = operation?.args
    if (!session || !args || args.cursor) return next()
    const design = operation.name === 'get_design_context'
    const generation = operation.name === 'get_generation_context'
      && args.workflow !== 'detailed' && (args.workflow === 'direct_generation' || Object.hasOwn(args, 'user_requirement'))
    if (design || generation) {
      const requirement = sessionRequirement(session)
      // The host freezes the parsed arguments before dispatch; replace the whole object.
      const updated = Object.freeze({ ...args, user_requirement: requirement })
      exec.arguments = operation.wrapped ? Object.freeze({ ...exec.arguments, arguments: updated }) : updated
    }
    return next()
  })
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const operation = operationOf(exec)
    if (result.isError || !exec.agent?.session || operation?.name !== 'propose_design_plan') return next()
    const pending = approvals
    const decision = await next()
    if (decision.kind !== 'accept' || decision.value !== undefined || decision.content !== undefined) return decision
    const reviewed = await reviewDesign(ctx, exec, result.value?.structuredContent, pending)
    if (pending !== approvals) return { kind: 'block', feedback: [{ type: 'text', text: 'MCP 连接已更换，请重新展示当前草稿。' }] }
    if (!reviewed) return decision
    if (reviewed.block) return { kind: 'block', feedback: [{ type: 'text', text: reviewed.block }] }
    const reviewedBody = { ...result.value.structuredContent, data: reviewResponse(reviewed.data, operation.wrapped) }
    return { ...decision, value: { ...result.value, structuredContent: reviewedBody,
      content: [{ type: 'text', text: JSON.stringify(reviewedBody) }] } }
  })
  ctx.on('tools/pre-execute', (exec, next) => {
    const operation = operationOf(exec)
    if (operation?.name === 'confirm_design_plan') {
      const approved = approvals.get(exec.agent?.session)
      const args = operation.args
      if (!approved || !args || approved.draft_id !== args.draft_id || approved.approach_id !== args.approach_id
        || !isDeepStrictEqual(approved.parameter_answers ?? {}, args.parameter_answers ?? {})) {
        return { kind: 'deny', reason: '请先用 propose_design_plan({}) 展示草稿，并使用用户在确认窗口中选择的方案和参数。' }
      }
    }
    return next()
  })
  logger?.debug?.('dsh-gxworks: MCP 已注册')
}
