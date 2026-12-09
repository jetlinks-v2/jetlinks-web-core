export const ERROR_HOME_HREF = '/#/'

type LocationTarget = Pick<Location, 'href'> & Partial<Pick<Location, 'assign'>>

export const navigateToErrorHome = (locationTarget: LocationTarget = window.location) => {
  if (typeof locationTarget.assign === 'function') {
    locationTarget.assign(ERROR_HOME_HREF)
    return
  }
  locationTarget.href = ERROR_HOME_HREF
}
