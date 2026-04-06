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

  // Coordinate window resize with content transition
  useEffect(() => {
    const win = getCurrentWindow();
    if (isRunning) {
      win.setMinSize(new LogicalSize(100, 40));
      win.setAlwaysOnTop(true);
      win.setSize(new LogicalSize(100, 40));
      win.setResizable(false);
      
      currentMonitor().then(monitor => {
        if (monitor) {
          win.scaleFactor().then(scaleFactor => {
            const widthPx = 100 * scaleFactor;
            const padPx = 40 * scaleFactor;
            const x = monitor.position.x + monitor.size.width - widthPx - padPx;
            const y = monitor.position.y + padPx;
            win.setPosition(new PhysicalPosition(x, y));
          });
        }
      });
    } else {
      win.setMinSize(new LogicalSize(310, 400));
      win.setAlwaysOnTop(false);
      win.setSize(new LogicalSize(900, 670));
      win.center();
      win.setResizable(true);
    }
  }, [isRunning]);

  const handleMinimize = () => getCurrentWindow().minimize();
  const handleMaximize = () => getCurrentWindow().toggleMaximize();
  const handleClose = () => getCurrentWindow().close();

  return (
    <AnimatePresence mode="wait">
      {isRunning ? (
        <motion.div 
          key="pill-mode"
          data-tauri-drag-region
          initial={{ opacity: 0, scale: 0.9, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 10 }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
          className="h-[40px] w-[100px] bg-zinc-950/80 backdrop-blur-md border border-white/10 rounded-full flex items-center justify-center relative overflow-hidden draggable group select-none shadow-[0_4px_24px_-8px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)]"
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
            <div className="absolute inset-0 bg-black/40 backdrop-blur-md opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center z-20 pointer-events-none">
              <span className="text-[11px] uppercase font-bold tracking-[0.2em] text-white drop-shadow-md">
                Pause
              </span>
            </div>
          </button>
        </motion.div>
      ) : (
        <motion.div 
          key="normal-mode"
          initial={{ opacity: 0, scale: 1.02 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ type: 'spring', stiffness: 150, damping: 25 }}
          className="bg-zinc-950 text-white min-h-[100dvh] transition-colors duration-700 overflow-x-hidden relative"
        >
          {/* Custom Title Bar with Window Controls */}
          <div data-tauri-drag-region className="h-[max(40px,4vw)] w-full draggable fixed top-0 left-0 z-[100] flex items-center justify-between px-[2vw]">
            <div className="flex items-center gap-[0.5vw] nodrag">
              <button 
                onClick={handleClose}
                className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-red-500/80 hover:bg-red-500 flex items-center justify-center group"
              >
                <X size={8} className="text-red-950 opacity-0 group-hover:opacity-100" weight="bold" />
              </button>
              <button 
                onClick={handleMinimize}
                className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-yellow-500/80 hover:bg-yellow-500 flex items-center justify-center group"
              >
                <Minus size={8} className="text-yellow-950 opacity-0 group-hover:opacity-100" weight="bold" />
              </button>
              <button 
                onClick={handleMaximize}
                className="w-[min(12px,1.5vw)] h-[min(12px,1.5vw)] rounded-full bg-green-500/80 hover:bg-green-500 flex items-center justify-center group"
              >
                <CornersOut size={8} className="text-green-950 opacity-0 group-hover:opacity-100" weight="bold" />
              </button>
            </div>
            <div className="text-[max(8px,1vw)] uppercase tracking-[0.3em] text-zinc-600 font-medium select-none">Focus App</div>
            <div className="w-[10vw]" /> {/* Spacer to center the title */}
          </div>

          <main className="w-full px-[4vw] py-[8vw]">
            <div className="grid items-start grid-cols-1 min-[638px]:grid-cols-[1.5fr_1fr] gap-[8vw] min-[638px]:gap-[6vw] w-full">
              {/* Left Column: Timer & Controls */}
              <section className="flex flex-col items-start w-full min-w-0">
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  className="mb-[3vw]"
                >
                  <h1 className="text-[max(10px,1.2vw)] font-medium text-zinc-500 uppercase tracking-[0.3em] mb-[0.5vw]">Focus Session</h1>
                  <p className="text-zinc-400 text-[max(12px,1.5vw)]">Deep work, simplified.</p>
                </motion.div>

                <ModeSelector currentMode={mode} onModeChange={changeMode} />

                <div className="w-full relative overflow-hidden bg-zinc-900/40 border border-white/5 rounded-[clamp(1rem,4vw,3rem)] p-[max(2rem,6vw)] backdrop-blur-xl shadow-2xl shadow-black/40">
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
                    <div className="nodrag w-full z-10 relative">
                      <TimerControls isRunning={isRunning} toggle={toggle} reset={reset} />
                    </div>
                  </div>
                </div>
              </section>

              {/* Right Column: Utilities */}
              <aside className="flex flex-col gap-[3vw] mt-0 min-[638px]:mt-[max(40px,8vw)] w-full nodrag min-w-0">
                <SpotifyPlayer shouldStop={shouldStopSpotify} />
                <SoundSwitcher 
                  currentSound={currentSound}
                  isPlaying={isPlaying}
                  volume={volume}
                  onVolumeChange={setVolume}
                  onToggleSound={toggleSound}
                />

                <div className="bg-zinc-900/40 backdrop-blur-xl border border-white/5 rounded-[clamp(1rem,3vw,2.5rem)] p-[3vw] shadow-lg">
                  <h3 className="text-[max(10px,1.1vw)] font-medium text-zinc-500 uppercase tracking-widest mb-[1.5vw]">Philosophy</h3>
                  <p className="text-[max(11px,1.2vw)] text-zinc-400 leading-relaxed">
                    The Pomodoro Technique is a time management method that uses a timer to break work into intervals, traditionally 25 minutes in length, separated by short breaks.
                  </p>
                </div>
              </aside>
            </div>

            <footer className="mt-[6vw] pt-[2vw] border-t border-white/5 flex flex-col md:flex-row items-center justify-between text-[max(8px,0.9vw)] uppercase tracking-[0.2em] text-zinc-600 gap-[2vw] nodrag pb-[4vw]">
              <span>Focus App &copy; 2026</span>
              <div className="flex gap-[2vw]">
                <a href="#" className="hover:text-zinc-400 transition-colors">Documentation</a>
                <a href="#" className="hover:text-zinc-400 transition-colors">Privacy</a>
              </div>
            </footer>
          </main>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default App;
