<template>
    <a-modal
        open
        :title="$t(isResetMode ? 'EditPassword.index.010161-0' : 'AccountInfo.editPassword')"
        :width="480"
        centered
        :confirmLoading="loading"
        @cancel="emits('close')"
    >
                <a-typography-paragraph v-if="!isResetMode" type="secondary">{{ $t('EditPassword.prototype.changeHint') }}</a-typography-paragraph>
                <a-form :model="form" layout="vertical" ref="formRef">
                    <a-form-item
                        :label="$t('EditPassword.index.010161-4')"
                        name="oldPassword"
                        v-if="!isResetMode"
                        :rules="isResetMode ? [] : [
                            { required: true, message: $t('EditPassword.index.010161-5') },
                            { validator: checkMethods.old, trigger: 'blur' },
                        ]"
                    >
                        <a-input-password
                            v-model:value="form.oldPassword"
                            :placeholder="$t('EditPassword.index.010161-5')"
                            autocomplete="current-password"
                        />
                    </a-form-item>
                    <a-form-item
                        :label="$t('EditPassword.index.010161-6')"
                        name="newPassword"
                        :extra="$t('EditPassword.prototype.passwordHint')"
                        :rules="[
                            { required: true, message: $t('EditPassword.index.010161-7') },
                            { validator: checkMethods.new, trigger: 'blur' },
                        ]"
                    >
                        <a-input-password
                            v-model:value="form.newPassword"
                            :placeholder="$t('EditPassword.index.010161-7')"
                        />
                    </a-form-item>
                    <a-form-item
                        :label="$t('EditPassword.index.010161-8')"
                        name="confirmPassword"
                        :style="{ marginBottom: 0 }"
                        :rules="[
                            { required: true, message: $t('EditPassword.index.010161-9') },
                            {
                                validator: checkMethods.confirm,
                                trigger: 'blur',
                            },
                        ]"
                    >
                        <a-input-password
                            v-model:value="form.confirmPassword"
                            :placeholder="$t('EditPassword.index.010161-9')"
                        />
                    </a-form-item>
                </a-form>
        <template #footer>
            <a-button :disabled="loading" @click="emits('close')">{{ $t('EditPassword.index.010161-10') }}</a-button>
            <a-button type="primary" :loading="loading" @click="handleOk">{{ $t(isResetMode ? 'EditPassword.index.010161-13' : 'EditPassword.prototype.confirmChange') }}</a-button>
        </template>
    </a-modal>
</template>

<script setup lang="ts">
import { onUnmounted } from 'vue'
import {
    updateMepsd_api,
    resetPassword_api,
} from '@jetlinks-web-core/api/account/center';
import { useUserStore } from '@jetlinks-web-core/store/user'
import { getToken } from '../../../../../utils/shared/storage'
import { usePasswordValidation } from './usePasswordValidation'
import { onlyMessage } from "@jetlinks-web/utils";
import { clearVerifyCache } from '@jetlinks-web-core/package';
import { jumpLogin } from '@jetlinks-web-core/router';
import { Modal } from 'ant-design-vue';
import { useI18n } from 'vue-i18n';

const { t: $t } = useI18n();
const userStore = useUserStore();
let unmounted = false;
onUnmounted(() => {
    unmounted = true;
});
type formType = {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
};

const emits = defineEmits(['close']);

const props = defineProps({
  type: {
    type: Boolean,
    default: false
  }
})

// 是否为重置密码模式（忘记密码）
const isResetMode = ref(props.type);


const loading = ref(false);
const formRef = ref<any>();

const form = ref<formType>({
    oldPassword: '',
    newPassword: '',
    confirmPassword: '',
});
const checkMethods = usePasswordValidation(form)

/** 表单错误由字段就地显示，不把包含密码的表单值写入控制台。 */
const handleValidationFailure = (error: unknown) => {
    if (!error || typeof error !== 'object' || !('errorFields' in error)) {
        onlyMessage($t('EditPassword.validationUnavailable'), 'error')
    }
}

