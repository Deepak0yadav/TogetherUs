import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { PixelButton, PixelPanel } from '../components/PixelUIComponents';
import FloatingHearts from '../components/FloatingHearts';

export default function FindAMatch() {
  const navigate = useNavigate();

  return (
    <div className="min-h-[100dvh] bg-sky relative overflow-x-hidden">
      <FloatingHearts count={6} />

      <div className="relative z-10 pt-16 sm:pt-20 pb-12 px-4 sm:px-8 md:px-10 flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="w-full max-w-xl"
        >
          <PixelPanel className="p-8 sm:p-10 text-center">
            <p className="font-pixel text-2xl sm:text-3xl text-ink uppercase tracking-wider">
              Coming Soon
            </p>
            <p className="font-sans text-sm sm:text-base text-ink/65 mt-3">
              Find a Match is under development.
            </p>
            <div className="mt-6">
              <PixelButton variant="secondary" onClick={() => navigate('/public-space')}>
                Back
              </PixelButton>
            </div>
          </PixelPanel>
        </motion.div>
      </div>
    </div>
  );
}
