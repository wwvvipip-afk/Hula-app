import { listen } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { error, info } from '@tauri-apps/plugin-log'
import { initConfig } from '@/utils/ImRequestUtils'
import { CallTypeEnum, RTCCallStatus } from '@/enums'
import rustWebSocketClient from '@/services/webSocketRust'
import { useUserStore } from '@/stores/user'
import { WsRequestMsgType, WsResponseMessageType } from '../services/wsType'
import { isMobile } from '../utils/PlatformConstants'
import { useMitt } from './useMitt'
import { useTauriListener } from './useTauriListener'

interface RtcMsgVO {
  roomId: string
  callType: CallTypeEnum
  callerId: string
  [key: string]: any
}

// 信令类型枚举
export enum SignalTypeEnum {
  JOIN = 'join',
  OFFER = 'offer',
  ANSWER = 'answer',
  CANDIDATE = 'candidate',
  LEAVE = 'leave'
}

export interface WSRtcCallMsg {
  // 房间ID
  roomId: string
  // 通话ID (发送者ID)
  callerId: string
  // 信令类型
  signalType: SignalTypeEnum
  // 信令
  signal: string
  // 接收者ID列表
  receiverIds: string[]
  // 发送者ID (冗余字段?)
  senderId?: string
  // 通话状态
  status: RTCCallStatus
  // 是否是视频通话
  video: boolean
  // 目标uid (接收者)
  targetUid: string
}

// const TURN_SERVER = import.meta.env.VITE_TURN_SERVER_URL
const MAX_TIME_OUT_SECONDS = 30
let configuration: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:117.72.67.248:3478' },
    {
      urls: ['turn:117.72.67.248:3478?transport=udp', 'turn:117.72.67.248:3478?transport=tcp'],
      username: 'chr',
      credential: '123456'
    }
  ],
  iceTransportPolicy: 'all'
}

const loadIceServers = async () => {
  try {
    const init: any = await initConfig()
    const ice = init?.iceServer
    if (ice && Array.isArray(ice.urls) && ice.urls.length > 0) {
      const entry: RTCIceServer =
        ice.username && ice.credential
          ? { urls: ice.urls, username: ice.username, credential: ice.credential }
          : { urls: ice.urls }
      configuration = { iceServers: [entry], iceTransportPolicy: 'all' }
      info(`ICE 配置已加载: ${JSON.stringify(configuration)}`)
    } else {
      info('ICE 配置为空，使用内置默认配置')
    }
  } catch (e) {
    error(`加载 ICE 配置失败: ${String(e)}`)
  }
}

// const settings = await getSettings()
// configuration.iceServers?.push(settings.ice_server)
// const isSupportScreenSharing = !!navigator?.mediaDevices?.getDisplayMedia
// TODO 改成动态配置
const rtcCallBellUrl = '/sound/hula_bell.mp3'

/**
 * webrtc 相关
 * @returns rtc 相关的状态和方法
 */import { useCallStore } from '@/stores/call'

// ...

