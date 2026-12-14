import { PerformanceMonitor } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AIRCRAFT_BY_ID } from '../content/aircraft';
import { CAMERA_MODES, FlightScene, type CameraMode } from '../game/FlightScene';
import { Hud } from '../game/hud/Hud';
import { InputManager } from '../game/input/input';
import { FlightSession } from '../game/session';
import { useSettings, type Quality } from '../stores/settings';
import { Button, Segmented } from '../ui/primitives';

const CONTROLS_HINT = [
  ['S / W', 'Pitch'],
  ['A / D', 'Roll'],
  ['Q / E', 'Rudder'],
  ['R / F', 'Throttle'],
  ['Space', 'Afterburner'],
  ['C', 'Camera'],
  ['Esc', 'Pause'],
];

function Flight({ onRestart }: { onRestart: () => void }) {
  const navigate = useNavigate();
  const { aircraftId, assist, quality, invertPitch, setAssist, setQuality } = useSettings();
  const aircraft = AIRCRAFT_BY_ID[aircraftId] ?? AIRCRAFT_BY_ID['su30mki'];

  // Session and input live for the lifetime of this flight
  const session = useMemo(() => new FlightSession(aircraft, { mode: 'free', assist }), [aircraft]); // eslint-disable-line react-hooks/exhaustive-deps
  const input = useMemo(() => new InputManager(), []);
  input.invertPitch = invertPitch;

  const cameraMode = useRef<CameraMode>('chase');
  const [cameraLabel, setCameraLabel] = useState<CameraMode>('chase');
  const [status, setStatus] = useState(session.status);
  const [showHint, setShowHint] = useState(true);
  const maxDpr = quality === 'low' ? 1 : quality === 'medium' ? 1.5 : 2;
  const [dpr, setDpr] = useState(Math.min(maxDpr, 1.25));

  useEffect(() => {
    input.attach();
    const t = setTimeout(() => setShowHint(false), 9000);
    return () => {
      input.detach();
      clearTimeout(t);
    };
  }, [input]);

  const togglePause = useCallback(() => {
    session.togglePause();
    setStatus(session.status);
  }, [session]);

  const cycleCamera = useCallback(() => {
    const next = CAMERA_MODES[(CAMERA_MODES.indexOf(cameraMode.current) + 1) % CAMERA_MODES.length];
    cameraMode.current = next;
    setCameraLabel(next);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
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
        />
      </Canvas>

      {status !== 'crashed' && <Hud session={session} cameraLabel={cameraLabel} />}

      {showHint && status === 'running' && (
        <div className="glass pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 gap-4 px-4 py-2 font-mono text-[11px]">
          {CONTROLS_HINT.map(([k, v]) => (
            <span key={k}>
              <span className="text-active">{k}</span> <span className="text-fg-2">{v}</span>
            </span>
          ))}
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
            <h2 className="font-display text-4xl font-extrabold tracking-wide uppercase">Impact</h2>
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
