<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { ArrowLeft, Plus, Refresh, Search } from '@element-plus/icons-vue'
import { useRoute } from 'vue-router'
import { getPortalEntry } from '@/api/portal'
import { BusinessError } from '@/utils/request'
import { checkPermi } from '@/utils/permission'
import BatchDelete from './batch-delete.vue'
import ProjectWorkflowInstances from './project-workflow-instances.vue'
import ProjectWorkflowSchedules from './project-workflow-schedules.vue'
import ProjectWorkflows from './project-workflows.vue'
import ProjectOverview from './project-overview.vue'
import ProjectParameters from './project-parameters.vue'
import ProjectPreferences from './project-preferences.vue'
import ProjectTasks from './project-tasks.vue'
import ProjectTaskInstances from './project-task-instances.vue'
import {
  createSchedulerProject,
  deleteSchedulerProject,
  getSchedulerProjects,
  getSchedulerSessionTicket,
  type SchedulerProject,
  type SchedulerWorkflow
} from '@/api/portal/scheduler'

defineOptions({ name: 'DataDevelopment' })

const route = useRoute()
const nativeWorkbench = ref('')
const connecting = ref(false)
const projectError = ref('')
const projects = ref<SchedulerProject[]>([])
const selectedProjects = shallowRef<SchedulerProject[]>([])
const selectedOnPage = computed(() => selectedProjects.value.filter(row => projects.value.includes(row)))
const projectTotal = ref(0)
const projectPage = ref(1)
const projectPageSize = ref(20)
const projectSearch = ref('')
const loadingProjects = ref(false)
const projectDialog = ref(false)
const savingProject = ref(false)
const projectSaveError = ref('')
const projectDraft = reactive({ name: '', description: '' })
const canCreateProject = computed(() => checkPermi(['scheduler:project:create']))
const canDeleteProject = computed(() => checkPermi(['scheduler:project:delete']))
const canReadInstances = computed(() => checkPermi(['portal:entry:scheduler-runs']))

const selectedProject = ref<SchedulerProject>()
const activeTab = ref('workflows')
const instanceWorkflow = ref<SchedulerWorkflow>()
const taskWorkflowInstance = ref<number>()
const nativeProjectUrl = computed(() => {
  const code = selectedProject.value?.code
  if (!nativeWorkbench.value || !code || !/^[1-9][0-9]{0,18}$/.test(code)) return ''
  return new URL(`/dolphinscheduler/ui/projects/${code}/workflow-definition`, nativeWorkbench.value).href
})
let projectRequest = 0
let autoConnectAllowed = true

function searchProjects() {
  projectPage.value = 1
  void loadProjects()
}

async function loadProjects() {
  const id = ++projectRequest
  loadingProjects.value = true
  projectError.value = ''
  try {
    const page = await getSchedulerProjects({
      pageNo: projectPage.value,
      pageSize: projectPageSize.value,
      searchVal: projectSearch.value.trim() || undefined
    })
    if (id !== projectRequest) return
    projects.value = page.totalList || []
    projectTotal.value = page.total || 0
    autoConnectAllowed = true
  } catch (error) {
    if (id !== projectRequest) return
    projects.value = []
    projectTotal.value = 0
    projectError.value = error instanceof BusinessError ? error.message : '无法读取项目'
    if (error instanceof BusinessError && error.code === 428 && autoConnectAllowed) {
      await connectScheduler()
    }
  } finally {
    if (id === projectRequest) loadingProjects.value = false
  }
}

function chooseProject(project: SchedulerProject) {
  selectedProject.value = project
  activeTab.value = 'workflows'
  instanceWorkflow.value = undefined
  taskWorkflowInstance.value = undefined
}

function viewTaskInstances(id: number) {
  taskWorkflowInstance.value = id
  activeTab.value = 'task-instances'
}

function viewInstances(workflow: SchedulerWorkflow) {
  instanceWorkflow.value = workflow
  activeTab.value = 'instances'
}

function backToProjects() {
  selectedProject.value = undefined
  void loadProjects()
}

function openProjectDialog() {
  Object.assign(projectDraft, { name: '', description: '' })
  projectSaveError.value = ''
  projectDialog.value = true
}

