// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).

import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import fs, { closeSync, existsSync, mkdtempSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import test from 'node:test'
import { backend, bundledArchive, bundledRuntimeRoot, packageRoot, prepareBundledRuntime, runtimeReady } from '../launch/bundled-runtime.mjs'

test('the launcher starts through a linked Desktop installation', t => {
  const root = mkdtempSync(join(tmpdir(), 'dsh-profile-entry-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const installed = join(root, 'plugin')
  symlinkSync(packageRoot, installed, process.platform === 'win32' ? 'junction' : 'dir')
  writeFileSync(join(root, 'GXWorks-Agent-MCP.exe'), '')
  const output = execFileSync(process.execPath,
    [join(installed, 'launch', 'mcp-launch.mjs'), '--print-plan', '--agent-root', root], { encoding: 'utf8' })
  assert.equal(JSON.parse(output).printPlan, true)
})

test('the npm package ships plugin license notices outside the bundled backend', () => {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
  assert.equal(manifest.license, 'AGPL-3.0-only')
  for (const file of ['LICENSE', 'NOTICE', 'ADDITIONAL-TERMS.md', 'LICENSE-SCOPE.md']) {
    assert(manifest.files.includes(file), file)
    assert(readFileSync(join(packageRoot, file), 'utf8').trim(), file)
  }
})

test('the packaged router can follow its links to the backend documentation', () => {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
  const workflow = readFileSync(join(packageRoot, 'skills/gxworks-mcp-router/references/workflows.md'), 'utf8')
  for (const [, file] of workflow.matchAll(/\]\(\.\.\/\.\.\/\.\.\/(docs\/[^)#]+\.md)/g)) {
    assert(manifest.files.includes(file), file)
    assert(existsSync(join(packageRoot, file)), file)
  }
})

test('the npm package includes the complete runtime ZIP without separate runtime dependencies', () => {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
  assert.equal(backend.archive, 'GXWorks-Agent-MCP-windows-x64.zip')
  assert(manifest.files.includes(`runtime/${backend.archive}`))
  assert(!Object.hasOwn(backend, 'archivePackages'))
  assert(!Object.hasOwn(backend, 'archiveParts'))
  const dependencies = { ...manifest.dependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies }
  assert(!Object.keys(dependencies).some(name => name.startsWith('@arienax/dsh-gxworks-runtime')))
  assert(manifest.files.includes('launch/bundled-runtime.mjs'))
  assert(manifest.files.includes('runtime/backend.json'))
  assert(statSync(bundledArchive).size > 1_000_000)
  const archive = openSync(bundledArchive, 'r')
  try {
    const signature = Buffer.alloc(2)
    readSync(archive, signature, 0, 2, 0)
    assert(signature.equals(Buffer.from('PK')), 'actual ZIP, not an LFS pointer')
  } finally {
    closeSync(archive)
  }
})

test('a missing archive reports an incomplete plugin before creating the runtime cache', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'dsh-missing-runtime-'))
  t.after(() => rmSync(scratch, { recursive: true, force: true }))
  const env = { LOCALAPPDATA: join(scratch, 'user') }
  assert.throws(() => prepareBundledRuntime({ platform: 'win32', arch: 'x64', env,
    archive: join(scratch, backend.archive),
  }), /插件安装包缺少后端/)
  assert.equal(existsSync(env.LOCALAPPDATA), false)
})

test('the bundled runtime rejects unsupported platforms with an actionable message', () => {
  assert.throws(() => prepareBundledRuntime({ platform: 'linux', arch: 'x64' }), /Windows x64/)
  assert.throws(() => prepareBundledRuntime({ platform: 'win32', arch: 'arm64' }), /Windows x64/)
})

test('an executable alone is not a complete cached backend, and mismatched releases are rejected', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'dsh-runtime-test-'))
  try {
    const root = bundledRuntimeRoot({ LOCALAPPDATA: scratch })
    mkdirSync(dirname(root), { recursive: true })
    mkdirSync(root)
    writeFileSync(join(root, backend.executable), '')
    writeFileSync(join(root, 'release.json'), JSON.stringify({ version: '0.1.0', component: 'mcp' }))
    assert.equal(runtimeReady(root), false)
    writeFileSync(join(root, 'release.json'), JSON.stringify({ version: backend.version, source_commit: backend.sourceCommit, component: 'mcp' }))
    assert.equal(runtimeReady(root), false)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test('a ready runtime removes old releases and tolerates locked directories', t => {
  const scratch = mkdtempSync(join(tmpdir(), 'dsh-runtime-cleanup-'))
  t.after(() => rmSync(scratch, { recursive: true, force: true }))
  const env = { LOCALAPPDATA: scratch }
  const root = bundledRuntimeRoot(env)
  const runtime = dirname(dirname(root))
  for (const relative of [
    backend.executable, 'python313.dll', 'base_library.zip',
    'gxw/templates/fx3u.gxw', 'gxw/templates/blank-ladder-projects.zip.xz',
    'gxw/templates/blank-fbd-projects.zip.xz',
    'compatibility-inventory/PlcAi.NativeCompatibility.exe', 'gxworks3-adapter/PlcAi.GxWorks3Adapter.exe',
    'hardware-reader/PlcAi.HardwareReader.exe', 'simulator-gateway/PlcAi.GxSimulator2Gateway.exe',
    'web/dist/simulator.html', 'LICENSE', 'NOTICE', 'LICENSE-SCOPE.md', 'THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_LICENSES/README.md',
  ]) {
    const file = join(root, relative)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, '')
  }
  writeFileSync(join(root, 'release.json'), JSON.stringify({
    version: backend.version, source_commit: backend.sourceCommit, component: 'mcp',
  }))
  assert(runtimeReady(root))
  for (const name of ['0.4.0-busy', '0.4.0-unused', '0.5.0-unused', 'notes']) mkdirSync(join(runtime, name))
  writeFileSync(join(runtime, '0.4.0-file'), '')
  const outside = join(scratch, 'outside')
  mkdirSync(outside)
  writeFileSync(join(outside, 'keep'), '')
  symlinkSync(outside, join(runtime, '0.4.0-link'), process.platform === 'win32' ? 'junction' : 'dir')
  const remove = t.mock.method(fs, 'rmSync', (path, options) => {
    if (basename(path) === '0.4.0-busy') throw Object.assign(new Error('directory busy'), { code: 'EBUSY' })
    return rmSync(path, options)
  })

  assert.equal(prepareBundledRuntime({ env, platform: 'win32', arch: 'x64', archive: join(scratch, 'unused.zip') }), root)
  assert.deepEqual(remove.mock.calls.map(call => basename(call.arguments[0])).sort(),
    ['0.4.0-busy', '0.4.0-unused', '0.5.0-unused'])
  for (const name of ['0.4.0-unused', '0.5.0-unused']) assert(!existsSync(join(runtime, name)))
  for (const name of [backend.release, '0.4.0-busy', '0.4.0-file', '0.4.0-link', 'notes']) {
    assert(existsSync(join(runtime, name)))
  }
  assert(existsSync(join(outside, 'keep')))
  assert(runtimeReady(root))
})
