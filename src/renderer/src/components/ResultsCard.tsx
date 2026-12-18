// Cartão de resultados de uma aba: cabeçalho com "marcar todos", a lista,
// o carregamento e a mensagem de vazio.
import { Box, Checkbox, FormControlLabel, LinearProgress, Paper, Typography } from '@mui/material'
import type { ItemKind } from '../../../shared/types'
import { formatBytes, totalSize } from '../../../shared/rules'
import { api, isDemo } from '../api'
import { useFaxina } from '../store'
import { ItemList } from './ItemList'

interface Props {
  kind: ItemKind
  emptyText: string
  notScannedText: string
}

export function ResultsCard({ kind, emptyText, notScannedText }: Props) {
  const items = useFaxina((s) => (kind === 'cache' ? s.caches : s.stale))
  const scanned = useFaxina((s) => s.scanned[kind])
  const selected = useFaxina((s) => s.selected)
  const busy = useFaxina((s) => s.busy)
  const toggle = useFaxina((s) => s.toggle)
  const setAll = useFaxina((s) => s.setAll)

  const checkedCount = items.filter((i) => selected.includes(i.id)).length
  const allChecked = items.length > 0 && checkedCount === items.length

  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      {busy === 'scan' && <LinearProgress />}
      {items.length > 0 && (
        <Box sx={{ px: 2, py: 1, display: 'flex', alignItems: 'center', bgcolor: 'grey.50' }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={allChecked}
                indeterminate={checkedCount > 0 && !allChecked}
                onChange={(e) => setAll(kind, e.target.checked)}
              />
            }
            label="Marcar todos"
          />
          <Typography variant="body2" color="text.secondary" sx={{ ml: 'auto' }}>
            {items.length} itens · {formatBytes(totalSize(items))} no total
          </Typography>
        </Box>
      )}
      {items.length > 0 ? (
        <ItemList
          items={items}
          selected={selected}
          onToggle={toggle}
          onShowInFolder={isDemo ? undefined : (path) => api.showInFolder(path)}
        />
      ) : (
        <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>
          {busy === 'scan' ? 'Procurando...' : scanned ? emptyText : notScannedText}
        </Typography>
      )}
    </Paper>
  )
}
