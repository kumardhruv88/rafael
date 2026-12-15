import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AIRCRAFT_BY_ID } from '../content/aircraft';
import { CAMERA_MODES, FlightScene, type CameraMode } from '../game/FlightScene';
import { Hud } from '../game/hud/Hud';
import { InputManager } from '../game/input/input';
import { FlightAudio } from '../game/audio/flightAudio';
import { createHudFrame } from '../game/hud/hudFrame';
import { FlightSession } from '../game/session';
import { useSettings, type Quality } from '../stores/settings';
import { Button, Segmented } from '../ui/primitives';

const CONTROLS_HINT = [
  ['S / W', 'Pitch'],
  ['A / D', 'Roll'],
  ['Q / E', 'Rudder'],
  ['R / F', 'Throttle'],
  ['Space', 'Afterburner'],
  ['LMB / J', 'Gun'],
  ['X', 'Missile'],
  ['B', 'Bomb'],
  ['T', 'Lock'],
  ['V', 'Flares'],
  ['C', 'Camera'],
  ['H', 'Help'],
];

const CONTROLS_FULL: [string, [string, string][]][] = [
  ['Flight', [['S / ↓', 'Pull up (pitch)'], ['W / ↑', 'Push down'], ['A / D', 'Roll left / right'], ['Q / E', 'Rudder (yaw)'], ['R or Shift / F', 'Throttle up / down'], ['Space (hold)', 'Afterburner']]],
  ['Weapons', [['Left mouse / J', 'Fire gun (hold)'], ['X', 'Fire missile (guided when locked)'], ['B', 'Drop bomb (aim with CCIP pipper)'], ['T', 'Lock / cycle target'], ['V', 'Flares (decoy incoming missiles)']]],
  ['View & system', [['C', 'Cockpit → chase → far camera'], ['Right-mouse drag', 'Look around'], ['M', 'Mute sound'], ['H', 'This help'], ['Esc / P', 'Pause']]],
  ['Gamepad', [['Left stick', 'Pitch and roll'], ['LB / RB', 'Rudder'], ['RT / LT', 'Throttle (RT full = AB)'], ['A / B / X', 'Gun / missile / bomb'], ['D-pad ↑ / ↓', 'Lock / flares'], ['Right stick', 'Look'], ['Y', 'Camera']]],
];

