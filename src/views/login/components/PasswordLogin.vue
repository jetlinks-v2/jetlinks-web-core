<template>
  <div class="password-login">
    <!-- 回车和按钮统一走原生 submit，由 Form 校验后触发 finish。 -->
    <Form
      :model="formState"
      :rules="rules"
      layout="vertical"
      @finish="handleFinish"
    >
      <FormItem name="username">
        <div class="field-label-row">
          <label class="field-label" for="login-account-input">{{ t('Login.accountLabel') }}</label>
        </div>
        <Input
          id="login-account-input"
          v-model:value="formState.username"
          :placeholder="accountPlaceholder || t('Login.independentAccountPlaceholder')"
          :autofocus="autofocus"
          allow-clear
          :autocomplete="allowAutofill ? 'username' : 'off'"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          name="login-account"
          :data-lpignore="allowAutofill ? undefined : 'true'"
          :data-1p-ignore="allowAutofill ? undefined : 'true'"
          class="login-field-input"
        >
          <template #prefix>
            <AIcon class="login-prefix-icon" type="UserOutlined" aria-hidden="true" />
          </template>
        </Input>
      </FormItem>

      <FormItem name="password">
        <div class="field-label-row">
          <label class="field-label" for="login-password-input">{{ t('Login.passwordLabel') }}</label>
          <button
            v-if="showForgotPassword"
            type="button"
            class="forgot-password"
            :aria-expanded="forgotHintOpen"
            @click="forgotHintOpen = !forgotHintOpen"
          >
            {{ t('Login.forgotPasswordLink') }}
          </button>
        </div>
        <InputPassword
          id="login-password-input"
          v-model:value="formState.password"
          :placeholder="t('Login.passwordPlaceholder')"
          allow-clear
          :autocomplete="allowAutofill ? 'current-password' : 'new-password'"
          name="login-password"
          :data-lpignore="allowAutofill ? undefined : 'true'"
          :data-1p-ignore="allowAutofill ? undefined : 'true'"
          class="login-field-input"
          @keydown="handlePasswordKeyEvent"
          @keyup="handlePasswordKeyEvent"
          @blur="capsLockOn = false"
        >
          <template #prefix>
            <AIcon class="login-prefix-icon" type="LockOutlined" aria-hidden="true" />
          </template>
          <template v-if="capsLockOn" #suffix>
            <span class="caps-lock-pill">{{ t('Login.capsLockOn') }}</span>
          </template>
        </InputPassword>
      </FormItem>

      <!-- 就地恢复引导卡：不弹易消失的孤立 Toast，已开启验证码时提供一键切换入口。 -->
      <div v-if="showForgotPassword && forgotHintOpen" class="recovery-hint" role="note">
        <div class="recovery-hint__title">{{ t('Login.forgotPasswordTitle') }}</div>
        <div class="recovery-hint__body">{{ t('Login.forgotPasswordTip') }}</div>
        <div class="recovery-hint__actions">
          <button
            v-if="canSwitchToCode"
            type="button"
            class="recovery-hint__link"
            @click="handleSwitchToCode"
          >
            {{ t('Login.forgotPasswordCodeAction') }}
          </button>
          <button
            type="button"
            class="recovery-hint__dismiss"
            @click="forgotHintOpen = false"
          >
            {{ t('Login.collapseAction') }}
          </button>
        </div>
      </div>

      <!-- 图形验证码：独立双块同高排布，纯白容器与后端白底 130×30 PNG 无缝融合。 -->
      <FormItem v-if="image" name="verifyCode">
        <div class="field-label-row">
          <label class="field-label" for="login-verify-code-input">{{ t('Login.verifyCodeLabel') }}</label>
        </div>
        <div class="captcha-input-row">
          <Input
            id="login-verify-code-input"
            v-model:value="formState.verifyCode"
            :placeholder="t('Login.verifyCodePlaceholder')"
            allow-clear
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            inputmode="text"
            :maxlength="64"
            spellcheck="false"
            name="login-verify-code"
            data-lpignore="true"
            data-1p-ignore="true"
            class="login-field-input captcha-input-row__input"
          />
          <button
            type="button"
            class="captcha-image-button"
            :title="t('Login.refreshCaptchaAria')"
            :aria-label="t('Login.refreshCaptchaAria')"
            @click="getCode"
          >
            <img :src="image" alt="" class="captcha-image-button__img" />
            <span class="captcha-image-button__refresh" aria-hidden="true">{{ t('Login.refreshCaptcha') }}</span>
          </button>
        </div>
      </FormItem>

      <div
        v-if="showRememberMe || $slots.actions"
        class="form-actions"
        :class="{ 'form-actions--end': !showRememberMe }"
      >
        <Checkbox v-if="showRememberMe" v-model:checked="formState.remember">{{ rememberText || t('Login.rememberMe') }}</Checkbox>
        <slot name="actions" />
      </div>

      <FormItem class="submit-form-item" :class="{ 'submit-form-item--no-actions': !showRememberMe && !$slots.actions }">
        <Button
          type="primary"
          html-type="submit"
          block
          size="large"
          :loading="loading"
          class="submit-button"
        >
          {{ loading ? t('Login.loggingIn') : t('Login.loginButton') }}
        </Button>
      </FormItem>
    </Form>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Form, FormItem, Input, InputPassword, Checkbox, Button } from 'ant-design-vue'
import type { Rule } from 'ant-design-vue/es/form'
import type { PasswordLoginValues } from '../utils/identity'
import i18n from '@jetlinks-web-core/locales'

const t = i18n.global.t

const props = withDefaults(
  defineProps<{
    loading?: boolean
    image?: string
    canSwitchToCode?: boolean
    accountPlaceholder?: string
    rememberText?: string
    allowAutofill?: boolean
    autofocus?: boolean
    showForgotPassword?: boolean
    showRememberMe?: boolean
  }>(),
  {
    loading: false,
    image: undefined,
    canSwitchToCode: false,
    showForgotPassword: true,
    showRememberMe: true,
  },
)

defineSlots<{ actions?: () => unknown }>()

const emit = defineEmits<{
  (e: 'submit', values: PasswordLoginValues): void
  (e: 'getCode'): void
  (e: 'switchCode'): void
}>()

const capsLockOn = ref(false)
const forgotHintOpen = ref(false)

const formState = reactive<PasswordLoginValues>({
  username: '',
  password: '',
  remember: true,
  verifyCode: undefined,
})

const rules = computed<Record<string, Rule[]>>(() => ({
  username: [{ required: true, message: t('Login.accountRequired'), trigger: 'blur' }],
  password: [{ required: true, message: t('Login.passwordRequired'), trigger: 'blur' }],
  verifyCode: [{ required: true, message: t('Login.verifyCodeRequired'), trigger: 'blur' }],
}))

const handlePasswordKeyEvent = (event: KeyboardEvent) => {
  if (typeof event.getModifierState === 'function') {
    capsLockOn.value = event.getModifierState('CapsLock')
  }
}

const handleFinish = () => {
  emit('submit', { ...formState, remember: props.showRememberMe ? formState.remember : true })
}

const getCode = () => {
  emit('getCode')
}

const handleSwitchToCode = () => {
  forgotHintOpen.value = false
  emit('switchCode')
}

watch(() => props.image, () => {
  formState.verifyCode = undefined
})

watch(() => props.showForgotPassword, (visible) => {
  if (!visible) {
    forgotHintOpen.value = false
  }
})
</script>

<style scoped lang="less" src="./PasswordLogin.less"></style>
