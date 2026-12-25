import { Suspense, lazy, useEffect, useRef } from 'react';
import { MotionConfig } from 'framer-motion';
import { attachInputController } from './lib/inputController';
import { installTestHookIfEnabled } from './lib/testHook';
import { useWorldStore } from './lib/worldStore';
import A11yList from './components/A11yList';
import CertificatesPopover from './components/CertificatesPopover';
import ChapterCard from './components/ChapterCard';
import HeroTitle from './components/HeroTitle';
import LoadingScreen from './components/LoadingScreen';
import ProjectsUI from './components/ProjectsUI';
import SeaHeader from './components/SeaHeader';
import StaticFloatFallback from './components/StaticFloatFallback';
import Timeline from './components/Timeline';
import TopBar from './components/TopBar';
import Experience from './components/scene/Experience';

const TunePanel = import.meta.env.DEV
  ? lazy(() => import('./components/TunePanel'))
  : null;
const InputDebugHUD = import.meta.env.DEV
  ? lazy(() => import('./components/InputDebugHUD'))
  : null;

export default function ExperienceApp() {
  const stageRef = useRef(null);
  const transitionFade = useWorldStore((s) => s.transitionFade);
  const setReducedMotion = useWorldStore((s) => s.setReducedMotion);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncRm = () => setReducedMotion(mq.matches);
    syncRm();
    mq.addEventListener('change', syncRm);
    return () => mq.removeEventListener('change', syncRm);
  }, [setReducedMotion]);

  useEffect(() => {
    const cleanupHook = installTestHookIfEnabled();
    return () => cleanupHook();
  }, []);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return undefined;
    return attachInputController(stageEl);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <main
        data-stage=""
        className="relative h-[100svh] w-full select-none overflow-hidden"
      >
        <div ref={stageRef} className="absolute inset-0">
          <Experience />
        </div>

        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-30 bg-[#0A0A0A] transition-opacity duration-200 ${
            transitionFade ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <TopBar />
        <HeroTitle />
        <SeaHeader />
        <StaticFloatFallback />
        <ChapterCard />
        <ProjectsUI />
        <CertificatesPopover />
        <Timeline />
        <A11yList />
        <LoadingScreen />
        {TunePanel && (
          <Suspense fallback={null}>
            <TunePanel />
          </Suspense>
        )}
        {InputDebugHUD && (
          <Suspense fallback={null}>
            <InputDebugHUD />
          </Suspense>
        )}
      </main>
    </MotionConfig>
  );
}
