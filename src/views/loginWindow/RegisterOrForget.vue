<template>
  <n-config-provider :theme="naiveTheme" data-tauri-drag-region class="login-box size-full rounded-8px select-none">
    <ActionBar :max-w="false" :shrink="false" proxy />
    
    <n-flex vertical :size="22" class="px-40px pt-20px">
      <div class="text-20px font-bold text-center mb-10px">{{ type === 'register' ? '注册账号' : '找回密码' }}</div>
      
      <!-- 手机号输入 -->
      <n-input size="large" v-model:value="form.mobile" placeholder="请输入手机号" :maxlength="11">
        <template #prefix>
          <span class="text-gray-400">+86</span>
        </template>
      </n-input>

      <!-- 验证码 -->
      <n-flex :size="10">
        <n-input size="large" v-model:value="form.code" placeholder="短信验证码" :maxlength="6" />
        <n-button size="large" :disabled="countdown > 0" @click="sendSms">
          {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
        </n-button>
      </n-flex>

      <!-- 密码 -->
      <n-input
        size="large"
        type="password"
        show-password-on="click"
        v-model:value="form.password"
        placeholder="请设置6-16位密码"
        :maxlength="16"
      />

      <n-button type="primary" size="large" block @click="handleSubmit" :loading="loading">
        {{ type === 'register' ? '立即注册' : '重置密码' }}
      </n-button>

      <div class="text-center text-14px cursor-pointer text-gray-500" @click="emit('back')">
        返回登录
      </div>
    </n-flex>
  </n-config-provider>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useMessage } from 'naive-ui'
import { useSettingStore } from '@/stores/setting'
import { darkTheme, lightTheme } from 'naive-ui'
import { storeToRefs } from 'pinia'
import { sendSmsCaptcha } from '@/utils/ImRequestUtils' // 导入真实的服务

const props = defineProps<{ type: 'register' | 'forget' }>()
const emit = defineEmits(['back'])
const message = useMessage()

const settingStore = useSettingStore()
const { themes } = storeToRefs(settingStore)
const naiveTheme = computed(() => (themes.value.content === 'dark' ? darkTheme : lightTheme))

const form = ref({
  mobile: '',
  code: '',
  password: ''
})
const countdown = ref(0)
const loading = ref(false)

const sendSms = async () => {
  if (!/^1[3-9]\d{9}$/.test(form.value.mobile)) {
    return message.warning('请输入正确的手机号')
  }
  
  try {
    // 调用后端发送短信接口
    // templateCode: REGISTER_SMS 或 MOBILE_EDIT
    const templateCode = props.type === 'register' ? 'REGISTER_SMS' : 'MOBILE_EDIT'
    
    // 调用真实的短信接口
    await sendSmsCaptcha({
      mobile: form.value.mobile,
      templateCode
    })
    
    message.success('验证码已发送')
    countdown.value = 60
    const timer = setInterval(() => {
      countdown.value--
      if (countdown.value <= 0) clearInterval(timer)
    }, 1000)
  } catch (e) {
    message.error('发送失败')
  }
}

const handleSubmit = async () => {
  if (!form.value.mobile || !form.value.code || !form.value.password) {
    return message.warning('请填写完整信息')
  }
  // TODO: 调用注册/重置接口
}
</script>

<style scoped>
.login-box {
  background: var(--bg-color);
}
</style>