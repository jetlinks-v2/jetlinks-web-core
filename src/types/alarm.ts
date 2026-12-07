export interface AlarmConfigFields {
  id: string
  name: string
  description?: string
}

export type AlarmState = 'enabled' | 'disabled'

export type AlarmStateValue = AlarmState | { value: AlarmState; text?: string }
