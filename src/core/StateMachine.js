/**
 * Minimal finite state machine.
 * Each state is an object with optional enter(prev, data), exit(next),
 * update(dt) and render(alpha, frameDt) hooks.
 */
export class StateMachine {
  constructor(bus) {
    this.bus = bus;
    this.states = {};
    this.current = null;
    this.name = null;
  }

  add(name, state) {
    this.states[name] = state;
    return this;
  }

  is(name) {
    return this.name === name;
  }

  set(name, data) {
    const next = this.states[name];
    if (!next) throw new Error(`Unknown state: ${name}`);
    if (name === this.name) return;
    const prev = this.name;
    this.current?.exit?.(name);
    this.current = next;
    this.name = name;
    next.enter?.(prev, data);
    this.bus?.emit('stateChange', { from: prev, to: name });
  }

  update(dt) {
    this.current?.update?.(dt);
  }

  render(alpha, frameDt) {
    this.current?.render?.(alpha, frameDt);
  }
}
