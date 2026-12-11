import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import ts from 'typescript'

const src = fileURLToPath(new URL('../src/', import.meta.url))

function loadPack() {
  const filename = resolve(src, 'views/workbench/workbenchPack.ts')
  const exports = {}
  const code = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText
  new Function('exports', code)(exports)
  return exports
}

const { packWorkbenchCards } = loadPack()

test('视图 1 默认配置（通栏 4x1 + 通栏高 4x2）恰好铺满 3 行且无空洞', () => {
  const res = packWorkbenchCards([
    { k: 'kpi', z: 'w' },
    { k: 'apps', z: 'x' },
  ], true)

  assert.equal(res.rows, 3)
  assert.equal(res.holes.length, 0)
  assert.deepEqual(res.cards[0], { k: 'kpi', z: 'w', r: 0, c: 0, w: 4, h: 1 })
  assert.deepEqual(res.cards[1], { k: 'apps', z: 'x', r: 1, c: 0, w: 4, h: 2 })
})

test('编辑态保留原始尺寸并输出空洞，查看态自动左右/上下撑满空洞', () => {
  const items = [
    { k: 'a', z: 'm' }, // 2x1
    { k: 'b', z: 's' }, // 1x1 -> 第 0 行留出 (0, 3) 空洞
    { k: 'c', z: 'w' }, // 4x1 -> 第 1 行
  ]

  const editLayout = packWorkbenchCards(items, false)
  assert.equal(editLayout.rows, 2)
  assert.deepEqual(editLayout.holes, [[0, 3]])
  assert.equal(editLayout.cards[1].w, 1)

  const viewLayout = packWorkbenchCards(items, true)
  assert.equal(viewLayout.rows, 2)
  assert.equal(viewLayout.holes.length, 0)
  assert.equal(viewLayout.cards[1].w, 2)
})

test('超过 3 行时准确返回实际行数', () => {
  const res = packWorkbenchCards([
    { k: 'a', z: 'w' },
    { k: 'b', z: 'x' },
    { k: 'c', z: 'm' },
  ], false)

  assert.equal(res.rows, 4)
  assert.deepEqual(res.holes, [[3, 2], [3, 3]])
})
