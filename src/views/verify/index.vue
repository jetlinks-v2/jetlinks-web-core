<template>
  <Modal
    v-model:open="visible"
    :title="type === 'captcha' ? undefined : title"
    :maskClosable="isAutoSubmitCaptcha"
    :closable="type !== 'captcha' && !isSubmitting"
    :keyboard="!isSubmitting"
    :width="type === 'captcha' ? captchaModalWidth : type === 'identity' ? 440 : modalWidth"
    :centered="type === 'captcha' || type === 'identity'"
    :wrapClassName="modalWrapClassName"
    :footer="modalFooter"
    @cancel="onCancel"
    @ok="onSubmit"
    :okButtonProps="{ loading: isSubmitting, disabled: submitDisabled }"
    :cancelButtonProps="{ disabled: isSubmitting }"
    :okText="submitText"
    :cancelText="t('verify.cancel')"
  >
    <!-- 验证码 -->
    <template v-if="type === 'captcha' && captchaConfig">
      <div v-if="isAltchaCaptcha && captchaConfig.altcha" class="captcha-verification-panel captcha-verification-panel--altcha">
        <div class="captcha-verification-panel__content">
          <AltchaCaptcha
            :config="captchaConfig.altcha"
            :open="visible"
            :verify-key="props.verifyResult.key"
            @success="onAltchaCaptchaSuccess"
            @fail="onAltchaCaptchaFail"
            @expired="onAltchaCaptchaExpired"
          />
        </div>
        <div
          class="captcha-verification-panel__icon"
          role="img"
          :aria-label="t('verify.securityTitle')"
        >
          <SafetyCertificateOutlined />
          <span>{{ t('verify.securityTitle') }}</span>
        </div>
      </div>
      <Form v-else-if="captchaConfig.type === 'image'" ref="formRef" class="image-captcha" layout="vertical" :model="captchaForm" :rules="captchaRules">
        <FormItem :label="t('verify.captchaLabel')" name="verifyCode">
          <Input
            ref="captchaInputRef"
            v-model:value="captchaForm.verifyCode"
            size="large"
            :placeholder="t('verify.captchaPlaceholder')"
            :maxlength="64"
            autocomplete="off"
            @keyup.enter="onSubmit"
          >
            <template #suffix>
              <span class="captcha-suffix" @click="loadCaptchaImage">
                <img
                  v-if="captchaImage"
                  :src="captchaImage"
                  class="captcha-img"
                />
                <span v-else class="captcha-loading">{{ t('verify.loading') }}</span>
              </span>
            </template>
          </Input>
        </FormItem>
      </Form>
      <div v-else-if="isTianaiCaptcha" class="tianai-captcha">
        <Captcha
          :key="captchaRenderKey"
          :showDialog="false"
          :open="visible"
          :config="captchaConfig.tianai"
          @success="onTianaiCaptchaSuccess"
          @fail="onTianaiCaptchaFail"
          @imageWidth="onCaptchaImageWidth"
        />
      </div>
    </template>

    <!-- 身份验证 -->
    <IdentityVerifyPanel
      v-else-if="type === 'identity'"
      ref="identityPanelRef"
      :loading-identities="identityVerify.loadingIdentities.value"
      :load-error="identityVerify.loadError.value"
      :is-empty="identityVerify.isEmpty.value"
      :identity-options="identityVerify.identityOptions.value"
      :selected-identity="identityVerify.selectedIdentity.value"
      :has-multiple-identities="identityVerify.hasMultipleIdentities.value"
      :is-mobile-provider="identityVerify.isMobileProvider.value"
      :form-state="identityVerify.formState"
      :sending-code="identityVerify.sendingCode.value"
      :busy="identityVerify.busy.value"
      :countdown="identityVerify.countdown.value"
      :code-input-disabled="identityVerify.codeInputDisabled.value"
      :can-send-code="identityVerify.canSendCode.value"
      :send-button-text="identityVerify.sendButtonText.value"
      :sent-target-display="identityVerify.sentTargetDisplay.value"
      :phone-changed-after-send="identityVerify.phoneChangedAfterSend.value"
      :feedback-error="identityVerify.feedbackError.value"
      @retry-load="identityVerify.loadIdentities"
      @bind-identity="identityVerify.goToBindIdentity"
      @identity-change="identityVerify.handleIdentityChange"
      @phone-input="identityVerify.handlePhoneInputChange"
      @code-input="identityVerify.handleCodeInputChange"
      @send-code="identityVerify.sendCode"
      @submit="onSubmit"
    />
  </Modal>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { SafetyCertificateOutlined } from '@ant-design/icons-vue'
