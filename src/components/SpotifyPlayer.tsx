'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { 
  Play, Pause, SkipForward, SkipBack, Shuffle, 
  SpotifyLogo, X, DeviceMobile, ArrowsClockwise
} from '@phosphor-icons/react';
import { motion, AnimatePresence } from 'framer-motion';

const Visualizer = ({ isPlaying }: { isPlaying: boolean }) => {
  return (
    <div className="flex items-end gap-[3px] h-4">
      {[...Array(5)].map((_, i) => (
        <motion.div
          key={i}
          initial={{ scaleY: 0.2 }}
          animate={isPlaying ? { scaleY: [0.2, 1, 0.5, 0.8, 0.2] } : { scaleY: 0.2 }}
          transition={{
            repeat: Infinity,
            duration: 0.5 + i * 0.15,
            ease: "easeInOut",
          }}
          style={{ originY: 1 }}
          className="w-[3px] h-4 bg-emerald-500/90 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.4)] will-change-transform"
        />
      ))}
    </div>
  );
};

export function SpotifyPlayer({ shouldStop }: { shouldStop?: boolean }) {
  const [tokens, setTokens] = useState<any>(null);
  const tokensRef = useRef<any>(null);
  const [track, setTrack] = useState<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [shuffleState, setShuffleState] = useState(false);
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  const updateTokens = useCallback((newTokens: any) => {
    setTokens(newTokens);
    tokensRef.current = newTokens;
    if (newTokens) {
      localStorage.setItem('spotify_tokens', JSON.stringify(newTokens));
    } else {
      localStorage.removeItem('spotify_tokens');
    }
  }, []);

  useEffect(() => {
    const savedTokens = localStorage.getItem('spotify_tokens');
    if (savedTokens) {
      try {
        const parsed = JSON.parse(savedTokens);
        setTokens(parsed);
        tokensRef.current = parsed;
      } catch (e) {
        localStorage.removeItem('spotify_tokens');
      }
    }

    // No need for global listener since Tauri invoke will resolve the tokens directly
  }, [updateTokens]);

  const spotifyFetch = useCallback(async (endpoint: string, options: RequestInit = {}, retryCount = 0): Promise<any> => {
    const currentTokens = tokensRef.current;
    if (!currentTokens) return null;
    setError(null);

    const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    try {
      const res = await fetch(`https://api.spotify.com/v1/${endpoint}`, {
        ...options,
        headers: {
          ...options.headers,
          Authorization: `Bearer ${currentTokens.access_token}`,
          'Content-Type': 'application/json'
        }
      });

      if (res.status === 204) return { success: true };

      // Handle Rate Limiting (429)
      if (res.status === 429) {
        const retryAfter = parseInt(res.headers.get('Retry-After') || '1');
        if (retryCount < 3) {
          await sleep(retryAfter * 1000);
          return spotifyFetch(endpoint, options, retryCount + 1);
        }
        setError('Rate limit exceeded');
        return null;
      }

      // Handle Token Expiration (401)
      if (res.status === 401 && currentTokens.refresh_token && retryCount === 0) {
        try {
          const { invoke } = await import('@tauri-apps/api/core');
          const newTokens: any = await invoke('refresh_spotify_token', { refreshToken: currentTokens.refresh_token });
          const updatedTokens = { ...currentTokens, ...newTokens };
          updateTokens(updatedTokens);
          
          // Retry original request with new tokens
          return spotifyFetch(endpoint, options, 1);
        } catch (refreshErr) {
          handleLogout();
          setError('Session expired');
          return null;
        }
      }

      const text = await res.text();
      let data;
      try {
        data = text ? JSON.parse(text) : { success: true };
      } catch (e) {
        data = { success: true };
      }

      if (!res.ok) {
        if (data.error?.message === 'No active device found') setError('Connect Device');
        else if (res.status === 403) setError('Premium Required');
        else setError(data.error?.message || 'API Error');
        return null;
      }
      return data;
    } catch (err) {
      if (retryCount < 2) {
        const backoff = Math.pow(2, retryCount) * 1000;
        await sleep(backoff);
        return spotifyFetch(endpoint, options, retryCount + 1);
      }
      setError('Connection Error');
      return null;
    }
  }, [updateTokens]);

  useEffect(() => {
    if (shouldStop && isPlaying && tokens) {
      spotifyFetch('me/player/pause', { method: 'PUT' });
      setIsPlaying(false);
    }
  }, [shouldStop, isPlaying, tokens, spotifyFetch]);

  const fetchStatus = useCallback(async () => {
    const data = await spotifyFetch('me/player');
    if (data && !data.error) {
      setTrack(data.item);
      setIsPlaying(data.is_playing);
      setShuffleState(data.shuffle_state);
      setActiveDeviceId(data.device?.id);
    }
  }, [spotifyFetch]);

  useEffect(() => {
    if (!tokens) return;
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [tokens, fetchStatus]);

  const handleLogin = async () => {
    try {
      const { invoke } = await import('@tauri-apps/api/core');
      const newTokens = await invoke('login_spotify');
      updateTokens(newTokens);
    } catch (err) { console.error(err); }
  };

  const handleLogout = useCallback(() => {
    setShowLogoutConfirm(true);
  }, []);

  const confirmLogout = useCallback(() => {
    updateTokens(null);
    setTrack(null);
    setIsPlaying(false);
    setError(null);
    setShowLogoutConfirm(false);
  }, [updateTokens]);

  const actionRef = useRef(false);

  const togglePlay = async () => {
    if (actionRef.current) return;
    actionRef.current = true;
    const endpoint = isPlaying ? 'me/player/pause' : 'me/player/play';
    await spotifyFetch(endpoint, { method: 'PUT' });
    setIsPlaying(!isPlaying);
    setTimeout(() => { actionRef.current = false; }, 800);
  };

  const skipNext = async () => {
    if (actionRef.current) return;
    actionRef.current = true;
    await spotifyFetch('me/player/next', { method: 'POST' });
    setTimeout(fetchStatus, 500);
    setTimeout(() => { actionRef.current = false; }, 800);
  };

  const skipPrevious = async () => {
    if (actionRef.current) return;
    actionRef.current = true;
    await spotifyFetch('me/player/previous', { method: 'POST' });
    setTimeout(fetchStatus, 500);
    setTimeout(() => { actionRef.current = false; }, 800);
  };

  const toggleShuffle = async () => {
    await spotifyFetch(`me/player/shuffle?state=${!shuffleState}`, { method: 'PUT' });
    setShuffleState(!shuffleState);
  };

  if (!tokens) {
    return (
      <div className="bg-zinc-900/40 backdrop-blur-xl border border-white/5 rounded-[2.5rem] p-10 overflow-hidden shadow-2xl transition-all hover:border-emerald-500/20 group">
        <div className="flex flex-col items-center gap-6 text-center relative z-10">
          <div className="w-16 h-16 bg-zinc-800/50 rounded-2xl flex items-center justify-center shadow-inner group-hover:scale-110 transition-transform duration-500">
            <SpotifyLogo size={40} weight="fill" className="text-emerald-500" />
          </div>
          <div className="space-y-2">
            <h3 className="text-lg font-bold tracking-tight text-white">Spotify Control</h3>
            <p className="text-sm text-zinc-500 max-w-[200px] leading-relaxed">
              Control your playback directly from your focus space.
            </p>
          </div>
          <button 
            onClick={handleLogin}
            className="w-full py-3 bg-zinc-100 hover:bg-white text-zinc-950 font-bold rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] shadow-xl shadow-emerald-500/10"
          >
            Connect Spotify
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Mini Player */}
      <div className="bg-zinc-900/40 backdrop-blur-xl border border-white/5 rounded-[2.5rem] p-8 shadow-2xl relative overflow-hidden group">
        <AnimatePresence>
          {showLogoutConfirm && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }} 
              animate={{ opacity: 1, scale: 1 }} 
              exit={{ opacity: 0, scale: 0.95 }}
              className="absolute inset-0 z-50 flex items-center justify-center p-6 bg-zinc-950/90 backdrop-blur-md"
            >
              <div className="flex flex-col items-center gap-5 text-center w-full max-w-[240px]">
                <div className="w-12 h-12 bg-red-500/10 rounded-full flex items-center justify-center mb-1">
                   <X size={24} className="text-red-500" weight="bold" />
                </div>
                <div>
                  <p className="text-white font-bold text-lg mb-1 tracking-tight">Disconnect Spotify?</p>
                  <p className="text-zinc-400 text-xs">You will need to re-authorize again.</p>
                </div>
                <div className="flex gap-3 mt-2 w-full">
                  <button onClick={() => setShowLogoutConfirm(false)} className="flex-1 py-3 bg-zinc-800 hover:bg-zinc-700 rounded-xl text-xs font-bold text-white transition-colors">Cancel</button>
                  <button onClick={confirmLogout} className="flex-1 py-3 bg-red-500 hover:bg-red-600 text-white rounded-xl text-xs font-bold transition-colors shadow-[0_0_16px_rgba(239,68,68,0.4)]">Disconnect</button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/[0.03] to-transparent pointer-events-none" />
        
        <div className="flex flex-col gap-8 relative z-10">
          <div className="flex items-center justify-between gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <div className={`w-1.5 h-1.5 rounded-full ${isPlaying ? 'bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]' : 'bg-zinc-700'}`} />
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">{isPlaying ? 'Playing' : 'Paused'}</span>
              </div>
              <h2 className="text-lg font-bold text-white truncate leading-tight">
                {track?.name || 'No Track Selected'}
              </h2>
              <p className="text-sm text-zinc-400 truncate mt-0.5">
                {track?.artists?.map((a: any) => a.name).join(', ') || 'Waiting for active player...'}
              </p>
            </div>
            {isPlaying && <Visualizer isPlaying={isPlaying} />}
          </div>

          <div className="flex items-center justify-between w-full mt-2">
            <div className="flex flex-1 justify-start">
              <button 
                onClick={toggleShuffle} 
                className={`p-2 -ml-2 transition-colors group ${shuffleState ? 'text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.3)]' : 'text-zinc-600 hover:text-zinc-400'}`}
              >
                <div className="transition-transform group-hover:scale-110 group-active:scale-90 flex items-center justify-center">
                  <Shuffle size={20} weight={shuffleState ? "bold" : "regular"} />
                </div>
              </button>
            </div>

            <div className="flex items-center gap-4 min-[400px]:gap-6">
              <button onClick={skipPrevious} className="p-2 -m-2 text-zinc-400 hover:text-white transition-colors group">
                <div className="transition-transform group-hover:scale-110 group-active:scale-90 flex items-center justify-center">
                  <SkipBack size={24} weight="fill" className="min-[400px]:w-[26px] min-[400px]:h-[26px]" />
                </div>
              </button>
              
              <button 
                onClick={togglePlay} 
                className="w-14 h-14 min-[400px]:w-16 min-[400px]:h-16 bg-white text-zinc-950 rounded-[1.25rem] min-[400px]:rounded-3xl flex items-center justify-center transition-colors shadow-xl shadow-emerald-500/10 group/play relative"
              >
                <div className="absolute inset-0 bg-emerald-500/10 rounded-[1.25rem] min-[400px]:rounded-3xl blur-xl opacity-0 group-hover/play:opacity-100 transition-opacity pointer-events-none" />
                <div className="transition-transform group-hover/play:scale-105 group-active/play:scale-90 flex items-center justify-center relative z-10 w-full h-full pointer-events-none">
                  {isPlaying ? <Pause size={28} weight="fill" className="min-[400px]:w-8 min-[400px]:h-8" /> : <Play size={28} weight="fill" className="translate-x-1 min-[400px]:w-8 min-[400px]:h-8" />}
                </div>
              </button>

              <button onClick={skipNext} className="p-2 -m-2 text-zinc-400 hover:text-white transition-colors group">
                <div className="transition-transform group-hover:scale-110 group-active:scale-90 flex items-center justify-center">
                  <SkipForward size={24} weight="fill" className="min-[400px]:w-[26px] min-[400px]:h-[26px]" />
                </div>
              </button>
            </div>

            <div className="flex flex-1 justify-end">
              <button onClick={handleLogout} className="p-2 -mr-2 text-zinc-600 hover:text-red-500 transition-colors group">
                <div className="transition-transform group-hover:rotate-90">
                  <X size={20} weight="bold" />
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Device Status & Error */}
      <div className="px-6 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <DeviceMobile size={14} className={activeDeviceId ? 'text-emerald-500' : 'text-zinc-600'} />
          <span className="text-[9px] font-bold text-zinc-600 uppercase tracking-widest truncate max-w-[200px]">
            {activeDeviceId ? 'Linked to Device' : 'No Device Active'}
          </span>
        </div>
        
        {error ? (
          <p className="text-[10px] text-red-500/80 font-bold uppercase tracking-widest leading-none">
            {error}
          </p>
        ) : (
          <button onClick={fetchStatus} className="p-2 text-zinc-500 hover:text-white transition-colors">
            <ArrowsClockwise size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
