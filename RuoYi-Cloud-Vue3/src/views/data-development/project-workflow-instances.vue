<script setup lang="ts">
import BatchDelete from './batch-delete.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { controlSchedulerInstance, deleteSchedulerInstance, getSchedulerWorkflowInstances,
  type SchedulerInstanceAction, type SchedulerWorkflow, type SchedulerWorkflowInstance } from '@/api/portal/scheduler'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'
import WorkflowDagEditor from './workflow-dag-editor.vue'

const props = defineProps<{ projectCode: string; workflow?: SchedulerWorkflow; active: boolean }>()
const emit = defineEmits<{ clearWorkflow: []; tasks: [id: number] }>()
const page = ref(1)
const pageSize = 20
const total = ref(0)
const rows = ref<SchedulerWorkflowInstance[]>([])
const selected = shallowRef<SchedulerWorkflowInstance[]>([])
const selectedOnPage = computed(() => selected.value.filter(row => rows.value.includes(row) && (completed.has(row.state))))
const search = ref('')
const state = ref('')
const loading = ref(false)
const error = ref('')
const acting = ref(false)
const editor = ref<SchedulerWorkflowInstance>()
const canEdit = computed(() => checkPermi(['scheduler:instance:edit']))
const canControl = computed(() => checkPermi(['scheduler:instance:control']))
const canDelete = computed(() => checkPermi(['scheduler:instance:delete']))
const completed = new Set(['SUCCESS', 'FAILURE', 'STOP', 'PAUSE'])
const stateLabels: Record<string, string> = {
  SUBMITTED_SUCCESS: '已提交', RUNNING_EXECUTION: '运行中', READY_PAUSE: '准备暂停', PAUSE: '已暂停',
  READY_STOP: '准备停止', STOP: '已停止', FAILURE: '失败', SUCCESS: '成功',
  SERIAL_WAIT: '等待运行', FAILOVER: '容错切换'
}
const commandLabels: Record<string, string> = {
  START_PROCESS: '手动运行', SCHEDULER: '定时调度', REPEAT_RUNNING: '重跑',
  START_FAILURE_TASK_PROCESS: '重跑失败任务', RECOVER_SUSPENDED_PROCESS: '恢复运行',
  RECOVER_TOLERANCE_FAULT_PROCESS: '容错恢复', COMPLEMENT_DATA: '补数',
  START_CURRENT_TASK_PROCESS: '从指定任务运行', RECOVER_SERIAL_WAIT: '恢复串行等待'
}
const operations: Record<SchedulerInstanceAction, string> = {
  REPEAT_RUNNING: '重跑', START_FAILURE_TASK_PROCESS: '重跑失败任务',
  RECOVER_SUSPENDED_PROCESS: '恢复', PAUSE: '暂停', STOP: '停止'
}
let requestId = 0

async function load() {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getSchedulerWorkflowInstances(props.projectCode, {
      pageNo: page.value, pageSize, workflowCode: props.workflow?.code,
      searchVal: search.value.trim() || undefined, state: state.value || undefined
    })
    if (id !== requestId) return
    const lastPage = Math.max(1, Math.ceil(result.total / pageSize))
    if (page.value > lastPage) {
      page.value = lastPage
      await load()
      return
    }
    rows.value = result.totalList
    total.value = result.total
  } catch (cause) {
    if (id !== requestId) return
    rows.value = []
    total.value = 0
    error.value = cause instanceof BusinessError ? cause.message : '无法读取工作流实例'
  } finally {
    if (id === requestId) loading.value = false
  }
}

function searchInstances() {
  page.value = 1
  void load()
}

function changePage(value: number) {
  page.value = value
  void load()
}

function flag(value?: string | number) {
  if (value === 'YES' || value === 1 || value === '1') return '是'
  if (value === 'NO' || value === 0 || value === '0') return '否'
  return '—'
}

