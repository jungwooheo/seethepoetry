import { EventEmitter } from 'node:events';

export interface ClassRealtimeEvent {
  type: 'response_submitted' | 'response_updated' | 'class_updated';
  classId: string;
  at: string;
}

const globalForRealtime = globalThis as unknown as {
  __seethepoetryEmitter?: EventEmitter;
};

function getEmitter(): EventEmitter {
  if (!globalForRealtime.__seethepoetryEmitter) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForRealtime.__seethepoetryEmitter = emitter;
  }
  return globalForRealtime.__seethepoetryEmitter;
}

export function emitClassUpdate(classId: string, type: ClassRealtimeEvent['type']): void {
  const emitter = getEmitter();
  const payload: ClassRealtimeEvent = {
    type,
    classId,
    at: new Date().toISOString(),
  };
  emitter.emit(`class:${classId}`, payload);
}

export function subscribeClassUpdates(
  classId: string,
  listener: (event: ClassRealtimeEvent) => void
): () => void {
  const emitter = getEmitter();
  const channel = `class:${classId}`;
  emitter.on(channel, listener);
  return () => {
    emitter.off(channel, listener);
  };
}
