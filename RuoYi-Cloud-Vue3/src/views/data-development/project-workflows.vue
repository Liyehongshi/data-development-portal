<script setup lang="ts">
import BatchDelete from './batch-delete.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Refresh } from '@element-plus/icons-vue'
import { copySchedulerWorkflow, deleteSchedulerWorkflow, getSchedulerSchedule, getSchedulerWorkflows,
  releaseSchedulerSchedule, releaseSchedulerWorkflow, runSchedulerWorkflow,
  type SchedulerWorkflow } from '@/api/portal/scheduler'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'
import WorkflowDagEditor from './workflow-dag-editor.vue'
import WorkflowScheduleDialog from './workflow-schedule-dialog.vue'

const props = defineProps<{ projectCode: string; active: boolean }>()
const emit = defineEmits<{ instances: [workflow: SchedulerWorkflow] }>()
const workflows = ref<SchedulerWorkflow[]>([])
const selected = shallowRef<SchedulerWorkflow[]>([])
const selectedOnPage = computed(() => selected.value.filter(row => workflows.value.includes(row) && (row.releaseState === 'OFFLINE')))
const page = ref(1)
const pageSize = 20
const total = ref(0)
const search = ref('')
const loading = ref(false)
const error = ref('')
const editor = ref<{ code?: string }>()
const scheduleFor = ref<SchedulerWorkflow>()
const actionCode = ref('')
const runFor = ref<SchedulerWorkflow>()
const failureStrategy = ref<'END' | 'CONTINUE'>('END')
const canCreate = computed(() => checkPermi(['scheduler:workflow:create']))
const canEdit = computed(() => checkPermi(['scheduler:workflow:edit']))
const canPublish = computed(() => checkPermi(['scheduler:workflow:publish']))
const canRun = computed(() => checkPermi(['scheduler:workflow:run']))
const canDelete = computed(() => checkPermi(['scheduler:workflow:delete']))
const canSchedule = computed(() => checkPermi(['scheduler:workflow:schedule']))
const canCopy = computed(() => checkPermi(['scheduler:workflow:copy']))
const canViewInstances = computed(() => checkPermi(['portal:entry:scheduler-runs']))
let requestId = 0

async function load() {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getSchedulerWorkflows(props.projectCode, {
      pageNo: page.value, pageSize, searchVal: search.value.trim() || undefined
    })
    if (id !== requestId) return
    workflows.value = result.totalList
    total.value = result.total
  } catch (cause) {
    if (id !== requestId) return
    workflows.value = []
    total.value = 0
    error.value = cause instanceof BusinessError ? cause.message : '无法读取工作流定义'
  } finally {
    if (id === requestId) loading.value = false
  }
}

function searchWorkflows() {
  page.value = 1
  void load()
}

function changePage(value: number) {
  page.value = value
  void load()
}

function openCreate() {
  editor.value = {}
}

function workflowSaved(workflow: SchedulerWorkflow) {
  ElMessage.success(editor.value?.code ? '工作流已更新' : '工作流已创建')
  editor.value = undefined
  search.value = workflow.name
  searchWorkflows()
}

