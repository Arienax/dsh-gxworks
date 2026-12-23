#!/usr/bin/env node
// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).

/**
 * Refresh `skills/gxworks-mcp-router/` from a GXWorks Agent checkout.
 *
 * The skill is authored upstream in Arienax/gxworks-agent, which republishes it
 * with the source repository and the MCP release packages. This bundle keeps a
 * verbatim copy so a profile install needs no second checkout; run this script
 * after pulling the upstream skill and review the diff before committing.
 *
 * Usage: node scripts/sync-skill.mjs [--source <gxworks-agent checkout>]
 */
import { cp, mkdir, readFile, realpath, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SKILL_NAME = 'gxworks-mcp-router'
const HERE = dirname(fileURLToPath(import.meta.url))
const PACKAGE_ROOT = resolve(HERE, '..')

function argument(name, argv) {
  const index = argv.indexOf(name)
  if (index === -1) return undefined
  const value = argv[index + 1]
  if (!value || value.startsWith('--')) throw new Error(`${name} 需要一个目录参数。`)
  return value
}

const argv = process.argv.slice(2)
const source =
  argument('--source', argv) ??
  process.env.GXWORKS_AGENT_ROOT ??
  process.env.GXWORKS_AGENT_HOME ??
  resolve(PACKAGE_ROOT, '..', 'gxworks-agent')

const sourceRoot = resolve(source)
const from = join(sourceRoot, 'skills', SKILL_NAME)
if (!existsSync(join(from, 'SKILL.md'))) {
  console.error(`[dsh-gxworks] 找不到上游技能：${from}`)
  console.error('用法：node scripts/sync-skill.mjs --source <GXWORKS_AGENT_DIR>')
  process.exit(2)
}

const commit = execFileSync('git', ['-C', sourceRoot, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
const changes = execFileSync(
  'git', ['-C', sourceRoot, 'status', '--porcelain', '--untracked-files=all', '--', `skills/${SKILL_NAME}`],
  { encoding: 'utf8' },
).trim()
if (changes) {
  console.error('[dsh-gxworks] 上游技能有未提交的改动，请先提交后再同步。')
  process.exit(2)
}

const destination = join(PACKAGE_ROOT, 'skills', SKILL_NAME)
if (existsSync(destination)) {
  const expected = join(await realpath(PACKAGE_ROOT), 'skills', SKILL_NAME)
  if (await realpath(destination) !== expected) {
    throw new Error(`技能目录不在预期位置：${destination}`)
  }
  await rm(destination, { recursive: true })
}
await mkdir(destination, { recursive: true })
await cp(from, destination, { recursive: true })

const header = await readFile(join(destination, 'SKILL.md'), 'utf8')
const version = /^  version: '?(?<version>[^'\n]+)'?$/m.exec(header)?.groups?.version ?? 'unknown'

console.log(`[dsh-gxworks] 已同步 ${SKILL_NAME}（${version} @ ${commit}）→ ${destination}`)
