<template>
  <n-config-provider
    :theme="naiveTheme"
    class="size-full bg-#fff dark:bg-#202020 rounded-8px select-none cursor-default">
    <!--顶部操作栏-->
    <ActionBar :max-w="false" :shrink="false" />

    <n-flex vertical class="w-full size-full">
      <!-- 标题 -->
      <n-flex justify="center" class="w-full">
        <p class="text-(18px [--text-color]) select-none">{{ t('auth.forget.title') }}</p>
      </n-flex>

      <!-- 步骤条 -->
      <n-steps size="small" class="w-full px-40px mt-20px" :current="currentStep" :status="stepStatus">
        <n-step :title="t('auth.forget.steps.verify.title')" :description="t('auth.forget.steps.verify.desc')" />
        <n-step :title="t('auth.forget.steps.reset.title')" :description="t('auth.forget.steps.reset.desc')" />
        <n-step :title="t('auth.forget.steps.done.title')" :description="t('auth.forget.steps.done.desc')" />
      </n-steps>

      <!-- 第一步：验证手机号 -->
      <div v-if="currentStep === 1" class="w-full max-w-300px mx-auto mt-30px">
        <n-form ref="formRef" :model="formData" :rules="mobileRules">
          <!-- 手机号输入 -->
          <n-form-item path="mobile" label="手机号">
            <n-input
              :allow-input="noSideSpace"
              class="border-(1px solid #90909080) no-indent-input w-300px!"
              v-model:value="formData.mobile"
              placeholder="请输入手机号"
              spellCheck="false"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              clearable />
          </n-form-item>

          <!-- 短信验证码 -->
          <n-form-item path="code" label="验证码">
            <n-flex :size="8">
              <n-input
                :allow-input="noSideSpace"
                class="border-(1px solid #90909080) no-indent-input w-300px!"
                v-model:value="formData.code"
                placeholder="请输入验证码"
                spellCheck="false"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                maxlength="6" />
              <n-button
                color="#13987f"
                ghost
                :disabled="sendBtnDisabled"
                :loading="sendingCode"
                @click="sendSmsCode"
                class="min-w-100px w-fit h-34px">
                {{ codeBtnText }}
              </n-button>
            </n-flex>
          </n-form-item>

          <n-button
            :loading="verifyLoading"
            :disabled="nextDisabled"
            tertiary
            style="color: #fff"
            @click="verifyMobile"
            class="mt-10px w-full gradient-button">
            {{ t('auth.forget.buttons.next') }}
          </n-button>
        </n-form>
      </div>

      <!-- 第二步：设置新密码 -->
      <div v-if="currentStep === 2" class="w-full max-w-300px mx-auto mt-30px">
        <n-form ref="passwordFormRef" :model="passwordForm" :rules="passwordRules">
          <!-- 新密码 -->
          <n-form-item path="password" :label="t('auth.forget.form.password_label')">
            <n-flex vertical :size="8" class="w-full">
              <n-input
                :allow-input="noSideSpace"
                class="border-(1px solid #90909080) w-full no-indent-input"
                v-model:value="passwordForm.password"
                type="password"
                show-password-on="click"
                :placeholder="t('auth.forget.form.password_placeholder')"
                maxlength="16"
                spellCheck="false"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                minlength="6" />
              <n-flex vertical :size="4" class="space-y-4px">
                <Validation
                  :value="passwordForm.password"
                  :message="t('auth.forget.password_hints.length')"
                  :validator="validateMinLength" />
                <Validation
                  :value="passwordForm.password"
                  :message="t('auth.forget.password_hints.alpha_numeric')"
                  :validator="validateAlphaNumeric" />
                <Validation
                  :value="passwordForm.password"
                  :message="t('auth.forget.password_hints.special_char')"
                  :validator="validateSpecialChar" />
              </n-flex>
            </n-flex>
          </n-form-item>

          <!-- 确认密码 -->
          <n-form-item path="confirmPassword" :label="t('auth.forget.form.confirm_label')">
            <n-flex vertical :size="8" class="w-full">
              <n-input
                :allow-input="noSideSpace"
                class="border-(1px solid #90909080) w-full no-indent-input"
                v-model:value="passwordForm.confirmPassword"
                type="password"
                show-password-on="click"
                :placeholder="t('auth.forget.form.confirm_placeholder')"
                spellCheck="false"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                maxlength="16"
                minlength="6" />
              <n-flex vertical :size="4">
                <Validation
                  :value="passwordForm.confirmPassword"
                  :message="t('auth.forget.password_hints.confirm_match')"
                  :validator="(value: string) => value === passwordForm.password && value !== ''" />
              </n-flex>
            </n-flex>
          </n-form-item>

          <n-flex :size="16" class="mt-30px">
            <n-button @click="goBack" class="flex-1">{{ t('auth.forget.buttons.prev') }}</n-button>
            <n-button
              :loading="submitLoading"
              tertiary
              style="color: #fff"
              @click="submitNewPassword"
              class="flex-1 gradient-button">
              {{ t('auth.forget.buttons.submit') }}
            </n-button>
          </n-flex>
        </n-form>
      </div>

      <!-- 第三步：完成 -->
      <div v-if="currentStep === 3" class="w-full max-w-300px mx-auto mt-100px text-center">
        <!-- <n-icon size="64" class="text-#13987f">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
            <path fill="currentColor" d="M9,20.42L2.79,14.21L5.62,11.38L9,14.77L18.88,4.88L21.71,7.71L9,20.42Z" />
          </svg>
        </n-icon> -->
        <img class="size-98px" src="/emoji/party-popper.webp" alt="" />

        <div class="mt-16px text-18px">{{ t('auth.forget.success.title') }}</div>
        <div class="mt-16px text-14px text-#666">{{ t('auth.forget.success.desc') }}</div>
      </div>
    </n-flex>
  </n-config-provider>
