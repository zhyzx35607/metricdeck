import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backoff, RingBuffer, startTelemetry, streamUrl, type Protocol } from '../src/services/telemetryStream'

class MockWire extends EventTarget {
  onmessage: ((e: MessageEvent) => void) | null = null
  onerror: (() => void) | null = null
  onclose: (() => void) | null = null
  close = vi.fn()
  static instances: MockWire[] = []
  constructor() { super(); MockWire.instances.push(this) }
  send(data: string) { this.onmessage?.(new MessageEvent('message',{data})) }
}
beforeEach(() => { vi.useFakeTimers(); MockWire.instances=[] })
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

function start(protocol: Protocol = 'sse') {
  const sample = vi.fn(), status = vi.fn()
  const session = startTelemetry({
    protocol, url: protocol === 'websocket' ? 'wss://example.test/feed' : 'https://example.test/feed',
    intervalMs:100,heartbeatMs:250,capacity:2,sample,status,
    decode: value => typeof value === 'number' ? value : undefined, fallback: () => -1
  })
  return { ...session,sample,status }
}

describe('bounded telemetry and transports', () => {
  it.each([0, -1, 1.5, 10001])('rejects invalid capacity %s', capacity => {
    expect(() => new RingBuffer(capacity)).toThrow()
  })
  it('wraps in FIFO order and does not expose its internal array', () => {
    const buffer = new RingBuffer<number>(3)
    expect(buffer.values()).toEqual([])
    for (let i=0;i<100;i++) buffer.push(i)
    buffer.values().push(101)
    expect(buffer.values()).toEqual([97,98,99])
  })
  it('caps exponential retry delay', () => {
    expect([0,1,2,20].map(backoff)).toEqual([500,1000,2000,30000])
  })
  it('rejects mismatched protocols and credential URLs', () => {
    expect(() => streamUrl('websocket','https://example.test/')).toThrow()
    expect(() => streamUrl('sse','https://name@example.test/')).toThrow()
    expect(() => streamUrl('poll','file:///tmp/demo')).toThrow()
  })
  it.each([['sse','EventSource'],['websocket','WebSocket']] as const)('receives %s samples, detects stale heartbeats and reconnects', (protocol, globalName) => {
    vi.stubGlobal(globalName, MockWire)
    const session = start(protocol), wire = MockWire.instances[0]!
    wire.send('broken'); wire.send('1'); wire.send('2'); wire.send('3')
    expect(session.buffer.values()).toEqual([2,3])
    expect(session.sample.mock.calls.flat()).toEqual([1,2,3])
    vi.advanceTimersByTime(200)
    wire.send('{"type":"heartbeat"}')
    vi.advanceTimersByTime(200)
    expect(wire.close).not.toHaveBeenCalled()
    vi.advanceTimersByTime(100)
    expect(wire.close).toHaveBeenCalledOnce()
    expect(session.status).toHaveBeenLastCalledWith('fallback')
    expect(session.sample).toHaveBeenLastCalledWith(-1)
    vi.advanceTimersByTime(450)
    expect(MockWire.instances).toHaveLength(2)
    MockWire.instances[1]!.send('4')
    expect(session.status).toHaveBeenLastCalledWith('live')
    session.stop(); session.stop()
    expect(session.status).toHaveBeenLastCalledWith('stopped')
    vi.advanceTimersByTime(1000)
    expect(MockWire.instances).toHaveLength(2)
  })
  it('polls without overlapping requests and aborts an outstanding request on stop', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ok:true,json:async()=>5})
      .mockImplementation(() => new Promise(()=>{}))
    vi.stubGlobal('fetch',fetch)
    const session = start('poll')
    await vi.advanceTimersByTimeAsync(200)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(session.buffer.values()).toEqual([5])
    const signal = fetch.mock.calls[1]![1].signal
    session.stop()
    expect(signal.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    expect(fetch).toHaveBeenCalledTimes(2)
  })
})
