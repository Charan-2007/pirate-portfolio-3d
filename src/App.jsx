import { Component, Suspense, lazy, useEffect, useState } from 'react';
import { detectWebGLSupport } from './lib/webglDetect';

import { useWorldStore } from './lib/worldStore';

const ExperienceApp = lazy(() => import('./ExperienceApp'));
const FallbackSite = lazy(() => import('./components/FallbackSite'));

class SceneErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function App() {
  const [useFallback, setUseFallback] = useState(() => !detectWebGLSupport());
  const webglFallback = useWorldStore((s) => s.webglFallback);

  useEffect(() => {
    let restoreTimer = null;

    const clearTimer = () => {
      if (restoreTimer !== null) {
        clearTimeout(restoreTimer);
        restoreTimer = null;
      }
    };

    const handleLost = (e) => {
      if (typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      clearTimer();
      restoreTimer = setTimeout(() => {
        restoreTimer = null;
        useWorldStore.getState().setWebglFallback(true);
        setUseFallback(true);
      }, 3000);
    };

    const handleRestored = () => {
      clearTimer();
      useWorldStore.getState().setWebglFallback(false);
    };

    window.addEventListener('webglcontextlost', handleLost, true);
    window.addEventListener('webglcontextrestored', handleRestored, true);
    return () => {
      clearTimer();
      window.removeEventListener('webglcontextlost', handleLost, true);
      window.removeEventListener('webglcontextrestored', handleRestored, true);
    };
  }, []);

  const fallbackEl = (
    <Suspense
      fallback={
        <div className="flex h-[100svh] items-center justify-center bg-[#0A0A0A] font-mono text-xs text-[#8A8A8A]">
          Loading portfolio...
        </div>
      }
    >
      <FallbackSite />
    </Suspense>
  );

  if (useFallback || webglFallback) {
    return fallbackEl;
  }

  return (
    <SceneErrorBoundary fallback={fallbackEl}>
      <Suspense
        fallback={
          <div className="flex h-[100svh] items-center justify-center bg-[#0E4C7A] font-mono text-xs text-white/80">
            Preparing sea &amp; islands...
          </div>
        }
      >
        <ExperienceApp />
      </Suspense>
    </SceneErrorBoundary>
  );
}
