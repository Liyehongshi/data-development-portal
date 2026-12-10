<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Refresh, Search } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  type SeaTunnelCatalogOption,
  type SeaTunnelColumn,
  type SeaTunnelDataSource,
  type SeaTunnelQueryResult,
  type SeaTunnelQueryColumn
} from '@/api/portal/seatunnel'
import { errorMessage } from '../utils'

const props = defineProps<{
  modelValue: boolean
  dataSource?: SeaTunnelDataSource
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const loading = ref(false)
const tables = ref<SeaTunnelCatalogOption[]>([])
const tablePath = ref('')
const columns = ref<SeaTunnelColumn[]>([])
const preview = ref<SeaTunnelQueryResult>()
const rowCount = ref<number>()

const previewColumns = computed(() => {
  const names = preview.value?.columns
    ?.map((column: SeaTunnelQueryColumn) => column.name)
    .filter(Boolean)
  if (names?.length) return names as string[]
  const first = preview.value?.data?.[0]
  return first ? Object.keys(first) : []
})

async function loadTables() {
  if (!props.dataSource?.id) return
  loading.value = true
  try {
    tables.value = unwrapSeaTunnel(await seatunnelApi.catalogTables(props.dataSource.id))
  } catch (error) {
    ElMessage.error(errorMessage(error, '表列表加载失败'))
  } finally {
    loading.value = false
  }
}

async function loadColumns() {
  if (!props.dataSource?.id || !tablePath.value) return
  loading.value = true
  try {
    const request = {
      taskExecuteType: 'SINGLE_TABLE',
      table_path: tablePath.value
    }
    columns.value = unwrapSeaTunnel(
      await seatunnelApi.catalogColumns(props.dataSource.id, request)
    )
    preview.value = undefined
    rowCount.value = undefined
  } catch (error) {
    ElMessage.error(errorMessage(error, '字段信息加载失败'))
  } finally {
    loading.value = false
  }
}

async function loadPreview() {
  if (!props.dataSource?.id || !tablePath.value) return
  loading.value = true
  try {
    const request = {
      taskExecuteType: 'SINGLE_TABLE',
      table_path: tablePath.value
    }
    preview.value = unwrapSeaTunnel(
      await seatunnelApi.catalogPreview(props.dataSource.id, request)
    )
  } catch (error) {
    ElMessage.error(errorMessage(error, '数据预览失败'))
  } finally {
    loading.value = false
  }
}

async function loadCount() {
  if (!props.dataSource?.id || !tablePath.value) return
  loading.value = true
  try {
    const request = {
      taskExecuteType: 'SINGLE_TABLE',
      table_path: tablePath.value
    }
    rowCount.value = unwrapSeaTunnel(
      await seatunnelApi.catalogCount(props.dataSource.id, request)
    )
  } catch (error) {
    ElMessage.error(errorMessage(error, '行数统计失败'))
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.modelValue, props.dataSource?.id] as const,
  async ([open, id]: readonly [boolean, string | undefined]) => {
    if (!open || !id) return
    tablePath.value = ''
    columns.value = []
    preview.value = undefined
    rowCount.value = undefined
    await loadTables()
  },
  { immediate: true }
)
</script>

<template>
  <el-drawer v-model="visible" :title="`${dataSource?.dbName || ''} · 表结构与预览`" size="min(980px, 92vw)">
    <div class="catalog-toolbar">
      <el-select
        v-model="tablePath"
        filterable
        clearable
        placeholder="选择数据表"
        class="table-select"
        :loading="loading"
        @change="loadColumns"
      >
        <el-option
          v-for="table in tables"
          :key="String(table.value)"
          :label="table.label"
          :value="String(table.value)"
        />
      </el-select>
      <el-button :icon="Refresh" :disabled="!tablePath" @click="loadColumns">字段</el-button>
      <el-button :disabled="!tablePath" @click="loadPreview">预览 20 行</el-button>
      <el-button :disabled="!tablePath" @click="loadCount">统计行数</el-button>
    </div>

    <template v-if="tablePath">
      <section class="catalog-section">
        <header>
          <strong>字段</strong>
          <span>{{ columns.length }} 个</span>
        </header>
        <el-table v-loading="loading" :data="columns" size="small" max-height="260">
          <el-table-column prop="ordinalPosition" label="#" width="56" />
          <el-table-column prop="fieldName" label="字段" min-width="180" show-overflow-tooltip />
          <el-table-column prop="fieldType" label="类型" min-width="150" show-overflow-tooltip />
          <el-table-column prop="fieldKey" label="键" width="90" />
          <el-table-column prop="isNullable" label="可空" width="80" />
          <el-table-column prop="fieldComment" label="备注" min-width="180" show-overflow-tooltip />
        </el-table>
      </section>

      <section v-if="rowCount !== undefined" class="count-card">
        <el-icon><Search /></el-icon>
        <span>当前表共 {{ rowCount }} 行</span>
      </section>

      <section v-if="preview" class="catalog-section">
        <header>
          <strong>数据预览</strong>
          <span>{{ preview.data?.length || 0 }} 行</span>
        </header>
        <el-table :data="preview.data || []" size="small" max-height="360" border>
          <el-table-column
            v-for="name in previewColumns"
            :key="name"
            :prop="name"
            :label="name"
            min-width="150"
            show-overflow-tooltip
          />
        </el-table>
      </section>
    </template>

    <el-empty v-else description="请选择数据表" :image-size="72" />
  </el-drawer>
</template>

<style scoped>
.catalog-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.table-select {
  width: min(420px, 100%);
}
.catalog-section {
  margin-top: 20px;
}
.catalog-section header {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 10px;
}
.catalog-section header span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.count-card {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
</style>
