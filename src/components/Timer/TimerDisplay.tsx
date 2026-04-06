import { motion } from 'framer-motion';

interface TimerDisplayProps {
  timeLeft: number;
  isRunning?: boolean;
}

export const TimerDisplay = ({ timeLeft, isRunning }: TimerDisplayProps) => {
  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;

  const format = (val: number) => val.toString().padStart(2, '0');

  return (
    <div className={`flex flex-col items-center justify-center transition-all duration-700 ${isRunning ? 'py-0' : 'py-[1vw]'}`}>
      <motion.div 
        layoutId="timer"
        initial={false}
        className={`font-bold tracking-tighter tabular-nums leading-none select-none text-white transition-all duration-700 flex items-center ${
          isRunning 
            ? 'text-[1.05rem] gap-0.5' 
            : 'text-[clamp(4.5rem,12vw,9.5rem)] gap-[1vw]'
        }`}
      >
        <span className="drop-shadow-sm">{format(minutes)}</span>
        <span className={`${isRunning ? 'text-zinc-500 opacity-50' : 'text-zinc-800 transition-colors duration-700'}`}>:</span>
        <span className="drop-shadow-sm">{format(seconds)}</span>
      </motion.div>
    </div>
  );
};
