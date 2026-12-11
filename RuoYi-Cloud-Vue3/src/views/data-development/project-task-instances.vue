<script setup lang="ts">
import { ElMessage, ElMessageBox } from 'element-plus'
import { forceProjectTaskSuccess, getProjectTaskInstances, getProjectTaskLog, type ProjectTaskInstance } from '@/api/portal/scheduler-project'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; active: boolean; workflowInstanceId?: number }>()
const emit = defineEmits<{ clearWorkflow: [] }>()
const canLog = computed(() => checkPermi(['scheduler:task:log']))
const canControl = computed(() => checkPermi(['scheduler:task:control']))
const rows = ref<ProjectTaskInstance[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const loading = ref(false)
const acting = ref(false)
const error = ref('')
const dates = ref<string[] | null>(null)
const filters = reactive({ taskName: '', workflowInstanceName: '', executorName: '', host: '', state: '', executeType: 'BATCH' })
const labels: Record<string, string> = {
  SUBMITTED_SUCCESS: '已提交', RUNNING_EXECUTION: '运行中', PAUSE: '已暂停', SUCCESS: '成功', FAILURE: '失败',
  KILL: '已终止', NEED_FAULT_TOLERANCE: '待容错', FORCED_SUCCESS: '强制成功', DELAY_EXECUTION: '延迟执行',
  DISPATCH: '已派发', SKIP: '跳过'
}
const forceable = new Set(['FAILURE', 'NEED_FAULT_TOLERANCE', 'KILL'])
let requestId = 0
const logTask = ref<ProjectTaskInstance>()
const logMessage = ref('')
const logError = ref('')
const logLoading = ref(false)
const logOffset = ref(0)
const logMore = ref(false)
const logLimit = 200
let logRequest = 0

async function load() {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getProjectTaskInstances(props.projectCode, {
      pageNo: page.value, pageSize, workflowInstanceId: props.workflowInstanceId,
      taskName: filters.taskName.trim() || undefined, workflowInstanceName: filters.workflowInstanceName.trim() || undefined,
      executorName: filters.executorName.trim() || undefined, host: filters.host.trim() || undefined,
      state: filters.state || undefined, executeType: filters.executeType, startDate: dates.value?.[0], endDate: dates.value?.[1]
    })
    if (id !== requestId) return
    rows.value = result.totalList
    total.value = result.total
  } catch (cause) {
    if (id === requestId) {
      rows.value = []
      total.value = 0
      error.value = cause instanceof BusinessError ? cause.message : '无法读取任务实例'
    }
  } finally {
    if (id === requestId) loading.value = false
  }
}

function search() {
  page.value = 1
  void load()
}

