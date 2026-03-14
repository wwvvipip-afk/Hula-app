<template>
  <div
    class="fixed left-4 right-4 z-10000 pointer-events-none flex flex-col gap-2"
    :style="{ top: 'calc(env(safe-area-inset-top) + 1rem)' }">
    <transition-group name="notification-list">
      <div
        v-for="item in notifications"
        :key="item.id"
        class="bg-white/95 backdrop-blur-md shadow-xl rounded-xl p-3 flex items-start gap-3 pointer-events-auto transform transition-all duration-300 border border-gray-100"
        @click="handleClick(item)">
        <n-avatar round :size="40" :src="AvatarUtils.getAvatarUrl(item.avatar)" />
        <div class="flex-1 min-w-0">
          <div class="flex justify-between items-center mb-1">
            <span class="font-bold text-sm text-gray-800 truncate">{{ item.title }}</span>
            <span class="text-xs text-gray-500">{{ formatTime(item.timestamp) }}</span>
          </div>
          <p class="text-sm text-gray-600 truncate">{{ item.content }}</p>
        </div>
      </div>
    </transition-group>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useMitt } from '@/hooks/useMitt'
import { RoomTypeEnum } from '@/enums'
import { WsResponseMessageType } from '@/services/wsType'
import { AvatarUtils } from '@/utils/AvatarUtils'
import { useGlobalStore } from '@/stores/global'
import { useChatStore } from '@/stores/chat'
import { useGroupStore } from '@/stores/group'
import { useUserStore } from '@/stores/user'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { sendNotification, isPermissionGranted, requestPermission } from '@tauri-apps/plugin-notification'

const router = useRouter()

interface NotificationItem {
  id: string
  title: string
  content: string
  avatar: string
  timestamp: number
  roomId: string
  uid: string // 发送者ID
}

const notifications = ref<NotificationItem[]>([])
// 记录上一次发送系统通知的时间，key=roomId, value=timestamp
const lastNotificationTime = ref(new Map<string, number>())
const globalStore = useGlobalStore()
const chatStore = useChatStore()
const groupStore = useGroupStore()
const userStore = useUserStore()

const formatTime = (timestamp: number) => {
  return dayjs(timestamp).format('HH:mm')
}

const addNotification = (item: NotificationItem) => {
  notifications.value.push(item)
  // 3秒后自动移除
  setTimeout(() => {
    removeNotification(item.id)
  }, 3000)
}

const removeNotification = (id: string) => {
  const index = notifications.value.findIndex((n) => n.id === id)
  if (index !== -1) {
    notifications.value.splice(index, 1)
  }
}

const handleClick = async (item: NotificationItem) => {
  // 1. 移除通知
  removeNotification(item.id)
  
  // 2. 找到对应的会话
  const session = chatStore.sessionList.find(s => s.roomId === item.roomId)
  
  if (session) {
      // 3. 设置当前活跃的会话 ID
      globalStore.currentSessionRoomId = session.roomId
      
      // 4. 跳转到聊天页面
      // 如果已经在 /mobile/chat，直接 push 可能会报错或不刷新，但 Vue Router 通常会处理
      // 这里的关键是确保路由正确跳转
      router.push('/mobile/chat')
  } else {
      console.warn('点击通知，但找不到对应的会话:', item.roomId)
      // 可选：如果没找到会话，也尝试跳转到列表页
      router.push('/mobile/message')
  }
}

