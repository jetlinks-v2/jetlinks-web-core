declare module 'pubsub-js' {
  const bus: {
    subscribe(key: string, callback: (topic: string, data: unknown) => void): string | false
    unsubscribe(key: string): unknown
    publish(key: string, data: unknown): boolean
  }
  export default bus
}
