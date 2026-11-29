import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  WEAPON_DEFINITIONS,
  type AccountMatchRecord,
  type BattleLogEntry,
  type ClientGameState,
  type FireShotPayload,
  type FleetSubmissionPayload,
  type MapSizeId,
  type RadioQuickMessageId,
  type RoomConfig,
  type ShotOutcomeSummary,
  type TorpedoDirection,
  type UserAccountPublic,
  type WeaponId,
} from '@naval-command/shared';
import {
  apiFetchMe,
  clearAuthSession,
  loadCachedAuthUser,
  loadStoredAuthToken,
  saveAuthSession,
  updateCachedAuthUser,
} from './auth/authClient';
import { AccountModal } from './components/auth/AccountModal';
import {
  clearStoredSession,
  gameSocket,
  loadStoredSession,
  saveStoredSession,
} from './socket/socketClient';
import { soundEngine, type SoundEffectId } from './audio/soundEngine';
import { CommandLobby } from './components/lobby/CommandLobby';
import { WaitingRoomLobby } from './components/lobby/WaitingRoomLobby';
import { PlacementView } from './components/placement/PlacementView';
import { BattleBoardsView } from './components/board/BattleBoardsView';
import { BattleTopHud } from './components/hud/BattleTopHud';
import { WeaponsArsenalBar } from './components/hud/WeaponsArsenalBar';
import { BattleCommsPanel } from './components/hud/BattleCommsPanel';
import { GameOverModal } from './components/hud/GameOverModal';
import {
  NEWBIE_GUIDE_SEEN_KEY,
  NewPlayerGuideModal,
} from './components/hud/NewPlayerGuideModal';
import { ScoreHistoryModal } from './components/hud/ScoreHistoryModal';
import {
  clearMatchHistory,
  loadMatchHistory,
  recordCompletedMatchFromState,
  type PersonalMatchEntry,
} from './storage/matchHistoryStore';

interface TacticalAlert {
  id: string;
  tone: 'teal' | 'amber' | 'rose' | 'sky';
  text: string;
}