import { Modal, Form, FormItem, Input } from 'ant-design-vue'
import type { FormInstance } from 'ant-design-vue'
import {
  getVerifyCaptchaConfig,
  getVerifyCaptchaImage,
  confirmCaptcha,
  isValidAltchaCaptchaProof,
} from '@jetlinks-web-core/api/verify'
import type { AltchaCaptchaConfig, AltchaCaptchaProof, VerifyRequiredResult } from '@jetlinks-web-core/api/verify'
import i18n from '@jetlinks-web-core/locales'
import Captcha from '@jetlinks-web-core/components/Captcha'
import AltchaCaptcha from '@jetlinks-web-core/components/AltchaCaptcha/index.vue'
import IdentityVerifyPanel from './IdentityVerifyPanel.vue'
import { useIdentityVerify } from './useIdentityVerify'

const { t } = i18n.global

const props = defineProps<{
  verifyResult: VerifyRequiredResult
}>()

const emit = defineEmits<{
  success: [payload: { key: string; token: string; disposable: boolean }]
  cancel: []
}>()

const visible = ref(true)
const type = computed(() => props.verifyResult?.type ?? 'captcha')
const title = computed(() =>
  type.value === 'captcha' ? t('verify.titleCaptcha') : t('verify.titleIdentity')
)
const submitText = computed(() =>
  type.value === 'captcha' ? t('verify.submit') : t('verify.confirm')
)

const formRef = ref<FormInstance>()
const captchaInputRef = ref<{ focus?: () => void }>()
const identityPanelRef = ref<InstanceType<typeof IdentityVerifyPanel>>()
const submitting = ref(false)
const modalWidth = ref(448)

const captchaForm = reactive({
  verifyCode: '',
  imageKey: '',
})
const captchaImage = ref('')
const captchaConfig = ref<{ type?: string; tianai?: Record<string, unknown>; altcha?: AltchaCaptchaConfig } | null>(null)
const tianaiCaptchaId = ref('')
const altchaProof = ref<AltchaCaptchaProof>()
const captchaRenderKey = ref(0)

const captchaRules = {
  verifyCode: [{ required: true, message: t('verify.verifyCodeRequired') }],
}

const identityVerify = useIdentityVerify({
  getVerifyKey: () => props.verifyResult.key,
  onCodeSent: () => {
    nextTick(() => {
      identityPanelRef.value?.focusCodeInput()
    })
  },
  onBindClose: () => {
    visible.value = false
    emit('cancel')
  },
})

const isTianaiCaptcha = computed(() => captchaConfig.value?.type === 'tianai')
const isAltchaCaptcha = computed(() => captchaConfig.value?.type === 'altcha')
const captchaModalWidth = computed(() =>
  isAltchaCaptcha.value
    ? 'fit-content'
    : isTianaiCaptcha.value
    ? `min(${modalWidth.value}px, calc(100vw - 32px))`
    : captchaConfig.value?.type === 'image'
    ? 'min(400px, calc(100vw - 32px))'
    : modalWidth.value
)
const isAutoSubmitCaptcha = computed(() => type.value === 'captcha' && (isTianaiCaptcha.value || isAltchaCaptcha.value))
const modalWrapClassName = computed(() => {
  if (isAltchaCaptcha.value) return 'altcha-verification-modal'
  if (captchaConfig.value?.type === 'image') return 'image-captcha-modal'
  if (type.value === 'identity') return 'identity-verification-modal'
  return undefined
})
const modalFooter = computed(() => {
  if (isAutoSubmitCaptcha.value) return null
  if (type.value === 'identity' && !identityVerify.isReady.value) return null
  return undefined
})
const isSubmitting = computed(() =>
  type.value === 'identity' ? identityVerify.submitting.value : submitting.value
)
const submitDisabled = computed(() => {
  if (type.value === 'identity') {
    return !identityVerify.canConfirm.value
  }
  if (type.value !== 'captcha') return false
  if (isTianaiCaptcha.value) return !tianaiCaptchaId.value
  if (isAltchaCaptcha.value) return !altchaProof.value
  return false
})

