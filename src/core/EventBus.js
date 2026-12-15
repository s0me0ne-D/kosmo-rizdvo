/**
 * Tiny publish/subscribe hub. Modules talk through it instead of importing
 * each other (e.g. 'collect', 'hit', 'stateChange').
 */
export class EventBus {
  constructor() {
    this.handlers = new Map();
  }

  /** Subscribe; returns a function that unsubscribes. */
  on(event, fn) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event).add(fn);
    return () => this.off(event, fn);
  }

  off(event, fn) {
    this.handlers.get(event)?.delete(fn);
  }

  emit(event, payload) {
    const set = this.handlers.get(event);
    if (!set) return;
    // Copy so handlers can unsubscribe while being called.
    for (const fn of [...set]) fn(payload);
  }

  clear() {
    this.handlers.clear();
  }
}

/** Shared bus for the whole game. */
export const bus = new EventBus();
