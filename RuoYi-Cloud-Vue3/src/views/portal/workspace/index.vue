<script lang="ts">
const componentSessions = new Map<string, { portalToken: string; expiresAt: number }>()
</script>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import type { EmbeddedDashboard } from '@superset-ui/embedded-sdk'
import { getComponentSessionTicket, getGuestToken, getPortalEntry, type PortalEntry } from '@/api/portal'
import useUserStore from '@/store/modules/user'
import { getToken } from '@/utils/auth'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const entry = ref<PortalEntry>()
const reportHost = ref<HTMLElement>()
const loading = ref(false)
const failed = ref(false)
const frameVersion = ref(0)
const workbenchFrame = ref<HTMLIFrameElement>()
const frameReady = ref(false)
const frameUrl = ref<string>()
const checkingProject = ref(false)
const choosingProject = ref(false)
const projectHint = ref('')
const ticketSession = computed(() => !!entry.value?.ticketService && !!entry.value?.loginUrl)
// 用户信息可能尚未返回，此时退化为固定键，避免读写落在不同键上丢掉项目记忆。
const projectKey = computed(() => `data-portal:scheduler-project:${userStore.id || userStore.name || 'current'}`)
const pendingKey = 'data-portal:component-pending'
const returnedKey = 'data-portal:component-returned'
const projectCheckTimeout = 9000
let generation = 0
let frameReadyAt = 0
let reusedSession = false
let projectCheckTimer: ReturnType<typeof setTimeout> | undefined
let dashboard: EmbeddedDashboard | undefined

function stopProjectCheck() {
  if (projectCheckTimer !== undefined) {
    clearTimeout(projectCheckTimer)
    projectCheckTimer = undefined
  }
}

function startIdentitySession(destination: PortalEntry) {
  if (!destination.origin || !destination.loginUrl) return
  sessionStorage.setItem(pendingKey, JSON.stringify({
    origin: destination.origin,
    path: route.fullPath,
    expiresAt: Date.now() + 180_000
  }))
  location.assign(destination.loginUrl)
}

function readIdentityResult(destination: PortalEntry): 'ready' | 'failed' | undefined {
  const raw = sessionStorage.getItem(returnedKey)
  sessionStorage.removeItem(returnedKey)
  if (!raw) return
  try {
    const result = JSON.parse(raw)
    if (result.origin === destination.origin && result.path === route.fullPath && result.expiresAt > Date.now()) {
      return result.status === 'ready' ? 'ready' : 'failed'
    }
  } catch {
    return
  }
}

async function load() {
  const attempt = ++generation
  dashboard?.unmount()
  dashboard = undefined
  entry.value = undefined
  frameReady.value = false
  frameUrl.value = undefined
  checkingProject.value = false
  choosingProject.value = false
  projectHint.value = ''
  stopProjectCheck()
  reusedSession = false
  failed.value = false
  loading.value = true
  const target = route.query.target
  const instance = route.query.instance
  if (typeof target !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(target)) {
    loading.value = false
    return
  }
  try {
    const project = target.startsWith('scheduler-') ? route.query.project || sessionStorage.getItem(projectKey.value) : undefined
    const destination = await getPortalEntry(
      target,
      typeof instance === 'string' && /^[1-9][0-9]{0,17}$/.test(instance) ? instance : undefined,
      typeof project === 'string' && /^\d{1,19}$/.test(project) ? project : undefined
    )
    if (attempt !== generation) return
    entry.value = destination
    if (destination.mode === 'frame' || destination.mode === 'project-required') {
      const component = destination.ticketService
      if (destination.loginUrl && component) {
        const ticket = await getComponentSessionTicket(component, target)
        if (attempt !== generation) return
        frameReady.value = true
        frameReadyAt = Date.now()
        await nextTick()
        const frame = workbenchFrame.value
        if (attempt !== generation || !frame) return
        const form = document.createElement('form')
        form.method = 'post'
        form.action = destination.loginUrl
        form.target = frame.name
        form.hidden = true
        const value = document.createElement('input')
        value.type = 'hidden'
        value.name = 'ticket'
        value.value = ticket
        form.append(value)
        document.body.append(form)
        form.submit()
        form.remove()
      } else {
        if (destination.loginUrl && destination.origin) {
          const token = getToken()
          const result = readIdentityResult(destination)
          if (result === 'failed') {
            failed.value = true
            return
          }
          if (result === 'ready' && token) {
            componentSessions.set(destination.origin, { portalToken: token, expiresAt: Date.now() + 600_000 })
          }
          if (!result) {
            const session = componentSessions.get(destination.origin)
            reusedSession = !!session && session.portalToken === token && session.expiresAt > Date.now()
            if (!reusedSession) {
              startIdentitySession(destination)
              return
            }
          }
        }
        frameUrl.value = destination.url
        if (destination.mode === 'project-required') {
          chooseProject()
        } else if (destination.project && destination.origin && destination.projectPicker) {
          const check = new URL('/portal/project-check', destination.origin)
          check.searchParams.set('project', destination.project)
          checkingProject.value = true
          frameUrl.value = check.toString()
          // 检查页由组件代理提供，脚本缺失或被拦截时不会回消息，这里必须自己收尾。
          stopProjectCheck()
          projectCheckTimer = setTimeout(() => {
            projectCheckTimer = undefined
            if (attempt === generation && checkingProject.value) {
              chooseProject('暂时无法确认项目状态，请从列表重新选择。')
            }
          }, projectCheckTimeout)
        }
        frameReadyAt = Date.now()
        frameReady.value = true
      }
    }
    if (destination.mode === 'report' && destination.origin && destination.dashboardId) {
      const { embedDashboard } = await import('@superset-ui/embedded-sdk')
      await nextTick()
      if (attempt !== generation || !reportHost.value) return
      const embedded = await embedDashboard({
        id: destination.dashboardId,
        supersetDomain: destination.origin,
        mountPoint: reportHost.value,
        fetchGuestToken: () => getGuestToken(target),
        dashboardUiConfig: { hideTitle: true },
        iframeTitle: String(route.meta.title || '分析报表')
      })
      if (attempt === generation) dashboard = embedded
      else embedded.unmount()
    }
  } catch {
    if (attempt === generation) failed.value = true
  } finally {
    if (attempt === generation) loading.value = false
  }
}