async function saveProject() {
  if (savingProject.value || !projectDraft.name.trim()) return
  savingProject.value = true
  projectSaveError.value = ''
  try {
    const project = await createSchedulerProject(projectDraft)
    projectDialog.value = false
    ElMessage.success('项目已创建')
    projectSearch.value = ''
    projectPage.value = 1
    chooseProject(project)
  } catch (error) {
    projectSaveError.value = error instanceof BusinessError ? error.message : '无法确认保存结果，请刷新列表检查'
  } finally {
    savingProject.value = false
  }
}

function changeProjectPage(page: number) {
  projectPage.value = page
  void loadProjects()
}

async function connectScheduler() {
  if (connecting.value) return
  autoConnectAllowed = false
  connecting.value = true
  try {
    const destination = await getSchedulerSessionTicket()
    sessionStorage.setItem('data-portal:component-pending', JSON.stringify({
      origin: destination.origin, path: route.fullPath, expiresAt: Date.now() + 120_000
    }))
    location.assign(destination.href)
  } catch (error) {
    connecting.value = false
    if (error instanceof BusinessError) ElMessage.error(error.message)
  }
}

onMounted(() => {
  void getPortalEntry('scheduler-projects').then(entry => {
    nativeWorkbench.value = entry.origin ? new URL('/portal/native', entry.origin).href : ''
  }).catch(() => {})
  const key = 'data-portal:component-returned'
  const raw = sessionStorage.getItem(key)
  if (raw) {
    try {
      const result = JSON.parse(raw)
      if (result.path === route.fullPath) {
        sessionStorage.removeItem(key)
        if (result.expiresAt > Date.now()) {
          autoConnectAllowed = false
          if (result.status === 'failed') ElMessage.error('DolphinScheduler 身份验证失败')
        }
      }
    } catch {
      sessionStorage.removeItem(key)
    }
  }
  void loadProjects()
})
</script>

