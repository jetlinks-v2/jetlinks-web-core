import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const coreRoot = fileURLToPath(new URL('..', import.meta.url))

test('EntityNameLink is exported from base and root component entrypoints with global registration', () => {
  const baseIndex = readFileSync(resolve(coreRoot, 'src/components/base/index.ts'), 'utf8')
  const componentIndex = readFileSync(resolve(coreRoot, 'src/components/index.ts'), 'utf8')
  const entry = readFileSync(resolve(coreRoot, 'src/components/base/EntityNameLink/index.ts'), 'utf8')

  assert.match(baseIndex, /import EntityNameLink from '\.\/EntityNameLink'/)
  assert.match(baseIndex, /\bEntityNameLink\b/)
  assert.match(baseIndex, /export type \{ EntityNameLinkProps \} from '\.\/EntityNameLink'/)
  assert.match(baseIndex, /JEntityNameLink:\s*EntityNameLink/)
  assert.match(componentIndex, /export \* from '\.\/base'/)
  assert.match(entry, /export \{ EntityNameLink \}/)
  assert.match(entry, /export type \{ EntityNameLinkProps \} from '\.\/EntityNameLink\.vue'/)
})

test('EntityNameLink keeps ink color unchanged on hover and sweeps exact-width underline left-to-right', () => {
  const sfc = readFileSync(resolve(coreRoot, 'src/components/base/EntityNameLink/EntityNameLink.vue'), 'utf8')

  // 文本颜色悬停/聚焦不跳色
  assert.match(sfc, /\.jl-entity-name-link:is\(:hover,\s*:focus-visible,\s*:active\)\s*\{\s*color:\s*var\(--shell-ink-1,/)
  // 内层标签 inline-block + ellipsis 保证下划线宽度严格贴合真实文案（含截断后可见宽度）
  assert.match(sfc, /\.jl-entity-name-link__label\s*\{[\s\S]*display:\s*inline-block;[\s\S]*text-overflow:\s*ellipsis;[\s\S]*white-space:\s*nowrap;/)
  // 左起展开下划线动效与降动效兼容
  assert.match(sfc, /\.jl-entity-name-link__label::after\s*\{[\s\S]*inset-inline:\s*0;[\s\S]*background:\s*currentColor;[\s\S]*transform:\s*scaleX\(0\);[\s\S]*transform-origin:\s*left center;/)
  assert.match(sfc, /\.jl-entity-name-link:not\(:disabled\):not\(\.is-disabled\):not\(\.is-static\):is\(:hover,\s*:focus-visible\)\s*\.jl-entity-name-link__label::after\s*\{\s*transform:\s*scaleX\(1\);/)
  assert.match(sfc, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.jl-entity-name-link__label::after\s*\{\s*transition:\s*none;/)
  // 语义标签与安全 rel
  assert.match(sfc, /if \(!props\.clickable\) return 'span'/)
  assert.match(sfc, /if \(props\.href && !props\.disabled\) return 'a'/)
  assert.match(sfc, /props\.target === '_blank' \? 'noopener noreferrer' : undefined/)
})