function refreshFrame() {
  if (entry.value?.loginUrl) void load()
  else frameVersion.value++
}

function chooseProject(hint = '请在列表中打开一个项目。没有项目时可以先创建。') {
  if (!entry.value?.projectPicker) return
  stopProjectCheck()
  choosingProject.value = true
  checkingProject.value = false
  projectHint.value = hint
  frameUrl.value = entry.value.projectPicker
}

function onComponentMessage(event: MessageEvent) {
  const destination = entry.value
  if (!destination || event.origin !== destination.origin || event.source !== workbenchFrame.value?.contentWindow ||
      !frameReady.value) return
  if (event.data?.type === 'data-portal:project-check' && checkingProject.value &&
      event.data.project === destination.project) {
    stopProjectCheck()
    checkingProject.value = false
    if (event.data.status === 'ready') {
      frameUrl.value = destination.url
    } else if (event.data.status === 'unavailable') {
      if (sessionStorage.getItem(projectKey.value) === destination.project) sessionStorage.removeItem(projectKey.value)
      chooseProject('此项目已不存在或当前账号无权访问，请选择其他项目。')
    } else {
      chooseProject('暂时无法确认项目状态，请从列表重新选择。')
    }
    return
  }
  if (event.data?.type === 'data-portal:scheduler-project' && typeof route.query.target === 'string' &&
      route.query.target.startsWith('scheduler-') && typeof event.data.project === 'string' &&
      /^\d{1,19}$/.test(event.data.project)) {
    sessionStorage.setItem(projectKey.value, event.data.project)
    if (choosingProject.value) {
      if (route.query.project === event.data.project && route.query.instance == null) {
        void load()
      } else {
        void router.replace({ query: { ...route.query, project: event.data.project, instance: undefined } })
      }
    }
    return
  }
  if (event.data !== 'data-portal:session-required' || !entry.value?.loginUrl) return
  stopProjectCheck()
  checkingProject.value = false
  componentSessions.delete(event.origin)
  frameReady.value = false
  if (!reusedSession && Date.now() - frameReadyAt < 3000) {
    failed.value = true
  } else {
    void load()
  }
}

window.addEventListener('message', onComponentMessage)
watch(() => [route.query.target, route.query.instance, route.query.project], load, { immediate: true })
// 换账号后门户令牌即失效，内存里的组件会话状态要一起丢掉，否则会少一次身份重连。
watch(() => userStore.token, () => {
  componentSessions.clear()
  reusedSession = false
})
onUnmounted(() => {
  generation++
  stopProjectCheck()
  dashboard?.unmount()
  window.removeEventListener('message', onComponentMessage)
})
</script>

<template>
  <section class="app-container workspace" v-loading="loading">
    <header class="workspace-header">
      <h1>{{ route.meta.title }}</h1>
      <div v-if="entry?.url" class="workspace-actions">
        <el-button v-if="entry.projectPicker && frameReady && !choosingProject" @click="chooseProject()">切换项目</el-button>
        <el-button @click="refreshFrame">刷新页面</el-button>
      </div>
    </header>
    <el-result v-if="failed" icon="warning" title="工作台暂时不可用" sub-title="请检查当前账号的权限和组件配置。">
      <template #extra><el-button type="primary" @click="load">重试</el-button></template>
    </el-result>
    <el-empty v-else-if="!loading && (!entry || entry.mode === 'unconfigured')" description="该入口尚未配置" />
    <template v-else-if="entry?.url && frameReady">
      <el-alert v-if="projectHint" :title="projectHint" type="info" :closable="false" class="project-hint" />
      <iframe ref="workbenchFrame" :key="frameVersion"
        :src="ticketSession ? 'about:blank' : frameUrl || entry.url" :name="ticketSession ? 'data-portal-workbench' : undefined"
        :title="String(route.meta.title || '组件工作台')" class="workspace-frame" />
    </template>
    <div v-else-if="entry?.mode === 'report'" ref="reportHost" class="report-host" />
  </section>
</template>

<style scoped>
.workspace { min-height: 360px; }
.workspace-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
.workspace-header h1 { font-size: 18px; margin: 0; }
.project-hint { margin-bottom: 12px; }
.workspace-frame, .report-host { display: block; width: 100%; min-height: 560px; height: calc(100dvh - 166px); border: 1px solid var(--el-border-color); border-radius: 6px; background: var(--el-bg-color); }
.report-host :deep(iframe) { width: 100%; height: 100%; border: 0; }
</style>
