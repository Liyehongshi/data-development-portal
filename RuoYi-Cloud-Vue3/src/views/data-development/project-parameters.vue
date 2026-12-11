<script setup lang="ts">
import BatchDelete from './batch-delete.vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { deleteProjectParameter, getProjectParameters, parameterTypes, saveProjectParameter,
  type ProjectParameter } from '@/api/portal/scheduler-project'
import { checkPermi } from '@/utils/permission'
import { BusinessError } from '@/utils/request'

const props = defineProps<{ projectCode: string; active: boolean }>()
const canManage = computed(() => checkPermi(['scheduler:project:parameters']))
const rows = ref<ProjectParameter[]>([])
const selected = shallowRef<ProjectParameter[]>([])
const selectedOnPage = computed(() => selected.value.filter(row => rows.value.includes(row)))
const total = ref(0)
const page = ref(1)
const pageSize = 20
const search = ref('')
const type = ref('')
const loading = ref(false)
const saving = ref(false)
const error = ref('')
const saveError = ref('')
const dialog = ref(false)
const code = ref<string>()
const draft = reactive({ name: '', value: '', dataType: 'VARCHAR' })
let requestId = 0

async function load() {
  const id = ++requestId
  loading.value = true
  error.value = ''
  try {
    const result = await getProjectParameters(props.projectCode, {
      pageNo: page.value, pageSize, searchVal: search.value.trim() || undefined, dataType: type.value || undefined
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
    if (id === requestId) error.value = cause instanceof BusinessError ? cause.message : '无法读取项目参数'
  } finally {
    if (id === requestId) loading.value = false
  }
}
function searchParameters() {
  page.value = 1
  void load()
}
function edit(row?: ProjectParameter) {
  code.value = row?.code
  Object.assign(draft, { name: row?.paramName ?? '', value: row?.paramValue ?? '', dataType: row?.paramDataType ?? 'VARCHAR' })
  saveError.value = ''
  dialog.value = true
}
async function save() {
  if (!draft.name.trim() || saving.value) return
  saving.value = true
  saveError.value = ''
  try {
    await saveProjectParameter(props.projectCode, code.value, { ...draft, name: draft.name.trim() })
    dialog.value = false
    await load()
    ElMessage.success('项目参数已保存')
  } catch (cause) {
    saveError.value = cause instanceof BusinessError ? cause.message : '无法保存项目参数'
  } finally {
    saving.value = false
  }
}
async function remove(row: ProjectParameter) {
  const confirmed = await ElMessageBox.confirm(`确认删除项目参数「${row.paramName}」？`, '删除项目参数',
    { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' }).then(() => true, () => false)
  if (!confirmed || saving.value) return
  saving.value = true
  try {
    await deleteProjectParameter(props.projectCode, row.code)
    await load()
    ElMessage.success('项目参数已删除')
  } catch (cause) {
    ElMessage.error(cause instanceof BusinessError ? cause.message : '无法删除项目参数')
  } finally {
    saving.value = false
  }
}
watch(() => props.active, active => { if (active) void load() }, { immediate: true })
</script>

<template>
  <div class="parameter-toolbar">
    <el-input v-model="search" aria-label="项目参数名称筛选" placeholder="参数名称" clearable @keyup.enter="searchParameters" />
    <el-select v-model="type" aria-label="项目参数类型筛选" placeholder="全部类型" clearable @change="searchParameters">
      <el-option v-for="item in parameterTypes" :key="item" :label="item" :value="item" />
    </el-select>
    <el-button @click="searchParameters">查询参数</el-button>
    <el-button v-if="canManage" type="primary" :disabled="saving" @click="edit()">新增项目参数</el-button>
    <BatchDelete v-if="canManage" label="项目参数" impact="所选参数将被永久删除，使用这些参数的任务可能受影响。"
      :rows="selectedOnPage" :row-name="row => row.paramName" :remove="row => deleteProjectParameter(props.projectCode, row.code)"
      :disabled="loading || saving" @finished="load" />
  </div>
  <el-alert v-if="error" type="error" :title="error" :closable="false" />
  <el-table v-loading="loading" :data="rows" row-key="code" empty-text="暂无项目参数" @selection-change="selected = $event">
    <el-table-column v-if="canManage" type="selection" width="48" />
    <el-table-column prop="paramName" label="参数名称" min-width="170" show-overflow-tooltip />
    <el-table-column prop="paramValue" label="参数值" min-width="200" show-overflow-tooltip />
    <el-table-column prop="paramDataType" label="数据类型" width="120" />
    <el-table-column prop="createUser" label="创建者" width="105" />
    <el-table-column prop="modifyUser" label="修改者" width="105" />
    <el-table-column prop="createTime" label="创建时间" width="175" />
    <el-table-column prop="updateTime" label="更新时间" width="175" />
    <el-table-column v-if="canManage" label="操作" width="130" fixed="right">
      <template #default="{ row }">
        <el-button link type="primary" :disabled="saving" @click="edit(row)">编辑</el-button>
        <el-button link type="danger" :disabled="saving" @click="remove(row)">删除</el-button>
      </template>
    </el-table-column>
  </el-table>
  <el-pagination v-if="total > pageSize" v-model:current-page="page" :page-size="pageSize" :total="total"
    layout="prev, pager, next" @current-change="load" />
  <el-dialog v-model="dialog" :title="code ? '编辑项目参数' : '新增项目参数'" width="min(510px, 94vw)"
    :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving">
    <el-form label-position="top" :disabled="saving" @submit.prevent="save">
      <el-form-item label="参数名称" required><el-input v-model="draft.name" maxlength="100" /></el-form-item>
      <el-form-item label="数据类型" required>
        <el-select v-model="draft.dataType">
          <el-option v-for="item in parameterTypes" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="参数值"><el-input v-model="draft.value" type="textarea" maxlength="8192" /></el-form-item>
      <el-alert v-if="saveError" :title="saveError" type="error" :closable="false" />
    </el-form>
    <template #footer>
      <el-button :disabled="saving" @click="dialog = false">取消</el-button>
      <el-button type="primary" :disabled="!draft.name.trim()" :loading="saving" @click="save">保存参数</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.parameter-toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
.parameter-toolbar :is(.el-input, .el-select) { width: 180px; }
</style>
