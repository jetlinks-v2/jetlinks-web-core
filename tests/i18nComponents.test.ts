import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRenderer, defineComponent, nextTick, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { useI18nTextField } from '../src/components/I18n/hooks/useI18nTextField'
import { useI18nTextDialog } from '../src/components/I18n/hooks/useI18nTextDialog'
import type { I18nTextFieldProps, I18nTextDialogProps, I18nMessages } from '../src/components/I18n/types'
import zh from '../src/locales/lang/zh.json'
import en from '../src/locales/lang/en.json'
import ja from '../src/locales/lang/ja.json'
import { languageOptions } from '../src/locales/languages'

// 使用 Vue 的公开自定义渲染接口，为 composable 提供真实组件和 i18n 上下文。
const renderer = createRenderer<object, object>({
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  insert: () => {},
  remove: () => {},
  setText: () => {},
  setElementText: () => {},
  patchProp: () => {},
  parentNode: () => null,
  nextSibling: () => null,
})

function mountHook<T>(locale: string, setup: () => T) {
  let state: T | undefined
  const i18n = createI18n({ legacy: false, locale, fallbackLocale: 'zh', messages: { zh, en, ja }, missingWarn: false, fallbackWarn: false })
  const app = renderer.createApp(defineComponent({ setup() {
    state = setup()
    return () => null
  } }))
  app.use(i18n)
  app.mount({})
  assert.ok(state)
  return { state, i18n, unmount: () => app.unmount() }
}

function mountField(locale: string, field: string) {
  const original: I18nMessages = {
    [field]: { zh: '原值', en: 'Original', fr: 'Original français' },
    other: { zh: '其他字段' },
  }
  const props = reactive<I18nTextFieldProps>({ field, label: field, value: '原值', i18nMessages: original })
  const mounted = mountHook(locale, () => useI18nTextField(props, (event, value) => {
    if (event === 'update:value') props.value = value as string
    else props.i18nMessages = value as I18nMessages
  }))
  return { ...mounted, props, original }
}

for (const [locale, language] of [['zh-CN', 'zh'], ['en-US', 'en'], ['en_US', 'en']]) {
  for (const field of ['name', 'description']) {
    test(`${locale} ${field}: input, clear and dialog confirmation keep both bindings consistent`, () => {
      const mounted = mountField(locale, field)
      try {
        const { state, props, original } = mounted
        state.handleValueChange('  Edited  ')
        assert.equal(props.value, '  Edited  ')
        assert.equal(props.i18nMessages?.[field][language], 'Edited')
        assert.equal(props.i18nMessages?.[field].fr, 'Original français')
        assert.deepEqual(props.i18nMessages?.other, { zh: '其他字段' })
        assert.equal(original[field][language], language === 'zh' ? '原值' : 'Original')
        state.handleValueChange(undefined)
        assert.equal(props.value, '')
        assert.equal(props.i18nMessages?.[field][language], undefined)
        state.saveI18nMessages({ zh: '中文', en: 'English', fr: 'Français' })
        assert.equal(props.value, language === 'zh' ? '中文' : 'English')
        assert.deepEqual(props.i18nMessages?.other, { zh: '其他字段' })
        state.saveI18nMessages({ fr: 'Français' })
        assert.equal(props.value, '', 'standalone field clearing follows the merged translation contract')
        state.saveI18nMessages({ fr: 'Français' }, 'Explicit fallback')
        assert.equal(props.value, 'Explicit fallback')
      } finally {
        mounted.unmount()
      }
    })
  }
}

test('an empty field can be edited and the active locale is reactive', () => {
  const props = reactive<I18nTextFieldProps>({ field: 'name', label: 'Name' })
  const mounted = mountHook('zh-CN', () => useI18nTextField(props, (event, value) => {
    if (event === 'update:value') props.value = value as string
    else props.i18nMessages = value as I18nMessages
  }))
  try {
    mounted.state.handleValueChange('中文')
    mounted.i18n.global.locale.value = 'en'
    mounted.state.handleValueChange('English')
    assert.deepEqual(props.i18nMessages, { name: { zh: '中文', en: 'English' } })
    mounted.state.handleValueChange('   ')
    assert.deepEqual(props.i18nMessages, { name: { zh: '中文' } })
  } finally {
    mounted.unmount()
  }
})

test('standalone dialog isolates drafts, cancels without submitting and reinitializes on reopen', async () => {
  const props = reactive<I18nTextDialogProps>({ visible: true, title: 'Name', data: { en: 'Original' }, fallbackMessages: {}, displayValue: '中文', maxLength: 64 })
  const events: unknown[][] = []
  const mounted = mountHook('zh-CN', () => useI18nTextDialog(props, (...args) => { events.push(args) }))
  try {
    assert.deepEqual(mounted.state.formData, { en: 'Original' })
    assert.equal(mounted.state.activeLanguage.value, 'zh')
    mounted.state.formData.en = 'Unsaved'
    mounted.state.handleCancel()
    assert.deepEqual(events, [['update:visible', false]])
    assert.deepEqual(props.data, { en: 'Original' })
    props.visible = false
    await nextTick()
    props.data = { zh: 'New source', fr: 'Conservé' }
    props.visible = true
    await nextTick()
    assert.deepEqual(mounted.state.formData, { zh: 'New source', fr: 'Conservé' })
  } finally {
    mounted.unmount()
  }
})

