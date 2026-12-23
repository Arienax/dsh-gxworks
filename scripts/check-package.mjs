// Copyright 2026 Arienax
// SPDX-License-Identifier: AGPL-3.0-only
// dsh-gxworks by Arienax. See LICENSE and ADDITIONAL-TERMS.md (AGPLv3 Section 7).

/** Verify the npm package includes the complete bundled backend. */
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { backend, bundledArchive, packageRoot } from '../launch/bundled-runtime.mjs'

function readRelease() {
  const entry = `${backend.directory}/release.json`
  const [command, flag] = process.platform === 'win32' ? ['tar.exe', '-xOf'] : ['unzip', '-p']
  const release = JSON.parse(execFileSync(command, [flag, bundledArchive, entry], { encoding: 'utf8' }))
  if (release.component !== 'mcp' || !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(release.version)
    || !/^[a-f0-9]{40}$/.test(release.source_commit)) {
    throw new Error(`${entry} 缺少有效的 MCP 版本或源码提交`)
  }
  return release
}

function syncRelease(pluginVersion) {
  const { version, source_commit: commit } = readRelease()
  const short = commit.slice(0, 7)
  const url = `${backend.repository}/commit/${commit}`
  const changes = new Map()
  for (const name of ['README.md', 'README.en.md']) {
    const path = join(packageRoot, name)
    const original = readFileSync(path, 'utf8')
    let updated = original
    function replace(pattern, replacement) {
      if (!pattern.test(updated)) throw new Error(`${name} 无法定位发行信息 ${pattern}`)
      updated = updated.replace(pattern, replacement)
    }
    replace(/!\[npm v[^\]]+\]/, `![npm v${pluginVersion}]`)
    replace(/^`dsh-gxworks@[^`\r\n]+`/m, `\`dsh-gxworks@${pluginVersion}\``)
    replace(/\*\*\d[\w.+-]*\*\*( 内置 | bundles )\[GXWorks Agent [^\]]+\]\([^)]+\)/,
      `**${pluginVersion}**$1[GXWorks Agent ${version}](${backend.repository}/releases/tag/v${version})`)
    replace(/^\| `dsh-gxworks@[^`]+` \| GXWorks Agent `[^`]+`([^|\r\n]+\| )\[`[a-f0-9]+`\]\([^)]+\)/m,
      `| \`dsh-gxworks@${pluginVersion}\` | GXWorks Agent \`${version}\`$1[\`${short}\`](${url})`)
    replace(/GXWorks Agent [\w.+-]+ (后端|backend)/, `GXWorks Agent ${version} $1`)
    replace(/\[(对应源码提交|corresponding source commit)\]\([^)]+\)/, `[$1](${url})`)
    if (updated !== original) changes.set(path, updated)
  }
  const runtimeDoc = join(packageRoot, 'runtime', 'README.md')
  const original = readFileSync(runtimeDoc, 'utf8')
  const updated = original.replace(/for release `[^`]+`/, `for release \`${version}\``)
  if (updated !== original) changes.set(runtimeDoc, updated)
  const release = `${version}-${short}`
  if (backend.version !== version || backend.sourceCommit !== commit || backend.release !== release) {
    const metadata = { ...backend, version, release, sourceCommit: commit }
    changes.set(join(packageRoot, 'runtime', 'backend.json'), JSON.stringify(metadata, null, 2) + '\n')
  }
  for (const [path, content] of changes) writeFileSync(path, content)
  return version
}

try {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
  if (manifest.license !== 'AGPL-3.0-only') {
    throw new Error('package.json 的 license 应为 AGPL-3.0-only')
  }
  for (const name of ['LICENSE', 'NOTICE', 'ADDITIONAL-TERMS.md', 'LICENSE-SCOPE.md']) {
    if (!manifest.files?.includes(name) || !readFileSync(join(packageRoot, name), 'utf8').trim()) {
      throw new Error(`插件发布包必须包含非空的 ${name}`)
    }
  }
  const archivePath = `runtime/${backend.archive}`
  if (!manifest.files?.includes(archivePath)) {
    throw new Error(`package.json 的 files 必须包含 ${archivePath}`)
  }
  const dependencies = { ...manifest.dependencies, ...manifest.optionalDependencies, ...manifest.peerDependencies }
  if (Object.keys(dependencies).some(name => name.startsWith('@arienax/dsh-gxworks-runtime'))) {
    throw new Error('完整后端必须随主包打包，不能依赖外部后端包')
  }
  const archive = statSync(bundledArchive, { throwIfNoEntry: false })
  if (!archive?.isFile() || archive.size <= 1_000_000) {
    throw new Error(`后端归档缺失或不完整：${archivePath}`)
  }
  const version = syncRelease(manifest.version)
  process.stderr.write(`[dsh-gxworks] 打包包含 GXWorks Agent ${version} 后端 ${archivePath}（${archive.size} 字节）\n`)
} catch (error) {
  process.stderr.write(`[dsh-gxworks] 打包检查失败：${error.message}\n`)
  process.exitCode = 1
}
