// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).
// Only the DSH bundle entry imports host-provided packages. The standalone
// launcher and SDK file entry still work outside a desktop profile.
import z from '@deepseek-ai/schemastery'
import McpManager from '@deepseek-ai/dsh-mcp-manager'
import { apply as mount, connectionFor } from './index.mjs'
export { name, inject } from './index.mjs'

const nativeLoading = McpManager.Config?.dict?.servers?.inner?.dict?.toolLoading
export const Config = z.object({
  runtime: z.object({
    mode: z.union(['auto', 'bundled', 'source', 'external']).default('auto').volatile(),
    sourcePath: z.string().default('').volatile(),
    hotReload: z.boolean().default(false).volatile(),
    httpEndpoint: z.string().default('').volatile(),
    toolMode: z.union(['direct', 'compact']).default('direct').volatile(),
    ...(nativeLoading ? { toolLoading: z.union(['eager', 'on-demand']).default('eager').volatile() } : {}),
    readBudgetTokens: z.number().step(1).min(1000).max(128000).default(128000).volatile(),
    toolTimeoutSeconds: z.number().step(1).min(1).max(2147483).default(600).volatile(),
    autoReconnect: z.boolean().default(true).volatile(),
    // Keep profile credentials, authenticated URLs and workspace out of remote forms.
    headers: z.dict(String),
    url: z.string(),
    workspace: z.string(),
  }),
})

export function apply(ctx, config) {
  const owner = ctx.fiber
  ctx.inject(['settings'], scope => {
    scope.effect(() => scope.settings.configure({ auto: false }, owner))
  })
  // ConfigEditor resolves a candidate before persisting it. Validate cross-field
  // constraints, including the source launcher, while the old server is still live.
  ctx.on('internal/config', (fiber, next) => {
    const raw = next()
    if (fiber === owner) connectionFor(Config(raw).runtime)
    return raw
  })
  mount(ctx, config)
}

