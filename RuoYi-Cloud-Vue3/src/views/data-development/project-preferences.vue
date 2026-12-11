<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { getProjectPreferences, saveProjectPreferences, setProjectPreferenceState,
  type ProjectPreferences } from '@/api/portal/scheduler-project'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; active: boolean }>()
const canManage = computed(() => checkPermi(['scheduler:project:preferences']))
const defaults: ProjectPreferences = {
  taskPriority: 'MEDIUM', workerGroup: 'default', environmentCode: null, failRetryTimes: 0, failRetryInterval: 1,
  cpuQuota: -1, memoryMax: -1, timeoutFlag: false, timeoutNotifyStrategy: ['WARN'], timeout: 30
}
const draft = reactive<ProjectPreferences>({ ...defaults })
const configured = ref(false)
const enabled = ref(false)
const initialized = ref(false)
const busy = ref(false)
const error = ref('')
const priorities = ['HIGHEST', 'HIGH', 'MEDIUM', 'LOW', 'LOWEST']
const notifications = [
  { value: 'NONE', label: '不通知' }, { value: 'SUCCESS', label: '成功时通知' },
  { value: 'FAILURE', label: '失败时通知' }, { value: 'ALL', label: '全部通知' }
]

async function refresh() {
  initialized.value = false
  const result = await getProjectPreferences(props.projectCode)
  configured.value = Object.keys(result.preferences).length > 0
  enabled.value = result.state === 1
  Object.assign(draft, { tenant: undefined, warningType: undefined, alertGroups: undefined }, defaults, result.preferences)
  initialized.value = true
}
async function perform(operation: () => Promise<void>) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    await operation()
  } catch (cause) {
    error.value = cause instanceof BusinessError ? cause.message : '项目偏好操作失败'
  } finally {
    busy.value = false
  }
}
function save() {
  return perform(async () => {
    await saveProjectPreferences(props.projectCode, { ...draft, environmentCode: draft.environmentCode?.trim() || null })
    await refresh()
    ElMessage.success('项目偏好已保存')
  })
}
function toggle(value: boolean) {
  return perform(async () => {
    await setProjectPreferenceState(props.projectCode, value)
    await refresh()
    ElMessage.success(value ? '项目偏好已启用' : '项目偏好已停用')
  })
}
watch(() => props.active, active => { if (active && !initialized.value) void perform(refresh) }, { immediate: true })
</script>

<template>
  <div v-loading="busy" class="project-preferences">
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-button v-if="!initialized && !busy" @click="perform(refresh)">重新读取</el-button>
    <template v-if="initialized">
      <el-form label-position="top" :disabled="!canManage" @submit.prevent="save">
        <el-form-item label="项目偏好状态">
          <el-tag :type="enabled ? 'success' : 'info'">{{ enabled ? '已启用' : '已停用' }}</el-tag>
          <el-button v-if="canManage" class="preference-toggle" :disabled="!configured || busy" @click="toggle(!enabled)">
            {{ enabled ? '停用项目偏好' : '启用项目偏好' }}
          </el-button>
        </el-form-item>
        <div class="preference-fields">
          <el-form-item label="任务优先级">
            <el-select v-model="draft.taskPriority">
              <el-option v-for="item in priorities" :key="item" :label="item" :value="item" />
            </el-select>
          </el-form-item>
          <el-form-item label="租户"><el-input v-model="draft.tenant" placeholder="租户编码" /></el-form-item>
          <el-form-item label="Worker 分组"><el-input v-model="draft.workerGroup" /></el-form-item>
          <el-form-item label="环境编码"><el-input v-model="draft.environmentCode" clearable /></el-form-item>
          <el-form-item label="失败重试次数"><el-input-number v-model="draft.failRetryTimes" :min="0" :precision="0" /></el-form-item>
          <el-form-item label="重试间隔（分钟）"><el-input-number v-model="draft.failRetryInterval" :min="1" :precision="0" /></el-form-item>
          <el-form-item label="通知策略">
            <el-select v-model="draft.warningType" clearable>
              <el-option v-for="item in notifications" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
          </el-form-item>
          <el-form-item label="告警组 ID"><el-input-number v-model="draft.alertGroups" :min="0" :precision="0" /></el-form-item>
          <el-form-item label="CPU 配额"><el-input-number v-model="draft.cpuQuota" :min="-1" :precision="0" /></el-form-item>
          <el-form-item label="内存上限（MB）"><el-input-number v-model="draft.memoryMax" :min="-1" :precision="0" /></el-form-item>
          <el-form-item label="启用超时"><el-switch v-model="draft.timeoutFlag" /></el-form-item>
          <template v-if="draft.timeoutFlag">
            <el-form-item label="超时时间（分钟）"><el-input-number v-model="draft.timeout" :min="1" :precision="0" /></el-form-item>
            <el-form-item label="超时策略">
              <el-checkbox-group v-model="draft.timeoutNotifyStrategy">
                <el-checkbox value="WARN">告警</el-checkbox>
                <el-checkbox value="FAILED">失败</el-checkbox>
              </el-checkbox-group>
            </el-form-item>
          </template>
        </div>
        <el-button v-if="canManage" type="primary" :loading="busy" @click="save">保存偏好设置</el-button>
      </el-form>
    </template>
  </div>
</template>

<style scoped>
.preference-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr)); gap: 0 14px; }
.project-preferences { max-width: 900px; }
.preference-toggle { margin-left: 8px; }
</style>