async function toggleRelease(row: SchedulerWorkflow) {
  const online = row.releaseState === 'ONLINE'
  const action = online ? '下线' : '上线'
  const detail = online ? '下线后无法提交新运行，关联定时也会下线。' : '工作流上线后可手动运行和配置定时。'
  const confirmed = await ElMessageBox.confirm(`确认${action}「${row.name}」？${detail}`, `${action}工作流`,
    { type: 'warning', confirmButtonText: `确认${action}`, cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || actionCode.value) return
  actionCode.value = row.code
  try {
    await releaseSchedulerWorkflow(props.projectCode, row.code, online ? 'OFFLINE' : 'ONLINE')
    ElMessage.success(`工作流已${action}`)
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    actionCode.value = ''
  }
}

function openRun(row: SchedulerWorkflow) {
  failureStrategy.value = 'END'
  runFor.value = row
}

async function run() {
  const row = runFor.value
  if (!row || actionCode.value) return
  actionCode.value = row.code
  try {
    const ids = await runSchedulerWorkflow(props.projectCode, row.code, failureStrategy.value)
    runFor.value = undefined
    ElMessage.success(`运行已提交，实例编号 ${ids.join('、')}`)
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    actionCode.value = ''
  }
}

async function removeWorkflow(row: SchedulerWorkflow) {
  const entered = await ElMessageBox.prompt(
    `删除「${row.name}」会同时移除定时和历史运行记录，且无法恢复。请输入完整工作流名称确认。`,
    '删除工作流', {
      type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消',
      inputPlaceholder: '输入工作流名称', inputValidator: value => value === row.name || '名称与工作流不一致'
    }).then(result => result.value, () => undefined)
  if (entered === undefined || actionCode.value) return
  actionCode.value = row.code
  try {
    await deleteSchedulerWorkflow(props.projectCode, row.code, entered)
    if (workflows.value.length === 1 && page.value > 1) page.value--
    ElMessage.success('工作流已删除')
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    actionCode.value = ''
  }
}

async function copyWorkflow(row: SchedulerWorkflow) {
  const confirmed = await ElMessageBox.confirm(`在当前项目复制「${row.name}」？`, '复制工作流',
    { confirmButtonText: '确认复制', cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || actionCode.value) return
  actionCode.value = row.code
  try {
    await copySchedulerWorkflow(props.projectCode, row.code)
    ElMessage.success('工作流副本已创建')
    page.value = 1
    await load()
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    actionCode.value = ''
  }
}

async function toggleSchedule(row: SchedulerWorkflow) {
  if (actionCode.value) return
  const enable = row.scheduleReleaseState !== 'ONLINE'
  const title = enable ? '定时上线' : '定时下线'
  actionCode.value = row.code
  try {
    const schedule = await getSchedulerSchedule(props.projectCode, row.code)
    if (!schedule || schedule.releaseState !== row.scheduleReleaseState) {
      ElMessage.warning('定时配置已变化，请刷新后重试')
      return
    }
    const confirmed = await ElMessageBox.confirm(enable
      ? `确认启用「${row.name}」的定时（${schedule.crontab}）？`
      : `确认停用「${row.name}」的定时（${schedule.crontab}）？已提交的实例会继续执行。`,
    title, { type: 'warning', confirmButtonText: '确认', cancelButtonText: '取消' }).then(() => true, () => false)
    if (!confirmed) return
    const current = await getSchedulerSchedule(props.projectCode, row.code)
    if (current?.id !== schedule.id || current.releaseState !== schedule.releaseState ||
      current.updateTime !== schedule.updateTime || current.crontab !== schedule.crontab) {
      ElMessage.warning('定时配置已变化，请刷新后重试')
      return
    }
    await releaseSchedulerSchedule(props.projectCode, row.code, schedule.id, enable ? 'ONLINE' : 'OFFLINE')
    ElMessage.success(enable ? '定时已上线' : '定时已下线')
  } catch (cause) {
    if (cause instanceof BusinessError) ElMessage.error(cause.message)
  } finally {
    await load()
    actionCode.value = ''
  }
}

function releaseLabel(state?: string) {
  if (state === 'ONLINE') return '上线'
  if (state === 'OFFLINE') return '下线'
  return state || '—'
}

watch(() => props.active, active => {
  if (active) void load()
}, { immediate: true })
</script>

<template>
  <div class="workflow-toolbar">
    <el-input v-model="search" aria-label="搜索工作流" placeholder="搜索工作流名称" clearable
      @keyup.enter="searchWorkflows" @clear="searchWorkflows" />
    <el-button @click="searchWorkflows">查询</el-button>
    <el-button :icon="Refresh" @click="load">刷新工作流</el-button>
    <BatchDelete v-if="canDelete" label="工作流" impact="删除后无法恢复，关联定时和历史实例也会删除。"
      :rows="selectedOnPage" :row-name="row => row.name" :remove="row => deleteSchedulerWorkflow(props.projectCode, row.code, row.name)"
      :disabled="loading || Boolean(actionCode)" @finished="load" />
    <el-button v-if="canCreate" type="primary" :icon="Plus" @click="openCreate">新建工作流</el-button>
  </div>
  <el-table v-loading="loading" :data="workflows" row-key="code" @selection-change="selected = $event">
    <el-table-column v-if="canDelete" type="selection" width="48" :selectable="row => row.releaseState === 'OFFLINE'" />
    <el-table-column prop="name" label="工作流名称" min-width="180" show-overflow-tooltip />
    <el-table-column prop="description" label="描述" min-width="200" show-overflow-tooltip />
    <el-table-column prop="version" label="版本" width="75" />
    <el-table-column label="发布状态" width="100">
      <template #default="{ row }">{{ releaseLabel(row.releaseState) }}</template>
    </el-table-column>
    <el-table-column label="调度状态" width="100">
      <template #default="{ row }">{{ releaseLabel(row.scheduleReleaseState) }}</template>
    </el-table-column>
    <el-table-column prop="userName" label="创建人" width="120" show-overflow-tooltip />
    <el-table-column prop="updateTime" label="更新时间" width="180" />
    <el-table-column label="操作" min-width="370" fixed="right">
      <template #default="{ row }">
        <div class="workflow-actions">
          <el-button v-if="canViewInstances" link type="primary" @click="emit('instances', row)">查看实例</el-button>
          <el-button link type="primary" :disabled="Boolean(actionCode)" @click="editor = { code: row.code }">
            {{ canEdit && row.releaseState === 'OFFLINE' ? '编辑 DAG' : '查看 DAG' }}
          </el-button>
          <el-button v-if="canPublish" link type="primary" :disabled="Boolean(actionCode)"
            @click="toggleRelease(row)">{{ row.releaseState === 'ONLINE' ? '下线' : '上线' }}</el-button>
          <el-button v-if="canRun" link type="primary" :disabled="Boolean(actionCode) || row.releaseState !== 'ONLINE'"
            @click="openRun(row)">运行</el-button>
          <el-button v-if="canSchedule" link type="primary" :disabled="Boolean(actionCode)"
            @click="scheduleFor = row">定时</el-button>
          <el-button v-if="canSchedule && row.scheduleReleaseState" link type="primary"
            :disabled="Boolean(actionCode) || (row.scheduleReleaseState !== 'ONLINE' && row.releaseState !== 'ONLINE')"
            @click="toggleSchedule(row)">{{ row.scheduleReleaseState === 'ONLINE' ? '定时下线' : '定时上线' }}</el-button>
          <el-button v-if="canCopy" link type="primary" :disabled="Boolean(actionCode)"
            @click="copyWorkflow(row)">复制工作流</el-button>
          <el-button v-if="canDelete" link type="danger" :disabled="Boolean(actionCode) || row.releaseState !== 'OFFLINE'"
            @click="removeWorkflow(row)">删除</el-button>
        </div>
      </template>
    </el-table-column>
    <template #empty><el-empty :description="error || '暂无工作流'" :image-size="72" /></template>
  </el-table>
  <el-pagination v-if="total > pageSize" :current-page="page" :page-size="pageSize" :total="total"
    layout="prev, pager, next" class="workflow-pagination" @current-change="changePage" />

  <WorkflowDagEditor v-if="editor" :project-code="projectCode" :workflow-code="editor.code"
    :can-edit="editor.code ? canEdit : canCreate" @close="editor = undefined" @saved="workflowSaved" />
  <WorkflowScheduleDialog v-if="scheduleFor" :key="scheduleFor.code" :project-code="projectCode" :workflow="scheduleFor"
    @changed="load" @close="scheduleFor = undefined" />
  <el-dialog v-if="runFor" :model-value="true" title="手动运行工作流" width="min(450px, 92vw)"
    :show-close="!actionCode" :close-on-press-escape="!actionCode" :close-on-click-modal="false"
    @close="runFor = undefined">
    <el-form label-position="top" :disabled="Boolean(actionCode)">
      <p>{{ runFor.name }}</p>
      <el-form-item label="任务失败时">
        <el-radio-group v-model="failureStrategy">
          <el-radio value="END">结束工作流</el-radio>
          <el-radio value="CONTINUE">继续可运行的任务</el-radio>
        </el-radio-group>
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button :disabled="Boolean(actionCode)" @click="runFor = undefined">取消</el-button>
      <el-button type="primary" :loading="Boolean(actionCode)" @click="run">提交运行</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.workflow-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.workflow-toolbar .el-input {
  max-width: 280px;
}

.workflow-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
}

.workflow-actions :deep(.el-button + .el-button) {
  margin-left: 0;
}

.workflow-pagination {
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