async function loadCaptchaImage() {
  try {
    const res = await getVerifyCaptchaImage()
    const data = res?.result ?? res
    if (data?.base64) {
      captchaImage.value = data.base64
      captchaForm.imageKey = data.key ?? ''
    }
  } catch {
    captchaImage.value = ''
  }
}

async function loadCaptchaConfig() {
  try {
    const res = await getVerifyCaptchaConfig()
    const data = res?.result ?? res
    captchaConfig.value = data ?? null
    tianaiCaptchaId.value = ''
    altchaProof.value = undefined
    if (data?.type === 'image') {
      await loadCaptchaImage()
    } else if (data?.type === 'tianai') {
      captchaRenderKey.value += 1
    }
  } catch {
    captchaConfig.value = null
    tianaiCaptchaId.value = ''
    altchaProof.value = undefined
  }
}

function getTianaiCaptchaId(value: unknown) {
  if (typeof value === 'string') {
    return value
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    const id = record.id ?? record.captchaId ?? record['captcha-id']
    return typeof id === 'string' ? id : ''
  }
  return ''
}

function onTianaiCaptchaSuccess(value: unknown) {
  if (submitting.value) {
    return
  }
  const captchaId = getTianaiCaptchaId(value)
  if (!captchaId) {
    tianaiCaptchaId.value = ''
    captchaRenderKey.value += 1
    return
  }
  tianaiCaptchaId.value = captchaId
  onSubmit().catch(() => undefined)
}

function onTianaiCaptchaFail() {
  tianaiCaptchaId.value = ''
}

function onAltchaCaptchaSuccess(proof: AltchaCaptchaProof) {
  if (submitting.value) return
  altchaProof.value = proof
  onSubmit().catch(() => undefined)
}

function onAltchaCaptchaFail(error: Error) {
  altchaProof.value = undefined
  console.error(error)
}

function onAltchaCaptchaExpired() {
  altchaProof.value = undefined
}

function onCaptchaImageWidth(width: number) {
  modalWidth.value = width + 48
}

async function emitVerifiedSuccess(token: string) {
  visible.value = false
  await nextTick()
  emit('success', {
    key: props.verifyResult.key,
    token,
    disposable: props.verifyResult.disposable,
  })
}

async function submitIdentity() {
  if (!identityVerify.canConfirm.value) return
  const valid = await identityPanelRef.value?.validateForm()
  if (!valid) return

  const token = await identityVerify.confirm()
  if (token) {
    await emitVerifiedSuccess(token)
    return
  }
  if (identityVerify.hasActiveValidation.value) {
    nextTick(() => {
      identityPanelRef.value?.focusCodeInput(true)
    })
  }
}

async function submitCaptcha() {
  if (submitting.value) return
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  submitting.value = true
  try {
    const provider = captchaConfig.value?.type
    if (!provider) {
      throw new Error('Captcha provider is unavailable')
    }
    if (provider === 'tianai' && !tianaiCaptchaId.value) {
      submitting.value = false
      return
    }
    let params: Record<string, unknown>
    if (provider === 'tianai') {
      params = { 'captcha-id': tianaiCaptchaId.value }
    } else if (provider === 'altcha') {
      const proof = altchaProof.value
      if (!isValidAltchaCaptchaProof(proof)) {
        altchaProof.value = undefined
        submitting.value = false
        return
      }
      params = { proof: proof.proof.trim() }
    } else if (provider === 'image') {
      params = {
        verifyKey: captchaForm.imageKey,
        verifyCode: captchaForm.verifyCode,
      }
    } else {
      throw new Error(`Unsupported captcha provider: ${provider}`)
    }
    const res = await confirmCaptcha({
      key: props.verifyResult.key,
      provider,
      params,
    })
    const token = (res?.result ?? (res as unknown as { token?: string }))?.token
    if (token) {
      await emitVerifiedSuccess(token)
    }
  } catch (e) {
    console.error(e)
    if (isTianaiCaptcha.value) {
      tianaiCaptchaId.value = ''
      captchaRenderKey.value += 1
    } else if (isAltchaCaptcha.value) {
      altchaProof.value = undefined
    } else {
      captchaForm.verifyCode = ''
      await loadCaptchaImage()
    }
    submitting.value = false
    return Promise.reject(e)
  }
  submitting.value = false
}

