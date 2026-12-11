<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteSchedulerSchedule, getSchedulerSchedule, previewSchedulerSchedule, releaseSchedulerSchedule,
  saveSchedulerSchedule, type SchedulerSchedule, type SchedulerScheduleInput, type SchedulerWorkflow } from '@/api/portal/scheduler'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; workflow: SchedulerWorkflow }>()
const emit = defineEmits<{ close: []; changed: [] }>()
const busy = ref(false)
const loadFailed = ref(false)
const error = ref('')
const dates = ref<string[] | null>(null)
const schedule = ref<SchedulerSchedule | null>(null)
const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const draft = reactive<SchedulerScheduleInput>({
  startTime: formatDate(new Date(Date.now() + 60_000)),
  endTime: formatDate(new Date(Date.now() + 365 * 86400_000)),
  timezoneId: timezone, crontab: '0 0 2 * * ?', missedFirePolicy: 'SKIP_MISSED', failureStrategy: 'END'
})
const original = { ...draft }
const snapshot = ref('')
const dirty = computed(() => JSON.stringify(draft) !== snapshot.value)
const workflowOnline = computed(() => (schedule.value?.workflowReleaseState ?? props.workflow.releaseState) === 'ONLINE')
const scheduleOnline = computed(() => schedule.value?.releaseState === 'ONLINE')
const canSave = computed(() => !loadFailed.value && !scheduleOnline.value && (workflowOnline.value || !!schedule.value))
const canChangeState = computed(() => !!schedule.value && (scheduleOnline.value || (workflowOnline.value && !dirty.value)))

function formatDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function localInput(value: string | number) {
  return typeof value === 'number' ? formatDate(new Date(value)) : value.replace(' ', 'T').slice(0, 19)
}

function applySchedule(value: SchedulerSchedule | null) {
  schedule.value = value
  Object.assign(draft, value ? {
    id: value.id, crontab: value.crontab, timezoneId: value.timezoneId,
    startTime: localInput(value.startTime), endTime: localInput(value.endTime),
    missedFirePolicy: value.missedFirePolicy || 'SKIP_MISSED', failureStrategy: value.failureStrategy || 'END'
  } : { ...original, id: undefined })
  snapshot.value = JSON.stringify(draft)
}

function input(): SchedulerScheduleInput {
  const normalize = (value: string) => value.replace('T', ' ') + (value.length === 16 ? ':00' : '')
  return { ...draft, crontab: draft.crontab.trim(), timezoneId: draft.timezoneId.trim(),
    startTime: normalize(draft.startTime), endTime: normalize(draft.endTime) }
}

async function execute(operation: () => Promise<void>, fallback: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await operation()
  } catch (cause) {
    error.value = cause instanceof BusinessError ? cause.message : fallback
  } finally {
    busy.value = false
  }
}

function refresh() {
  return execute(async () => {
    loadFailed.value = true
    applySchedule(await getSchedulerSchedule(props.projectCode, props.workflow.code))
    loadFailed.value = false
  }, '无法读取定时配置')
}

function preview() {
  dates.value = null
  return execute(async () => {
    dates.value = await previewSchedulerSchedule(props.projectCode, props.workflow.code, input())
  }, '无法预览定时')
}

function save() {
  return execute(async () => {
    applySchedule(await saveSchedulerSchedule(props.projectCode, props.workflow.code, input()))
    emit('changed')
    ElMessage.success('定时配置已保存')
  }, '无法确认定时保存结果，请重新读取')
}