export const useWebRtc = (
  roomId: string,
  remoteUserId: string,
  callType: CallTypeEnum,
  isReceiver: boolean,
  isGroup: boolean = false,
  uidList?: string[]
) => {
  const { addListener } = useTauriListener()
  const callStore = useCallStore()

  const router = useRouter()

  info(`useWebRtc, roomId: ${roomId}, remoteUserId: ${remoteUserId}, callType: ${callType}, isReceiver: ${isReceiver}, isGroup: ${isGroup}`)
  const rtcMsg = ref<Partial<RtcMsgVO>>({
    roomId: undefined,
    callType: undefined,
    callerId: undefined
  })
  const userStore = useUserStore()

  // 设备相关状态
  const audioDevices = ref<MediaDeviceInfo[]>([])
  const videoDevices = ref<MediaDeviceInfo[]>([])
  const selectedAudioDevice = ref<string | null | undefined>(null)
  const selectedVideoDevice = ref<string | null | undefined>(null)

  // 状态
  const connectionStatus = ref<RTCCallStatus | undefined>(undefined)
  const isDeviceLoad = ref(false)
  const isLinker = ref(false) // 判断是否是 webrtc 连接的参与者

  // rtc状态
  const rtcStatus = ref<RTCPeerConnectionState | undefined>(undefined)
  // const isRtcConnecting = computed(() => rtcStatus.value === 'connecting')
  // 流相关状态
  const localStream = ref<MediaStream | null>(null)
  // 1-on-1 兼容
  const remoteStream = ref<MediaStream | null>(null)
  // 1-on-1 兼容
  const peerConnection = ref<RTCPeerConnection | null>(null)
  
  // Group Call Maps
  const peerConnections = reactive(new Map<string, RTCPeerConnection>())
  const remoteStreams = reactive(new Map<string, MediaStream>())

  const channel = ref<RTCDataChannel | null>(null)
  const channelStatus = ref<RTCDataChannelState | undefined>(undefined)
  // 待发送ice列表 (key: targetUid)
  const pendingCandidates = ref<Map<string, RTCIceCandidate[]>>(new Map())
  // 添加铃声相关状态
  const bellAudio = ref<HTMLAudioElement | null>(null)

  // 添加计时器引用
  const callTimer = ref<NodeJS.Timeout | null>(null)

  // 添加计时相关的变量
  const callDuration = ref(0)
  const animationFrameId = ref<number | null>(null)
  const startTime = ref<number>(0)

  // 添加桌面共享相关状态
  const isScreenSharing = ref(false)
  const offer = ref<RTCSessionDescriptionInit>()

  // 接通后确保窗口聚焦显示
  const focusCurrentWindow = async () => {
    // 移动端没有窗口管理，直接返回
    if (isMobile()) return

    try {
      const currentWindow = getCurrentWebviewWindow()
      const visible = await currentWindow.isVisible()
      if (!visible) {
        await currentWindow.show()
      }
      const minimized = await currentWindow.isMinimized()
      if (minimized) {
        await currentWindow.unminimize()
      }
      await currentWindow.setFocus()
    } catch (e) {
      console.warn('设置窗口聚焦失败:', e)
    }
  }

  // 开始计时
  const startCallTimer = () => {
    // 获取高精度时间戳
    startTime.value = performance.now()
    const animate = (currentTime: number) => {
      // 计算已经过去的秒数
      const elapsed = Math.floor((currentTime - startTime.value) / 1000)
      callDuration.value = elapsed
      // 递归调用，形成动画循环
      animationFrameId.value = requestAnimationFrame(animate)
    }
    animationFrameId.value = requestAnimationFrame(animate) // 启动动画循环
  }

  // 停止计时
  const stopCallTimer = () => {
    if (animationFrameId.value) {
      cancelAnimationFrame(animationFrameId.value)
      animationFrameId.value = null
    }
    callDuration.value = 0
    startTime.value = 0
  }

  /**
   * 打开铃声
   */
  const startBell = () => {
    if (!rtcCallBellUrl) {
      console.log('rtc通话已经静音')
      bellAudio.value = null
      return
    }
    bellAudio.value = new Audio(rtcCallBellUrl)
    bellAudio.value!.loop = true
    bellAudio.value?.play?.()
  }

  /**
   * 发送通话请求
   */
  const sendCall = async () => {
    try {
      await rustWebSocketClient.sendMessage({
        type: WsRequestMsgType.VIDEO_CALL_REQUEST,
        data: {
          roomId: roomId,
          targetUid: isGroup ? undefined : remoteUserId, // Group call might not need targetUid or handle it differently
          uidList: rtcMsg.value.uidList, // Pass invited users list
          isVideo: callType === CallTypeEnum.VIDEO
        }
      })
    } catch (error) {
      console.error('发送通话请求失败:', error)
    }
  }

  /**
   * 关闭铃声
   */
  const stopBell = () => {
    bellAudio.value?.pause?.()
    bellAudio.value = null
  }

  const pauseBell = () => {
    bellAudio.value?.pause?.()
  }

  const playBell = () => {
    bellAudio.value?.play?.()
  }

  /**
   * 接听电话响应事件
   */
  const handleCallResponse = async (status: number) => {
    try {
      info('[收到通知] 接听电话响应事件')
      // 发送挂断消息
      sendRtcCall2VideoCallResponse(status)
      await endCall()
    } finally {
      clear()
    }
  }

  /**
   * 结束通话
   */
  const endCall = async () => {
    try {
      info('[收到通知] 结束通话')
      // 移动端router 回退
      if (!isMobile()) {
        await getCurrentWebviewWindow().close()
      } else {
        if (router.currentRoute.value.path === '/mobile/rtcCall') {
            router.back()
        }
        callStore.endCall()
      }
    } finally {
      clear()
    }
  }

  // 发送 ws 请求，通知双方通话状态
  // -1 = 超时 0 = 拒绝 1 = 接通 2 = 挂断
  const sendRtcCall2VideoCallResponse = async (status: number) => {
    try {
      info(`发送 ws 请求，通知双方通话状态 ${status}`)
      await rustWebSocketClient.sendMessage({
        type: WsRequestMsgType.VIDEO_CALL_RESPONSE,
        data: {
          callerUid: remoteUserId, // For group, this might be tricky if we don't have a single caller
          roomId: roomId,
          accepted: status
        }
      })
    } catch (error) {
      console.error('发送通话响应失败:', error)
    }
  }

  // 获取设备列表
  const getDevices = async () => {
    try {
      info('start getDevices')
      isDeviceLoad.value = true

      // 先请求权限以获取完整的设备信息
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true })
        stream.getTracks().forEach((track) => track.stop()) // 立即停止流
      } catch (_permissionError) {
        error('Permission denied, will get limited device info')
      }

      const devices = (await navigator.mediaDevices.enumerateDevices()) || []
      info(`getDevices, devices: ${JSON.stringify(devices)}`)
      if (devices.length === 0) {
        return false
      }
      audioDevices.value = devices.filter((device) => device.kind === 'audioinput')
      videoDevices.value = devices.filter((device) => device.kind === 'videoinput')
      // 默认选择 “default” | "第一个" 设备
      selectedAudioDevice.value =
        audioDevices.value.find((device) => device.deviceId === 'default')?.deviceId ||
        audioDevices.value?.[0]?.deviceId
      selectedVideoDevice.value =
        videoDevices.value.find((device) => device.deviceId === 'default')?.deviceId ||
        videoDevices.value?.[0]?.deviceId
      isDeviceLoad.value = false
      return true
    } catch (err) {
      window.$message.error('获取设备失败!')
      error(`获取设备失败: ${err}`)
      // 默认没有设备
      selectedAudioDevice.value = selectedAudioDevice.value || null
      selectedVideoDevice.value = selectedVideoDevice.value || null
      isDeviceLoad.value = false
      return false
    }
  }

  // 获取本地媒体流
  const getLocalStream = async (type: CallTypeEnum) => {
    try {
      info('获取本地媒体流')
      const constraints = {
        audio: audioDevices.value.length > 0 ? { deviceId: selectedAudioDevice.value || undefined } : false,
        video:
          type === CallTypeEnum.VIDEO && videoDevices.value.length > 0
            ? { deviceId: selectedVideoDevice.value || undefined }
            : false
      }
      if (!constraints.audio && !constraints.video) {
        window.$message.error('没有可用的设备!')
        // 没有可用设备时自动挂断并关闭窗口
        setTimeout(async () => {
          if (isReceiver) {
            // 接听方：发送拒绝响应
            await handleCallResponse(0)
          } else {
            // 发起方：直接结束通话
            await handleCallResponse(2)
          }
        }, 1000)
        return false
      }
      localStream.value = await navigator.mediaDevices.getUserMedia(constraints)
      // 打印 localStream 的信息（不能直接序列号 stream，不然会返回null）
      info(`get localStream success`)
      info(`localStream.id: ${localStream.value?.id}`)
      info(`localStream.active: ${localStream.value?.active}`)
      info(`localStream.getTracks().length: ${localStream.value?.getTracks()?.length}`)
      // 打印每个轨道的信息
      localStream.value?.getTracks()?.forEach((track, index) => {
        info(`Track ${index}: kind=${track.kind}, label=${track.label}, enabled=${track.enabled}`)
      })

      const audioTrack = localStream.value.getAudioTracks()[0]
      if (audioTrack) {
        // 检查音频轨道是否真的在工作
        info(`Audio track enabled: ${audioTrack.enabled}`)
        info(`Audio track muted: ${audioTrack.muted}`)
        info(`Audio track readyState: ${audioTrack.readyState}`)

        // 强制启用音频轨道
        audioTrack.enabled = true
      }

      // 默认关闭摄像头但保持轨道存在 (仅视频通话时)
      const videoTrack = localStream.value.getVideoTracks()[0]
      if (videoTrack && type === CallTypeEnum.VIDEO) {
        videoTrack.enabled = false
        isVideoEnabled.value = false
        info('Default camera set to OFF')
      } else if (videoTrack) {
        // 如果意外获取了视频轨道但不是视频通话，也关闭
        videoTrack.enabled = false
        isVideoEnabled.value = false
      }

      return true
    } catch (err) {
      console.error('获取本地流失败:', err)
      window.$message.error('获取本地媒体流失败，请检查设备!')
      error(`获取本地媒体流失败，请检查设备! ${err}`)
      await sendRtcCall2VideoCallResponse(2)
      return false
    }
  }

  // 创建 RTCPeerConnection (Refactored to support targetUid)
  const createPeerConnection = (targetUid: string) => {
    try {
      const pc = new RTCPeerConnection(configuration)

      // 监听远程流
      pc.ontrack = (event) => {
        info(`pc 监听到 ontrack 事件 from ${targetUid}`)
        if (event.streams[0]) {
          console.log(`收到远程流 from ${targetUid}:`, event.streams[0])
          remoteStreams.set(targetUid, event.streams[0])
          // Backward compatibility for 1-on-1
          if (!isGroup) {
            remoteStream.value = event.streams[0]
          }
        } else {
          remoteStreams.delete(targetUid)
          if (!isGroup) remoteStream.value = null
        }
      }

      // 添加本地流
      info('添加本地流到 PC')
      if (localStream.value) {
        localStream.value.getTracks().forEach((track) => {
          localStream.value && pc.addTrack(track, localStream.value)
        })
      } else {
        console.warn('localStream 为 null，无法添加本地流到 PeerConnection')
      }

      // 连接状态变化
      pc.onconnectionstatechange = (e) => {
        info(`RTC 连接状态变化 (${targetUid}): ${pc.connectionState}`)
        switch (pc.connectionState) {
          case 'new':
            info('RTC 连接新建')
            break
          case 'connecting':
            info('RTC 连接中')
            // Only set global status if it's the first connection or 1-on-1
            if (!isGroup) connectionStatus.value = RTCCallStatus.CALLING
            break
          case 'connected':
            info('RTC 连接成功')
            // For group, if at least one is connected, we consider it connected?
            connectionStatus.value = RTCCallStatus.ACCEPT
            startCallTimer() // 开始计时
            // 接通后将窗口置顶展示并聚焦
            void focusCurrentWindow()
            break
          case 'disconnected':
            info('RTC 连接断开')
            // Handle disconnection for specific user
            peerConnections.delete(targetUid)
            remoteStreams.delete(targetUid)
            if (!isGroup) {
                connectionStatus.value = RTCCallStatus.END
                window.$message.error('RTC通讯连接失败!')
                setTimeout(async () => {
                  await endCall()
                }, 500)
            }
            break
          case 'closed':
            info('RTC 连接关闭')
            peerConnections.delete(targetUid)
            remoteStreams.delete(targetUid)
            if (!isGroup) {
                connectionStatus.value = RTCCallStatus.END
                setTimeout(async () => {
                  await endCall()
                }, 500)
            }
            break
          case 'failed':
            if (!isGroup) connectionStatus.value = RTCCallStatus.ERROR
            info('RTC 连接失败')
            if (!isGroup) {
                window.$message.error('RTC通讯连接失败!')
                setTimeout(async () => {
                  await endCall()
                }, 500)
            }
            break
          default:
            info('RTC 连接状态变化: ', pc.connectionState)
            break
        }
        // @ts-expect-error
        if (!isGroup) rtcStatus.value = (e?.currentTarget?.connectionState || pc.connectionState) as RTCPeerConnectionState
      }
      
      // 创建信道 (Only needed if we use data channel)
      channel.value = pc.createDataChannel('chat')
      
      pc.onicecandidate = async (event) => {
        info('pc 监听到 onicecandidate 事件')
        if (event.candidate && roomId) {
          try {
            // For 1-on-1, use pendingCandidates array. For group, we need a map?
            // Actually, pendingCandidates was an array. Let's make it a map for group.
            if (isGroup) {
                if (!pendingCandidates.value.has(targetUid)) {
                    pendingCandidates.value.set(targetUid, [])
                }
                pendingCandidates.value.get(targetUid)?.push(event.candidate)
            } else {
                // Legacy support
                // @ts-ignore
                if (!pendingCandidates.value.push) {
                     // @ts-ignore
                     pendingCandidates.value = []
                }
                // @ts-ignore
                pendingCandidates.value.push(event.candidate)
            }
            // If connection is already established, send immediately? 
            // The logic below 'lisendCandidate' handles flushing.
          } catch (err) {
            console.error('发送ICE候选者出错:', err)
          }
        }
      }
      
      peerConnections.set(targetUid, pc)
      // 1-on-1 compatibility
      if (!isGroup) peerConnection.value = pc
      
      return pc
    } catch (err) {
      console.error('创建 PeerConnection 失败:', err)
      connectionStatus.value = RTCCallStatus.ERROR
      throw err
    }
  }

  // 发起通话
  const startCall = async (roomId: string, type: CallTypeEnum, uidList?: string[]) => {
    try {
      if (!roomId) {
        return false
      }
      clear() // 清理资源
      if (!(await getDevices())) {
        window.$message.error('获取设备失败!')
        setTimeout(async () => {
          await handleCallResponse(0)
        }, 1000)
        return
      }
      // 保存通话信息
      rtcMsg.value = {
        roomId,
        callType: type,
        callerId: userStore.userInfo!.uid,
        uidList: uidList || []
      }
      isLinker.value = true // 标记是会话人
      // 设置30秒超时定时器
      callTimer.value = setTimeout(() => {
        if (connectionStatus.value === RTCCallStatus.CALLING && !isGroup) {
          window.$message.warning('通话无人接听，自动挂断')
          endCall()
        }
      }, MAX_TIME_OUT_SECONDS * 1000)

      if (!(await getLocalStream(type))) {
        clear()
        setTimeout(async () => {
          await endCall()
        }, 1000)
        return false
      }

      if (isGroup) {
          // Group Call: Don't create PC immediately. Send Join signal.
          // Wait for backend to broadcast JoinVideo or wait for Offers?
          // Simplest: Send Call Request (Join).
          await sendCall()
          // We don't create PC here. We wait for 'ws-join-video' or 'ws-webrtc-signal' (Offer).
      } else {
        // 1-on-1: Create PC and Offer immediately
        createPeerConnection(remoteUserId)
        const rtcOffer = await peerConnection.value!.createOffer()
        offer.value = rtcOffer
        await peerConnection.value!.setLocalDescription(rtcOffer)
        await sendCall()
      }
      
      // 播放铃声
      startBell()

      // 开始通话
      connectionStatus.value = RTCCallStatus.CALLING
      rtcStatus.value = 'new'
    } catch (err) {
      console.error('开始通话失败:', err)
      window.$message.error('RTC通讯连接失败!')
      clear()
      return false
    }
  }

  // 发送SDP offer
  const sendOffer = async (offer: RTCSessionDescriptionInit, targetUid: string) => {
    try {
      const signalData = {
        callerUid: userStore.userInfo!.uid,
        roomId: roomId,
        signal: JSON.stringify(offer),
        signalType: 'offer',
        targetUid: targetUid,
        video: callType === CallTypeEnum.VIDEO
      }

      info(`ws发送 offer to ${targetUid}`)
      await rustWebSocketClient.sendMessage({
        type: WsRequestMsgType.WEBRTC_SIGNAL,
        data: signalData
      })
    } catch (error) {
      console.error('Failed to send SDP offer:', error)
    }
  }

  const clear = () => {
    try {
      stopBell()
      if (callTimer.value) {
        clearTimeout(callTimer.value)
        callTimer.value = null
      }
      stopCallTimer()
      channel.value?.close?.()
      
      // Close all PCs
      peerConnections.forEach(pc => pc.close())
      peerConnections.clear()
      peerConnection.value = null
      
      localStream.value?.getTracks().forEach((track) => track.stop())
      remoteStreams.forEach(stream => stream.getTracks().forEach(t => t.stop()))
      remoteStreams.clear()
      remoteStream.value = null
      
    } catch (error) {
      window.$message.error('部分资源清理失败!')
      console.error('清理资源失败:', error)
    } finally {
      // Reset state
      rtcMsg.value = {
        roomId: undefined,
        callType: undefined,
        senderId: undefined
      }
      if (isGroup) {
          pendingCandidates.value = new Map()
      } else {
          // @ts-ignore
          pendingCandidates.value = []
      }
      audioDevices.value = []
      videoDevices.value = []
      selectedAudioDevice.value = null
      selectedVideoDevice.value = null
      localStream.value = null
      connectionStatus.value = undefined
      rtcStatus.value = undefined
      isScreenSharing.value = false
      isLinker.value = false
      channel.value = null
      channelStatus.value = undefined
    }
  }

  // 发送ICE候选者
  const sendIceCandidate = async (candidate: RTCIceCandidate, targetUid: string) => {
    try {
      info(`发送ICE候选者 to ${targetUid}`)
      const signalData = {
        roomId: roomId,
        signal: JSON.stringify(candidate),
        signalType: 'candidate',
        targetUid: targetUid,
        mediaType: callType === CallTypeEnum.VIDEO ? 'VideoSignal' : 'AudioSignal'
      }

      await rustWebSocketClient.sendMessage({
        type: WsRequestMsgType.WEBRTC_SIGNAL,
        data: signalData
      })
    } catch (error) {
      console.error('Failed to send ICE candidate:', error)
    }
  }

  // 处理收到的 offer - 接听者
  const handleOffer = async (signal: RTCSessionDescriptionInit, video: boolean, roomId: string, senderUid: string) => {
    try {
      console.log(`处理 offer from ${senderUid}`)
      connectionStatus.value = RTCCallStatus.CALLING
      await nextTick()

      await getDevices()
      const hasLocalStream = await getLocalStream(video ? CallTypeEnum.VIDEO : CallTypeEnum.AUDIO)

      stopBell()

      if (!hasLocalStream || !localStream.value) {
        await new Promise((resolve) => setTimeout(resolve, 3000))
        await handleCallResponse(0)
        return false
      }

      await nextTick()
      
      // Create PC for this sender
      const pc = createPeerConnection(senderUid)
      rtcStatus.value = 'new'

      info('设置远程描述')
      await pc.setRemoteDescription(signal)

      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)

      if (!roomId) {
        window.$message.error('房间号不存在，请重新连接！')
        return false
      }

      isLinker.value = true
      await sendAnswer(answer, senderUid)
      connectionStatus.value = RTCCallStatus.ACCEPT
      info('处理 offer 结束')
    } catch (e) {
      error(`处理 offer 失败: ${e}`)
      // await endCall() // Don't end call for group if one fails?
    }
  }

  // 发送SDP answer
  const sendAnswer = async (answer: RTCSessionDescriptionInit, targetUid: string) => {
    try {
      const signalData = {
        callerUid: userStore.userInfo!.uid,
        roomId: roomId,
        signal: JSON.stringify(answer),
        signalType: SignalTypeEnum.ANSWER,
        targetUid: targetUid,
        video: callType === CallTypeEnum.VIDEO
      }

      console.log('发送SDP answer', signalData)
      await rustWebSocketClient.sendMessage({
        type: WsRequestMsgType.WEBRTC_SIGNAL,
        data: signalData
      })
    } catch (error) {
      console.error('Failed to send SDP answer:', error)
    }
  }

  const handleAnswer = async (answer: RTCSessionDescriptionInit, _roomId: string, senderUid: string) => {
    try {
      info(`处理 answer 消息 from ${senderUid}`)
      const pc = peerConnections.get(senderUid)
      if (pc) {
        if (callTimer.value) {
          clearTimeout(callTimer.value)
          callTimer.value = null
        }

        stopBell()

        // 发起者 - 设置远程描述
        console.log('发起者 - 设置远程描述', answer)
        await pc.setRemoteDescription(answer)
      }
    } catch (error) {
      console.error('处理 answer 失败:', error)
      connectionStatus.value = RTCCallStatus.ERROR
      // await endCall()
    }
  }

  // 处理 ICE candidate
  const handleCandidate = async (signal: RTCIceCandidateInit, senderUid: string) => {
    try {
      const pc = peerConnections.get(senderUid)
      if (pc && pc.remoteDescription) {
        info('添加 candidate')
        await pc.addIceCandidate(signal)
      }
    } catch (error) {
      console.error('处理 candidate 失败:', error)
    }
  }

  const isVideoEnabled = ref(false)

  const toggleMute = () => {
    if (localStream.value) {
      const audioTrack = localStream.value.getAudioTracks()[0]
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled
      }
    }
  }

  const toggleVideo = async () => {
    if (localStream.value) {
      const videoTrack = localStream.value.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled
        isVideoEnabled.value = videoTrack.enabled
      } else if (callType === CallTypeEnum.VIDEO) {
        try {
          const constraints = {
            audio: false,
            video: videoDevices.value.length > 0 ? { deviceId: selectedVideoDevice.value || undefined } : true
          }

          const newStream = await navigator.mediaDevices.getUserMedia(constraints)
          const newVideoTrack = newStream.getVideoTracks()[0]

          if (newVideoTrack) {
             peerConnections.forEach(pc => {
                 pc.addTrack(newVideoTrack, localStream.value!)
             })
             localStream.value!.addTrack(newVideoTrack)
             isVideoEnabled.value = true
          }
        } catch (error) {
          console.error('重新获取视频轨道失败:', error)
          window.$message.error('无法开启摄像头')
        }
      }
    }
  }

  const switchAudioDevice = async (deviceId: string) => {
    try {
      selectedAudioDevice.value = deviceId
      if (localStream.value) {
        const newStream = await navigator?.mediaDevices?.getUserMedia({
          audio: { deviceId: { exact: deviceId } },
          video:
            rtcMsg.value.callType === CallTypeEnum.VIDEO
              ? selectedVideoDevice.value
                ? { deviceId: { exact: selectedVideoDevice.value || undefined } }
                : false
              : false
        })
        const newAudioTrack = newStream.getAudioTracks()[0]
        const oldAudioTrack = localStream.value.getAudioTracks()[0]

        if (newAudioTrack) {
          if (!oldAudioTrack) {
            localStream.value.addTrack(newAudioTrack)
            peerConnections.forEach(pc => pc.addTrack(newAudioTrack, localStream.value!))
            return
          }
          peerConnections.forEach(pc => {
              pc.getSenders().forEach((sender) => {
                if (sender.track && sender.track.kind === 'audio') {
                  sender?.replaceTrack?.(newAudioTrack)
                }
              })
          })
          oldAudioTrack && localStream.value.removeTrack(oldAudioTrack)
          localStream.value.addTrack(newAudioTrack)
        } else {
          window.$message.error('切换设备不存在或不支持，请重新选择！')
        }
      }
    } catch (error) {
      window.$message.error('切换音频设备失败！')
      console.error('切换音频设备失败:', error)
    }
  }

  const getFrontAndBackCameras = () => {
    const frontCamera = videoDevices.value.find(
      (device) =>
        device.label.toLowerCase().includes('front') ||
        device.label.toLowerCase().includes('前置') ||
        device.label.toLowerCase().includes('user')
    )

    const backCamera = videoDevices.value.find(
      (device) =>
        device.label.toLowerCase().includes('back') ||
        device.label.toLowerCase().includes('后置') ||
        device.label.toLowerCase().includes('environment') ||
        device.label.toLowerCase().includes('rear')
    )

    return { frontCamera, backCamera }
  }

  const switchCameraFacing = async () => {
    if (!isMobile) {
      console.warn('摄像头翻转功能仅在移动端可用')
      return
    }

    try {
      const { frontCamera, backCamera } = getFrontAndBackCameras()

      if (!frontCamera || !backCamera) {
        await switchVideoDevice('user')
        return
      }

      const currentDevice = selectedVideoDevice.value
      const targetDevice = currentDevice === frontCamera.deviceId ? backCamera : frontCamera
      await switchVideoDevice(targetDevice.deviceId)
    } catch (error) {
      window.$message.error('摄像头翻转失败！')
      console.error('摄像头翻转失败:', error)
    }
  }

  const switchVideoDevice = async (deviceId: string) => {
    try {
      selectedVideoDevice.value = deviceId
      if (localStream.value && localStream.value.getVideoTracks().length > 0) {
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: selectedAudioDevice.value ? { deviceId: { exact: selectedAudioDevice.value || undefined } } : false,
          video: { deviceId: { exact: deviceId } }
        })

        const newVideoTrack = newStream.getVideoTracks()[0]
        const oldVideoTrack = localStream.value.getVideoTracks()[0]

        if (newVideoTrack) {
          if (!oldVideoTrack) {
            localStream.value.addTrack(newVideoTrack)
            peerConnections.forEach(pc => pc.addTrack(newVideoTrack, localStream.value!))
            return
          }
          peerConnections.forEach(pc => {
              pc.getSenders().forEach((sender) => {
                if (sender.track && sender.track.kind === 'video') {
                  sender.replaceTrack(newVideoTrack)
                }
              })
          })
          oldVideoTrack && localStream.value.removeTrack(oldVideoTrack)
          localStream.value.addTrack(newVideoTrack)
        } else {
          window.$message.error('切换设备不存在或不支持，请重新选择！')
        }
      }
    } catch (error) {
      window.$message.error('切换视频设备失败！')
      console.error('切换视频设备失败:', error)
    }
  }

  const stopScreenShare = () => {
    if (isScreenSharing.value) {
      isScreenSharing.value = false
      if (localStream.value) {
        localStream.value.getTracks().forEach((track) => track.stop())
      }
      if (!selectedVideoDevice.value || !rtcMsg.value.callType) {
        return false
      }
      getLocalStream(rtcMsg.value.callType)
      selectedVideoDevice.value && switchVideoDevice(selectedVideoDevice.value)
      return true
    }
    return false
  }

  const startScreenShare = async () => {
    try {
      if (!navigator?.mediaDevices?.getDisplayMedia) {
        window.$message.warning('当前设备不支持桌面共享功能！')
        return
      }
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true
      })
      if (!screenStream) {
        return
      }

      if (localStream.value) {
        localStream.value.getTracks().forEach((track) => track.stop())
      }

      localStream.value = screenStream
      screenStream.getTracks().forEach((track) => {
        if (localStream.value) {
          peerConnections.forEach(pc => pc.addTrack(track, localStream.value!))
        }
      })
      const newVideoTrack = screenStream.getVideoTracks()[0]
      const oldVideoTrack = localStream.value.getVideoTracks()[0]
      if (!newVideoTrack) {
        window.$message.error('桌面共享失败，请检查权限设置!')
        return
      }
      newVideoTrack.onended = () => {
        window.$message.warning('屏幕共享已结束 ~')
        stopScreenShare()
      }
      peerConnections.forEach(pc => {
          pc.getSenders().forEach((sender) => {
            if (sender.track && sender.track.kind === 'video') {
              sender.replaceTrack(newVideoTrack)
            }
          })
      })
      oldVideoTrack && localStream.value.removeTrack(oldVideoTrack)
      localStream.value.addTrack(newVideoTrack)
      isScreenSharing.value = true
    } catch (error: any) {
      console.error('开始桌面共享失败:', error)
      isScreenSharing.value = false
      stopScreenShare()
      if (error?.name === 'NotAllowedError') {
        window.$message.warning('已取消屏幕共享...')
        return
      }
      window.$message.error('桌面共享失败，请检查权限设置!')
    }
  }

  const lisendCandidate = async (targetUid: string) => {
    const pc = peerConnections.get(targetUid)
    if (!pc) {
      return
    }

    info(`第一次交换 ICE candidates with ${targetUid}...`)
    
    let candidates: RTCIceCandidate[] = []
    if (isGroup) {
        candidates = pendingCandidates.value.get(targetUid) || []
        pendingCandidates.value.set(targetUid, [])
    } else {
        // @ts-ignore
        candidates = pendingCandidates.value || []
        // @ts-ignore
        pendingCandidates.value = []
    }

    if (candidates.length > 0) {
      candidates.forEach(async (candidate) => {
        await sendIceCandidate(candidate, targetUid)
      })
    }

    pc.onicecandidate = async (event) => {
      if (event.candidate) {
        info(`第二次交换 ICE candidates with ${targetUid}...`)
        await sendIceCandidate(event.candidate, targetUid)
      }
    }
  }

  // 处理接收到的信令消息
  const handleSignalMessage = async (data: WSRtcCallMsg) => {
    try {
      info(`处理信令消息 type=${data.signalType} from=${data.callerId}`)
      const signal = JSON.parse(data.signal)
      const senderUid = data.callerId || data.senderId // Use callerId as sender

      if (!senderUid) return

      switch (data.signalType) {
        case SignalTypeEnum.OFFER:
          await handleOffer(signal, true, roomId, senderUid)
          await lisendCandidate(senderUid)
          break

        case SignalTypeEnum.ANSWER:
          await handleAnswer(signal, roomId, senderUid)
          await lisendCandidate(senderUid)
          break

        case SignalTypeEnum.CANDIDATE:
          if (signal.candidate) {
            info('收到 candidate 信令')
            await handleCandidate(signal, senderUid)
          }
          break

        default:
          console.log('未知信令类型:', data.signalType)
      }
    } catch (error) {
      console.error('处理信令消息错误:', error)
    }
  }

  void (async () => {
    await addListener(
      listen('ws-webrtc-signal', (event: any) => {
        info(`收到信令消息: ${JSON.stringify(event.payload)}`)
        handleSignalMessage(event.payload)
      }),
      `${roomId}-ws-webrtc-signal`
    )
    await addListener(
      listen('ws-call-accepted', (event: any) => {
        info(`通话被接受: ${JSON.stringify(event.payload)}`)
        // 1-on-1 logic: sending offer to remoteUserId
        if (!isReceiver && !isGroup) {
          sendOffer(offer.value!, remoteUserId)
          void focusCurrentWindow()
        }
      }),
      `${roomId}-ws-call-accepted`
    )
    
    // Group Call: Handle Join Video
    await addListener(
      listen('ws-join-video', (event: any) => {
          info(`User Joined Video: ${JSON.stringify(event.payload)}`)
          // payload: { uid: string, ... }
          const joinedUid = event.payload.uid
          if (joinedUid && joinedUid !== userStore.userInfo?.uid) {
              // Create PC and Offer for this user
              if (!peerConnections.has(joinedUid)) {
                  createPeerConnection(joinedUid)
                  const pc = peerConnections.get(joinedUid)
                  if (pc) {
                      pc.createOffer().then(async (rtcOffer) => {
                          await pc.setLocalDescription(rtcOffer)
                          await sendOffer(rtcOffer, joinedUid)
                      })
                  }
              }
          }
      }),
      `${roomId}-ws-join-video`
    )
    
    // Group Call: Handle Leave Video
    await addListener(
      listen('ws-leave-video', (event: any) => {
          info(`User Left Video: ${JSON.stringify(event.payload)}`)
          const leftUid = event.payload.uid
          if (leftUid) {
              const pc = peerConnections.get(leftUid)
              if (pc) {
                  pc.close()
                  peerConnections.delete(leftUid)
              }
              remoteStreams.delete(leftUid)
          }
      }),
      `${roomId}-ws-leave-video`
    )

    await addListener(
      listen('ws-room-closed', (event: any) => {
        info(`房间已关闭: ${JSON.stringify(event.payload)}`)
        endCall()
      }),
      `${roomId}-ws-room-closed`
    )
    await addListener(
      listen('ws-dropped', (_: any) => {
        endCall()
      }),
      `${roomId}-ws-dropped`
    )
    await addListener(
      listen('ws-call-rejected', (event: any) => {
        info(`通话被拒绝: ${JSON.stringify(event.payload)}`)
        if (!isGroup) endCall() // Only end call if 1-on-1
      }),
      `${roomId}-ws-call-rejected`
    )
    await addListener(
      listen('ws-cancel', (event: any) => {
        info(`已取消通话: ${JSON.stringify(event.payload)}`)
        endCall()
      }),
      `${roomId}-ws-cancel`
    )
    await addListener(
      listen('ws-timeout', (event: any) => {
        info(`已取消通话: ${JSON.stringify(event.payload)}`)
        if (!isGroup) endCall()
      }),
      `${roomId}-ws-timeout`
    )
  })()

  onMounted(async () => {
    await loadIceServers()
    if (!isReceiver) {
      console.log(`调用方发送${callType === CallTypeEnum.VIDEO ? '视频' : '语音'}通话请求`)
      // Group call logic is handled inside startCall
      // Use provided uidList for group calls, or fallback to remoteUserId for 1-on-1
      const targets = isGroup && uidList && uidList.length > 0 ? uidList : [remoteUserId]
      await startCall(roomId, callType, targets)
    }
  })

  onUnmounted(() => {
    useMitt.off(WsResponseMessageType.WEBRTC_SIGNAL, handleSignalMessage)
  })

  return {
    startCallTimer,
    stopScreenShare,
    startScreenShare,
    toggleVideo,
    switchVideoDevice,
    switchCameraFacing,
    switchAudioDevice,
    isScreenSharing,
    selectedVideoDevice,
    selectedAudioDevice,
    localStream,
    remoteStream,
    remoteStreams,
    peerConnection,
    getLocalStream,
    startCall,
    handleCallResponse,
    callDuration,
    connectionStatus,
    toggleMute,
    sendRtcCall2VideoCallResponse,
    isVideoEnabled,
    stopBell,
    startBell,
    pauseBell,
    playBell
  }
}