// 监听新消息
const handleNewMessage = (payload: any) => {
  // payload 是完整的消息对象，包含 message 和 fromUser
  if (!payload || !payload.message || !payload.fromUser) return

  const msg = payload.message // 消息体
  const fromUser = payload.fromUser // 发送者

  // 如果当前正在该聊天室，不弹窗
  if (globalStore.currentSessionRoomId === msg.roomId && router.currentRoute.value.path.includes('/mobile/chat')) {
    return
  }
  
  // 如果是自己发的消息，不弹窗
  if (fromUser.uid === userStore.userInfo?.uid) {
      return
  }

  const session = chatStore.sessionList.find((s) => s.roomId === msg.roomId)
  if (!session) return

  let title = session.name
  let avatar = session.avatar
  // 兼容不同的消息体结构
  let content = msg.body?.content || msg.body || '[新消息]'
  
  // 如果是群聊，显示发送者名字
  if (session.type === RoomTypeEnum.GROUP) {
      const sender = groupStore.getUserInfo(fromUser.uid)
      title = `${session.name} (${sender?.name || fromUser.uid})`
  }

  // 1. 发送系统通知（用于后台/锁屏显示）
  // 只有当应用在后台时，或者锁屏时，才真正需要系统通知。
  // 但由于前端很难精准判断"锁屏"，我们通常都会发送。
  // 注意：Tauri的通知插件可能会在应用前台时自动过滤或以静默方式显示，这取决于系统设置。
  
  // 修复通知重复问题：给每条消息一个唯一ID（这里用 msg.id），
  // 如果已经发过这个 ID 的通知，就不再发了。
  // 注意：sendNotification 本身并不支持防重，我们需要自己在业务层控制。
  // 但通常 WebSocket 收到的每条消息都是新的，除非后端重发。
  // 更常见的情况是：用户短时间内收到多条消息，导致通知栏刷屏。
  // 我们可以做一个简单的限流或覆盖策略：
  // 比如：同一会话在 2 秒内只发一条通知，或者用相同的 ID 覆盖上一条。
  // Tauri 的 sendNotification 在 Android 上通常会产生新的通知条目，除非指定 id（目前插件可能不支持指定 tag/id）。
  
  // 简单的防抖策略：
  const now = Date.now()
  const lastTime = lastNotificationTime.value.get(msg.roomId) || 0
  if (now - lastTime > 1000) { // 1秒内同一房间只通知一次
      sendSystemNotification(title, content)
      lastNotificationTime.value.set(msg.roomId, now)
  }

  // 2. 应用内弹窗（用于前台显示）
  // 我们只在应用内维护一个弹窗列表，但为了避免瞬间刷屏，
  // 我们可以在这里做一个简单的防抖或去重，或者 UI 上限制只显示最新的一条。
  // 目前 UI 是 transition-group 列表，如果短时间收到大量消息确实会堆叠。
  // 修复策略：移除旧的同房间通知，保持每个房间只有最新一条，或者限制总数。
  
  // 策略：同一房间的消息，先移除旧的，再加新的（防止刷屏）
  const existingIndex = notifications.value.findIndex(n => n.roomId === msg.roomId)
  if (existingIndex !== -1) {
    notifications.value.splice(existingIndex, 1)
  }
  
  addNotification({
    id: Math.random().toString(36).substr(2, 9),
    title,
    content,
    avatar,
    timestamp: Date.now(),
    roomId: msg.roomId,
    uid: fromUser.uid
  })
}

const sendSystemNotification = async (title: string, body: string) => {
  try {
    const permissionGranted = await isPermissionGranted()
    if (permissionGranted) {
      sendNotification({
        title: title,
        body: body,
      })
    }
  } catch (error) {
    console.error('发送系统通知失败:', error)
  }
}

onMounted(async () => {
  // 注册消息监听
  useMitt.on(WsResponseMessageType.RECEIVE_MESSAGE, handleNewMessage)

  // 提前申请通知权限（确保在应用前台时获取授权）
  try {
    let permissionGranted = await isPermissionGranted()
    if (!permissionGranted) {
      await requestPermission()
    }
  } catch (error) {
    console.error('申请通知权限失败:', error)
  }
})
</script>

<style scoped>
.notification-list-enter-active,
.notification-list-leave-active {
  transition: all 0.3s ease;
}
.notification-list-enter-from,
.notification-list-leave-to {
  opacity: 0;
  transform: translateY(-20px);
}
</style>
