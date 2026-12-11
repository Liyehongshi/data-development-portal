<script setup lang="ts" generic="Row">
import { ElMessage } from 'element-plus'
import { BusinessError } from '@/utils/request'

const props = defineProps<{
  label: string
  impact: string
  rows: Row[]
  rowName: (row: Row) => string
  remove: (row: Row) => Promise<unknown>
  disabled?: boolean
}>()
const emit = defineEmits<{ finished: [] }>()
const open = ref(false)
const deleting = ref(false)
const confirmation = ref('')
const targets = shallowRef<{ row: Row; name: string }[]>([])
const result = ref<{ deleted: number; failures: { name: string; message: string }[] }>()

function show() {
  targets.value = props.rows.map(row => ({ row, name: props.rowName(row) }))
  confirmation.value = ''
  result.value = undefined
  open.value = true
}

async function submit() {
  if (deleting.value || result.value || confirmation.value !== '删除') return
  deleting.value = true
  const failures: { name: string; message: string }[] = []
  for (const { row, name } of targets.value) {
    try {
      await props.remove(row)
    } catch (error) {
      failures.push({ name, message: error instanceof BusinessError ? error.message : '无法确认删除结果，请查看刷新后的列表' })
    }
  }
  const deleted = targets.value.length - failures.length
  result.value = { deleted, failures }
  deleting.value = false
  emit('finished')
  if (!failures.length) {
    ElMessage.success(`已删除 ${deleted} 项`)
    open.value = false
  }
}
</script>

<template>
  <el-button type="danger" plain :disabled="disabled || !rows.length" @click="show">
    批量删除{{ rows.length ? `（${rows.length}）` : '' }}
  </el-button>
  <el-dialog v-model="open" :title="`批量删除${label}`" width="min(520px, 94vw)"
    :show-close="!deleting" :close-on-click-modal="false" :close-on-press-escape="!deleting">
    <template v-if="result">
      <el-alert type="warning" :closable="false"
        :title="`已删除 ${result.deleted} 项，${result.failures.length} 项未完成`" />
      <ul class="delete-list">
        <li v-for="(failure, index) in result.failures" :key="index">{{ failure.name }}：{{ failure.message }}</li>
      </ul>
    </template>
    <template v-else>
      <el-alert type="warning" :closable="false" :title="impact" />
      <p>将删除以下 {{ targets.length }} 项。请输入「删除」确认。</p>
      <ul class="delete-list">
        <li v-for="(target, index) in targets" :key="index">{{ target.name }}</li>
      </ul>
      <el-input v-model="confirmation" aria-label="输入删除确认" placeholder="输入删除" :disabled="deleting" />
    </template>
    <template #footer>
      <el-button :disabled="deleting" @click="open = false">{{ result ? '关闭' : '取消' }}</el-button>
      <el-button v-if="!result" type="danger" :disabled="confirmation !== '删除'" :loading="deleting" @click="submit">
        确认批量删除
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.delete-list { max-height: 230px; overflow: auto; padding-inline-start: 24px; overflow-wrap: anywhere; }
</style>
