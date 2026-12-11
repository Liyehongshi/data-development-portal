<script setup lang="ts">
import { getSchedulerWorkflows, type SchedulerWorkflow } from '@/api/portal/scheduler'
import { getWorkflowTasks, type ProjectTask } from '@/api/portal/scheduler-project'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'
import WorkflowDagEditor from './workflow-dag-editor.vue'

const props = defineProps<{ projectCode: string; active: boolean }>()
const workflowCode = ref('')
const workflows = ref<SchedulerWorkflow[]>([])
const tasks = ref<ProjectTask[]>([])
const name = ref('')
const loading = ref(false)
const error = ref('')
const editorTask = ref<ProjectTask>()
const selectedWorkflow = computed(() => workflows.value.find(item => item.code === workflowCode.value))
const canEdit = computed(() => selectedWorkflow.value?.releaseState === 'OFFLINE' && checkPermi(['scheduler:workflow:edit']))
const visibleTasks = computed(() => tasks.value.filter(item => item.name.toLowerCase().includes(name.value.trim().toLowerCase())))
let workflowRequest = 0
let taskRequest = 0

async function searchWorkflows(search = '') {
  const id = ++workflowRequest
  try {
    const result = await getSchedulerWorkflows(props.projectCode, { pageNo: 1, pageSize: 50, searchVal: search || undefined })
    if (id !== workflowRequest) return
    const current = selectedWorkflow.value
    workflows.value = result.totalList
    if (current && !workflows.value.some(item => item.code === current.code)) workflows.value.unshift(current)
    if (!workflowCode.value && workflows.value.length === 1) {
      workflowCode.value = workflows.value[0].code
      await load()
    }
  } catch (cause) {
    if (id === workflowRequest) error.value = cause instanceof BusinessError ? cause.message : '无法读取工作流'
  }
}

async function load() {
  const id = ++taskRequest
  error.value = ''
  loading.value = true
  try {
    const result = workflowCode.value ? await getWorkflowTasks(props.projectCode, workflowCode.value) : []
    if (id === taskRequest) tasks.value = result
  } catch (cause) {
    if (id === taskRequest) {
      tasks.value = []
      error.value = cause instanceof BusinessError ? cause.message : '无法读取任务'
    }
  } finally {
    if (id === taskRequest) loading.value = false
  }
}
watch(() => props.active, active => {
  if (active) {
    void searchWorkflows()
    if (workflowCode.value) void load()
  }
}, { immediate: true })
</script>

<template>
  <div class="task-toolbar">
    <el-select v-model="workflowCode" aria-label="所属工作流" placeholder="选择或搜索工作流" filterable remote
      :remote-method="searchWorkflows" @change="load">
      <el-option v-for="item in workflows" :key="item.code" :label="item.name" :value="item.code" />
    </el-select>
    <el-input v-model="name" aria-label="任务定义名称筛选" placeholder="筛选任务名称" clearable />
    <el-button :disabled="!workflowCode" @click="load">刷新任务</el-button>
  </div>
  <el-alert v-if="error" type="error" :title="error" :closable="false" />
  <el-table v-loading="loading" :data="visibleTasks" row-key="code" :empty-text="workflowCode ? '暂无任务' : '请选择工作流'">
    <el-table-column prop="name" label="任务名称" min-width="155" show-overflow-tooltip />
    <el-table-column prop="taskType" label="任务类型" width="110" />
    <el-table-column prop="version" label="版本" width="78" />
    <el-table-column prop="description" label="描述" min-width="130" show-overflow-tooltip />
    <el-table-column prop="flag" label="启用状态" width="95">
      <template #default="{ row }">{{ row.flag === 'YES' ? '启用' : row.flag === 'NO' ? '禁用' : row.flag || '—' }}</template>
    </el-table-column>
    <el-table-column prop="workerGroup" label="Worker 分组" width="125" />
    <el-table-column prop="taskPriority" label="优先级" width="95" />
    <el-table-column prop="failRetryTimes" label="重试次数" width="95" />
    <el-table-column prop="failRetryInterval" label="重试间隔" width="95" />
    <el-table-column prop="updateTime" label="更新时间" width="175" />
    <el-table-column label="操作" width="108" fixed="right">
      <template #default="{ row }">
        <el-button link type="primary" @click="editorTask = row">{{ canEdit ? '编辑任务' : '查看任务' }}</el-button>
      </template>
    </el-table-column>
  </el-table>
  <WorkflowDagEditor v-if="editorTask" :project-code="projectCode" :workflow-code="workflowCode"
    :initial-task-code="editorTask.code" :can-edit="canEdit" @close="editorTask = undefined"
    @saved="editorTask = undefined; load()" />
</template>

<style scoped>
.task-toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.task-toolbar :is(.el-select, .el-input) { width: 230px; }
</style>
