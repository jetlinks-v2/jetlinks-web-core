import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { root } from './components/workspace.mjs'
import { scan } from './components/graph.mjs'
import { componentProgram, typecheck } from './components/contracts.mjs'
import { inventory } from './components/inventory.mjs'
import { validate } from './components/validate.mjs'
import { documents } from './components/render.mjs'

const mode = process.argv[2] || '--check'
if (mode === '--types') typecheck()
else {
  if (!['--write', '--json', '--check'].includes(mode)) throw new Error('支持 --write、--json、--check、--types')
  const state = scan()
  const records = inventory(state, componentProgram())
  if (state.issues.length) throw new Error(state.issues.join('\n'))
  if (mode === '--json') {
    console.log(JSON.stringify({ modules: state.modules.length, files: state.files.length, records }, null, 2))
  } else {
    const files = documents(records, state)
    validate(files)
    const mismatches = []
    for (const [file, content] of files) {
      const path = join(root, file)
      const original = existsSync(path) ? readFileSync(path, 'utf8') : ''
      if (original === content) continue
      if (mode === '--check') mismatches.push(file)
      else if (original && !original.startsWith('<!-- 由 pnpm docs:components')) throw new Error('已有手写文档 ' + path)
      else writeFileSync(path, content)
    }
    if (mismatches.length) throw new Error('运行 pnpm docs:components 更新以下文档\n' + mismatches.join('\n'))
    console.log(records.length, 'components,', state.registry.size, 'globals,', files.size, 'documents')
  }
}
