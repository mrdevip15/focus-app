import { Play, Pause, ArrowClockwise } from '@phosphor-icons/react';
import { motion } from 'framer-motion';

interface TimerControlsProps {
  isRunning: boolean;
  toggle: () => void;
  reset: () => void;
}

export const TimerControls = ({ isRunning, toggle, reset }: TimerControlsProps) => {
  return (
    <div className={`flex items-center justify-center transition-all duration-500 ${isRunning ? 'gap-3 mt-1' : 'gap-6 mt-4'}`}>
      <motion.button
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        onClick={reset}
        className={`rounded-full bg-zinc-800/40 text-zinc-400 hover:text-white border border-white/5 transition-all flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] active:scale-90 ${isRunning ? 'p-2' : 'p-5'}`}
      >
        <ArrowClockwise size={isRunning ? 14 : 22} weight="bold" />
      </motion.button>

      <motion.button
        whileHover={{ scale: 1.02, y: -2 }}
        whileTap={{ scale: 0.96 }}
        onClick={toggle}
        className={`rounded-[1.5rem] bg-white text-zinc-950 flex items-center justify-center transition-all font-bold tracking-tight shadow-[0_12px_24px_-8px_rgba(255,255,255,0.2),inset_0_1px_0_rgba(255,255,255,0.5)] active:scale-95 ${isRunning ? 'px-6 py-2 gap-2 text-xs' : 'px-12 py-5 gap-3 text-lg'}`}
      >
        {isRunning ? (
          <>
            <Pause size={14} weight="fill" />
            <span className="uppercase tracking-widest text-[10px]">Pause</span>
          </>
        ) : (
          <>
            <Play size={24} weight="fill" />
            <span>Start Focus</span>
          </>
        )}
      </motion.button>
    </div>
  );
};
