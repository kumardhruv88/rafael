import type { Controls } from '../sim/flightModel';

/**
 * Keyboard and gamepad input → smoothed flight controls.
 * Keyboard: S/↓ pull up, W/↑ push down, A/D roll, Q/E yaw, R/F throttle, Space afterburner (hold).
 * Gamepad (standard mapping): left stick pitch/roll, LB/RB yaw, RT/LT throttle (RT fully in = afterburner).
 */
export class InputManager {
  private keys = new Set<string>();
  private pressedOnce = new Set<string>();
  private smoothed = { pitch: 0, roll: 0, yaw: 0 };
  throttle = 0.8;
  invertPitch = false;
  usingGamepad = false;

  private onDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!this.keys.has(e.code)) this.pressedOnce.add(e.code);
    this.keys.add(e.code);
    this.usingGamepad = false;
  };
  private onUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.keys.clear();

  attach() {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
  }
  detach() {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
  }

  /** True once per key press (edge-triggered). */
  consume(code: string): boolean {
    const had = this.pressedOnce.has(code);
    this.pressedOnce.delete(code);
    return had;
  }

  private gamepadButtonEdge = new Map<number, boolean>();
  /** Edge-triggered gamepad button. */
  consumePad(index: number): boolean {
    const pad = this.pad();
    const now = !!pad?.buttons[index]?.pressed;
    const before = this.gamepadButtonEdge.get(index) ?? false;
    this.gamepadButtonEdge.set(index, now);
    return now && !before;
  }

  private pad(): Gamepad | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    for (const p of navigator.getGamepads()) if (p && p.connected) return p;
    return null;
  }

  sample(dt: number, out: Controls) {
    const k = (c: string) => this.keys.has(c);
    let pitch = (k('KeyS') || k('ArrowDown') ? 1 : 0) - (k('KeyW') || k('ArrowUp') ? 1 : 0);
    let roll = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
    let yaw = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0);
    if (k('KeyR') || k('ShiftLeft')) this.throttle = Math.min(1, this.throttle + dt * 0.6);
    if (k('KeyF')) this.throttle = Math.max(0, this.throttle - dt * 0.6);
    let afterburner = k('Space');

    // Keyboard: ramp the controls for smooth, precise flying
    const ramp = (cur: number, target: number) => {
      const rate = target === 0 ? 6 : Math.sign(target) !== Math.sign(cur) ? 8 : 3.2;
      const d = target - cur;
      return cur + Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    };
    this.smoothed.pitch = ramp(this.smoothed.pitch, pitch);
    this.smoothed.roll = ramp(this.smoothed.roll, roll);
    this.smoothed.yaw = ramp(this.smoothed.yaw, yaw);
    pitch = this.smoothed.pitch;
    roll = this.smoothed.roll;
    yaw = this.smoothed.yaw;

    const pad = this.pad();
    if (pad) {
      const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88);
      const lx = dz(pad.axes[0] ?? 0);
      const ly = dz(pad.axes[1] ?? 0);
      const lb = pad.buttons[4]?.pressed ? 1 : 0;
      const rb = pad.buttons[5]?.pressed ? 1 : 0;
      const lt = pad.buttons[6]?.value ?? 0;
      const rt = pad.buttons[7]?.value ?? 0;
      if (lx || ly || lb || rb || lt > 0.05 || rt > 0.05) this.usingGamepad = true;
      if (this.usingGamepad) {
        // Cubic response curve for fine control near centre
        roll = Math.sign(lx) * Math.pow(Math.abs(lx), 1.6);
        pitch = Math.sign(ly) * Math.pow(Math.abs(ly), 1.6);
        yaw = rb - lb;
        this.throttle = Math.min(1, Math.max(0, this.throttle + (rt - lt) * dt * 0.8));
        afterburner = afterburner || (rt > 0.95 && this.throttle >= 0.99);
      }
    }

    out.pitch = this.invertPitch ? -pitch : pitch;
    out.roll = roll;
    out.yaw = yaw;
    out.throttle = this.throttle;
    out.afterburner = afterburner;
  }
}
