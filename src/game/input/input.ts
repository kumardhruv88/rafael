import type { WeaponInput } from '../combat/combat';
import type { Controls } from '../sim/flightModel';

/**
 * Keyboard and gamepad input → smoothed flight controls.
 * Keyboard: S/↓ pull up, W/↑ push down, A/D roll, Q/E yaw, R/F throttle, Space afterburner (hold).
 * Weapons: left mouse / J gun, X missile, B bomb, T lock target, V flares. Right-mouse drag looks around.
 * Gamepad (standard mapping): left stick pitch/roll, LB/RB yaw, RT/LT throttle (RT fully in = afterburner),
 * A gun, B missile, X bomb, D-pad up lock, D-pad down flares, right stick look.
 */
export class InputManager {
  private keys = new Set<string>();
  private pressedOnce = new Set<string>();
  private smoothed = { pitch: 0, roll: 0, yaw: 0 };
  throttle = 0.8;
  invertPitch = false;
  usingGamepad = false;
  private mouseFire = false;
  private looking = false;
  /** Head look offset in radians (yaw right +, pitch up +), driven by right-mouse drag or right stick. */
  look = { yaw: 0, pitch: 0, active: false };

  private isUi = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('button, a, input, [role=radiogroup], .ui-panel');
  private onMouseDown = (e: MouseEvent) => {
    if (this.isUi(e)) return;
    if (e.button === 0) this.mouseFire = true;
    if (e.button === 2) this.looking = true;
  };
  private onMouseUp = (e: MouseEvent) => {
    if (e.button === 0) this.mouseFire = false;
    if (e.button === 2) this.looking = false;
  };
  private onMouseMove = (e: MouseEvent) => {
    if (!this.looking) return;
    this.look.yaw = Math.max(-2.6, Math.min(2.6, this.look.yaw - e.movementX * 0.005));
    this.look.pitch = Math.max(-0.6, Math.min(1.2, this.look.pitch - e.movementY * 0.005));
  };
  private onContext = (e: MouseEvent) => {
    if (!this.isUi(e)) e.preventDefault();
  };

  private onDown = (e: KeyboardEvent) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    if (!this.keys.has(e.code)) this.pressedOnce.add(e.code);
    this.keys.add(e.code);
    this.usingGamepad = false;
  };
  private onUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => {
    this.keys.clear();
    this.mouseFire = false;
    this.looking = false;
  };

  attach() {
    window.addEventListener('keydown', this.onDown);
    window.addEventListener('keyup', this.onUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('contextmenu', this.onContext);
  }
  detach() {
    window.removeEventListener('keydown', this.onDown);
    window.removeEventListener('keyup', this.onUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('contextmenu', this.onContext);
  }

  /** Current weapon triggers (levels; the combat system detects edges). */
  sampleWeapons(out: WeaponInput) {
    const k = (c: string) => this.keys.has(c);
    const pad = this.pad();
    const b = (i: number) => !!pad?.buttons[i]?.pressed;
    out.gun = this.mouseFire || k('KeyJ') || b(0);
    out.missile = k('KeyX') || b(1);
    out.bomb = k('KeyB') || b(2);
    out.lock = k('KeyT') || b(12);
    out.flare = k('KeyV') || b(13);
  }

  /** Update head look; recentres when released. */
  updateLook(dt: number) {
    const pad = this.pad();
    const rx = pad ? pad.axes[2] ?? 0 : 0;
    const ry = pad ? pad.axes[3] ?? 0 : 0;
    const padLook = Math.abs(rx) > 0.2 || Math.abs(ry) > 0.2;
    if (padLook) {
      this.look.yaw = -rx * 2.4;
      this.look.pitch = -ry * 0.9;
    }
    this.look.active = this.looking || padLook;
    if (!this.look.active) {
      const k = 1 - Math.exp(-dt * 5);
      this.look.yaw -= this.look.yaw * k;
      this.look.pitch -= this.look.pitch * k;
    }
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