async function force(row: ProjectTaskInstance) {
  const confirmed = await ElMessageBox.confirm(`将「${row.name}」标记为成功？这会改变调度记录。`, '强制成功',
    { type: 'warning', confirmButtonText: '确认强制成功', cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || acting.value) return
  acting.value = true
  try {
    await forceProjectTaskSuccess(props.projectCode, row.id)
    ElMessage.success('任务已标记为成功')
    await load()
  } catch (cause) {
    ElMessage.error(cause instanceof BusinessError ? cause.message : '无法设置任务状态')
  } finally {
    acting.value = false
  }
}

async function readLog(offset: number) {
  const task = logTask.value
  if (!task) return
  const id = ++logRequest
  logLoading.value = true
  logError.value = ''
  try {
    const result = await getProjectTaskLog(task.id, offset, logLimit)
    if (id !== logRequest) return
    logMessage.value = result.message
    logOffset.value = offset
    logMore.value = result.lineNum >= logLimit
  } catch (cause) {
    if (id === logRequest) logError.value = cause instanceof BusinessError ? cause.message : '无法读取任务日志'
  } finally {
    if (id === logRequest) logLoading.value = false
  }
}
function showLog(row: ProjectTaskInstance) {
  logTask.value = row
  logMessage.value = ''
  logMore.value = false
  logOffset.value = 0
  void readLog(0)
}
function closeLog() {
  logRequest++
  logTask.value = undefined
  logLoading.value = false
}
function saveLogPage() {
  const url = URL.createObjectURL(new Blob([logMessage.value], { type: 'text/plain;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `task-${logTask.value?.id}-${logOffset.value}.log`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
watch(() => [props.active, props.workflowInstanceId], () => { if (props.active) search() }, { immediate: true })
</script>

<template>
  <div class="task-toolbar">
    <el-tag v-if="workflowInstanceId" closable @close="emit('clearWorkflow')">工作流实例 #{{ workflowInstanceId }}</el-tag>
    <el-select v-model="filters.executeType" aria-label="任务运行方式" @change="search">
      <el-option label="批任务" value="BATCH" /><el-option label="流任务" value="STREAM" />
    </el-select>
    <el-input v-model="filters.taskName" aria-label="任务实例名称筛选" placeholder="任务名称" clearable @keyup.enter="search" />
    <el-input v-if="!workflowInstanceId && filters.executeType === 'BATCH'" v-model="filters.workflowInstanceName"
      aria-label="工作流实例名称筛选" placeholder="工作流实例" clearable @keyup.enter="search" />
    <el-input v-model="filters.executorName" aria-label="执行用户筛选" placeholder="执行用户" clearable @keyup.enter="search" />
    <el-input v-model="filters.host" aria-label="主机筛选" placeholder="主机" clearable @keyup.enter="search" />
    <el-select v-model="filters.state" aria-label="任务状态筛选" placeholder="全部状态" clearable @change="search">
      <el-option v-for="(label, state) in labels" :key="state" :label="label" :value="state" />
    </el-select>
    <el-date-picker v-model="dates" type="datetimerange" value-format="YYYY-MM-DD HH:mm:ss"
      start-placeholder="开始时间" end-placeholder="结束时间" />
    <el-button @click="search">查询任务实例</el-button>
  </div>
  <el-alert v-if="error" type="error" :title="error" :closable="false" />
  <el-table v-loading="loading" :data="rows" row-key="id" empty-text="暂无任务实例">
    <el-table-column prop="id" label="#" width="76" />
    <el-table-column prop="name" label="任务名称" min-width="150" show-overflow-tooltip />
    <el-table-column label="工作流实例" min-width="225" show-overflow-tooltip>
      <template #default="{ row }">{{ row.workflowInstanceName || row.workflowInstanceId || '—' }}</template>
    </el-table-column>
    <el-table-column prop="executorName" label="执行用户" width="110" />
    <el-table-column prop="taskType" label="节点类型" width="100" />
    <el-table-column label="状态" width="102">
      <template #default="{ row }"><el-tag>{{ labels[row.state] || row.state }}</el-tag></template>
    </el-table-column>
    <el-table-column prop="submitTime" label="提交时间" width="174" />
    <el-table-column prop="startTime" label="开始时间" width="174" />
    <el-table-column prop="endTime" label="结束时间" width="174" />
    <el-table-column prop="duration" label="运行时长" width="110" />
    <el-table-column prop="retryTimes" label="重试次数" width="95" />
    <el-table-column label="空跑标识" width="95">
      <template #default="{ row }">{{ row.dryRun === 1 ? '是' : row.dryRun === 0 ? '否' : '—' }}</template>
    </el-table-column>
    <el-table-column prop="host" label="主机" width="165" show-overflow-tooltip />
    <el-table-column prop="appLink" label="应用链接" min-width="145" show-overflow-tooltip />
    <el-table-column v-if="canLog || canControl" label="操作" width="168" fixed="right">
      <template #default="{ row }">
        <el-button v-if="canLog" link type="primary" @click="showLog(row)">查看日志</el-button>
        <el-button v-if="canControl && filters.executeType === 'BATCH'" link type="warning"
          :disabled="acting || !forceable.has(row.state)" @click="force(row)">强制成功</el-button>
      </template>
    </el-table-column>
  </el-table>
  <el-pagination v-if="total > pageSize" v-model:current-page="page" :page-size="pageSize" :total="total"
    layout="prev, pager, next" @current-change="load" />
  <el-dialog :model-value="!!logTask" title="任务运行日志" width="min(920px, 94vw)" @close="closeLog">
    <el-alert v-if="logError" type="error" :title="logError" :closable="false" />
    <pre v-loading="logLoading" class="task-log">{{ logMessage || (logLoading ? '' : '暂无日志') }}</pre>
    <template #footer>
      <el-button :disabled="logLoading || logOffset === 0" @click="readLog(logOffset - logLimit)">上一页</el-button>
      <el-button :disabled="logLoading || !logMore" @click="readLog(logOffset + logLimit)">下一页</el-button>
      <el-button :disabled="logLoading" @click="readLog(logOffset)">刷新日志</el-button>
      <el-button :disabled="logLoading || !logMessage" @click="saveLogPage">下载当前页</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.task-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.task-toolbar :is(.el-select, .el-input) { width: 155px; }
.task-log { min-height: 150px; max-height: 50vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