<template>
  <main class="app-container data-development">
    <header class="page-header">
      <div>
        <h1>{{ selectedProject?.name || '工作流开发' }}</h1>
        <p v-if="selectedProject?.description">{{ selectedProject.description }}</p>
      </div>
      <div class="header-actions">
        <el-button v-if="selectedProject" :icon="ArrowLeft" @click="backToProjects">返回项目列表</el-button>
        <el-button v-else :icon="Refresh" @click="loadProjects">刷新</el-button>
        <el-button v-if="connecting || projectError" type="primary" :loading="connecting" @click="connectScheduler">
          {{ connecting ? '正在连接调度服务' : '连接调度服务' }}
        </el-button>
        <el-link v-if="nativeProjectUrl || nativeWorkbench" :href="nativeProjectUrl || nativeWorkbench" target="_blank"
          rel="noopener noreferrer" type="primary">
          {{ selectedProject ? '原生项目工作台' : '原生工作台' }}
        </el-link>
      </div>
    </header>

    <section v-if="!selectedProject" class="toolbar" aria-label="项目筛选">
      <el-input
        v-model="projectSearch"
        clearable
        placeholder="搜索项目名称"
        :prefix-icon="Search"
        class="search"
        @keyup.enter="searchProjects"
        @clear="searchProjects"
      />
      <el-button type="primary" @click="searchProjects">查询</el-button>
      <el-button v-if="canCreateProject" type="primary" :icon="Plus" @click="openProjectDialog">新建项目</el-button>
      <BatchDelete v-if="canDeleteProject" label="项目" impact="项目删除后无法恢复。含有工作流定义的项目须先清理工作流。"
        :rows="selectedOnPage" :row-name="row => row.name" :remove="row => deleteSchedulerProject(row.code, row.name)"
        :disabled="loadingProjects || connecting" @finished="loadProjects" />
    </section>

    <section v-if="!selectedProject" class="panel" aria-labelledby="projects-title">
      <div class="panel-title">
        <h2 id="projects-title">项目</h2>
        <span>{{ projectTotal }} 个</span>
      </div>
      <el-table
        v-loading="loadingProjects || connecting"
        :data="projects"
        row-key="id"
        highlight-current-row
        @row-click="(row, column) => { if (column.type !== 'selection') chooseProject(row) }"
        @selection-change="selectedProjects = $event"
      >
        <el-table-column v-if="canDeleteProject" type="selection" width="48" />
        <el-table-column prop="name" label="项目名称" min-width="180" show-overflow-tooltip />
        <el-table-column prop="userName" label="负责人" width="140" show-overflow-tooltip />
        <el-table-column prop="description" label="描述" min-width="220" show-overflow-tooltip />
        <el-table-column prop="defCount" label="工作流" width="90" />
        <el-table-column prop="instRunningCount" label="运行中" width="90" />
        <el-table-column prop="updateTime" label="更新时间" width="180" show-overflow-tooltip />
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click.stop="chooseProject(row)">进入</el-button>
          </template>
        </el-table-column>
        <template #empty>
          <el-empty :description="projectError || '暂无项目'" :image-size="72" />
        </template>
      </el-table>
      <el-pagination
        v-if="projectTotal > projectPageSize"
        v-model:current-page="projectPage"
        :page-size="projectPageSize"
        :total="projectTotal"
        layout="prev, pager, next"
        class="pagination"
        @current-change="changeProjectPage"
      />
    </section>

    <section v-if="selectedProject" class="panel" :aria-label="selectedProject.name">
      <el-tabs v-model="activeTab">
        <el-tab-pane label="项目概览" name="overview" lazy>
          <ProjectOverview :project-code="selectedProject.code" :active="activeTab === 'overview'" />
        </el-tab-pane>
        <el-tab-pane label="项目级别参数" name="parameters" lazy>
          <ProjectParameters :project-code="selectedProject.code" :active="activeTab === 'parameters'" />
        </el-tab-pane>
        <el-tab-pane label="项目偏好设置" name="preferences" lazy>
          <ProjectPreferences :project-code="selectedProject.code" :active="activeTab === 'preferences'" />
        </el-tab-pane>
        <el-tab-pane label="工作流定义" name="workflows">
          <ProjectWorkflows :key="selectedProject.code" :project-code="selectedProject.code"
            :active="activeTab === 'workflows'" @instances="viewInstances" />
        </el-tab-pane>
        <el-tab-pane v-if="canReadInstances" label="工作流实例" name="instances" lazy>
          <ProjectWorkflowInstances :project-code="selectedProject.code" :workflow="instanceWorkflow"
            :active="activeTab === 'instances'" @clear-workflow="instanceWorkflow = undefined" @tasks="viewTaskInstances" />
        </el-tab-pane>
        <el-tab-pane label="工作流定时" name="schedules" lazy>
          <ProjectWorkflowSchedules :project-code="selectedProject.code" :active="activeTab === 'schedules'" />
        </el-tab-pane>
        <el-tab-pane label="任务" name="tasks" lazy>
          <ProjectTasks :project-code="selectedProject.code" :active="activeTab === 'tasks'" />
        </el-tab-pane>
        <el-tab-pane v-if="canReadInstances" label="任务实例" name="task-instances" lazy>
          <ProjectTaskInstances :project-code="selectedProject.code" :active="activeTab === 'task-instances'"
            :workflow-instance-id="taskWorkflowInstance" @clear-workflow="taskWorkflowInstance = undefined" />
        </el-tab-pane>
      </el-tabs>
    </section>

    <el-dialog v-model="projectDialog" title="新建项目" width="min(520px, 94vw)" :show-close="!savingProject"
      :close-on-click-modal="!savingProject" :close-on-press-escape="!savingProject">
      <el-form label-position="top" :disabled="savingProject" @submit.prevent="saveProject">
        <el-form-item label="项目名称" required>
          <el-input v-model="projectDraft.name" maxlength="100" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="projectDraft.description" type="textarea" maxlength="255" />
        </el-form-item>
        <el-alert v-if="projectSaveError" :title="projectSaveError" type="error" :closable="false" show-icon />
      </el-form>
      <template #footer>
        <el-button :disabled="savingProject" @click="projectDialog = false">取消</el-button>
        <el-button type="primary" :loading="savingProject" :disabled="!projectDraft.name.trim()"
          @click="saveProject">保存项目</el-button>
      </template>
    </el-dialog>
  </main>
</template>

<style scoped>
.data-development {
  display: flex;
  flex-direction: column;
  gap: 18px;
  min-height: 100%;
  padding: 22px;
}

.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
}

.page-header h1 {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
}

.page-header p {
  margin: 6px 0 0;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.header-actions,
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.toolbar {
  padding: 12px 14px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.search {
  max-width: 320px;
}

.panel {
  min-width: 0;
}

.panel-title {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}

.panel-title h2 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
}

.panel-title span {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.pagination {
  justify-content: flex-end;
  margin-top: 12px;
}

:deep(.el-table__row) {
  cursor: pointer;
}
</style>
