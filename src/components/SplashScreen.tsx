import { AnimatePresence, motion } from 'motion/react';
import { CampusLogo } from './CampusLogo';

interface SplashScreenProps {
  visible: boolean;
}

export function SplashScreen({ visible }: SplashScreenProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="campusos-splash"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 bg-white flex flex-col items-center justify-center px-6 select-none"
          aria-label="CampusOS loading screen"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center space-y-5"
          >
            <CampusLogo size="lg" showWordmark={false} />

            <div className="space-y-1.5">
              <h1 className="text-3xl font-bold tracking-tight text-slate-900 font-display">
                CampusOS
              </h1>
              <p className="text-sm font-medium text-slate-500">
                B.Tech AI &amp; Data Science
              </p>
            </div>

            <div className="w-40 h-1 bg-slate-100 rounded-full overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                style={{ transformOrigin: 'left' }}
                className="w-full h-full bg-blue-600 rounded-full"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
