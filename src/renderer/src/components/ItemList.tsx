// Lista de itens com checkbox, tamanho e uma barrinha proporcional.
// Componente "burro": recebe tudo por props, não conhece a store.
// Isso facilita testar (ver ItemList.test.tsx) e reaproveitar.
import {
  Box,
  Checkbox,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
  Typography
} from '@mui/material'
import FolderOpenIcon from '@mui/icons-material/FolderOpenOutlined'
import type { ScanItem } from '../../../shared/types'
import { describeAge, formatBytes } from '../../../shared/rules'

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
            <ListItemButton onClick={() => onToggle(item.id)} sx={{ pr: onShowInFolder ? 8 : 2 }}>
              <ListItemIcon sx={{ minWidth: 40 }}>
                <Checkbox edge="start" checked={checked} tabIndex={-1} disableRipple slotProps={{ input: { 'aria-label': item.label } }} />
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                secondary={`${item.path} · alterado ${describeAge(item.lastModified, now)} · ${item.fileCount.toLocaleString('pt-BR')} arquivos`}
                slotProps={{ secondary: { noWrap: true, title: item.path } }}
                sx={{ minWidth: 0, mr: 2 }}
              />
              <Box sx={{ width: 140, flexShrink: 0, textAlign: 'right' }}>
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
