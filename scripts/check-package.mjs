// SPDX-License-Identifier: AGPL-3.0

/** Verify the npm package includes the complete bundled backend. */
import { readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { backend, bundledArchive, packageRoot } from '../launch/bundled-runtime.mjs'

try {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8'))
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
  process.stderr.write(`[dsh-gxworks] 打包包含 GXWorks Agent ${backend.version} 后端 ${archivePath}（${archive.size} 字节）\n`)
} catch (error) {
  process.stderr.write(`[dsh-gxworks] 不能生成缺少后端的插件包：${error.message}\n`)
  process.exitCode = 1
}