async function onSubmit() {
  if (type.value === 'identity') {
    await submitIdentity()
    return
  }
  await submitCaptcha()
}

async function onCancel() {
  if (isSubmitting.value) return
  visible.value = false
  await nextTick()
  emit('cancel')
}

watch(
  () => props.verifyResult,
  (val) => {
    if (!val) return
    if (val.type === 'captcha') {
      loadCaptchaConfig()
    } else {
      identityVerify.loadIdentities().then(() => {
        if (visible.value && identityVerify.hasActiveValidation.value) {
          nextTick(() => {
            identityPanelRef.value?.focusCodeInput()
          })
        }
      })
    }
  },
  { immediate: true }
)

watch(
  () => visible.value,
  (val) => {
    if (!val) return
    nextTick(() => {
      if (type.value === 'captcha' && captchaConfig.value?.type === 'image') {
        captchaInputRef.value?.focus?.()
      } else if (type.value === 'identity' && identityVerify.hasActiveValidation.value) {
        identityPanelRef.value?.focusCodeInput()
      }
    })
  }
)
</script>

<style scoped lang="less">
.captcha-suffix {
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  height: 2rem;
  padding-left: var(--space-2);
  border-left: 1px solid var(--line);
}
.captcha-img {
  height: 2rem;
  width: 8.125rem;
  object-fit: contain;
  display: block;
}
.captcha-loading {
  font-size: var(--fs-12);
  color: var(--text-color-secondary);
}
.image-captcha {
  padding-top: var(--space-2);
}
.image-captcha :deep(.ant-form-item) {
  margin-bottom: 0;
}
.captcha-verification-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-4);
}
.captcha-verification-panel--altcha {
  box-sizing: border-box;
  min-height: 5.375rem;
  padding: var(--space-3) var(--space-4);
}
.captcha-verification-panel__icon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-1);
  min-width: 3rem;
  color: var(--text-color-secondary);
  font-size: var(--fs-12);
  white-space: nowrap;
}
.captcha-verification-panel__icon :deep(.anticon) {
  font-size: var(--fs-24);
}
.captcha-verification-panel__content {
  width: 100%;
  min-width: 0;
}
.captcha-verification-panel :deep(.altcha-captcha) {
  --altcha-border-width: 0;
  --altcha-color-base: transparent;
  --altcha-max-width: 100%;
  --altcha-padding: 0;
  --altcha-checkbox-size: 24px;
  font-size: var(--fs-14);
}
.captcha-verification-panel :deep(.altcha-checkbox-wrap label) {
  white-space: nowrap;
}
:global(.altcha-verification-modal .ant-modal) {
  min-width: min(22.5rem, calc(100vw - 3rem));
  max-width: calc(100vw - 3rem);
}
:global(.altcha-verification-modal .ant-modal-content) {
  background: var(--bg-2);
  border: 1px solid var(--line);
  border-radius: var(--r-2) !important;
}
:global(.altcha-verification-modal .ant-modal-body) {
  padding: 0 !important;
}
@media (max-width: 30rem) {
  .captcha-verification-panel__icon,
  .captcha-verification-panel :deep(.altcha-checkbox-wrap label) {
    white-space: normal;
  }
}
:global(.image-captcha-modal .ant-modal-content .ant-modal-footer) {
  margin-top: 0;
  padding: var(--space-2) var(--space-6) var(--space-4);
  box-shadow: none;
}
:global(.identity-verification-modal .ant-modal-body) {
  overscroll-behavior: contain;
}
:global(.identity-verification-modal .ant-modal-content .ant-modal-footer) {
  margin-top: 0;
  padding: var(--space-3) var(--space-6) var(--space-5);
}
</style>
