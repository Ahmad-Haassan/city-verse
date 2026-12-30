import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useCityStore } from './store/useCityStore';
import { api } from './services/api';
import { LandingPage } from './pages/LandingPage';
import { CommandCenterLayout } from './components/CommandCenterLayout';

export function App() {
  const view = useCityStore((s) => s.view);
  const runSimulationNow = useCityStore((s) => s.runSimulationNow);
  const setTheme = useCityStore((s) => s.setTheme);
  const setCityTime = useCityStore((s) => s.setCityTime);
  const setLowGraphics = useCityStore((s) => s.setLowGraphics);
  const setReducedMotion = useCityStore((s) => s.setReducedMotion);
  const updateParameters = useCityStore((s) => s.updateParameters);
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const prefs = await api.getPreferences();
        if (!active) return;
        setTheme(prefs.theme);
        setCityTime(prefs.city_time);
        setLowGraphics(prefs.low_graphics);
        setReducedMotion(prefs.reduced_motion);
        if (prefs.health_weights) {
          updateParameters({ health_weights: prefs.health_weights }, true);
        } else {
          await runSimulationNow();
        }
      } catch {
        await runSimulationNow();
      } finally {
        if (active) {
          setTimeout(() => setBooting(false), 350);
        }
      }
    };
    void init();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (booting) {
    return (
      <div className="min-h-screen w-full bg-[var(--cv-bg)] cv-grid-bg flex flex-col items-center justify-center gap-5 px-4">
        <div className="relative w-16 h-16">
          <div className="absolute inset-0 rounded-full border-2 border-[#18181B]/20" />
          <div className="absolute inset-0 rounded-full border-t-2 border-[#18181B] animate-spin" />
          <div className="absolute inset-2 rounded-full border-b-2 border-[#DC2626] animate-spin" />
        </div>
        <div className="text-center space-y-1">
          <div className="font-display text-2xl font-bold tracking-tight bg-gradient-to-r from-[#18181B] to-[#DC2626] bg-clip-text text-transparent">
            CityVerse Digital Twin
          </div>
          <p className="text-xs text-slate-400 font-mono">
            Initializing NumPy/SciPy urban engines & 3D spatial twin…
          </p>
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence mode="wait">
      {view === 'landing' ? (
        <motion.div
          key="landing"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <LandingPage />
        </motion.div>
      ) : (
        <motion.div
          key="app"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
        >
          <CommandCenterLayout />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default App;