async function control(row: SchedulerWorkflowInstance, action: SchedulerInstanceAction) {
  const label = operations[action]
  const confirmed = await ElMessageBox.confirm(`确认${label}实例「${row.name}」？`, `${label}实例`,
    { type: 'warning', confirmButtonText: `确认${label}`, cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || acting.value) return
  acting.value = true
  try {
    await controlSchedulerInstance(props.projectCode, row.id, action)
    ElMessage.success(`${label}请求已提交`)
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    acting.value = false
  }
}

async function remove(row: SchedulerWorkflowInstance) {
  const name = await ElMessageBox.prompt(`删除实例「${row.name}」及其任务记录后无法恢复，请输入完整实例名称确认。`,
    '删除实例', { type: 'warning', inputPlaceholder: '输入实例名称', confirmButtonText: '确认删除实例',
      cancelButtonText: '取消', inputValidator: value => value === row.name || '名称与实例不一致' })
    .then(result => result.value, () => undefined)
  if (!name || acting.value) return
  acting.value = true
  try {
    await deleteSchedulerInstance(props.projectCode, row.id, name)
    ElMessage.success('实例已删除')
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    acting.value = false
  }
}

function instanceSaved() {
  editor.value = undefined
  ElMessage.success('实例已更新')
  void load()
}

watch(() => props.workflow?.code, () => {
  page.value = 1
  search.value = ''
  state.value = ''
})
watch(() => [props.active, props.workflow?.code], () => {
  if (props.active) void load()
}, { immediate: true })
</script>

<template>
  <div class="instance-toolbar">
    <el-tag v-if="workflow" closable @close="emit('clearWorkflow')">{{ workflow.name }}</el-tag>
    <el-input v-model="search" aria-label="实例名称筛选" placeholder="搜索实例名称" clearable
      @keyup.enter="searchInstances" @clear="searchInstances" />
    <el-select v-model="state" aria-label="实例状态筛选" placeholder="全部状态" clearable @change="searchInstances">
      <el-option v-for="(label, value) in stateLabels" :key="value" :value="value" :label="label" />
    </el-select>
    <el-button @click="searchInstances">查询实例</el-button>
    <el-button @click="load">刷新实例</el-button>
    <BatchDelete v-if="canDelete" label="工作流实例" impact="删除后无法恢复，关联的任务实例记录也会删除。"
      :rows="selectedOnPage" :row-name="row => `${row.name}（#${row.id}）`" :remove="row => deleteSchedulerInstance(props.projectCode, row.id, row.name)"
      :disabled="loading || acting" @finished="load" />
  </div>
  <el-table v-loading="loading" :data="rows" row-key="id" @selection-change="selected = $event">
    <el-table-column v-if="canDelete" type="selection" width="48" :selectable="row => completed.has(row.state)" />
    <el-table-column prop="id" label="#" width="76" />
    <el-table-column prop="name" label="实例名称" min-width="235" show-overflow-tooltip />
    <el-table-column label="状态" width="104">
      <template #default="{ row }">
        <el-tag :type="row.state === 'SUCCESS' ? 'success' : row.state === 'FAILURE' ? 'danger' : 'info'">
          {{ stateLabels[row.state] || row.state || '—' }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column label="运行类型" width="126">
      <template #default="{ row }">{{ commandLabels[row.commandType] || row.commandType || '—' }}</template>
    </el-table-column>
    <el-table-column prop="scheduleTime" label="调度时间" width="174" />
    <el-table-column prop="startTime" label="开始时间" width="174" />
    <el-table-column prop="endTime" label="结束时间" width="174" />
    <el-table-column prop="duration" label="运行时长" min-width="112" />
    <el-table-column prop="runTimes" label="运行次数" width="90" />
    <el-table-column label="容错标识" width="92"><template #default="{ row }">{{ flag(row.recovery) }}</template></el-table-column>
    <el-table-column label="空跑标识" width="92"><template #default="{ row }">{{ flag(row.dryRun) }}</template></el-table-column>
    <el-table-column prop="executorName" label="执行用户" width="118" show-overflow-tooltip />
    <el-table-column prop="host" label="主机" width="170" show-overflow-tooltip />
    <el-table-column label="操作" width="294" fixed="right">
      <template #default="{ row }">
        <div class="instance-actions">
          <el-button link type="primary" :disabled="acting" @click="editor = row">
            {{ canEdit && completed.has(row.state) ? '编辑实例' : '查看实例 DAG' }}
          </el-button>
          <el-button link type="primary" @click="emit('tasks', row.id)">查看任务实例</el-button>
          <template v-if="canControl">
            <el-button link type="primary" :disabled="acting || !completed.has(row.state)"
              @click="control(row, 'REPEAT_RUNNING')">重跑</el-button>
            <el-button link type="primary" :disabled="acting || row.state !== 'FAILURE'"
              @click="control(row, 'START_FAILURE_TASK_PROCESS')">重跑失败任务</el-button>
            <el-button v-if="row.state === 'PAUSE' || row.state === 'STOP'" link type="primary" :disabled="acting"
              @click="control(row, 'RECOVER_SUSPENDED_PROCESS')">恢复</el-button>
            <template v-else>
              <el-button link type="warning" :disabled="acting || row.state !== 'RUNNING_EXECUTION'"
                @click="control(row, 'PAUSE')">暂停</el-button>
              <el-button link type="danger" :disabled="acting || row.state !== 'RUNNING_EXECUTION'"
                @click="control(row, 'STOP')">停止</el-button>
            </template>
          </template>
          <el-button v-if="canDelete" link type="danger" :disabled="acting || !completed.has(row.state)"
            @click="remove(row)">删除实例</el-button>
        </div>
      </template>
    </el-table-column>
    <template #empty><el-empty :description="error || '暂无工作流实例'" :image-size="72" /></template>
  </el-table>
  <el-pagination v-if="total > pageSize" :current-page="page" :page-size="pageSize" :total="total"
    layout="prev, pager, next" class="instance-pagination" @current-change="changePage" />
  <WorkflowDagEditor v-if="editor" :key="editor.id" :project-code="projectCode" :instance-id="editor.id"
    :can-edit="canEdit && completed.has(editor.state)" @close="editor = undefined" @saved="instanceSaved" />
</template>

<style scoped>
.instance-toolbar, .instance-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.instance-toolbar { margin-bottom: 12px; }
.instance-toolbar .el-input { width: 240px; }
.instance-toolbar .el-select { width: 150px; }
.instance-actions { gap: 4px 8px; }
.instance-actions :deep(.el-button + .el-button) { margin-left: 0; }
.instance-pagination { justify-content: flex-end; margin-top: 12px; }
</style>