test('dialog submits trimmed nonempty translations only after validation, preserving other languages', async () => {
  const props = reactive<I18nTextDialogProps>({ visible: true, title: 'Description', data: { zh: '  中文  ', en: 'Too long', fr: 'Français' }, maxLength: 8 })
  const events: unknown[][] = []
  const mounted = mountHook('zh', () => useI18nTextDialog(props, (...args) => { events.push(args) }))
  try {
    mounted.state.formData.en = 'Text exceeding limit'
    await mounted.state.handleOk()
    assert.equal(mounted.state.activeLanguage.value, 'en', 'validation reveals the language containing an error')
    assert.deepEqual(events, [], 'invalid form stays open without submitting')
    mounted.state.formData.en = ' '
    await mounted.state.handleOk()
    assert.deepEqual(events, [['confirm', { zh: '中文', fr: 'Français' }], ['update:visible', false]])
    assert.deepEqual(props.data, { zh: '  中文  ', en: 'Too long', fr: 'Français' })
  } finally {
    mounted.unmount()
  }
})

test('a confirmation publishes once per session and a reopened session owns its new draft', async () => {
  const props = reactive<I18nTextDialogProps>({ visible: true, title: 'Description', textarea: true, data: { zh: '原说明' } })
  const events: unknown[][] = []
  const mounted = mountHook('ja-JP', () => useI18nTextDialog(props, (...args) => { events.push(args) }))
  try {
    assert.equal(mounted.state.activeLanguage.value, 'ja')
    await mounted.state.handleOk()
    await mounted.state.handleOk()
    assert.equal(events.filter(event => event[0] === 'confirm').length, 1)
    props.visible = false
    await nextTick()
    props.data = { zh: '另一份草稿' }
    props.visible = true
    await nextTick()
    assert.equal(mounted.state.formData.zh, '另一份草稿')
    mounted.state.handleCancel()
    mounted.state.handleOk()
    assert.equal(events.filter(event => event[0] === 'confirm').length, 1)
  } finally {
    mounted.unmount()
  }
})

test('unmount invalidates a translation confirmation callback', async () => {
  const events: unknown[][] = []
  const mounted = mountHook('zh', () => useI18nTextDialog({ visible: true, title: 'Description', textarea: true }, (...args) => { events.push(args) }))
  mounted.unmount()
  await mounted.state.handleOk()
  assert.deepEqual(events, [])
})

test('disabled and readonly fields close translations and reject pending input callbacks', async () => {
  const props = reactive<I18nTextFieldProps>({ field: 'name', label: 'Name', value: 'Original' })
  const events: unknown[][] = []
  const mounted = mountHook('en', () => useI18nTextField(props, (...args) => { events.push(args) }))
  try {
    for (const flag of ['disabled', 'readonly'] as const) {
      mounted.state.visible.value = true
      props[flag] = true
      await nextTick()
      assert.equal(mounted.state.visible.value, false)
      mounted.state.handleValueChange('Late input')
      mounted.state.saveI18nMessages({ en: 'Late translation' })
      assert.deepEqual(events, [])
      props[flag] = false
      await nextTick()
    }
    mounted.state.visible.value = true
    props.field = 'description'
    await nextTick()
    assert.equal(mounted.state.visible.value, false)
    mounted.state.handleValueChange('Editable again')
    assert.equal(events.length, 2)
  } finally { mounted.unmount() }
})

test('core-only locales provide all labels and validation messages', () => {
  for (const { value: locale } of languageOptions) {
    const mounted = mountHook(locale, () => useI18nTextDialog({ visible: false, title: 'Name', maxLength: 64 }, () => {}))
    try {
      const { t } = mounted.i18n.global
      for (const key of ['configure', 'chinese', 'english', 'placeholder', 'maxLength', 'cancel', 'confirm', 'fallback']) {
        const code = `I18n.${key}`
        const value = t(code, { language: 'English', max: 64, value: '原文' })
        assert.notEqual(value, code)
        assert.ok(!value.includes('{max}') && !value.includes('{language}'))
      }
      assert.deepEqual(mounted.state.languages.value, languageOptions.map(({ value: code, label }) => ({ code, label })))
      assert.match(t('I18n.maxLength', { max:64 }), /64/)
      for (const key of ['Editable.save', 'Editable.cancel']) assert.notEqual(t(key), key)
    } finally {
      mounted.unmount()
    }
  }
})
