export const genHeaderStyle = (config: any) => {
  const { token } = config
  const proLayoutFixedHeaderPrefixCls = `${token.antCls}-pro-fixed-header`

  return {
    [`${proLayoutFixedHeaderPrefixCls}`]: {
      zIndex: 9,
      width: '100%'
    }
  }
}
