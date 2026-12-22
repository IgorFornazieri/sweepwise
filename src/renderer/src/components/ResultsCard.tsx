// Cartão com uma lista de resultados: cabeçalho com título, total e
// "marcar todos", depois a lista.
import { Box, Checkbox, Paper, Typography } from '@mui/material'
import type { ScanItem } from '../../../shared/types'
import { formatBytes, totalSize } from '../../../shared/rules'
import { isDemo } from '../api'
import { useSweepwise } from '../store'
import { ui } from '../theme'
import { ItemList } from './ItemList'

interface Props {
  items: ScanItem[]
  title: string
  description?: string
}

export function ResultsCard({ items, title, description }: Props) {
  const selected = useSweepwise((s) => s.selected)
  const toggle = useSweepwise((s) => s.toggle)
  const setChecked = useSweepwise((s) => s.setChecked)
  const showInFolder = useSweepwise((s) => s.showInFolder)

  const ids = items.map((i) => i.id)
  const checkedCount = ids.filter((id) => selected.includes(id)).length
  const allChecked = items.length > 0 && checkedCount === items.length

  return (
    <Paper sx={{ overflow: 'hidden', borderRadius: '16px', bgcolor: 'rgba(15,20,18,0.72)', backdropFilter: 'blur(6px)' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.75 }}>
        <Checkbox
          size="small"
          checked={allChecked}
          indeterminate={checkedCount > 0 && !allChecked}
          onChange={(e) => setChecked(ids, e.target.checked)}
          sx={{ p: 0.5, ml: -0.5 }}
          slotProps={{ input: { 'aria-label': `Marcar todos: ${title}` } }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 650, fontSize: 15.5, letterSpacing: '-0.01em' }}>{title}</Typography>
          {description && <Typography sx={{ fontSize: 13, color: ui.muted }}>{description}</Typography>}
        </Box>
        <Box sx={{ textAlign: 'right', flexShrink: 0 }}>
          <Typography sx={{ fontFamily: ui.mono, fontWeight: 600, fontSize: 15 }}>
            {formatBytes(totalSize(items))}
          </Typography>
          <Typography sx={{ fontSize: 12, color: ui.faint }}>{items.length} itens</Typography>
        </Box>
      </Box>
      <ItemList
        items={items}
        selected={selected}
        onToggle={toggle}
        onShowInFolder={isDemo ? undefined : showInFolder}
      />
    </Paper>
  )
}