</template>

<script setup lang="ts">
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { darkTheme, lightTheme } from 'naive-ui'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import Validation from '@/components/common/Validation.vue'
import { useSettingStore } from '@/stores/setting'
import { forgetPassword, getCaptcha, sendSmsCaptcha, checkCaptchaAPI } from '@/utils/ImRequestUtils'
import { validateAlphaNumeric, validateSpecialChar } from '@/utils/Validate'

const settingStore = useSettingStore()
const { themes } = storeToRefs(settingStore)
const naiveTheme = computed(() => (themes.value.content === 'dark' ? darkTheme : lightTheme))
const { t } = useI18n()

// 导入Web Worker
const timerWorker = new Worker(new URL('../../workers/timer.worker.ts', import.meta.url))

// 步骤状态
const currentStep = ref(1)
const stepStatus = ref<'error' | 'finish' | 'process' | 'wait' | undefined>('process')

// 第一步表单数据
const formRef = ref(null)
const formData = ref({
  mobile: '',
  code: '',
  uuid: '' // 图片验证码uuid
})

// 图片验证码相关
const captchaImage = ref('')
const sendBtnDisabled = ref(false)
const codeBtnText = ref('发送验证码')
const countDown = ref(60)
const verifyLoading = ref(false)
// 发送验证码loading状态
const sendingCode = ref(false)
// 上次获取图片验证码的时间
const lastCaptchaTime = ref(0)
// 图片验证码获取间隔时间(毫秒)
const captchaInterval = 10000
// 图片验证码是否在冷却中
const captchaInCooldown = ref(false)
// 图片验证码冷却剩余时间
const captchaCooldownRemaining = ref(0)
// 验证码计时器的唯一ID
const SMS_TIMER_ID = 'sms_verification_timer'
// 图片验证码限制计时器ID
const CAPTCHA_TIMER_ID = 'captcha_cooldown_timer'

// 手机号校验规则
const mobileRules = {
  mobile: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    {
      pattern: /^1[3-9]\d{9}$/,
      message: '手机号格式不正确',
      trigger: 'blur'
    }
  ],
  code: [
    { required: true, message: '请输入验证码', trigger: 'input' },
    { min: 6, max: 6, message: '验证码长度为6位', trigger: 'blur' }
  ]
}

// 第二步密码表单
const passwordFormRef = ref(null)
const passwordForm = ref({
  password: '',
  confirmPassword: ''
})
const submitLoading = ref(false)

// 密码校验规则
const passwordRules = {
  password: [
    { required: true, message: t('auth.forget.rules.password_required'), trigger: 'blur' },
    { min: 6, max: 16, message: t('auth.forget.rules.password_length'), trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: t('auth.forget.rules.confirm_required'), trigger: 'blur' },
    {
      validator: (_: any, value: string) => {
        return value === passwordForm.value.password
      },
      message: t('auth.forget.rules.confirm_mismatch'),
      trigger: 'blur'
    }
  ]
}

// 下一步按钮禁用状态
const nextDisabled = computed(() => {
  return !(formData.value.mobile && formData.value.code)
})

/** 不允许输入空格 */
const noSideSpace = (value: string) => !value.startsWith(' ') && !value.endsWith(' ')

/** 密码验证函数 */
const validateMinLength = (value: string) => value.length >= 6

// 获取图片验证码
const getCaptchaImage = async () => {
  // 检查是否可以获取新的验证码
  if (captchaInCooldown.value) {
    // 显示剩余冷却时间
    window.$message.warning(t('auth.forget.messages.captcha_cooldown', { seconds: captchaCooldownRemaining.value }))
    return
  }

  try {
    // 更新上次获取时间并设置冷却状态
    lastCaptchaTime.value = Date.now()
    captchaInCooldown.value = true

    const result = await getCaptcha()
    captchaImage.value = result.img
    formData.value.uuid = result.uuid

    // 获取成功后，启动冷却计时器
    timerWorker.postMessage({
      type: 'startTimer',
      msgId: CAPTCHA_TIMER_ID,
      duration: captchaInterval // 使用设定的冷却时间
    })
  } catch (error) {
    console.error('获取验证码失败', error)
    // 获取失败时解除冷却状态，允许重试
    captchaInCooldown.value = false
  }
}