async function toggle() {
  if (!schedule.value || !canChangeState.value || busy.value) return
  const id = schedule.value.id
  const state = scheduleOnline.value ? 'OFFLINE' : 'ONLINE'
  const confirmed = await ElMessageBox.confirm(state === 'ONLINE'
    ? '确认启用定时？DolphinScheduler 将按已保存的 Cron 规则提交运行。'
    : '确认下线定时？已提交的实例会继续执行。', '变更定时状态',
    { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed) return
  await execute(async () => {
    await releaseSchedulerSchedule(props.projectCode, props.workflow.code, id, state)
    applySchedule(await getSchedulerSchedule(props.projectCode, props.workflow.code))
    emit('changed')
    ElMessage.success(state === 'ONLINE' ? '定时已上线' : '定时已下线')
  }, '无法确认定时状态，请重新读取')
}

async function remove() {
  if (!schedule.value || busy.value || scheduleOnline.value) return
  const id = schedule.value.id
  const confirmed = await ElMessageBox.confirm('确认删除已下线的定时配置？', '删除定时',
    { type: 'warning', confirmButtonText: '确认删除定时', cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed) return
  await execute(async () => {
    await deleteSchedulerSchedule(props.projectCode, props.workflow.code, id)
    applySchedule(null)
    emit('changed')
    ElMessage.success('定时已删除')
  }, '无法确认定时删除结果，请重新读取')
}

async function close() {
  if (busy.value) return
  if (snapshot.value && dirty.value) {
    const confirmed = await ElMessageBox.confirm('关闭后将丢弃未保存的定时配置。', '关闭定时管理',
      { type: 'warning', confirmButtonText: '放弃修改', cancelButtonText: '继续编辑' }).then(() => true, () => false)
    if (!confirmed) return
  }
  emit('close')
}

watch(draft, () => { dates.value = null })
onMounted(refresh)
</script>

<template>
  <el-dialog :model-value="true" title="工作流定时" width="min(650px, 94vw)" :before-close="close"
    :close-on-click-modal="false" :show-close="!busy">
    <div v-loading="busy" class="schedule-content">
      <header class="schedule-header">
        <strong>{{ workflow.name }}</strong>
        <el-tag v-if="schedule" :type="scheduleOnline ? 'success' : 'info'">{{ scheduleOnline ? '已上线' : '已下线' }}</el-tag>
        <el-tag v-else type="info">未配置</el-tag>
      </header>
      <el-alert v-if="!workflowOnline && !schedule && !loadFailed" title="请先上线工作流，再保存并启用定时。"
        type="info" :closable="false" />
      <el-form v-if="!loadFailed" class="schedule-fields" label-position="top" :disabled="busy || scheduleOnline"
        @submit.prevent>
        <el-form-item label="Quartz Cron" class="schedule-wide" required>
          <el-input v-model="draft.crontab" maxlength="120" placeholder="0 0 2 * * ?" />
        </el-form-item>
        <el-form-item label="开始时间" required>
          <el-input v-model="draft.startTime" type="datetime-local" step="1" />
        </el-form-item>
        <el-form-item label="结束时间" required>
          <el-input v-model="draft.endTime" type="datetime-local" step="1" />
        </el-form-item>
        <el-form-item label="时区" required>
          <el-input v-model="draft.timezoneId" placeholder="Asia/Shanghai" maxlength="80" />
        </el-form-item>
        <el-form-item label="任务失败时" required>
          <el-select v-model="draft.failureStrategy">
            <el-option label="结束工作流" value="END" />
            <el-option label="继续可运行的任务" value="CONTINUE" />
          </el-select>
        </el-form-item>
        <el-form-item label="漏调度处理" class="schedule-wide" required>
          <el-select v-model="draft.missedFirePolicy">
            <el-option label="跳过错过的触发时间" value="SKIP_MISSED" />
            <el-option label="立即补跑一次" value="FIRE_ONCE_NOW" />
            <el-option label="补跑所有错过的触发" value="FIRE_ALL_MISSED" />
          </el-select>
        </el-form-item>
      </el-form>
      <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
      <div v-if="dates" class="schedule-preview" aria-label="触发时间预览">
        <strong>后续触发时间</strong>
        <ol v-if="dates.length">
          <li v-for="date in dates" :key="date">{{ date }}</li>
        </ol>
        <p v-else>设定的时间范围内没有触发时间。</p>
      </div>
    </div>
    <template #footer>
      <div class="schedule-actions">
        <el-button :disabled="busy" @click="close">关闭</el-button>
        <el-button v-if="loadFailed" :disabled="busy" @click="refresh">重新读取</el-button>
        <template v-else>
          <el-button :disabled="busy" @click="preview">预览触发时间</el-button>
          <el-button v-if="schedule" :disabled="busy || !canChangeState" @click="toggle">
            {{ scheduleOnline ? '下线定时' : '上线定时' }}
          </el-button>
          <el-button v-if="schedule && !scheduleOnline" type="danger" plain :disabled="busy"
            @click="remove">删除定时</el-button>
          <el-button type="primary" :disabled="busy || !canSave" @click="save">保存定时</el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<style scoped>
.schedule-content { display: grid; gap: 12px; }
.schedule-header { display: flex; gap: 12px; align-items: center; }
.schedule-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
.schedule-fields :deep(.el-form-item) { margin-bottom: 0; }
.schedule-wide { grid-column: 1 / -1; }
.schedule-preview { padding: 10px 14px; background: var(--el-fill-color-lighter); border-radius: 6px; }
.schedule-preview ol, .schedule-preview p { margin: 6px 0 0; }
.schedule-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; }
.schedule-actions :deep(.el-button + .el-button) { margin-left: 0; }
@media (max-width: 600px) {
  .schedule-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
