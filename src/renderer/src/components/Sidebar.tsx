// Barra lateral: marca, navegação entre as telas e o espaço de cada disco.
import type { ReactNode } from 'react'
import { Box, ButtonBase, Link, Typography, alpha } from '@mui/material'
import BoltIcon from '@mui/icons-material/BoltRounded'
import FolderIcon from '@mui/icons-material/FolderOpenRounded'
import RadarIcon from '@mui/icons-material/RadarRounded'
import CleaningIcon from '@mui/icons-material/CleaningServicesRounded'
import DownloadIcon from '@mui/icons-material/DownloadRounded'
import { formatBytes, totalSize, withoutNested } from '../../../shared/rules'
import { APP_NAME } from '../brand'
import { isDemo } from '../api'
import { useSweepwise, type TabId } from '../store'
import { ui } from '../theme'
import { DOWNLOAD_URL } from './DemoBanner'
import { dragRegion, noDrag } from './ui'

const NAV: { id: TabId; label: string; icon: ReactNode }[] = [
  { id: 'full', label: 'Varredura completa', icon: <RadarIcon fontSize="small" /> },
  { id: 'cache', label: 'Caches', icon: <BoltIcon fontSize="small" /> },
  { id: 'stale', label: 'Pastas paradas', icon: <FolderIcon fontSize="small" /> }
]

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <Box
      sx={{
        width: size,
        height: size,
        borderRadius: `${size * 0.3}px`,
        display: 'grid',
        placeItems: 'center',
        background: ui.gradient,
        color: '#04140d',
        boxShadow: `0 0 0 1px ${alpha(ui.mint, 0.4)}, 0 6px 20px -4px ${alpha(ui.green, 0.55)}`,
        '& svg': { fontSize: size * 0.56 }
      }}
    >
      <CleaningIcon />
    </Box>
  )
}

export function Sidebar() {
  const tab = useSweepwise((s) => s.tab)
  const setTab = useSweepwise((s) => s.setTab)
  const lists = useSweepwise((s) => s.lists)
  const scanned = useSweepwise((s) => s.scanned)
  const drives = useSweepwise((s) => s.drives)

  return (
    <Box
      component="nav"
      sx={{
        width: 288,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        borderRight: `1px solid ${ui.line}`,
        background: `linear-gradient(180deg, ${ui.panel} 0%, ${ui.bg} 100%)`
      }}
    >
      {/* Marca, que também serve para arrastar a janela */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, pt: 2.5, pb: 3 }} style={dragRegion}>
        <Logo />
        <Box>
          <Typography sx={{ fontWeight: 700, fontSize: 17, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {APP_NAME}
          </Typography>
          <Typography sx={{ fontSize: 11.5, color: ui.faint }}>Limpeza de disco</Typography>
        </Box>
      </Box>

      <Typography variant="overline" sx={{ px: 2.5, color: ui.faint }}>
        Ferramentas
      </Typography>
      <Box sx={{ px: 1.5, display: 'flex', flexDirection: 'column', gap: 0.5, mt: 0.5 }}>
        {NAV.map((item) => {
          const active = tab === item.id
          const found = scanned[item.id] ? totalSize(withoutNested(lists[item.id])) : null
          return (
            <ButtonBase
              key={item.id}
              onClick={() => setTab(item.id)}
              aria-current={active ? 'page' : undefined}
              style={noDrag}
              sx={{
                position: 'relative',
                justifyContent: 'flex-start',
                gap: 1.5,
                px: 1.5,
                py: 1.1,
                borderRadius: '10px',
                color: active ? ui.text : ui.muted,
                bgcolor: active ? 'rgba(255,255,255,0.05)' : 'transparent',
                boxShadow: active ? `inset 0 0 0 1px ${ui.line}` : 'none',
                transition: 'background 150ms, color 150ms',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.04)', color: ui.text },
                '&::before': active
                  ? {
                      content: '""',
                      position: 'absolute',
                      left: -12,
                      top: 10,
                      bottom: 10,
                      width: 3,
                      borderRadius: 3,
                      background: ui.gradient
                    }
                  : undefined,
                '& svg': { color: active ? ui.mint : 'inherit' }
              }}
            >
              {item.icon}
              <Typography noWrap sx={{ flex: 1, minWidth: 0, textAlign: 'left', fontSize: 14, fontWeight: active ? 600 : 500 }}>
                {item.label}
              </Typography>
              {found !== null && (
                <Typography sx={{ fontFamily: ui.mono, fontSize: 11.5, color: active ? ui.mint : ui.faint }}>
                  {formatBytes(found)}
                </Typography>
              )}
            </ButtonBase>
          )
        })}
      </Box>

      <Box sx={{ flex: 1 }} />

      {/* Discos */}
      {drives.length > 0 && (
        <Box sx={{ px: 2.5, pb: 2 }}>
          <Typography variant="overline" sx={{ color: ui.faint }}>
            Discos
          </Typography>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, mt: 1 }}>
            {drives.map((d) => {
              const used = d.totalBytes - d.freeBytes
              const pct = d.totalBytes > 0 ? used / d.totalBytes : 0
              return (
                <Box key={d.root}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.75 }}>
                    <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{d.root.replace('\\', '')}</Typography>
                    <Typography sx={{ fontSize: 11.5, color: ui.muted, fontFamily: ui.mono }}>
                      {formatBytes(d.freeBytes)} livres
                    </Typography>
                  </Box>
                  <Box sx={{ height: 5, borderRadius: 9, bgcolor: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                    <Box
                      sx={{
                        height: '100%',
                        width: `${pct * 100}%`,
                        borderRadius: 9,
                        background: pct > 0.85 ? `linear-gradient(90deg, ${ui.amber}, ${ui.danger})` : ui.gradient
                      }}
                    />
                  </Box>
                </Box>
              )
            })}
          </Box>
        </Box>
      )}

      {isDemo && (
        <Box
          sx={{
            m: 1.5,
            mt: 0,
            p: 1.75,
            borderRadius: '12px',
            border: `1px solid ${alpha(ui.mint, 0.2)}`,
            background: `linear-gradient(160deg, ${alpha(ui.mint, 0.08)}, transparent)`
          }}
        >
          <Typography sx={{ fontSize: 12.5, fontWeight: 600 }}>Modo demonstração</Typography>
          <Typography sx={{ fontSize: 12, color: ui.muted, mt: 0.25 }}>
            Dados de exemplo. Nada é apagado.
          </Typography>
          <Link
            href={DOWNLOAD_URL}
            target="_blank"
            rel="noopener"
            underline="none"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mt: 1, fontSize: 12.5, fontWeight: 600, color: ui.mint }}
          >
            <DownloadIcon sx={{ fontSize: 16 }} /> Baixar para Windows
          </Link>
        </Box>
      )}
    </Box>
  )
}