// 发送短信验证码
const sendSmsCode = async () => {
  // 手机号校验
  if (!formData.value.mobile) {
    window.$message.warning('请输入手机号')
    return
  }

  if (!/^1[3-9]\d{9}$/.test(formData.value.mobile)) {
    window.$message.warning('手机号格式不正确')
    return
  }

  // 设置loading状态
  sendingCode.value = true

  try {
    await sendSmsCaptcha({
      mobile: formData.value.mobile,
      uuid: formData.value.uuid,
      templateCode: 'PASSWORD_EDIT'
    })

    window.$message.success('验证码已发送')

    // 接口成功返回后才开始倒计时 - 使用 Web Worker
    sendBtnDisabled.value = true
    countDown.value = 60
    codeBtnText.value = `${countDown.value}秒后重试`

    // 发送消息给 Worker 开始计时
    timerWorker.postMessage({
      type: 'startTimer',
      msgId: SMS_TIMER_ID,
      duration: 60 * 1000 // 60秒，单位毫秒
    })
  } catch (error) {
    console.error('发送验证码失败', error)
    // 验证码可能错误，刷新图片验证码
    getCaptchaImage()
  } finally {
    // 无论成功或失败，都需要关闭loading状态
    sendingCode.value = false
  }
}

// 验证手机号
const verifyMobile = async () => {
  if (!formRef.value) return

  try {
    await (formRef.value as any).validate()
    verifyLoading.value = true

    // 调用后端接口验证验证码
    await checkCaptchaAPI({
      key: formData.value.mobile,
      code: formData.value.code,
      templateCode: 'PASSWORD_EDIT'
    })

    // 验证成功后进入下一步
    currentStep.value = 2
  } catch (error) {
    console.error('表单验证失败或验证码错误', error)
  } finally {
    verifyLoading.value = false
  }
}

// 返回上一步
const goBack = () => {
  currentStep.value = 1
}

// 提交新密码
const submitNewPassword = async () => {
  if (!passwordFormRef.value) return

  try {
    await (passwordFormRef.value as any).validate()
    submitLoading.value = true

    // 调用忘记密码接口
    await forgetPassword({
      mobile: formData.value.mobile,
      code: formData.value.code,
      uuid: formData.value.uuid,
      password: passwordForm.value.password,
      confirmPassword: passwordForm.value.confirmPassword,
      key: 'PASSWORD_EDIT'
    })

    currentStep.value = 3
    stepStatus.value = 'finish'
    submitLoading.value = false
  } catch (error) {
    console.error('重置密码失败', error)
    submitLoading.value = false
  }
}

// 监听 Worker 消息
timerWorker.onmessage = (e) => {
  const { type, msgId, remainingTime } = e.data

  if (msgId === SMS_TIMER_ID) {
    // 短信验证码计时器消息处理
    if (type === 'debug') {
      // 更新倒计时显示
      const secondsRemaining = Math.ceil(remainingTime / 1000)
      countDown.value = secondsRemaining
      codeBtnText.value = `${secondsRemaining}秒后重试`
    } else if (type === 'timeout') {
      // 计时结束
      sendBtnDisabled.value = false
      codeBtnText.value = '发送验证码'
    }
  } else if (msgId === CAPTCHA_TIMER_ID) {
    // 图片验证码冷却计时器消息处理
    if (type === 'debug') {
      // 更新剩余冷却时间，供用户点击时显示
      captchaCooldownRemaining.value = Math.ceil(remainingTime / 1000)
    } else if (type === 'timeout') {
      // 冷却结束
      captchaInCooldown.value = false
      captchaCooldownRemaining.value = 0
    }
  }
}

// Worker 错误处理
timerWorker.onerror = (error) => {
  console.error('[Timer Worker Error]', error)
  // 发生错误时恢复按钮状态
  sendBtnDisabled.value = false
  codeBtnText.value = '发送验证码'
}

// 页面加载时获取验证码
onMounted(async () => {
  await getCurrentWebviewWindow().show()
  getCaptchaImage()
})

// 组件销毁时清除定时器
  onBeforeUnmount(() => {
    // 清除Web Worker计时器
    timerWorker.postMessage({
      type: 'clearTimer',
      msgId: SMS_TIMER_ID
    })

  // 清除图片验证码冷却计时器
  timerWorker.postMessage({
    type: 'clearTimer',
    msgId: CAPTCHA_TIMER_ID
  })

  // 可选：终止Worker (如果不需要在其他地方使用)
  timerWorker.terminate()
})
</script>
<style scoped lang="scss">
@use '@/styles/scss/login';

:deep(.no-indent-input.n-input .n-input__input),
:deep(.no-indent-input.n-input .n-input__textarea) {
  margin-left: 0 !important;
}
</style>
