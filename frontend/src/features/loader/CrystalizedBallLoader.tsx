import { Component, useEffect, useState, type ErrorInfo, type ReactNode } from "react";
import CrystalizedBall from "../../components/backgrounds/CrystalizedBall/CrystalizedBall";

/**
 * The initial loader.
 *
 * The ball is the official React Bits component (registry
 * `@react-bits/CrystalizedBall-TS-CSS`, source written verbatim into
 * components/backgrounds/CrystalizedBall). Every tone it draws is derived from
 * the single `color` prop, so the burgundy palette is the only colour the
 * shader receives.
 */

/**
 * WebGL2 presence *and* a real GPU. A software rasteriser (SwiftShader,
 * llvmpipe) draws 15k particles at a few frames per second and burns the main
 * thread, so those devices get the static mark instead of a stalled loader.
 */
function canvasBackend(): "gpu" | "plain" | "none" {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") as WebGL2RenderingContext | null;
    if (!gl) return "none";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
    const software = /swiftshader|llvmpipe|software|basic render/i.test(name);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return software ? "plain" : "gpu";
  } catch {
    return "none";
  }
}

function particleBudget(): number {
  if (typeof window === "undefined") return 15000;
  const small = window.matchMedia("(max-width: 700px)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (small || cores <= 4) return 4000;
  if (coarse) return 6000;
  return 15000;
}

class BallBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // A missing WebGL2 context must degrade, never crash the app.
    console.warn("[bolo] CrystalizedBall fell back to the static mark", error.message, info.componentStack);
  }

  render() {
    if (this.state.failed) return <div className="loader__fallback" aria-hidden="true" />;
    return this.props.children;
  }
}

export function CrystalizedBallLoader() {
  const [backend, setBackend] = useState<"gpu" | "plain" | "none" | null>(null);
  const [particles, setParticles] = useState(15000);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    // Paint the shell first, then pay for the shader: the loader must never
    // hold up the first contentful paint.
    const frame = window.requestAnimationFrame(() => {
      setBackend(canvasBackend());
      setParticles(particleBudget());
      setCompact(window.matchMedia("(max-width: 700px)").matches);
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  if (backend !== "gpu") return <div className="loader__fallback" aria-hidden="true" />;

  return (
    <div className="crystalized-ball loader__ball">
      <BallBoundary>
        <CrystalizedBall
          preset="plasma"
          /*
           * The loader sits on white, so the component's documented ink theme
           * is required: the default `dark` theme composites additively, which
           * turns any hue into a pale glow on white. This keeps the requested
           * burgundy (#472D30) as the actual ink colour.
           */
          theme="light"
          color="#472D30"
          size={compact ? 0.56 : 0.7}
          crackle={0.85}
          fill={0.5}
          interactive
          hoverStrength={0.7}
          strands={6}
          flares={0.65}
          glow={0.9}
          sparks={0.6}
          particleCount={particles}
          motion="rise"
          particleShape="square"
          depth={0.6}
          sway={0.5}
          twinkle={0.5}
          haze={0.7}
          dustSpeed={1}
          speed={1}
          intro
          paused={false}
        />
      </BallBoundary>
    </div>
  );
}

export function InitialLoader() {
  return (
    <div className="initial-loader" role="status" aria-live="polite" aria-label="Loading Bolo Sahayak">
      <CrystalizedBallLoader />
      <span className="sr-only">Loading Bolo Sahayak</span>
    </div>
  );
}