export function App() {
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [socketConnected, setSocketConnected] = useState<boolean>(gameSocket.connected);
  const [isQuickMatching, setIsQuickMatching] = useState<boolean>(false);
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('standard');
  const [torpedoDirection, setTorpedoDirection] = useState<TorpedoDirection>('from_left');
  const [isFiring, setIsFiring] = useState<boolean>(false);
  const [commsOpen, setCommsOpen] = useState<boolean>(false);
  const [seenLogCount, setSeenLogCount] = useState<number>(0);
  const [alerts, setAlerts] = useState<TacticalAlert[]>([]);
  const [guideOpen, setGuideOpen] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(NEWBIE_GUIDE_SEEN_KEY);
    } catch {
      return false;
    }
  });
  const [historyOpen, setHistoryOpen] = useState<boolean>(false);
  const [accountOpen, setAccountOpen] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string | null>(() => loadStoredAuthToken());
  const [authUser, setAuthUser] = useState<UserAccountPublic | null>(() => loadCachedAuthUser());
  const [accountMatches, setAccountMatches] = useState<AccountMatchRecord[]>([]);
  const [personalHistory, setPersonalHistory] = useState<PersonalMatchEntry[]>(() =>
    loadMatchHistory()
  );

  const authTokenRef = useRef<string | null>(authToken);
  authTokenRef.current = authToken;

  const playerNameRef = useRef<string>('Chỉ Huy');
  const mySlotRef = useRef<0 | 1 | undefined>(undefined);
  const comboStreakRef = useRef<number>(0);
  const lastAnnouncedTurnKeyRef = useRef<string>('');
  mySlotRef.current = gameState?.mySlot;

  const initialJoinCode = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    return code ? code.trim().toUpperCase() : undefined;
  }, []);

  // Automatically switch CC0 Background Music track between Lobby/Placement and Battle!
  useEffect(() => {
    if (!gameState || gameState.phase === 'lobby_waiting' || gameState.phase === 'placement') {
      soundEngine.setBgmTrack('lobby');
    } else {
      soundEngine.setBgmTrack('battle');
    }
  }, [gameState?.phase]);

  const refreshAccountData = useCallback(async (tokenToUse?: string | null) => {
    const tk = tokenToUse ?? authTokenRef.current;
    if (!tk) return;
    const res = await apiFetchMe(tk, 'all');
    if (res.ok) {
      setAuthUser(res.user);
      setAccountMatches(res.matches);
      updateCachedAuthUser(res.user);
    } else if (res.error.includes('hết hạn') || res.error.includes('không hợp lệ')) {
      clearAuthSession();
      setAuthToken(null);
      setAuthUser(null);
      setAccountMatches([]);
    }
  }, []);

  useEffect(() => {
    if (authToken) {
      void refreshAccountData(authToken);
    }
  }, [authToken, refreshAccountData]);

  useEffect(() => {
    if (gameState?.phase === 'game_over') {
      setPersonalHistory(recordCompletedMatchFromState(gameState));
      if (authTokenRef.current) {
        void refreshAccountData(authTokenRef.current);
      }
    }
  }, [gameState?.phase, gameState?.seriesScore.rounds.length, gameState, refreshAccountData]);

  // Play distinct notification chime whenever the active turn becomes MY turn!
  useEffect(() => {
    if (!gameState || gameState.phase !== 'battle') {
      lastAnnouncedTurnKeyRef.current = '';
      return;
    }
    if (gameState.activeSlot !== gameState.mySlot) {
      return;
    }

    const turnKey = `${gameState.roomCode}-R${gameState.seriesScore.roundNumber}-T${gameState.turnNumber}`;
    if (lastAnnouncedTurnKeyRef.current === turnKey) {
      return;
    }
    lastAnnouncedTurnKeyRef.current = turnKey;
    comboStreakRef.current = 0;

    // Slight 340ms delay on Turn 2+ so opponent's splash/mine sound finishes cleanly before our chime!
    const delayMs = gameState.turnNumber > 1 ? 340 : 80;
    const timer = window.setTimeout(() => {
      soundEngine.play('your_turn');
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [
    gameState?.phase,
    gameState?.activeSlot,
    gameState?.mySlot,
    gameState?.turnNumber,
    gameState?.roomCode,
    gameState?.seriesScore.roundNumber,
    gameState,
  ]);

  useEffect(() => {
    if (commsOpen && gameState) {
      setSeenLogCount(gameState.battleLog.length);
    }
  }, [commsOpen, gameState?.battleLog.length, gameState]);

  const unreadLogCount = gameState
    ? Math.max(0, gameState.battleLog.length - seenLogCount)
    : 0;

  const pushAlert = useCallback((tone: TacticalAlert['tone'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setAlerts((prev) => [...prev.slice(-2), { id, tone, text }]);
    window.setTimeout(() => {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    }, 3600);
  }, []);

  const handleShotAudioAndAlerts = useCallback(
    (outcome: ShotOutcomeSummary, mySlot: 0 | 1 | undefined) => {
      if (outcome.weaponId === 'sonar') {
        soundEngine.play('sonar_ping');
        if (outcome.shooterSlot === mySlot && typeof outcome.sonarCount === 'number') {
          pushAlert('sky', `Quét Sonar hoàn tất: Phát hiện ${outcome.sonarCount} đốt tàu quanh vùng 3×3.`);
        }
        return;
      }

      soundEngine.play(outcome.weaponId === 'torpedo' ? 'torpedo_launch' : 'cannon_fire');

      window.setTimeout(() => {
        if (outcome.triggeredMine) {
          comboStreakRef.current = 0;
          soundEngine.play('mine_blast');
          pushAlert(
            'rose',
            outcome.shooterSlot === mySlot
              ? 'Trúng thuỷ lôi địch! Lượt bắn kết thúc ngay và lộ 1 toạ độ sân nhà.'
              : 'Đối phương vướng thuỷ lôi của bạn! Đã cắt lượt địch & lộ 1 ô sân địch.'
          );
          return;
        }

        if (outcome.hitAnyShip) {
          comboStreakRef.current += 1;
        } else {
          comboStreakRef.current = 0;
        }
        const streak = comboStreakRef.current;

        if (outcome.sunkShipAnnouncement) {
          soundEngine.play('ship_sunk');
          const msg = outcome.sunkShipAnnouncement.encrypted
            ? 'Xác nhận: Đã đánh chìm 1 tàu chiến đối phương!'
            : `Đã đánh chìm: ${outcome.sunkShipAnnouncement.className}!`;
          pushAlert(outcome.shooterSlot === mySlot ? 'teal' : 'rose', msg);
        } else if (outcome.impactedCells.some((c) => c.result === 'armor_cracked')) {
          soundEngine.play('armor_clang');
          if (outcome.shooterSlot === mySlot) {
            pushAlert('amber', 'Nứt Giáp Bọc Thép (còn 1 HP) — Giữ nguyên lượt bắn!');
          }
        } else if (outcome.hitAnyShip) {
          soundEngine.play(
            outcome.weaponId === 'napalm' ? 'napalm_burn' : 'hit_explosion',
            streak
          );
          if (streak >= 2 && outcome.shooterSlot === mySlot) {
            pushAlert('sky', `Chuỗi bắn trúng liên hoàn x${streak}! Bắn tiếp ngay!`);
          }
        } else if (outcome.collectedWeapons.length > 0) {
          soundEngine.play('crate_pickup');
        } else if (outcome.impactedCells.some((c) => c.result === 'island')) {
          soundEngine.play('rock_bonk');
          if (outcome.shooterSlot === mySlot) {
            pushAlert(
              'amber',
              outcome.weaponId === 'torpedo'
                ? 'Ngư lôi đâm sầm vào đá ngầm ẩn dưới mặt nước!'
                : 'Cốc! Đạn dội trúng rạn đá ngầm ẩn dưới biển!'
            );
          }
        } else {
          soundEngine.play('water_splash');
        }

        if (outcome.collectedWeapons.length > 0 && outcome.shooterSlot === mySlot) {
          const names = outcome.collectedWeapons
            .map((w) => WEAPON_DEFINITIONS[w].shortName)
            .join(' + ');
          pushAlert(
            outcome.collectedWeapons.length >= 2 ? 'amber' : 'teal',
            outcome.collectedWeapons.length >= 2
              ? `Hòm May Mắn x${outcome.collectedWeapons.length}! Nhặt liền: +${names}`
              : `Nhặt đạn bí ẩn thành công: +${names}`
          );
        }
      }, 130);
    },
    [pushAlert]
  );

  useEffect(() => {
    const attemptRestore = () => {
      const stored = loadStoredSession();
      if (!stored) return;
      gameSocket.emit(
        'reconnect_session',
        { roomCode: stored.roomCode, sessionToken: stored.sessionToken },
        (res) => {
          if (!res.ok) clearStoredSession();
          else playerNameRef.current = stored.playerName;
        }
      );
    };

    const onConnect = () => {
      setSocketConnected(true);
      attemptRestore();
    };
    const onDisconnect = () => setSocketConnected(false);
    const onGameState = (nextState: ClientGameState) => {
      setGameState(nextState);
      setIsQuickMatching(false);
    };
    const onQuickMatched = (session: { roomCode: string; sessionToken: string; slot: 0 | 1 }) => {
      setIsQuickMatching(false);
      saveStoredSession({
        roomCode: session.roomCode,
        sessionToken: session.sessionToken,
        playerName: playerNameRef.current,
      });
      soundEngine.play('ready');
      pushAlert('teal', `Đã ghép trận vào phòng #${session.roomCode}`);
    };
    const onShotFired = (outcome: ShotOutcomeSummary) => {
      handleShotAudioAndAlerts(outcome, mySlotRef.current);
    };
    const onRadioMessage = (entry: BattleLogEntry) => {
      soundEngine.play('radio_beep');
      if (entry.actorSlot !== mySlotRef.current) {
        pushAlert('sky', entry.message);
      }
    };
    const onErrorNotice = (message: string) => {
      soundEngine.play('error');
      pushAlert('rose', message);
    };

    gameSocket.on('connect', onConnect);
    gameSocket.on('disconnect', onDisconnect);
    gameSocket.on('game_state', onGameState);
    gameSocket.on('quick_matched', onQuickMatched);
    gameSocket.on('shot_fired', onShotFired);
    gameSocket.on('radio_message', onRadioMessage);
    gameSocket.on('error_notice', onErrorNotice);

    if (gameSocket.connected) attemptRestore();

    return () => {
      gameSocket.off('connect', onConnect);
      gameSocket.off('disconnect', onDisconnect);
      gameSocket.off('game_state', onGameState);
      gameSocket.off('quick_matched', onQuickMatched);
      gameSocket.off('shot_fired', onShotFired);
      gameSocket.off('radio_message', onRadioMessage);
      gameSocket.off('error_notice', onErrorNotice);
    };
  }, [handleShotAudioAndAlerts, pushAlert]);

  // Auto-fallback to Standard shell when special weapon limit is reached or ammo hits 0
  useEffect(() => {
    if (!gameState || selectedWeapon === 'standard') return;
    const count = gameState.myWeapons[selectedWeapon] ?? 0;
    if (count <= 0 || gameState.specialWeaponUsedThisTurn) {
      setSelectedWeapon('standard');
    }
  }, [gameState, selectedWeapon]);

  const handleCreateRoom = useCallback(
    (playerName: string, config: RoomConfig): Promise<{ ok: boolean; error?: string }> => {
      playerNameRef.current = playerName;
      return new Promise((resolve) => {
        gameSocket.emit(
          'create_room',
          { playerName, config, authToken: authTokenRef.current ?? undefined },
          (res) => {
            if (res.ok) {
              saveStoredSession({
                roomCode: res.session.roomCode,
                sessionToken: res.session.sessionToken,
                playerName,
              });
              soundEngine.play('ready');
              resolve({ ok: true });
            } else {
              soundEngine.play('error');
              resolve({ ok: false, error: res.error });
            }
          }
        );
      });
    },
    []
  );

  const handleJoinRoom = useCallback(
    (roomCode: string, playerName: string): Promise<{ ok: boolean; error?: string }> => {
      playerNameRef.current = playerName;
      return new Promise((resolve) => {
        gameSocket.emit(
          'join_room',
          {
            roomCode: roomCode.trim().toUpperCase(),
            playerName,
            authToken: authTokenRef.current ?? undefined,
          },
          (res) => {
            if (res.ok) {
              saveStoredSession({
                roomCode: res.session.roomCode,
                sessionToken: res.session.sessionToken,
                playerName,
              });
              soundEngine.play('ready');
              resolve({ ok: true });
            } else {
              soundEngine.play('error');
              resolve({ ok: false, error: res.error });
            }
          }
        );
      });
    },
    []
  );

  const handleQuickMatch = useCallback(
    (playerName: string, preferredMapSize: MapSizeId): Promise<{ ok: boolean; error?: string }> => {
      playerNameRef.current = playerName;
      return new Promise((resolve) => {
        gameSocket.emit(
          'quick_match',
          {
            playerName,
            preferredMapSize,
            authToken: authTokenRef.current ?? undefined,
          },
          (res) => {
            if (res.ok) {
              if (res.status === 'matched' && res.session) {
                saveStoredSession({
                  roomCode: res.session.roomCode,
                  sessionToken: res.session.sessionToken,
                  playerName,
                });
                setIsQuickMatching(false);
              } else {
                setIsQuickMatching(true);
              }
              resolve({ ok: true });
            } else {
              setIsQuickMatching(false);
              resolve({ ok: false, error: res.error });
            }
          }
        );
      });
    },
    []
  );

  const handleCancelQuickMatch = useCallback(() => {
    gameSocket.emit('cancel_quick_match');
    setIsQuickMatching(false);
    soundEngine.play('click');
  }, []);

  const handleUpdateConfig = useCallback((patch: Partial<RoomConfig>) => {
    gameSocket.emit('update_room_config', patch);
    soundEngine.play('click');
  }, []);

  const handleSubmitPlacement = useCallback(
    (payload: FleetSubmissionPayload): Promise<{ ok: boolean; error?: string }> => {
      return new Promise((resolve) => {
        gameSocket.emit('submit_placement', payload, (res) => {
          if (res.ok) {
            soundEngine.play('ready');
            resolve({ ok: true });
          } else {
            soundEngine.play('error');
            resolve({ ok: false, error: res.error });
          }
        });
      });
    },
    []
  );

  const handleUnready = useCallback(() => {
    gameSocket.emit('unready_placement');
    soundEngine.play('click');
  }, []);

  const handleFireShot = useCallback(
    (payload: FireShotPayload) => {
      if (isFiring) return;
      setIsFiring(true);
      gameSocket.emit('fire_shot', payload, (res) => {
        setIsFiring(false);
        if (!res.ok) {
          soundEngine.play('error');
          pushAlert('rose', res.error);
        }
      });
    },
    [isFiring, pushAlert]
  );

  const handleSendRadio = useCallback(
    (payload: { messageId?: RadioQuickMessageId; customText?: string }) => {
      gameSocket.emit('send_radio', payload);
    },
    []
  );

  const handleRequestRematch = useCallback(() => {
    gameSocket.emit('request_rematch');
    soundEngine.play('ready');
  }, []);

  const handleLeaveRoom = useCallback(() => {
    gameSocket.emit('leave_room');
    clearStoredSession();
    setGameState(null);
    setSelectedWeapon('standard');
    setCommsOpen(false);
    setSeenLogCount(0);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    soundEngine.play('click');
  }, []);

  const handlePlacementSfx = useCallback(
    (sfx: 'click' | 'place' | 'rotate' | 'error' | 'ready') => {
      soundEngine.play(sfx as SoundEffectId);
    },
    []
  );

  return (
    <div className="min-h-screen flex flex-col relative text-slate-100">
      {!socketConnected && (
        <div className="bg-amber-500/20 border-b border-amber-500/40 text-amber-200 text-xs py-1 px-4 text-center z-50">
          Đang kết nối lại máy chủ...
        </div>
      )}

      {/* Clean Floating Toast Notifications */}
      {alerts.length > 0 && (
        <div className="fixed top-14 right-4 z-50 flex flex-col gap-1.5 max-w-sm pointer-events-none">
          {alerts.map((a) => {
            const cls =
              a.tone === 'teal'
                ? 'bg-navy-900/95 border-teal-400 text-teal-100'
                : a.tone === 'amber'
                ? 'bg-navy-900/95 border-amber-400 text-amber-100'
                : a.tone === 'sky'
                ? 'bg-navy-900/95 border-sky-400 text-sky-100'
                : 'bg-navy-900/95 border-rose-400 text-rose-100';
            return (
              <div
                key={a.id}
                className={`border-l-4 px-3.5 py-2 rounded-r-xl shadow-xl text-xs font-medium ${cls}`}
              >
                {a.text}
              </div>
            );
          })}
        </div>
      )}

      {!gameState && (
        <CommandLobby
          initialJoinCode={initialJoinCode}
          isQuickMatching={isQuickMatching}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onQuickMatch={handleQuickMatch}
          onCancelQuickMatch={handleCancelQuickMatch}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenHistory={() => {
            if (authTokenRef.current) void refreshAccountData(authTokenRef.current);
            setHistoryOpen(true);
          }}
          onOpenAccount={() => setAccountOpen(true)}
          authUser={authUser}
          historyCount={authUser ? authUser.totalMatches : personalHistory.length}
        />
      )}

      {gameState && gameState.phase === 'lobby_waiting' && (
        <WaitingRoomLobby
          gameState={gameState}
          onUpdateConfig={handleUpdateConfig}
          onLeaveRoom={handleLeaveRoom}
          onOpenGuide={() => setGuideOpen(true)}
        />
      )}

      {gameState && gameState.phase === 'placement' && (
        <PlacementView
          gameState={gameState}
          onSubmitPlacement={handleSubmitPlacement}
          onUnready={handleUnready}
          onLeaveRoom={handleLeaveRoom}
          onOpenGuide={() => setGuideOpen(true)}
          onOpenScoreHistory={() => setHistoryOpen(true)}
          playSound={handlePlacementSfx}
        />
      )}

      {gameState && (gameState.phase === 'battle' || gameState.phase === 'game_over') && (
        <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col">
          <BattleTopHud
            gameState={gameState}
            unreadLogCount={unreadLogCount}
            onOpenComms={() => setCommsOpen((v) => !v)}
            onOpenGuide={() => setGuideOpen(true)}
            onOpenScoreHistory={() => setHistoryOpen(true)}
            onLeaveRoom={handleLeaveRoom}
          />

          <main className="flex-1 min-h-0 px-2 sm:px-6 pt-2 pb-20 lg:pb-3 relative flex items-center justify-center">
            <BattleBoardsView
              gameState={gameState}
              selectedWeapon={selectedWeapon}
              torpedoDirection={torpedoDirection}
              onChangeTorpedoDirection={(dir) => {
                soundEngine.play('rotate');
                setTorpedoDirection(dir);
              }}
              onFireShot={handleFireShot}
              isFiring={isFiring}
            />

            {/* Slide-Over Comms & Battle Log Drawer */}
            {commsOpen && (
              <>
                <div
                  className="fixed inset-0 z-30 bg-black/40 lg:bg-transparent"
                  onClick={() => setCommsOpen(false)}
                />
                <aside className="fixed lg:absolute top-0 right-0 bottom-0 w-80 sm:w-96 z-40">
                  <BattleCommsPanel
                    gameState={gameState}
                    onSendRadio={handleSendRadio}
                    onClose={() => setCommsOpen(false)}
                  />
                </aside>
              </>
            )}
          </main>

          <WeaponsArsenalBar
            gameState={gameState}
            selectedWeapon={selectedWeapon}
            onSelectWeapon={(w) => {
              soundEngine.play('click');
              setSelectedWeapon(w);
            }}
            torpedoDirection={torpedoDirection}
            onChangeTorpedoDirection={(dir) => {
              soundEngine.play('rotate');
              setTorpedoDirection(dir);
            }}
          />

          {gameState.phase === 'game_over' && (
            <GameOverModal
              gameState={gameState}
              onRequestRematch={handleRequestRematch}
              onOpenScoreHistory={() => setHistoryOpen(true)}
              onLeaveRoom={handleLeaveRoom}
            />
          )}
        </div>
      )}

      <NewPlayerGuideModal open={guideOpen} onClose={() => setGuideOpen(false)} />

      <ScoreHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        gameState={gameState}
        authUser={authUser}
        accountMatches={accountMatches}
        personalHistory={personalHistory}
        onClearPersonalHistory={() => {
          clearMatchHistory();
          setPersonalHistory([]);
          soundEngine.play('click');
        }}
        onResetRoomScore={() => {
          gameSocket.emit('reset_series_score');
          soundEngine.play('click');
        }}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <AccountModal
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        authToken={authToken}
        authUser={authUser}
        localGuestHistory={personalHistory}
        onAuthenticated={(token, user) => {
          saveAuthSession(token, user);
          setAuthToken(token);
          setAuthUser(user);
          void refreshAccountData(token);
          pushAlert('teal', `Xin chào ${user.displayName} (${user.elo} ELO)!`);
        }}
        onUserUpdated={(user) => {
          updateCachedAuthUser(user);
          setAuthUser(user);
        }}
        onLogout={() => {
          clearAuthSession();
          setAuthToken(null);
          setAuthUser(null);
          setAccountMatches([]);
          pushAlert('amber', 'Đã đăng xuất về chế độ Khách.');
        }}
      />
    </div>
  );
}

export default App;
