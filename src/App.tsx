import { useState, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Minus, CornersOut } from '@phosphor-icons/react';
import { TimerDisplay } from './components/Timer/TimerDisplay';
import { TimerControls } from './components/Timer/TimerControls';
import { ModeSelector } from './components/Modes/ModeSelector';
import { SoundSwitcher } from './components/Soundscape/SoundSwitcher';
import { SpotifyPlayer } from './components/SpotifyPlayer';
import { useTimer } from './hooks/useTimer';
import { useSound } from './hooks/useSound';
import { getCurrentWindow, LogicalSize, PhysicalPosition, currentMonitor } from '@tauri-apps/api/window';
import './styles/global.css';

function App() {
  const { playChime, currentSound, isPlaying, volume, setVolume, toggleSound, stopSound } = useSound();
  const [shouldStopSpotify, setShouldStopSpotify] = useState(false);
  const [windowMode, setWindowMode] = useState<'full' | 'pill'>('full');

  const handleTimerComplete = useCallback(() => {
    playChime();
    stopSound();
    setShouldStopSpotify(true);
  }, [playChime, stopSound]);

  const { timeLeft, isRunning, mode, toggle, reset, changeMode, progress } = useTimer('focus', handleTimerComplete);

  useEffect(() => {
    if (isRunning) {
      setShouldStopSpotify(false);
    }
  }, [isRunning]);

  // Handle window mode transitions with deliberate coordination
  useEffect(() => {
    const syncWindow = async () => {
      const win = getCurrentWindow();
      
      if (isRunning && windowMode === 'full') {
        // Delay window resize until React exit animation is well underway
        setTimeout(async () => {
          await win.setMinSize(new LogicalSize(100, 40));
          await win.setAlwaysOnTop(true);
          await win.setSize(new LogicalSize(100, 40));
          await win.setResizable(false);
          
          const monitor = await currentMonitor();
          if (monitor) {
            const scaleFactor = await win.scaleFactor();
            const widthPx = 100 * scaleFactor;
            const padPx = 40 * scaleFactor;
            const x = monitor.position.x + monitor.size.width - widthPx - padPx;
            const y = monitor.position.y + padPx;
            await win.setPosition(new PhysicalPosition(x, y));
          }
          setWindowMode('pill');
        }, 400); // Match exit animation duration
      } else if (!isRunning && windowMode === 'pill') {
        // For expanding, resize window first to reveal the transition area
        await win.setMinSize(new LogicalSize(310, 400));
        await win.setAlwaysOnTop(false);
        await win.setSize(new LogicalSize(900, 670));
        await win.center();
        await win.setResizable(true);
        
        // Small delay to let the window resize settle visually
        setTimeout(() => {
          setWindowMode('full');
        }, 50);
      }
    };

    syncWindow();
  }, [isRunning, windowMode]);

  const handleMinimize = () => getCurrentWindow().minimize();
  const handleMaximize = () => getCurrentWindow().toggleMaximize();
  const handleClose = () => getCurrentWindow().close();

  // Determine what to show to prevent overlap during jump
  const showPill = isRunning && windowMode === 'pill';
  const showFull = !isRunning && windowMode === 'full';

  return (
    <div className="bg-transparent overflow-hidden h-full w-full">
      <AnimatePresence mode="wait">
        {showPill ? (
          <motion.div 
            key="pill-mode"
            data-tauri-drag-region
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 10 }}
            transition={{ type: 'spring', stiffness: 350, damping: 25 }}
            className="h-[40px] w-[100px] bg-zinc-950/80 backdrop-blur-xl border border-white/10 rounded-full flex items-center justify-center relative overflow-hidden draggable group select-none shadow-[0_8px_32px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] will-change-transform active:scale-[0.98] transition-transform duration-200"
          >
            {/* Progress Bar Background */}
            <motion.div 
              className="absolute bottom-0 left-0 h-full bg-white/10 pointer-events-none"
              style={{ width: `${progress * 100}%` }}
              layoutId="progress-bar-bg"
            />
            
            {/* Clickable Area */}
            <button 
              onClick={toggle}
              className="relative z-10 nodrag cursor-pointer flex items-center justify-center w-full h-full outline-none focus:outline-none group/btn"
            >
              <div className="pointer-events-none transition-transform group-hover/btn:scale-90 duration-300">
                <TimerDisplay timeLeft={timeLeft} isRunning={true} />
              </div>
              
              {/* Play/Pause Overlay on Hover */}
              <div className="absolute inset-0 bg-black/60 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center z-20 pointer-events-none">
                <span className="text-[10px] uppercase font-bold tracking-[0.25em] text-white drop-shadow-md">
                  Pause
                </span>
              </div>
            </button>
          </motion.div>
        ) : showFull ? (
          <motion.div 
            key="normal-mode"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: 10 }}
            transition={{ type: 'spring', stiffness: 200, damping: 30 }}
            className="bg-zinc-950 text-white min-h-[100dvh] transition-colors duration-700 overflow-x-hidden relative will-change-transform"
          >
            {/* Custom Title Bar with Window Controls */}
            <div data-tauri-drag-region className="h-[max(40px,4vw)] w-full draggable fixed top-0 left-0 z-[100] flex items-center justify-between px-[2vw]">
              <div className="flex items-center gap-[0.8vw] nodrag">
                <button 
                  onClick={handleClose}
                  className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-red-500/60 hover:bg-red-500 transition-colors flex items-center justify-center group active:scale-90"
                >
                  <X size={8} className="text-red-950 opacity-0 group-hover:opacity-100" weight="bold" />
                </button>
                <button 
                  onClick={handleMinimize}
                  className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-yellow-500/60 hover:bg-yellow-500 transition-colors flex items-center justify-center group active:scale-90"
                >
                  <Minus size={8} className="text-yellow-950 opacity-0 group-hover:opacity-100" weight="bold" />
                </button>
                <button 
                  onClick={handleMaximize}
                  className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-green-500/60 hover:bg-green-500 transition-colors flex items-center justify-center group active:scale-90"
                >
                  <CornersOut size={8} className="text-green-950 opacity-0 group-hover:opacity-100" weight="bold" />
                </button>
              </div>
              <div className="text-[max(8px,0.9vw)] uppercase tracking-[0.4em] text-zinc-600 font-bold select-none">Focus Session</div>
              <div className="w-[10vw]" />
            </div>

            <main className="w-full px-[4vw] py-[8vw]">
              <div className="grid items-start grid-cols-1 md:grid-cols-[1.6fr_1fr] gap-[6vw] w-full max-w-[1400px] mx-auto">
                {/* Left Column: Timer & Controls */}
                <section className="flex flex-col items-start w-full min-w-0">
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 }}
                    className="mb-[3vw]"
                  >
                    <h1 className="text-[max(10px,1.2vw)] font-bold text-zinc-500 uppercase tracking-[0.4em] mb-[0.5vw]">Current State</h1>
                    <div className="flex items-center gap-3">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      <p className="text-zinc-400 text-[max(12px,1.5vw)] font-medium tracking-tight">Ready for deep work</p>
                    </div>
                  </motion.div>

                  <ModeSelector currentMode={mode} onModeChange={changeMode} />

                  <div className="w-full relative overflow-hidden bg-zinc-900/40 border border-white/5 rounded-[2.5rem] p-[max(2rem,6vw)] backdrop-blur-xl shadow-[0_32px_64px_-16px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.05)] transition-all hover:shadow-[0_48px_80px_-20px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.05)]">
                    {/* Progress Bar */}
                    <motion.div 
                      className="absolute left-0 right-0 bg-white/20 origin-left z-10 bottom-0 h-[max(2px,0.5vw)]"
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: progress }}
                      transition={{ ease: "linear", duration: 0.1 }}
                      layoutId="progress-bar-bg"
                    />
                    
                    <div className="flex flex-col items-center justify-center w-full">
                      <TimerDisplay timeLeft={timeLeft} isRunning={false} />
                      <div className="nodrag w-full z-10 relative mt-4">
                        <TimerControls isRunning={isRunning} toggle={toggle} reset={reset} />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Right Column: Utilities */}
                <aside className="flex flex-col gap-[3vw] mt-0 md:mt-[max(40px,8vw)] w-full nodrag min-w-0">
                  <SpotifyPlayer shouldStop={shouldStopSpotify} />
                  <SoundSwitcher 
                    currentSound={currentSound}
                    isPlaying={isPlaying}
                    volume={volume}
                    onVolumeChange={setVolume}
                    onToggleSound={toggleSound}
                  />

                  <div className="bg-zinc-900/30 backdrop-blur-xl border border-white/5 rounded-[2rem] p-[3vw] shadow-lg group hover:bg-zinc-900/40 transition-colors duration-500">
                    <h3 className="text-[max(10px,1.1vw)] font-bold text-zinc-500 uppercase tracking-[0.3em] mb-[1.5vw]">Deep Focus</h3>
                    <p className="text-[max(11px,1.2vw)] text-zinc-400 leading-relaxed font-medium">
                      Minimize distractions and enter a flow state. Your environment is calibrated for peak cognitive performance.
                    </p>
                  </div>
                </aside>
              </div>

              <footer className="mt-[8vw] pt-[3vw] border-t border-white/5 flex flex-col md:flex-row items-center justify-between text-[max(8px,0.8vw)] uppercase tracking-[0.4em] text-zinc-600 gap-[2vw] nodrag pb-[4vw] font-bold">
                <span>Focus.io &copy; 2026</span>
                <div className="flex gap-[3vw]">
                  <a href="#" className="hover:text-emerald-500 transition-colors duration-300">Guide</a>
                  <a href="#" className="hover:text-emerald-500 transition-colors duration-300">Privacy</a>
                </div>
              </footer>
            </main>
          </motion.div>
        ) : (
          <div key="transition" className="h-full w-full bg-transparent flex items-center justify-center" />
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
