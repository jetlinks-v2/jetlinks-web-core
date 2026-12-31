import type { CSSObject } from 'ant-design-vue'
import genCompoentStyle from '../../style/styleRegister'
import { genTokenScrollbarStyle } from '../../style/scrollbar'

const genProTableStyle = (config: any): CSSObject => {
  const { token } = config
  return {
    '.jtable-body-spin': {
      height: '100%',
      width: '100%',
      backgroundColor: token.colorBgContainer,
      '.jtable-content-spin': {
        flex: 1,
        minHeight: 0,
        // Ant Table owns another Spin; keep its percentage height inside the data region.
        '.ant-spin-nested-loading': {
          height: '100%'
        },
        '.ant-spin-container': {
          height: '100%',
          display: 'flex',
          flexDirection: 'column'
        }
      },
      '.jtable-body': {
        width: '100%',
        boxSizing: 'border-box',
        height: '100%',
        display: 'flex',
        flexDirection: 'column'
      },
      '&.jtable-body-spin--flush': {
        '--jtable-selection-width': 'calc(var(--jtable-flush-inset, var(--space-6, 24px)) + 24px)',
        paddingInline: '0 !important',
        '.jtable-body-header': {
          paddingInline: 'var(--jtable-flush-inset, var(--space-6, 24px))',
          boxSizing: 'border-box'
        },
        '.jtable-alert': {
          marginInline: 'var(--jtable-flush-inset, var(--space-6, 24px))'
        },
        '.jtable-card': {
          paddingInline: 'var(--jtable-flush-inset, var(--space-6, 24px))',
          boxSizing: 'border-box'
        },
        '.ant-table-selection-col': {
          width: 'var(--jtable-selection-width)'
        },
        '.ant-table-thead > tr > th:first-child, .ant-table-tbody > tr:not(.ant-table-measure-row) > td:first-child, .jtable-skeleton-table th:first-child, .jtable-skeleton-table td:first-child': {
          paddingInlineStart: 'var(--jtable-flush-inset, var(--space-6, 24px))'
        },
        '.ant-table-thead > tr > th:last-child:not(.ant-table-cell-scrollbar), .ant-table-thead > tr > th:has(+ .ant-table-cell-scrollbar), .ant-table-tbody > tr:not(.ant-table-measure-row) > td:last-child, .jtable-skeleton-table th:last-child, .jtable-skeleton-table td:last-child': {
          paddingInlineEnd: 'var(--jtable-flush-inset, var(--space-6, 24px))'
        },
        '.jtable-pagination': {
          paddingInline: 'var(--jtable-flush-inset, var(--space-6, 24px))',
          boxSizing: 'border-box'
        }
      }
    },
    '.jtable-body-header': {
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: '16px',
      width: '100%',
      gap: '8px',
      '.jtable-body-header-left': {
        flex: 1,
        minWidth: 0
      },
      '.jtable-body-header-right': {
        display: 'flex',
        gap: '8px',
        alignItems: 'center',
        '.jtable-body-header-right-button': {
          width: '62px',
          '.right-button-icon': {
            fontSize: '16px',
            color: token.colorTextDisabled
          },
          '.ant-radio-button-wrapper': {
            padding: '0 8px'
          },
          '.ant-radio-button-wrapper-checked': {
            color: token.colorText
          }
        }
      }
    },
    '.jtable-box': {
      flex: 1,
      minHeight: 0,
      '.jtable-card': {
        height: '100%',
        overflowY: 'auto',
        ...genTokenScrollbarStyle(token),
        '.jtable-card-items': {
          display: 'grid',
          gridGap: '18px',
          '.jtable-card-item': {
            display: 'flex',
            minWidth: 0
          }
        },
        [`j-table-empty`]: {
          marginTop: '100px'
        }
      },
      '.ant-table-wrapper': {
        height: '100%',
        '.ant-table': {
          height: '100%',
          '.ant-table-container': {
            height: '100%',
            '.ant-table-content': {
              height: '100%'
            }
          }
        }
      },
      '.j-table-scroll': {
        '.ant-table-container': {
          display: 'flex',
          flexDirection: 'column'
        },
        '.ant-table-body': {
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          ...genTokenScrollbarStyle(token)
        }
      }
    },
    '.jtable-alert': {
      marginBottom: '16px'
    },
    '.jtable-pagination': {
      width: '100%',
      display: 'flex',
      justifyContent: 'flex-end',
      marginTop: '16px',
      '.hide-content': {
        [`${token.antCls}-pagination-item,& ${token.antCls}-pagination-jump-prev, & ${token.antCls}-pagination-jump-next`]:
          {
            display: 'none'
          }
      }
    }
  }
}

export default genCompoentStyle([genProTableStyle])
