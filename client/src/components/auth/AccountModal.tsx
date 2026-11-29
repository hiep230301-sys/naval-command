import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  ShieldCheck,
  Trophy,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { AVATAR_BADGE_COLORS, type UserAccountPublic } from '@naval-command/shared';
import {
  apiChangePassword,
  apiLoginAccount,
  apiRecoverPassword,
  apiRegisterAccount,
  apiUpdateProfile,
  convertLocalHistoryToSeeds,
} from '../../auth/authClient';
import { soundEngine } from '../../audio/soundEngine';
import type { PersonalMatchEntry } from '../../storage/matchHistoryStore';

export interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  authToken: string | null;
  authUser: UserAccountPublic | null;
  localGuestHistory: PersonalMatchEntry[];
  onAuthenticated: (token: string, user: UserAccountPublic) => void;
  onUserUpdated: (user: UserAccountPublic) => void;
  onLogout: () => void;
}

type GuestViewTab = 'login' | 'register' | 'recover';
type MemberViewTab = 'profile' | 'security';

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  authToken,
  authUser,
  localGuestHistory,
  onAuthenticated,
  onUserUpdated,
  onLogout,
}) => {
  const [guestTab, setGuestTab] = useState<GuestViewTab>('login');
  const [memberTab, setMemberTab] = useState<MemberViewTab>('profile');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regColor, setRegColor] = useState<string>(AVATAR_BADGE_COLORS[0]);
  const [importGuestHistory, setImportGuestHistory] = useState<boolean>(true);

  // Recover fields
  const [recEmail, setRecEmail] = useState('');
  const [recKey, setRecKey] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');

  // Logged-in Profile & Security fields
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editColor, setEditColor] = useState<string>(AVATAR_BADGE_COLORS[0]);
  const [editEmail, setEditEmail] = useState('');
  const [emailVerifyPassword, setEmailVerifyPassword] = useState('');
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [issuedRecoveryKey, setIssuedRecoveryKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    if (authUser) {
      setEditDisplayName(authUser.displayName);
      setEditColor(authUser.avatarColor || AVATAR_BADGE_COLORS[0]);
      setEditEmail(authUser.email ?? '');
      setEmailVerifyPassword('');
      setCurPassword('');
      setNewPassword('');
    }
  }, [open, authUser]);

  if (!open) return null;

  const copyRecovery = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(true);
      soundEngine.play('click');
      window.setTimeout(() => setCopiedKey(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    const res = await apiLoginAccount({
      identifier,
      password: loginPassword,
    });
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    setLoginPassword('');
    onAuthenticated(res.token, res.user);
    onClose();
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    const seeds =
      importGuestHistory && localGuestHistory.length > 0
        ? convertLocalHistoryToSeeds(localGuestHistory)
        : undefined;

    const res = await apiRegisterAccount({
      username: regUsername,
      password: regPassword,
      displayName: regDisplayName.trim() || regUsername.trim(),
      email: regEmail.trim() || undefined,
      avatarColor: regColor,
      guestMatches: seeds,
    });
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    setRegPassword('');
    onAuthenticated(res.token, res.user);

    if (res.recoveryKey) {
      setIssuedRecoveryKey(res.recoveryKey);
      setMemberTab('security');
      setSuccessMsg('Tạo tài khoản thành công! Hãy lưu lại Mã Khôi Phục Bảo Mật bên dưới.');
    } else {
      onClose();
    }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    const res = await apiRecoverPassword({
      email: recEmail,
      recoveryKey: recKey,
      newPassword: recNewPassword,
    });
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    setRecKey('');
    setRecNewPassword('');
    onAuthenticated(res.token, res.user);
    setIssuedRecoveryKey(res.recoveryKey);
    setMemberTab('security');
    setSuccessMsg('Khôi phục mật khẩu thành công! Mã khôi phục mới của bạn đã được cấp lại bên dưới.');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    const res = await apiUpdateProfile(authToken, {
      displayName: editDisplayName,
      avatarColor: editColor,
    });
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    onUserUpdated(res.user);
    setSuccessMsg('Đã lưu Tên hiển thị & Huy hiệu! Mọi phòng chơi sẽ tự động dùng tên này.');
  };

  const handleSaveEmailSecurity = async (regenerateOnly = false) => {
    if (!authToken || busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    const res = await apiUpdateProfile(authToken, {
      email: regenerateOnly ? undefined : editEmail,
      currentPassword: emailVerifyPassword,
      regenerateRecoveryKey: regenerateOnly,
    });
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    setEmailVerifyPassword('');
    onUserUpdated(res.user);
    if (res.recoveryKey) {
      setIssuedRecoveryKey(res.recoveryKey);
      setSuccessMsg('Đã cập nhật Email bảo mật & cấp Mã khôi phục mới!');
    } else {
      setIssuedRecoveryKey(null);
      setSuccessMsg('Đã cập nhật thiết lập Email bảo mật.');
    }
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authToken || busy) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);

    const res = await apiChangePassword(authToken, curPassword, newPassword);
    setBusy(false);

    if (!res.ok) {
      soundEngine.play('error');
      setErrorMsg(res.error);
      return;
    }

    soundEngine.play('ready');
    setCurPassword('');
    setNewPassword('');
    setSuccessMsg('Đã đổi mật khẩu tài khoản thành công!');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-navy-900 border border-navy-700 rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-navy-800 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-sky-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">
              {authUser ? 'Hồ Sơ Đô Đốc & Bảo Mật' : 'Tài Khoản Đô Đốc Dùng Chung'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              setIssuedRecoveryKey(null);
              onClose();
            }}
            className="p-1.5 rounded-lg hover:bg-navy-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs sm:text-sm">
          {issuedRecoveryKey && (
            <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/50 space-y-2">
              <div className="font-bold text-amber-200 flex items-center gap-1.5">
                <KeyRound className="w-4 h-4 text-amber-300 shrink-0" />
                <span>Mã Khôi Phục Bảo Mật (Lưu lại ngay!)</span>
              </div>
              <p className="text-[11px] text-amber-100/90 leading-relaxed">
                Dùng kết hợp với Email của bạn khi quên mật khẩu. Vì lý do bảo mật, mã này chỉ hiển thị 1 lần:
              </p>
              <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-navy-950 border border-amber-400/40">
                <code className="font-mono text-sm font-bold text-amber-300 tracking-wider">
                  {issuedRecoveryKey}
                </code>
                <button
                  type="button"
                  onClick={() => copyRecovery(issuedRecoveryKey)}
                  className="px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs inline-flex items-center gap-1 shrink-0"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedKey ? 'Đã chép' : 'Sao chép'}</span>
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-teal-500/15 border border-teal-500/40 text-xs text-teal-200">
              {successMsg}
            </div>
          )}

          {!authUser ? (
            <>
              {/* Guest Switcher Tabs */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
                <button
                  type="button"
                  onClick={() => {
                    setGuestTab('login');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    guestTab === 'login' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Đăng nhập
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuestTab('register');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    guestTab === 'register' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Tạo tài khoản
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGuestTab('recover');
                    setErrorMsg(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    guestTab === 'recover' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Quên MK
                </button>
              </div>

              {guestTab === 'login' && (
                <form onSubmit={handleLoginSubmit} className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Tên đăng nhập hoặc Email bảo mật
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="VD: dodoc_01 hoặc email@domain.com"
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Mật khẩu</label>
                    <input
                      type="password"
                      required
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Nhập mật khẩu..."
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                    <span>Đăng nhập ngay</span>
                  </button>

                  <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                    Một tài khoản dùng chung cho toàn bộ các phòng đấu và các tựa game tiếp theo — giữ nguyên tên, lịch sử đấu & điểm Rank ELO.
                  </p>
                </form>
              )}

              {guestTab === 'register' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-300">
                        Tên đăng nhập (viết liền) *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={20}
                        autoComplete="username"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value.toLowerCase().replace(/\s+/g, ''))}
                        placeholder="vd: dodoc_01"
                        className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-300">
                        Tên hiển thị trong game *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={20}
                        value={regDisplayName}
                        onChange={(e) => setRegDisplayName(e.target.value)}
                        placeholder="VD: Đô Đốc Hải"
                        className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300 flex items-center justify-between">
                      <span>Email bảo mật (Tuỳ chọn — khuyên dùng)</span>
                      <span className="text-[10px] text-sky-300">Đăng nhập & khôi phục MK</span>
                    </label>
                    <input
                      type="email"
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="vd: banbe@gmail.com (có thể thêm sau)"
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Mật khẩu (tối thiểu 6 ký tự) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      maxLength={72}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự..."
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Màu huy hiệu</label>
                    <div className="flex items-center gap-2">
                      {AVATAR_BADGE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setRegColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-7 h-7 rounded-full transition-transform ${
                            regColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {localGuestHistory.length > 0 && (
                    <label className="flex items-center gap-2 p-2.5 rounded-xl bg-navy-950 border border-navy-800 cursor-pointer text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={importGuestHistory}
                        onChange={(e) => setImportGuestHistory(e.target.checked)}
                        className="rounded accent-sky-400"
                      />
                      <span>
                        Gộp luôn <strong>{localGuestHistory.length} trận</strong> đã chơi trên máy này vào tài khoản mới
                      </span>
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                    <span>Tạo tài khoản & Lưu vĩnh viễn</span>
                  </button>
                </form>
              )}

              {guestTab === 'recover' && (
                <form onSubmit={handleRecoverSubmit} className="space-y-3">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Nhập địa chỉ <strong>Email bảo mật</strong> đã liên kết cùng <strong>Mã khôi phục (NC-XXXX-...)</strong> để đặt lại mật khẩu mới:
                  </p>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Email bảo mật</label>
                    <input
                      type="email"
                      required
                      value={recEmail}
                      onChange={(e) => setRecEmail(e.target.value)}
                      placeholder="email@domain.com"
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Mã khôi phục bảo mật</label>
                    <input
                      type="text"
                      required
                      value={recKey}
                      onChange={(e) => setRecKey(e.target.value.toUpperCase())}
                      placeholder="NC-XXXX-XXXX-XXXX"
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none font-mono text-sm text-white uppercase"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Mật khẩu mới</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={recNewPassword}
                      onChange={(e) => setRecNewPassword(e.target.value)}
                      placeholder="Tối thiểu 6 ký tự..."
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                    <span>Đặt lại mật khẩu</span>
                  </button>
                </form>
              )}
            </>
          ) : (
            <>
              {/* Logged-in Account Summary Banner */}
              <div className="p-3.5 rounded-2xl bg-navy-950 border border-navy-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    style={{ backgroundColor: authUser.avatarColor }}
                    className="w-10 h-10 rounded-xl text-slate-950 font-bold text-base flex items-center justify-center shrink-0 shadow"
                  >
                    {authUser.displayName.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-white text-sm truncate">
                      {authUser.displayName}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      @{authUser.username} • {authUser.rankTitle}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 font-mono text-xs font-bold text-amber-300">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    <span>{authUser.elo} ELO</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    PvP: {authUser.pvpWins}T - {authUser.pvpLosses}B
                  </div>
                </div>
              </div>

              {/* Member Sub-tabs */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-navy-950 border border-navy-800">
                <button
                  type="button"
                  onClick={() => {
                    setMemberTab('profile');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    memberTab === 'profile' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Hồ sơ & Tên hiển thị
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMemberTab('security');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-semibold transition-colors ${
                    memberTab === 'security' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Bảo mật Email & MK
                </button>
              </div>

              {memberTab === 'profile' ? (
                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">
                      Tên hiển thị tự động khi vào phòng / sang game khác
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={20}
                      value={editDisplayName}
                      onChange={(e) => setEditDisplayName(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl bg-navy-950 border border-navy-700 focus:border-sky-400 focus:outline-none text-sm text-white"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-300">Màu huy hiệu</label>
                    <div className="flex items-center gap-2">
                      {AVATAR_BADGE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setEditColor(c)}
                          style={{ backgroundColor: c }}
                          className={`w-7 h-7 rounded-full transition-transform ${
                            editColor === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full h-10 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
                    <span>Lưu hồ sơ hiển thị</span>
                  </button>

                  <div className="pt-2 border-t border-navy-800">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.play('click');
                        setIssuedRecoveryKey(null);
                        onLogout();
                        onClose();
                      }}
                      className="w-full h-9 rounded-xl bg-navy-950 hover:bg-rose-500/15 border border-navy-800 hover:border-rose-500/40 text-xs font-medium text-slate-300 hover:text-rose-200 flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Đăng xuất tài khoản (Chuyển về Khách)</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Email Security Section */}
                  <div className="p-3 rounded-xl bg-navy-950 border border-navy-800 space-y-2.5">
                    <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-sky-400" />
                      <span>Liên kết Email đăng nhập & khôi phục</span>
                    </div>

                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      placeholder="Nhập địa chỉ Email của bạn..."
                      className="w-full h-9 px-3 rounded-lg bg-navy-900 border border-navy-700 focus:border-sky-400 focus:outline-none text-xs text-white"
                    />

                    <input
                      type="password"
                      value={emailVerifyPassword}
                      onChange={(e) => setEmailVerifyPassword(e.target.value)}
                      placeholder="Nhập mật khẩu hiện tại để xác nhận..."
                      className="w-full h-9 px-3 rounded-lg bg-navy-900 border border-navy-700 focus:border-sky-400 focus:outline-none text-xs text-white"
                    />

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveEmailSecurity(false)}
                        className="flex-1 h-9 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors"
                      >
                        Lưu Email bảo mật
                      </button>
                      {authUser.hasEmailLinked && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveEmailSecurity(true)}
                          className="h-9 px-3 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-600 text-amber-300 font-semibold text-xs transition-colors"
                        >
                          Cấp lại Mã khôi phục
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Password Change Section */}
                  <form
                    onSubmit={handlePasswordUpdate}
                    className="p-3 rounded-xl bg-navy-950 border border-navy-800 space-y-2.5"
                  >
                    <div className="font-semibold text-white text-xs flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                      <span>Đổi mật khẩu</span>
                    </div>

                    <input
                      type="password"
                      required
                      value={curPassword}
                      onChange={(e) => setCurPassword(e.target.value)}
                      placeholder="Mật khẩu hiện tại..."
                      className="w-full h-9 px-3 rounded-lg bg-navy-900 border border-navy-700 focus:border-sky-400 focus:outline-none text-xs text-white"
                    />

                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Mật khẩu mới (tối thiểu 6 ký tự)..."
                      className="w-full h-9 px-3 rounded-lg bg-navy-900 border border-navy-700 focus:border-sky-400 focus:outline-none text-xs text-white"
                    />

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full h-9 rounded-lg bg-navy-800 hover:bg-navy-700 border border-navy-600 text-slate-100 font-semibold text-xs transition-colors"
                    >
                      Cập nhật mật khẩu mới
                    </button>
                  </form>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
