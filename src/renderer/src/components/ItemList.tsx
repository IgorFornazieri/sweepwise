// Lista de itens com checkbox, etiqueta de segurança, explicação e tamanho.
// Componente "burro": recebe tudo por props, não conhece a store.
// Isso facilita testar (ver ItemList.test.tsx) e reaproveitar.
import {
  Box,
  Checkbox,
  Chip,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  Tooltip,
  Typography
} from '@mui/material'
import FolderOpenIcon from '@mui/icons-material/FolderOpenOutlined'
import type { Safety, ScanItem } from '../../../shared/types'
import { describeAge, formatBytes } from '../../../shared/rules'

const SAFETY_CHIP: Record<Safety, { label: string; color: 'success' | 'warning' | 'default' }> = {
  safe: { label: 'Seguro', color: 'success' },
  caution: { label: 'Atenção', color: 'warning' },
  decide: { label: 'Você decide', color: 'default' }
}

interface Props {
  items: ScanItem[]
  selected: string[]
  onToggle: (id: string) => void
  onShowInFolder?: (path: string) => void
  now?: number
}

export function ItemList({ items, selected, onToggle, onShowInFolder, now = Date.now() }: Props) {
  const biggest = Math.max(1, ...items.map((i) => i.sizeBytes))

  return (
    <List disablePadding>
      {items.map((item) => {
        const checked = selected.includes(item.id)
        const chip = SAFETY_CHIP[item.safety]
        return (
          <ListItem
            key={item.id}
            disablePadding
            divider
            secondaryAction={
              onShowInFolder && (
                <Tooltip title="Mostrar no Explorador">
                  <IconButton edge="end" onClick={() => onShowInFolder(item.path)} aria-label="Mostrar no Explorador">
                    <FolderOpenIcon />
                  </IconButton>
                </Tooltip>
              )
            }
          >
            <ListItemButton
              onClick={() => onToggle(item.id)}
              sx={{ pr: onShowInFolder ? 8 : 2, alignItems: 'flex-start', py: 1.25 }}
            >
              <ListItemIcon sx={{ minWidth: 40, mt: -0.5 }}>
                <Checkbox
                  edge="start"
                  checked={checked}
                  tabIndex={-1}
                  disableRipple
                  slotProps={{ input: { 'aria-label': item.label } }}
                />
              </ListItemIcon>
              <Box sx={{ flex: 1, minWidth: 0, mr: 2 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 600 }}>{item.label}</Typography>
                  <Chip size="small" label={chip.label} color={chip.color} variant="outlined" />
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  {item.whatIs}{' '}
                  <Box component="span" sx={{ color: 'text.primary' }}>
                    Se apagar: {item.ifDeleted}
                  </Box>
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap title={item.path} sx={{ display: 'block' }}>
                  {item.path} · alterado {describeAge(item.lastModified, now)} ·{' '}
                  {item.fileCount.toLocaleString('pt-BR')} arquivos
                </Typography>
              </Box>
              <Box sx={{ width: 120, flexShrink: 0, textAlign: 'right', pt: 0.25 }}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  {formatBytes(item.sizeBytes)}
                </Typography>
                <LinearProgress
                  variant="determinate"
                  value={(item.sizeBytes / biggest) * 100}
                  sx={{ mt: 0.5, height: 6, borderRadius: 3 }}
                />
              </Box>
            </ListItemButton>
          </ListItem>
        )
      })}
    </List>
  )
}
