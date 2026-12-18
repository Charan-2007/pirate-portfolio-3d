import { Component, Suspense, lazy, useEffect, useState } from 'react';
import { detectWebGLSupport } from './lib/webglDetect';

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

  useEffect(() => {
    const handleLost = () => setUseFallback(true);
    window.addEventListener('webglcontextlost', handleLost, true);
    return () => window.removeEventListener('webglcontextlost', handleLost, true);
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

  if (useFallback) {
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
