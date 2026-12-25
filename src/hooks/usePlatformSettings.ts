import { getFileReadUrl } from '@jetlinks-web-core/services/file-address'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { componentsRegistry } from '@jetlinks-web-core/utils/components-registry'
import { resolvePublicAssetUrl } from '@jetlinks-web-core/utils/public-asset'
import { resolveLoginBackground } from '@jetlinks-web-core/utils/login-background'
import { BASIS_FORM_MODULE_CODE, BASIS_FORM_PAGE_CODE, resolveBasisFormFieldActions } from '../components/PlatformSettings/fieldRegistry'
import { mergeSettingsPatch, sameSettingValue, settingsFieldScopes, toSettingsModel, validateSettings, visibleSettingsKeys } from '../components/PlatformSettings/model'
import type { PlatformSettingKey, PlatformSettingsErrors, PlatformSettingsMode, PlatformSettingsPatch, PlatformSettingsScopes, PlatformSettingsSource, PlatformSettingsSubmit } from '../components/PlatformSettings/types'

/** Shared state owns drafts and persistence; the page injects the current deployment's configuration source. */
export function usePlatformSettings(
  source: PlatformSettingsSource,
  mode: PlatformSettingsMode,
  canEdit: () => boolean = () => true,
  canConfigureLanguages: () => boolean = () => false,
) {
  const { t } = useI18n()
  const baseUrl = `${window.location.origin}/api`
  const empty: PlatformSettingsScopes = { front: {}, amap: {}, paths: {} }
  const scopes = ref<PlatformSettingsScopes>(empty)
  const saved = ref(toSettingsModel(empty, baseUrl))
  const model = reactive(toSettingsModel(empty, baseUrl))
  const errors = ref<PlatformSettingsErrors>({})
  const loading = ref(true)
  const busy = ref(false)
  const error = ref('')
  const warning = ref('')
  let alive = true
  onBeforeUnmount(() => { alive = false })
  const hidden = computed(() => {
    const fields = resolveBasisFormFieldActions(componentsRegistry.getRegistry(`${BASIS_FORM_PAGE_CODE}:${BASIS_FORM_MODULE_CODE}`))
      .filter(item => item.mode === 'hide').map(item => String(item.target))
    if (!canConfigureLanguages()) fields.push('languages')
    return fields
  })
  const keys = computed(() => visibleSettingsKeys(hidden.value))
  // 身份晚于配置加载时，新开放的字段回显已保存值，不覆盖其他字段的草稿。
  watch(keys, (current, previous) => {
    for (const key of current) {
      if (!previous.includes(key)) Object.assign(model, { [key]: saved.value[key] })
    }
    for (const key of Object.keys(errors.value) as PlatformSettingKey[]) {
      if (!current.includes(key)) delete errors.value[key]
    }
  }, { flush: 'sync' })
  const disabled = computed(() => !canEdit())
  const assets = computed(() => ({
    logo: getFileReadUrl(resolvePublicAssetUrl(model.logo || 'images/login/logo.png')),
    ico: getFileReadUrl(resolvePublicAssetUrl(model.ico || model.logo || 'favicon.ico')),
    background: hidden.value.includes('background') ? '' : resolveLoginBackground(model.background).preview,
  }))

  function change(patch: PlatformSettingsPatch) {
    // 写入互斥由 persist 控制；另一块写入期间仍须接收已经开始的图片上传结果。
    if (disabled.value) return
    for (const key of Object.keys(patch) as PlatformSettingKey[]) {
      if (keys.value.includes(key)) Object.assign(model, { [key]: patch[key] })
      delete errors.value[key]
    }
  }

  async function load(preserveDraft = false) {
    error.value = ''
    loading.value = !preserveDraft
    try {
      const data = await source.load()
      if (!alive) return false
      const next = toSettingsModel(data, baseUrl)
      for (const key of keys.value) {
        if (!preserveDraft || sameSettingValue(model[key], saved.value[key])) Object.assign(model, { [key]: next[key] })
      }
      scopes.value = data
      saved.value = next
      warning.value = ''
      return true
    } catch {
      if (alive) {
        if (preserveDraft) warning.value = t('PlatformSettings.refreshFailed')
        else error.value = t('PlatformSettings.loadFailed')
      }
      return false
    } finally { if (alive) loading.value = false }
  }

  const persist: PlatformSettingsSubmit = async patch => {
    if (busy.value || loading.value || error.value || disabled.value) return { ok: false, error: t('PlatformSettings.saveFailed') }
    const allowed = Object.fromEntries(Object.entries(patch).filter(([key]) => keys.value.includes(key as PlatformSettingKey)
      && (key !== 'languages' || !sameSettingValue(patch.languages ?? [], saved.value.languages)))) as PlatformSettingsPatch
    const changedKeys = Object.keys(allowed) as PlatformSettingKey[]
    const next = { ...(mode === 'detail' ? saved.value : model), ...allowed }
    const validation = validateSettings(next, changedKeys, t)
    // 只更新本次提交字段的错误，保留另一编辑区块的校验结果。
    for (const key of changedKeys) delete errors.value[key]
    Object.assign(errors.value, validation)
    if (Object.keys(validation).length) return { ok: false, error: Object.values(validation)[0] }
    Object.assign(model, allowed)
    if (mode === 'form') return { ok: true }
    return write(allowed)
  }

  async function write(patch: PlatformSettingsPatch) {
    if (!Object.keys(patch).length) return { ok: true }
    busy.value = true
    const merged = mergeSettingsPatch(scopes.value, patch)
    try {
      const response = await source.save(merged.payload)
      if (!response.success) throw new Error('save')
      if (!alive) return { ok: true }
      scopes.value = merged.scopes
      saved.value = { ...saved.value, ...patch }
      source.onSaved?.(patch)
      // A successful write remains successful if its subsequent read fails; never encourage duplicate writes.
      await load(true)
      return { ok: true }
    } catch {
      return { ok: false, error: t('PlatformSettings.saveFailed') }
    } finally { if (alive) busy.value = false }
  }

  async function submitAll() {
    if (busy.value || loading.value || error.value || disabled.value) return false
    errors.value = validateSettings(model, keys.value, t)
    if (Object.keys(errors.value).length) return false
    // 不将未编辑的空语言列表写入首次初始化的 front 配置。
    const patch = Object.fromEntries(keys.value.filter(key => !sameSettingValue(model[key], saved.value[key])
      || (key !== 'languages' && scopes.value[settingsFieldScopes[key]][key] === undefined))
      .map(key => [key, model[key]])) as PlatformSettingsPatch
    const result = await write(patch)
    return result.ok
  }

  async function reload() {
    if (busy.value || loading.value) return false
    busy.value = true
    try { return await load(!error.value) }
    finally { if (alive) busy.value = false }
  }

  onMounted(() => { void load() })
  return { model, saved, errors, loading, busy, error, warning, hidden, assets, disabled, change, persist, submitAll, reload }
}
