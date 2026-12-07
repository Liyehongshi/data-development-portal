<script setup lang="ts">
import { useRoute } from 'vue-router'
import type { EmbeddedDashboard } from '@superset-ui/embedded-sdk'
import { getComponentSessionTicket, getGuestToken, getPortalEntry, type PortalEntry } from '@/api/portal'

const route = useRoute()
const entry = ref<PortalEntry>()
const reportHost = ref<HTMLElement>()
const loading = ref(false)
const failed = ref(false)
const frameVersion = ref(0)
const workbenchFrame = ref<HTMLIFrameElement>()
const frameReady = ref(false)
const ticketTarget = computed(() => {
  const target = route.query.target
  return target === 'seatunnel-home' || target === 'doris-console' ? target : undefined
})
const ticketSession = computed(() => !!ticketTarget.value && !!entry.value?.loginUrl)
const pendingKey = 'data-portal:component-pending'
const returnedKey = 'data-portal:component-returned'
let generation = 0
let frameReadyAt = 0
let dashboard: EmbeddedDashboard | undefined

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
  failed.value = false
  loading.value = true
  const target = route.query.target
  const instance = route.query.instance
  if (typeof target !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(target)) {
    loading.value = false
    return
  }
  try {
    const destination = await getPortalEntry(target, typeof instance === 'string' && /^\d{1,10}$/.test(instance) ? instance : undefined)
    if (attempt !== generation) return
    entry.value = destination
    if (destination.mode === 'frame') {
      const component = ticketTarget.value
      if (destination.loginUrl && component) {
        const ticket = await getComponentSessionTicket(component)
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
        if (destination.loginUrl) {
          const result = readIdentityResult(destination)
          if (!result) {
            startIdentitySession(destination)
            return
          }
          if (result === 'failed') {
            failed.value = true
            return
          }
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

function onSessionRequired(event: MessageEvent) {
  if (event.data !== 'data-portal:session-required' || event.origin !== entry.value?.origin ||
      event.source !== workbenchFrame.value?.contentWindow || !entry.value?.loginUrl || !frameReady.value) return
  frameReady.value = false
  if (Date.now() - frameReadyAt < 3000) {
    failed.value = true
  } else {
    void load()
  }
}

window.addEventListener('message', onSessionRequired)
watch(() => [route.query.target, route.query.instance], load, { immediate: true })
onUnmounted(() => {
  generation++
  dashboard?.unmount()
  window.removeEventListener('message', onSessionRequired)
})
</script>

<template>
  <section class="app-container workspace" v-loading="loading">
    <header class="workspace-header">
      <h1>{{ route.meta.title }}</h1>
      <div v-if="entry?.url" class="workspace-actions">
        <el-button @click="refreshFrame">刷新页面</el-button>
      </div>
    </header>
    <el-result v-if="failed" icon="warning" title="工作台暂时不可用" sub-title="请检查当前账号的权限和组件配置。">
      <template #extra><el-button type="primary" @click="load">重试</el-button></template>
    </el-result>
    <el-empty v-else-if="!loading && (!entry || entry.mode === 'unconfigured')" description="该入口尚未配置" />
    <iframe v-else-if="entry?.mode === 'frame' && entry.url && frameReady" ref="workbenchFrame" :key="frameVersion"
      :src="ticketSession ? 'about:blank' : entry.url" :name="ticketSession ? 'data-portal-workbench' : undefined"
      :title="String(route.meta.title || '组件工作台')" class="workspace-frame" />
    <div v-else-if="entry?.mode === 'report'" ref="reportHost" class="report-host" />
  </section>
</template>

<style scoped>
.workspace { min-height: 360px; }
.workspace-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px; margin-bottom: 12px; }
.workspace-header h1 { font-size: 18px; margin: 0; }
.workspace-frame, .report-host { display: block; width: 100%; min-height: 560px; height: calc(100dvh - 166px); border: 1px solid var(--el-border-color); border-radius: 6px; background: var(--el-bg-color); }
.report-host :deep(iframe) { width: 100%; height: 100%; border: 0; }
</style>
