import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const testsDir = dirname(fileURLToPath(import.meta.url))
const coreRoot = dirname(testsDir)
const runtimeUiRoot = dirname(coreRoot)

const ACTIVE_MODULES = [
  'jetlinks-web-core',
  'authentication-manager-ui',
  'device-manager-ui',
  'jetlinks-media-ui',
  'rule-engine-manager-ui',
  'notify-manager-ui',
  'jetlinks-ai-ui',
  'jetlinks-ai-agent-ui',
  'jetlinks-knowledge-ui',
  'jetlinks-function-ui',
  'edge-master-ui',
  'jetlinks-space-ui',
  'saas-runtime-ui',
  'visualization-manager-ui',
  'visualization-designer-ui',
  'visualization-model-ui',
  'visualization-report-ui',
  'visualization-resources',
  'data-collector-ui',
  'datasource-manager-ui',
  'network-card-manager-ui',
]

const COMPLETE_PARITY_MODULES = [
  'jetlinks-web-core',
  'authentication-manager-ui',
  'jetlinks-knowledge-ui',
  'jetlinks-function-ui',
  'notify-manager-ui',
  'edge-master-ui',
  'jetlinks-space-ui',
  'saas-runtime-ui',
]

const EN_FORBIDDEN = [
  ['Physical model', /\bphysical model\b/i],
  ['passageway', /\bpassageway\b/i],
  ['give an alarm', /\bgive an alarm\b/i],
  ['Follow account', /\bfollow account\b/i],
  ['Article data', /\barticle data\b/i],
  ['Articles {', /Articles\s*\{/],
  ['Belonging products', /\bbelonging products?\b/i],
]

const JA_FORBIDDEN = [
  ['Chinese fullwidth comma/semicolon', /[，；]/],
  ['物聯/視聯', /物聯|視聯/],
  ['物理モデル/物モデル', /物理モデル|物モデル/],
  ['廃棄を識別', /廃棄を識別/],
  ['再判定の積み残', /再判定の積み残/],
  ['チャネル (use チャンネル)', /チャネル/],
  ['プロダクト (use 製品)', /プロダクト/],
]

function localeDir(mod) {
  return mod === 'jetlinks-web-core'
    ? join(coreRoot, 'src', 'locales', 'lang')
    : join(runtimeUiRoot, 'modules', mod, 'locales', 'lang')
}

function flatten(obj, prefix = '', out = {}) {
  if (!obj || typeof obj !== 'object') return out
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      flatten(v, next, out)
    } else if (typeof v === 'string') {
      out[next] = v
    }
  }
  return out
}

function readLocale(mod, lang) {
  const file = join(localeDir(mod), `${lang}.json`)
  if (!existsSync(file)) return null
  return flatten(JSON.parse(readFileSync(file, 'utf8')))
}

test('all active runtime-ui locale bundles parse cleanly and pass EN/JA glossary quality gates', () => {
  const failures = []
  for (const mod of ACTIVE_MODULES) {
    const en = readLocale(mod, 'en')
    const ja = readLocale(mod, 'ja')
    if (en) {
      for (const [key, val] of Object.entries(en)) {
        for (const [label, regex] of EN_FORBIDDEN) {
          if (regex.test(val)) failures.push(`EN [${mod}] ${label}: ${key} => ${JSON.stringify(val)}`)
        }
      }
    }
    if (ja) {
      for (const [key, val] of Object.entries(ja)) {
        for (const [label, regex] of JA_FORBIDDEN) {
          if (regex.test(val)) failures.push(`JA [${mod}] ${label}: ${key} => ${JSON.stringify(val)}`)
        }
      }
    }
  }
  assert.deepEqual(failures, [], `Found forbidden locale strings:\n${failures.slice(0, 20).join('\n')}`)
})

test('core and completed modules maintain full zh/en/ja key parity', () => {
  const missing = []
  for (const mod of COMPLETE_PARITY_MODULES) {
    const zh = readLocale(mod, 'zh')
    const en = readLocale(mod, 'en')
    const ja = readLocale(mod, 'ja')
    assert.ok(zh && en && ja, `Missing zh/en/ja bundle in ${mod}`)
    for (const key of Object.keys(zh)) {
      if (!(key in en)) missing.push(`EN missing [${mod}] ${key}`)
      if (!(key in ja)) missing.push(`JA missing [${mod}] ${key}`)
    }
  }
  assert.deepEqual(missing, [], `Missing locale keys:\n${missing.slice(0, 20).join('\n')}`)
})

test('visualization-manager-ui EN workspace keys are not corrupted and jetlinks-media-ui EN has no empty strings', () => {
  const vizEn = readLocale('visualization-manager-ui', 'en')
  if (vizEn) {
    const corrupted = Object.entries(vizEn)
      .filter(([k, v]) => k.startsWith('Visualization.workspace.auto.') && (/[，。、「」“”：；]/.test(v) || (v.trim() && !/[A-Za-z]/.test(v))))
    assert.deepEqual(corrupted, [], `Corrupted visualization EN keys: ${corrupted.slice(0, 10).map(([k]) => k).join(', ')}`)
  }
  const mediaZh = readLocale('jetlinks-media-ui', 'zh')
  const mediaEn = readLocale('jetlinks-media-ui', 'en')
  if (mediaZh && mediaEn) {
    const emptyEn = Object.entries(mediaEn).filter(([k, v]) => v === '' && mediaZh[k])
    assert.deepEqual(emptyEn, [], `Empty media EN keys: ${emptyEn.slice(0, 10).map(([k]) => k).join(', ')}`)
  }
})

test('core App.vue and useRuntimeLanguageMenu.ts preserve global i18n safeguards', () => {
  const appSource = readFileSync(join(coreRoot, 'src', 'App.vue'), 'utf8')
  assert.match(appSource, /:auto-insert-space-in-button="componentLanguage === 'zh'"/)
  assert.match(appSource, /Items \{0\} - \{1\} \/ Total /)

  const hookSource = readFileSync(join(coreRoot, 'src', 'layout', 'hooks', 'useRuntimeLanguageMenu.ts'), 'utf8')
  assert.match(hookSource, /BUILT_IN_STALL_TIMEOUT_MS/)
  assert.match(hookSource, /waitBuiltInPreparation/)
})
