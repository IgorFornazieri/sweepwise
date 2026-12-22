// Lista de itens: checkbox, ícone do tipo, selo de segurança, explicação e tamanho.
// Componente "burro": recebe tudo por props, não conhece a store.
// Isso facilita testar (ver ItemList.test.tsx) e reaproveitar.
import { Box, ButtonBase, Checkbox, IconButton, Tooltip, Typography, alpha } from '@mui/material'
import FolderOpenIcon from '@mui/icons-material/FolderOpenRounded'
import type { ScanItem } from '../../../shared/types'
import { describeAge, formatBytes } from '../../../shared/rules'
import { ui } from '../theme'
import { KindIcon, SafetyPill } from './ui'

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
    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {items.map((item) => {
        const checked = selected.includes(item.id)
        return (
          <Box
            component="li"
            key={item.id}
            sx={{
              position: 'relative',
              borderTop: `1px solid ${ui.line}`,
              '&:hover .show-folder': { opacity: 1 }
            }}
          >
            <ButtonBase
              component="div"
              role="checkbox"
              aria-checked={checked}
              aria-label={`${item.label}, ${formatBytes(item.sizeBytes)}`}
              onClick={() => onToggle(item.id)}
              sx={{
                width: '100%',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 1.75,
                px: 2,
                py: 1.75,
                textAlign: 'left',
                transition: 'background 120ms',
                bgcolor: checked ? alpha(ui.green, 0.05) : 'transparent',
                '&:hover': { bgcolor: checked ? alpha(ui.green, 0.08) : 'rgba(255,255,255,0.025)' }
              }}
            >
              <Checkbox
                checked={checked}
                tabIndex={-1}
                disableRipple
                size="small"
                aria-hidden
                sx={{ p: 0.5, mt: 0.75, ml: -0.5, pointerEvents: 'none' }}
                slotProps={{ input: { tabIndex: -1, 'aria-hidden': true } }}
              />
              <Box sx={{ mt: 0.25 }}>
                <KindIcon kind={item.kind} safety={item.safety} />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                  <Typography sx={{ fontWeight: 600, fontSize: 14.5 }}>{item.label}</Typography>
                  <SafetyPill safety={item.safety} />
                </Box>
                <Typography sx={{ mt: 0.5, fontSize: 13.5, color: ui.muted, lineHeight: 1.55 }}>
                  {item.whatIs}{' '}
                  <Box component="span" sx={{ color: ui.text }}>
                    Se apagar: {item.ifDeleted}
                  </Box>
                </Typography>
                <Typography
                  noWrap
                  title={item.path}
                  sx={{ mt: 0.75, fontFamily: ui.mono, fontSize: 11.5, color: ui.faint }}
                >
                  {item.path} · {describeAge(item.lastModified, now)} · {item.fileCount.toLocaleString('pt-BR')}{' '}
                  arquivos
                </Typography>
              </Box>
              <Box sx={{ width: 112, flexShrink: 0, textAlign: 'right', pt: 0.5, pr: onShowInFolder ? 4.5 : 0 }}>
                <Typography sx={{ fontFamily: ui.mono, fontWeight: 600, fontSize: 14 }}>
                  {formatBytes(item.sizeBytes)}
                </Typography>
                <Box sx={{ mt: 1, height: 4, borderRadius: 9, bgcolor: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                  <Box
                    sx={{
                      height: '100%',
                      width: `${Math.max(3, (item.sizeBytes / biggest) * 100)}%`,
                      ml: 'auto',
                      borderRadius: 9,
                      background: ui.gradient
                    }}
                  />
                </Box>
              </Box>
            </ButtonBase>
            {onShowInFolder && (
              <Tooltip title="Mostrar no Explorador">
                <IconButton
                  className="show-folder"
                  size="small"
                  onClick={() => onShowInFolder(item.path)}
                  aria-label="Mostrar no Explorador"
                  sx={{ position: 'absolute', right: 12, top: 14, opacity: 0.35, transition: 'opacity 120ms', color: ui.muted }}
                >
                  <FolderOpenIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        )
      })}
    </Box>
  )
}
