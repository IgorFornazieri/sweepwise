// Peças visuais pequenas, reaproveitadas pelas telas.
import type { CSSProperties, ReactNode } from 'react'
import { Box, Typography, alpha, type SxProps, type Theme } from '@mui/material'
import BoltIcon from '@mui/icons-material/BoltRounded'
import CodeIcon from '@mui/icons-material/DataObjectRounded'
import DownloadIcon from '@mui/icons-material/SaveAltRounded'
import FolderIcon from '@mui/icons-material/FolderRounded'
import type { ItemKind, Safety } from '../../../shared/types'
import { ui } from '../theme'

/** Partes da tela que servem para arrastar a janela (a barra de título é nossa). */
export const dragRegion = { WebkitAppRegion: 'drag' } as CSSProperties
export const noDrag = { WebkitAppRegion: 'no-drag' } as CSSProperties

/** A ordem em que os selos aparecem (de "pode ir" para "confira"). */
export const SAFETY_ORDER = ['safe', 'caution', 'decide'] as const satisfies readonly Safety[]

export const SAFETY: Record<Safety, { label: string; color: string }> = {
  safe: { label: 'Seguro', color: ui.green },
  caution: { label: 'Atenção', color: ui.amber },
  decide: { label: 'Você decide', color: ui.lilac }
}

/** Selo colorido: Seguro / Atenção / Você decide. */
export function SafetyPill({ safety }: { safety: Safety }) {
  const s = SAFETY[safety]
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1,
        height: 22,
        borderRadius: 99,
        fontSize: 11.5,
        fontWeight: 600,
        color: s.color,
        bgcolor: alpha(s.color, 0.1),
        border: `1px solid ${alpha(s.color, 0.25)}`,
        whiteSpace: 'nowrap'
      }}
    >
      <Box component="span" sx={{ width: 6, height: 6, borderRadius: 99, bgcolor: s.color, boxShadow: `0 0 8px ${s.color}` }} />
      {s.label}
    </Box>
  )
}

const KIND_ICON: Record<ItemKind, ReactNode> = {
  cache: <BoltIcon fontSize="small" />,
  leftover: <CodeIcon fontSize="small" />,
  download: <DownloadIcon fontSize="small" />,
  stale: <FolderIcon fontSize="small" />
}

/** Quadradinho com o ícone do tipo de item, na cor da segurança. */
export function KindIcon({ kind, safety }: { kind: ItemKind; safety: Safety }) {
  const color = SAFETY[safety].color
  return (
    <Box
      sx={{
        width: 36,
        height: 36,
        flexShrink: 0,
        borderRadius: '10px',
        display: 'grid',
        placeItems: 'center',
        color,
        background: `linear-gradient(160deg, ${alpha(color, 0.18)}, ${alpha(color, 0.04)})`,
        border: `1px solid ${alpha(color, 0.2)}`
      }}
    >
      {KIND_ICON[kind]}
    </Box>
  )
}

/** Texto com o degradê da marca. */
export function GradientText({ children, sx }: { children: ReactNode; sx?: SxProps<Theme> }) {
  return (
    <Box
      component="span"
      sx={[{
        background: ui.gradient,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent'
      }, ...(Array.isArray(sx) ? sx : [sx])]}
    >
      {children}
    </Box>
  )
}

/** Anel de uso de disco (ou qualquer fração de 0 a 1). */
export function Ring({
  value,
  size = 56,
  stroke = 6,
  children,
  id
}: {
  value: number
  size?: number
  stroke?: number
  children?: ReactNode
  id: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <Box sx={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#5eead4" />
            <stop offset="60%" stopColor="#34d399" />
            <stop offset="100%" stopColor="#a3e635" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
          style={{ transition: 'stroke-dasharray 600ms ease' }}
        />
      </svg>
      {children && (
        <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>{children}</Box>
      )}
    </Box>
  )
}

/** Título de cada tela: sobrelinha, título grande e descrição. */
export function PageHeader({
  overline,
  title,
  description,
  action
}: {
  overline: string
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: 3, mb: 3, flexWrap: 'wrap' }}>
      <Box sx={{ flex: 1, minWidth: 280 }}>
        <Typography variant="overline" sx={{ color: ui.mint }}>
          {overline}
        </Typography>
        <Typography variant="h4" component="h1" sx={{ mt: 0.25 }}>
          {title}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1, maxWidth: 620 }}>
          {description}
        </Typography>
      </Box>
      {action}
    </Box>
  )
}

/** Caixa grande para quando ainda não há nada para mostrar. */
export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <Box
      sx={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '18px',
        border: `1px dashed ${ui.lineStrong}`,
        py: 7,
        px: 3,
        textAlign: 'center',
        background: `radial-gradient(400px 200px at 50% 0%, ${alpha(ui.green, 0.08)}, transparent 70%)`
      }}
    >
      <Box
        sx={{
          mx: 'auto',
          mb: 2,
          width: 64,
          height: 64,
          borderRadius: '20px',
          display: 'grid',
          placeItems: 'center',
          color: ui.mint,
          background: `linear-gradient(160deg, ${alpha(ui.mint, 0.16)}, ${alpha(ui.mint, 0.02)})`,
          border: `1px solid ${alpha(ui.mint, 0.25)}`,
          boxShadow: `0 0 40px ${alpha(ui.green, 0.18)}`,
          '& svg': { fontSize: 30 }
        }}
      >
        {icon}
      </Box>
      <Typography variant="h6">{title}</Typography>
      <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 440, mx: 'auto' }}>
        {text}
      </Typography>
      {action && <Box sx={{ mt: 3 }}>{action}</Box>}
    </Box>
  )
}