function Flight({ onRestart }: { onRestart: () => void }) {
  const navigate = useNavigate();
  const { aircraftId, assist, quality, invertPitch, setAssist, setQuality } = useSettings();
  const aircraft = AIRCRAFT_BY_ID[aircraftId] ?? AIRCRAFT_BY_ID['su30mki'];

  // Session and input live for the lifetime of this flight
  const session = useMemo(() => new FlightSession(aircraft, { mode: 'free', assist }), [aircraft]); // eslint-disable-line react-hooks/exhaustive-deps
  const input = useMemo(() => new InputManager(), []);
  input.invertPitch = invertPitch;

  const hud = useMemo(() => createHudFrame(), []);
  const audio = useMemo(() => new FlightAudio(aircraft.model.propulsion === 'prop'), [aircraft]);
  const [showHelp, setShowHelp] = useState(false);
  const [muted, setMuted] = useState(false);

  const cameraMode = useRef<CameraMode>('cockpit');
  const [cameraLabel, setCameraLabel] = useState<CameraMode>('cockpit');
  const [status, setStatus] = useState(session.status);
  const [showHint, setShowHint] = useState(true);
  const maxDpr = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
  const [dpr, setDpr] = useState(Math.min(maxDpr, 1.25));

  useEffect(() => {
    input.attach();
    const t = setTimeout(() => setShowHint(false), 14000);
    // Browsers only allow audio after a user gesture
    const startAudio = () => audio.start();
    window.addEventListener('keydown', startAudio);
    window.addEventListener('mousedown', startAudio);
    return () => {
      input.detach();
      clearTimeout(t);
      window.removeEventListener('keydown', startAudio);
      window.removeEventListener('mousedown', startAudio);
      audio.dispose();
    };
  }, [input, audio]);

  const togglePause = useCallback(() => {
    session.togglePause();
    setStatus(session.status);
  }, [session]);

  const setCamera = useCallback((m: CameraMode) => {
    cameraMode.current = m;
    setCameraLabel(m);
  }, []);
  const cycleCamera = useCallback(() => {
    setCamera(CAMERA_MODES[(CAMERA_MODES.indexOf(cameraMode.current) + 1) % CAMERA_MODES.length]);
  }, [setCamera]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
      if (e.code === 'KeyH') setShowHelp((v) => !v);
      if (e.code === 'KeyM') setMuted((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePause]);

  return (
    <div className="fixed inset-0 bg-black">
      <Canvas
        shadows={quality !== 'low'}
        dpr={dpr}
        camera={{ fov: 62, near: 0.3, far: 80000 }}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
      >
        <PerformanceMonitor onChange={({ factor }) => setDpr(Math.round(Math.min(maxDpr, 0.6 + factor * maxDpr) * 10) / 10)} />
        <FlightScene
          session={session}
          input={input}
          cameraMode={cameraMode}
          quality={quality}
          onStatusChange={() => setStatus(session.status)}
          onCycleCamera={cycleCamera}
          onTogglePause={togglePause}
          hud={hud}
          audio={audio}
        />
      </Canvas>

      {status !== 'crashed' && <Hud session={session} hud={hud} cameraLabel={cameraLabel} />}

      {/* On-screen view / system controls */}
      {status === 'running' && (
        <div className="ui-panel glass absolute bottom-[214px] left-4 flex gap-1 p-1 font-mono text-[10px]">
          {CAMERA_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCamera(m)}
              className={`px-2 py-1 uppercase ${cameraLabel === m ? 'bg-active text-void' : 'text-fg-2 hover:text-fg'}`}
            >
              {m}
            </button>
          ))}
          <button type="button" onClick={() => setShowHelp((v) => !v)} className="px-2 py-1 text-fg-2 hover:text-fg">
            HELP
          </button>
          <button
            type="button"
            onClick={() => {
              audio.start();
              audio.setMuted(!audio.muted);
              setMuted(audio.muted);
            }}
            className="px-2 py-1 text-fg-2 hover:text-fg"
          >
            {muted ? 'SND OFF' : 'SND ON'}
          </button>
          <button type="button" onClick={togglePause} className="px-2 py-1 text-fg-2 hover:text-fg">
            PAUSE
          </button>
        </div>
      )}

      {showHelp && status === 'running' && (
        <div className="ui-panel glass absolute top-1/2 left-1/2 w-[min(760px,94vw)] -translate-x-1/2 -translate-y-1/2 p-5">
          <div className="mb-3 flex items-center justify-between">
            <p className="label text-active">Controls</p>
            <button type="button" onClick={() => setShowHelp(false)} className="font-mono text-xs text-fg-2 hover:text-fg">
              CLOSE [H]
            </button>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            {CONTROLS_FULL.map(([group, rows]) => (
              <div key={group}>
                <p className="mb-1 font-display text-sm font-bold tracking-wide uppercase">{group}</p>
                {rows.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 font-mono text-[11px]">
                    <span className="text-active">{k}</span>
                    <span className="text-right text-fg-2">{v}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <p className="mt-4 text-xs text-fg-2">
            Destroy the ground targets (amber squares on the radar; SAM sites in red) while fighting off bandits (red diamonds). Lock with T, wait for the
            tone, then fire. Watch out for flak over enemy sites, barrage-balloon cables and radio masts.
          </p>
        </div>
      )}

      {showHint && status === 'running' && (
        <div className="glass pointer-events-none absolute top-[22%] left-1/2 w-[min(720px,92vw)] -translate-x-1/2 px-4 py-2 text-center font-mono text-[11px]">
          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            {CONTROLS_HINT.map(([k, v]) => (
              <span key={k}>
                <span className="text-active">{k}</span> <span className="text-fg-2">{v}</span>
              </span>
            ))}
          </div>
          <div className="mt-1 text-fg-2">Right-drag to look around · targets are ahead: follow the magenta bearing on the compass</div>
        </div>
      )}

      {status === 'paused' && (
        <div className="absolute inset-0 grid place-items-center bg-void/70 backdrop-blur-sm">
          <div className="glass w-[min(420px,90vw)] space-y-5 p-6">
            <div>
              <p className="label text-active">Paused</p>
              <h2 className="font-display text-3xl font-extrabold tracking-wide uppercase">{aircraft.name}</h2>
            </div>
            <div className="space-y-2">
              <p className="label">Flight model</p>
              <Segmented
                ariaLabel="Flight model"
                value={session.assist}
                onChange={(v) => {
                  session.assist = v;
                  setAssist(v);
                  setStatus('paused');
                }}
                options={[
                  { value: 'arcade', label: 'Arcade' },
                  { value: 'realistic', label: 'Realistic' },
                ]}
              />
            </div>
            <div className="space-y-2">
              <p className="label">Graphics (applies on restart)</p>
              <Segmented<Quality>
                ariaLabel="Graphics quality"
                value={quality}
                onChange={setQuality}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px]">
              {CONTROLS_HINT.map(([k, v]) => (
                <span key={k}>
                  <span className="text-active">{k}</span> <span className="text-fg-2">{v}</span>
                </span>
              ))}
            </div>
            <div className="grid gap-2">
              <Button variant="primary" onClick={togglePause} kbd="ESC">
                Resume
              </Button>
              <Button onClick={onRestart}>Restart flight</Button>
              <Button onClick={() => navigate('/hangar')}>Change aircraft</Button>
              <Button variant="ghost" onClick={() => navigate('/')}>
                Exit to menu
              </Button>
            </div>
          </div>
        </div>
      )}

      {status === 'crashed' && (
        <div className="absolute inset-0 grid place-items-center bg-gradient-to-t from-void/80 to-transparent">
          <div className="glass w-[min(420px,90vw)] space-y-4 p-6 text-center">
            <p className="label text-danger">Aircraft lost</p>
            <h2 className="font-display text-4xl font-extrabold tracking-wide uppercase">{session.combat?.killedBy ? 'Shot down' : 'Impact'}</h2>
            <p className="text-sm text-fg">{session.deathCause}</p>
            {session.combat && (
              <div className="grid grid-cols-3 gap-2 font-mono">
                <div className="border border-line p-2">
                  <div className="text-xl font-bold text-active">{session.combat.score.toLocaleString()}</div>
                  <div className="text-[10px] text-fg-2">SCORE</div>
                </div>
                <div className="border border-line p-2">
                  <div className="text-xl font-bold">{session.combat.airKills}</div>
                  <div className="text-[10px] text-fg-2">AIR KILLS</div>
                </div>
                <div className="border border-line p-2">
                  <div className="text-xl font-bold">{session.combat.groundKills}</div>
                  <div className="text-[10px] text-fg-2">GROUND KILLS</div>
                </div>
              </div>
            )}
            <p className="text-sm text-fg-2">
              Flight time {Math.floor(session.timeS / 60)}m {Math.floor(session.timeS % 60)}s · top speed{' '}
              {Math.round(session.topSpeed * 1.943844)} kts · max {session.maxG.toFixed(1)} G
            </p>
            <div className="grid gap-2">
              <Button variant="primary" onClick={onRestart}>
                Fly again
              </Button>
              <Button onClick={() => navigate('/hangar')}>Change aircraft</Button>
              <Button variant="ghost" onClick={() => navigate('/')}>
                Exit to menu
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function Play() {
  const [run, setRun] = useState(0);
  return <Flight key={run} onRestart={() => setRun((r) => r + 1)} />;
}
