<template>
  <n-modal
    v-model:show="show"
    preset="card"
    class="w-400px! rounded-12px"
    :title="title"
    :bordered="false"
    size="huge"
    @after-leave="handleAfterLeave">
    <div class="flex flex-col gap-15px max-h-500px">
      <!-- 搜索框 -->
      <n-input
        v-model:value="searchText"
        round
        :placeholder="t('components.common.search')"
        class="bg-#F3F4F6!">
        <template #prefix>
          <svg class="w-16px h-16px text-#9CA3AF">
            <use href="#search"></use>
          </svg>
        </template>
      </n-input>

      <!-- 成员列表 -->
      <div class="flex-1 overflow-y-auto pr-5px custom-scrollbar">
        <n-checkbox-group v-model:value="selectedUids">
          <div class="flex flex-col gap-8px">
            <div
              v-for="member in filteredMembers"
              :key="member.uid"
              class="flex items-center justify-between p-8px hover:bg-#F3F4F6 rounded-8px transition-colors cursor-pointer"
              @click="toggleSelect(member.uid)">
              <div class="flex items-center gap-10px">
                <n-avatar
                  round
                  size="small"
                  :src="AvatarUtils.getAvatarUrl(member.avatar)"
                  fallback-src="/logo.png" />
                <span class="text-14px text-#374151">{{ member.name }}</span>
              </div>
              <n-checkbox :value="member.uid" @click.stop />
            </div>
          </div>
        </n-checkbox-group>
      </div>

      <!-- 底部按钮 -->
      <div class="flex justify-end gap-10px pt-10px border-t border-#E5E7EB">
        <n-button @click="show = false">{{ t('components.common.cancel') }}</n-button>
        <n-button type="primary" :disabled="selectedUids.length === 0" @click="handleConfirm">
          {{ t('components.common.confirm') }}({{ selectedUids.length }})
        </n-button>
      </div>
    </div>
  </n-modal>
</template>

<script setup lang="ts">
import { useGroupStore } from '@/stores/group'
import { useUserStore } from '@/stores/user'
import { AvatarUtils } from '@/utils/AvatarUtils'
import { useI18n } from 'vue-i18n'

defineProps<{
  title: string
  roomId: string
}>()

const emit = defineEmits<{
  (e: 'confirm', selectedUids: string[]): void
  (e: 'close'): void
}>()

const show = defineModel<boolean>('show', { default: false })
const { t } = useI18n()
const groupStore = useGroupStore()
const userStore = useUserStore()

const searchText = ref('')
const selectedUids = ref<string[]>([])

// 过滤成员（排除自己和离线成员，或者根据需求决定是否排除）
const filteredMembers = computed(() => {
  const allMembers = groupStore.memberList || []
  const myUid = userStore.userInfo?.uid
  
  return allMembers
    .filter(m => m.uid !== myUid) // 排除自己
    .filter(m => {
      if (!searchText.value) return true
      return m.name.toLowerCase().includes(searchText.value.toLowerCase())
    })
})

const toggleSelect = (uid: string) => {
  const index = selectedUids.value.indexOf(uid)
  if (index > -1) {
    selectedUids.value.splice(index, 1)
  } else {
    selectedUids.value.push(uid)
  }
}

const handleConfirm = () => {
  emit('confirm', selectedUids.value)
  show.value = false
}

const handleAfterLeave = () => {
  selectedUids.value = []
  searchText.value = ''
  emit('close')
}
</script>

<style scoped>
.custom-scrollbar::-webkit-scrollbar {
  width: 4px;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
  background: #E5E7EB;
  border-radius: 2px;
}
</style>