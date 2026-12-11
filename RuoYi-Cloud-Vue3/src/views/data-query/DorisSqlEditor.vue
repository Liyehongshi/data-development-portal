<template>
  <div ref="host" class="sql-editor" aria-label="SQL 编辑器" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api'
import 'monaco-editor/esm/vs/basic-languages/sql/sql.contribution'
import 'monaco-editor/esm/vs/editor/contrib/suggest/browser/suggestController'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import { quoteSqlIdentifier } from './sql'

const props = defineProps<{ suggestions: string[] }>()
const emit = defineEmits<{ run: [sql: string]; changed: [sql: string] }>()
const host = ref<HTMLDivElement>()
let editor: monaco.editor.IStandaloneCodeEditor | undefined
let completion: monaco.IDisposable | undefined

function getSql() {
  const model = editor?.getModel()
  const selection = editor?.getSelection()
  if (!model) return ''
  return selection && !selection.isEmpty() ? model.getValueInRange(selection) : model.getValue()
}

function insert(value: string) {
  const selection = editor?.getSelection()
  if (selection) editor?.executeEdits('doris-directory', [{ range: selection, text: value }])
  editor?.focus()
}

defineExpose({ getSql, insert })

onMounted(() => {
  if (!host.value) return
  self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
  editor = monaco.editor.create(host.value, {
    language: 'sql', value: '', automaticLayout: true, minimap: { enabled: false },
    ariaLabel: 'SQL 编辑器', fontSize: 14, scrollBeyondLastLine: false, tabSize: 2,
    padding: { top: 12 }, wordWrap: 'on'
  })
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => emit('run', getSql()))
  editor.onDidChangeModelContent(() => emit('changed', editor?.getValue() ?? ''))
  completion = monaco.languages.registerCompletionItemProvider('sql', {
    provideCompletionItems(model, position) {
      if (model !== editor?.getModel()) return { suggestions: [] }
      const word = model.getWordUntilPosition(position)
      const endColumn = model.getWordAtPosition(position)?.endColumn ?? word.endColumn
      const line = model.getLineContent(position.lineNumber)
      const cursor = position.column - 1
      const quoted = Array.from(line.matchAll(/'(?:''|[^'])*'|"(?:""|[^"])*"|(`(?:``|[^`])*(?:`|$))/g))
        .find(match => match[1] && match.index < cursor && cursor <= match.index + match[0].length
          - (match[0].endsWith('`') && match[0].length > 1 ? 1 : 0))
      const start = quoted ? quoted.index + 1 : word.startColumn
      const end = quoted ? quoted.index + quoted[0].length + 1 : endColumn
      const range = new monaco.Range(position.lineNumber, start, position.lineNumber, end)
      const keywords = ['SELECT', 'FROM', 'WHERE', 'WITH', 'JOIN', 'GROUP BY', 'ORDER BY', 'LIMIT']
      return {
        suggestions: [
          ...(quoted ? [] : keywords).map(label => ({
            label, insertText: label, range, kind: monaco.languages.CompletionItemKind.Keyword
          })),
          ...[...new Set(props.suggestions)].map(label => ({
            label, range, kind: monaco.languages.CompletionItemKind.Field,
            filterText: quoted ? quoteSqlIdentifier(label) : label,
            insertText: quoteSqlIdentifier(label)
          }))
        ]
      }
    }
  })
})

onBeforeUnmount(() => {
  completion?.dispose()
  const model = editor?.getModel()
  editor?.dispose()
  model?.dispose()
})
</script>

<style scoped>
.sql-editor {
  height: clamp(180px, 29vh, 340px);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
  overflow: hidden;
}
</style>