const showPasswordSuccess = (messageKey: string, expiredToken?: string | null) => {
    onlyMessage($t(messageKey), 'success');
    emits('close');
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
    Modal.warning({
        content: $t('EditPassword.index.010161-20'),
        okText: $t('EditPassword.index.010161-21'),
        onOk() {
            // 改密成功提示框打开期间若另一标签页已建立新会话，确认旧提示框不得清理新会话。
            if (expiredToken !== undefined && hasRuntimeStorage) {
                const currentToken = getToken() || null;
                if (currentToken && currentToken !== expiredToken) return;
            }
            clearVerifyCache();
            jumpLogin({
                reason: 'logout',
                ...(expiredToken !== undefined ? { expiredToken } : {}),
            });
        },
    });
};

const handleOk = () => {
    if (loading.value || unmounted) return
    const hasRuntimeStorage = typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
    const submittedToken = hasRuntimeStorage ? (getToken() || null) : undefined;
    const submittedUserId = userStore?.userInfo?.id;
    const isSubmitSessionValid = () => {
        if (typeof userStore?.isCurrentSession === 'function' && !userStore.isCurrentSession()) return false;
        if (submittedToken !== undefined && hasRuntimeStorage) {
            const currentToken = getToken() || null;
            if (!submittedToken || currentToken !== submittedToken) return false;
        }
        if (submittedUserId !== undefined && userStore?.userInfo?.id !== submittedUserId) return false;
        return true;
    };
    if (!isSubmitSessionValid()) return;

    const validateFields = isResetMode.value
        ? ['newPassword', 'confirmPassword']
        : ['oldPassword', 'newPassword', 'confirmPassword'];

    formRef.value?.validate(validateFields).then(() => {
        if (loading.value || unmounted || !isSubmitSessionValid()) return
        loading.value = true;
        const requestOptions = submittedToken ? { expectedToken: submittedToken } : undefined;
        if (isResetMode.value) {
            // 重置密码模式：调用重置密码接口
            resetPassword_api({ password: form.value.newPassword }, requestOptions)
                .then((resp) => {
                    if (unmounted || !isSubmitSessionValid()) return;
                    if (resp.success === false || (resp.success !== true && resp.status !== 200)) {
                        onlyMessage($t('EditPassword.index.010161-17'), 'error')
                    } else {
                        showPasswordSuccess('EditPassword.index.010161-19', submittedToken);
                    }
                })
                .catch((error) => {
                    if (unmounted || !isSubmitSessionValid()) return;
                    // 取消验证时不显示错误提示
                    if (error?.message === 'verify_canceled' || error?.message?.includes('verify_canceled')) {
                        return;
                    }
                    onlyMessage(error?.message || $t('EditPassword.index.010161-17'), 'error');
                })
                .finally(() => {
                    if (!unmounted) loading.value = false;
                });
        } else {
            // 修改密码模式：调用修改密码接口
            const params = {
                oldPassword: form.value.oldPassword,
                newPassword: form.value.newPassword,
            };
            updateMepsd_api(params, requestOptions)
                .then((resp) => {
                    if (unmounted || !isSubmitSessionValid()) return;
                    if (resp.success === false || (resp.success !== true && resp.status !== 200) || resp.result !== true) {
                        onlyMessage($t('EditPassword.index.010161-17'), 'error')
                    } else {
                        showPasswordSuccess('EditPassword.prototype.changed', submittedToken);
                    }
                })
                .catch((error) => {
                    if (unmounted || !isSubmitSessionValid()) return;
                    // 取消验证时不显示错误提示
                    if (error?.message === 'verify_canceled' || error?.message?.includes('verify_canceled')) {
                        return;
                    }
                    onlyMessage(error?.message || $t('EditPassword.index.010161-17'), 'error');
                })
                .finally(() => {
                    if (!unmounted) loading.value = false;
                });
        }
    }).catch(handleValidationFailure);
};
</script>
