// Cartão com uma lista de resultados: cabeçalho com "marcar todos",
// a lista, o carregamento e a mensagem de vazio.
import { Box, Checkbox, FormControlLabel, LinearProgress, Paper, Typography } from '@mui/material'
import type { ScanItem } from '../../../shared/types'
import { formatBytes, totalSize } from '../../../shared/rules'
import { api, isDemo } from '../api'
import { useFaxina } from '../store'
import { ItemList } from './ItemList'

interface Props {
  items: ScanItem[]
  /** Título da seção (na varredura completa). */
  title?: string
  description?: string
  loading?: boolean
  emptyText?: string
}

export function ResultsCard({ items, title, description, loading, emptyText }: Props) {
  const selected = useFaxina((s) => s.selected)
  const toggle = useFaxina((s) => s.toggle)
  const setChecked = useFaxina((s) => s.setChecked)

  const ids = items.map((i) => i.id)
  const checkedCount = ids.filter((id) => selected.includes(id)).length
  const allChecked = items.length > 0 && checkedCount === items.length

  return (
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      {loading && <LinearProgress />}
      {title && (
        <Box sx={{ px: 2, pt: 1.5 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
            {title}
          </Typography>
          {description && (
            <Typography variant="body2" color="text.secondary">
              {description}
            </Typography>
          )}
        </Box>
      )}
      {items.length > 0 && (
        <Box sx={{ px: 2, py: 0.5, display: 'flex', alignItems: 'center', bgcolor: title ? undefined : 'grey.50' }}>
          <FormControlLabel
            control={
              <Checkbox
                checked={allChecked}
                indeterminate={checkedCount > 0 && !allChecked}
                onChange={(e) => setChecked(ids, e.target.checked)}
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
        emptyText && (
          <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>
            {emptyText}
          </Typography>
        )
      )}
    </Paper>
  )
}
