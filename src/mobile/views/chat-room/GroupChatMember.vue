<template>
  <MobileScaffold :show-footer="false">
    <template #header>
      <HeaderBar :isOfficial="false" border :hidden-right="true" room-name="群成员" />
    </template>

    <template #container>
      <div class="flex flex-col overflow-auto h-full">
        <div class="flex flex-col flex-1 gap-15px py-15px px-20px">
          <!-- 搜索表单 -->
          <n-form @submit="handleSubmit" class="flex flex-wrap gap-10px">
            <div class="flex flex-1">
              <n-input
                v-model:value="formData.keyword"
                placeholder="搜索"
                size="medium"
                class="text-center border-none w-full rounded-10px" />
            </div>
          </n-form>

          <div class="relative flex flex-1">
            <div ref="measure" class="flex absolute w-full h-full top-0 left-0 z-1"></div>
            <div class="absolute z-10 w-full">
              <div v-if="filteredList.length === 0" class="flex w-full justify-center mt-20px">无数据</div>
              <n-virtual-list
                v-else
                :style="{ height: virtualScrollerHeight + 'px', width: '100%' }"
                :item-size="42"
                :items="filteredList">
                <template #default="{ item }">
                  <div class="flex items-center justify-between pr-10px" style="height: 52px">
                    <div @click="toFriendInfo(item.uid)" class="flex items-center gap-10px flex-1 min-w-0">
                      <n-avatar
                        :size="42"
                        :src="AvatarUtils.getAvatarUrl(item.avatar)"
                        fallback-src="/logo.png"
                        round />
                      <n-text class="line-clamp-1">
                        {{ item.name }}
                      </n-text>
                      <n-tag v-if="item.roleId === RoleEnum.LORD" type="warning" size="small" round>群主</n-tag>
                      <n-tag v-else-if="item.roleId === RoleEnum.ADMIN" type="success" size="small" round>管理员</n-tag>
                    </div>
                    
                    <div 
                      v-if="canDelete(item)"
                      @click.stop="handleDeleteMember(item)"
                      class="flex items-center justify-center w-30px h-30px rounded-full active:bg-gray-100">
                      <svg class="w-18px h-18px text-red-500">
                        <use href="#delete"></use>
                      </svg>
                    </div>
                  </div>
                </template>
              </n-virtual-list>
            </div>
          </div>
        </div>
      </div>
    </template>
  </MobileScaffold>
</template>

<script setup lang="ts">
import { useDebounceFn } from '@vueuse/core'
import type { UserItem } from '@/services/types'
import { useGroupStore } from '@/stores/group'
import { useGlobalStore } from '@/stores/global'
import { useUserStore } from '@/stores/user'
import { AvatarUtils } from '@/utils/AvatarUtils'
import { toFriendInfoPage } from '@/utils/RouterUtils'
import { showConfirmDialog } from 'vant'
import * as ImRequestUtils from '@/utils/ImRequestUtils'
import { RoleEnum } from '@/enums'

const measure = ref(null)

const virtualScrollerHeight = ref(0)

defineOptions({
  name: 'mobileGroupChatMember'
})

const groupStore = useGroupStore()
const globalStore = useGlobalStore()
const userStore = useUserStore()

const formData = ref({
  keyword: ''
})

const filteredList = ref<UserItem[]>([])

const isAdminOrOwner = computed(() => {
  const myUid = userStore.userInfo?.uid
  const currentMember = groupStore.memberList.find(m => m.uid === myUid)
  return currentMember?.roleId === RoleEnum.ADMIN || currentMember?.roleId === RoleEnum.LORD
})

const isOwner = computed(() => {
  const myUid = userStore.userInfo?.uid
  const currentMember = groupStore.memberList.find(m => m.uid === myUid)
  return currentMember?.roleId === RoleEnum.LORD
})

const canDelete = (member: UserItem) => {
  if (!isAdminOrOwner.value) return false
  // 不能删除自己
  if (member.uid === userStore.userInfo?.uid) return false
  // 群主可以删除任何人(除了自己)
  if (isOwner.value) return true
  // 管理员只能删除普通成员
  return member.roleId === RoleEnum.NORMAL
}

const handleDeleteMember = async (member: UserItem) => {
  showConfirmDialog({
    title: '删除成员',
    message: `确定要将 ${member.name} 移出群聊吗？`,
    confirmButtonText: '删除',
    confirmButtonColor: '#ff4d4f',
    cancelButtonText: '取消'
  })
    .then(async () => {
      try {
        await ImRequestUtils.removeGroupMember({
          roomId: globalStore.currentSessionRoomId,
          uidList: [member.uid]
        })
        window.$message.success('删除成功')
        // 刷新成员列表
        await groupStore.getGroupUserList(globalStore.currentSessionRoomId, true)
        // 重新过滤列表
        search()
      } catch (error) {
        window.$message.error('删除失败')
      }
    })
    .catch(() => {
      // on cancel
    })
}

onMounted(() => {
  filteredList.value = groupStore.memberList
  // TODO 增加observer来专门监听measure，然后改变virtualScrollerHeight

  if (measure.value) {
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        virtualScrollerHeight.value = entry.contentRect.height
        console.log('高度：', virtualScrollerHeight.value)
      }
    })
    observer.observe(measure.value)

    // 组件卸载时记得断开
    onBeforeUnmount(() => {
      observer.disconnect()
    })
  }
})

const toFriendInfo = (uid: string) => toFriendInfoPage(uid)

const search = useDebounceFn(() => {
  const kw = formData.value.keyword.trim().toLowerCase()

  if (!kw) {
    // 关键字为空时，直接恢复完整列表
    filteredList.value = groupStore.memberList
    return
  }

  filteredList.value = groupStore.memberList.filter((item) => {
    return (
      item.name?.toLowerCase().includes(kw) ||
      item.account?.toLowerCase().includes(kw) ||
      item.myName?.toLowerCase().includes(kw)
    )
  })
}, 300)

// 利用表单submit识别enter键触发
const handleSubmit = (e: Event) => {
  e.preventDefault()
  search()
}

watch(() => formData.value.keyword, search)
</script>

<style scoped></style>
