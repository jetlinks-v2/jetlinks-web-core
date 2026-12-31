import type { CSSObject } from 'ant-design-vue'

export const genTokenScrollbarStyle = (token: any): CSSObject => ({
  '@supports not selector(::-webkit-scrollbar)': {
    scrollbarWidth: 'thin',
    scrollbarColor: `var(--jet-scrollbar-thumb, ${token.colorFillSecondary}) transparent`
  },
  '&::-webkit-scrollbar': {
    width: 'var(--jet-scrollbar-size, 6px)',
    height: 'var(--jet-scrollbar-size, 6px)'
  },
  '&::-webkit-scrollbar-track, &::-webkit-scrollbar-track-piece, &::-webkit-scrollbar-corner': {
    backgroundColor: 'transparent'
  },
  '&::-webkit-scrollbar-button': {
    display: 'none',
    width: 0,
    height: 0
  },
  '&::-webkit-scrollbar-thumb': {
    backgroundColor: `var(--jet-scrollbar-thumb, ${token.colorFillSecondary})`,
    backgroundClip: 'padding-box',
    border: '1px solid transparent',
    borderRadius: 999
  },
  '&:hover::-webkit-scrollbar-thumb': {
    backgroundColor: `var(--jet-scrollbar-thumb-container-hover, ${token.colorFill})`
  },
  '&::-webkit-scrollbar-thumb:hover': {
    backgroundColor: `var(--jet-scrollbar-thumb-hover, ${token.colorFill})`
  },
  '&::-webkit-scrollbar-thumb:active': {
    backgroundColor: `var(--jet-scrollbar-thumb-active, ${token.colorFill})`
  }
})
