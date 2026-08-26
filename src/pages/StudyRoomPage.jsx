import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, Square } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useRealtime } from '../hooks/useRealtime';
import { listenActiveStudySessions, listenMyActiveStudySession, listenTodayStudySessions } from '../services/userService';
import { createActiveStudySession, finalizeStudySession, saveActiveStudySession } from '../services/studyService';
import { tokyoDayKey } from '../utils/helpers';

const toMillis = value => value?.toMillis ? value.toMillis() : Number(value) || 0;
const draftKey = uid => `studyRoomDraft:${uid}`;
const newSessionId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const totalMs = (session, now = Date.now()) => (Array.isArray(session?.activePeriods) ? session.activePeriods : []).reduce((total, period) => total + Math.max(0, (toMillis(period?.endAt) || now) - toMillis(period?.startAt)), 0);
const fromActiveSession = active => active ? {
  // Older live documents did not have sessionId; their uid document id is a stable fallback.
  id: active.sessionId || active.id, status: active.status, startAt: toMillis(active.startAt), pauseAt: active.pauseAt ? toMillis(active.pauseAt) : null,
  resumeAt: active.resumeAt ? toMillis(active.resumeAt) : null,
  activePeriods: (Array.isArray(active.activePeriods) ? active.activePeriods : []).map(period => ({ startAt: toMillis(period.startAt), endAt: period.endAt ? toMillis(period.endAt) : null }))
} : null;
const formatDuration = milliseconds => { const seconds = Math.floor(milliseconds / 1000); const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; };
const formatMinutes = minutes => { const hours = Math.floor(minutes / 60); const rest = minutes % 60; return hours ? `${hours}時間${rest}分` : `${rest}分`; };

export default function StudyRoomPage() {
  const { authUser, profile } = useAuth();
  const toast = useToast();
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [session, setSession] = useState(() => { try { const saved = localStorage.getItem(draftKey(authUser.uid)); return saved ? JSON.parse(saved) : null; } catch { return null; } });
  const today = tokyoDayKey(now);
  const { data: sessions, error } = useRealtime((ok, fail) => listenTodayStudySessions(authUser.uid, today, ok, fail), [authUser.uid, today]);
  const { data: activeSessions, error: activeError } = useRealtime((ok, fail) => listenActiveStudySessions(profile.classId, ok, fail), [profile.classId]);
  const { data: myActiveSession, loading: myActiveLoading, error: myActiveError } = useRealtime((ok, fail) => listenMyActiveStudySession(authUser.uid, ok, fail), [authUser.uid]);

  useEffect(() => { if (!session || session.status === 'finished') return; localStorage.setItem(draftKey(authUser.uid), JSON.stringify(session)); }, [session, authUser.uid]);
  // The active document is authoritative so all devices for this uid share one timer.
  useEffect(() => {
    if (myActiveLoading) return;
    if (!myActiveSession) {
      setSession(current => current?.status === 'finished' ? current : null);
      return;
    }
    setSession(fromActiveSession(myActiveSession));
  }, [myActiveSession, myActiveLoading]);
  // Also refreshes active classmates' elapsed times and changes the Tokyo day key at midnight.
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);

  const elapsedMs = totalMs(session, now);
  const pendingCoins = Math.floor(elapsedMs / 60000);
  // useRealtime starts with null before the first Firestore snapshot arrives.
  // Treat null, undefined, and malformed values like an empty record list.
  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const safeActiveSessions = Array.isArray(activeSessions) ? activeSessions : [];
  const todayMinutes = useMemo(
    () => safeSessions.reduce((sum, item) => sum + (Number(item?.studyMinutes) || 0), 0),
    [safeSessions]
  );
  const studyingNow = useMemo(
    () => safeActiveSessions.map(item => ({ ...item, elapsedMs: totalMs(item, now) })).sort((a, b) => b.elapsedMs - a.elapsedMs),
    [safeActiveSessions, now]
  );
  const syncActive = next => saveActiveStudySession({ uid: authUser.uid, username: profile.username, classId: profile.classId, session: next });
  const start = async () => {
    if (busy) return;
    const startedAt = Date.now();
    const next = { id: newSessionId(), status: 'running', startAt: startedAt, pauseAt: null, resumeAt: null, activePeriods: [{ startAt: startedAt, endAt: null }] };
    setBusy(true);
    try {
      const created = await createActiveStudySession({ uid: authUser.uid, username: profile.username, classId: profile.classId, session: next });
      if (!created.created) {
        toast('すでに別の端末で学習セッションが進行中です。既存のセッションを表示します。');
        return;
      }
      setResult(null); setNow(startedAt); setSession(next);
    } catch (startError) { toast(startError.message || '学習の開始状態を保存できませんでした。通信を確認してもう一度お試しください。', 'error'); } finally { setBusy(false); }
  };
  const pause = async () => {
    if (!session || busy) return;
    const pauseAt = Date.now();
    const next = { ...session, status: 'paused', pauseAt, activePeriods: session.activePeriods.map((period, index) => index === session.activePeriods.length - 1 ? { ...period, endAt: pauseAt } : period) };
    setBusy(true);
    try { await syncActive(next); setNow(pauseAt); setSession(next); } catch (pauseError) { toast(pauseError.message || '一時停止状態を保存できませんでした。', 'error'); } finally { setBusy(false); }
  };
  const resume = async () => {
    if (!session || busy) return;
    const resumeAt = Date.now();
    const next = { ...session, status: 'running', resumeAt, activePeriods: [...session.activePeriods, { startAt: resumeAt, endAt: null }] };
    setBusy(true);
    try { await syncActive(next); setNow(resumeAt); setSession(next); } catch (resumeError) { toast(resumeError.message || '再開状態を保存できませんでした。', 'error'); } finally { setBusy(false); }
  };
  const finish = async () => {
    if (!session || busy) return;
    const endAt = Date.now();
    const completed = { ...session, status: 'finished', endAt, dayKey: tokyoDayKey(session.startAt), activePeriods: session.activePeriods.map((period, index) => index === session.activePeriods.length - 1 && !period.endAt ? { ...period, endAt } : period) };
    completed.studyMs = totalMs(completed, endAt);
    setBusy(true);
    try {
      const settled = await finalizeStudySession({ uid: authUser.uid, classId: profile.classId, session: completed });
      setSession(completed); setResult(settled); localStorage.removeItem(draftKey(authUser.uid));
      toast(settled.alreadyProcessed ? 'この学習記録はすでにコイン付与済みです。' : `${settled.studyMinutes}分の学習を記録し、${settled.earnedCoins} coinsを獲得しました！`);
    } catch (finishError) { toast(finishError.message || '学習記録の保存に失敗しました。通信を確認して、もう一度お試しください。', 'error'); } finally { setBusy(false); }
  };
  const status = session?.status || 'idle';

  return <div className="study-room">
    <header className="simple-header"><p className="eyebrow">STUDY ROOM</p><h1>自主学習室</h1><p>集中した実時間を記録して、1分につき1 coinを獲得できます。</p></header>
    {(error || activeError || myActiveError) && <p className="message error">{error ? `今日の学習時間を読み込めませんでした。${error}` : activeError ? `勉強中のユーザーを読み込めませんでした。${activeError}` : `進行中の学習状態を読み込めませんでした。${myActiveError}`}</p>}
    <section className="study-room-card"><span className={`study-status ${status}`}>{status === 'running' ? '学習中' : status === 'paused' ? '一時停止中' : status === 'finished' ? '記録完了' : '開始前'}</span><div className="study-timer" aria-label="現在の学習時間">{formatDuration(elapsedMs)}</div><p>停止中の時間は学習時間に含まれません。</p><div className="study-actions">
      {status === 'idle' && <button className="primary study-action" onClick={start} disabled={busy || myActiveLoading}><Play size={18} fill="currentColor" /> {myActiveLoading ? '同期中…' : '勉強開始'}</button>}
      {status === 'running' && <><button className="outline study-action" onClick={pause} disabled={busy}><Pause size={18} fill="currentColor" /> 一時停止</button><button className="primary study-action" onClick={finish} disabled={busy}><Square size={16} fill="currentColor" /> {busy ? '記録中…' : '勉強終了'}</button></>}
      {status === 'paused' && <><button className="primary study-action" onClick={resume} disabled={busy}><Play size={18} fill="currentColor" /> 再開</button><button className="outline study-action" onClick={finish} disabled={busy}><Square size={16} fill="currentColor" /> {busy ? '記録中…' : '勉強終了'}</button></>}
      {status === 'finished' && <button className="primary study-action" onClick={start} disabled={busy}><Play size={18} fill="currentColor" /> もう一度勉強する</button>}
    </div></section>
    <section className="study-summary"><article><span>今日の学習時間</span><b>{formatMinutes(todayMinutes)}</b><small>日本時間で当日に確定した記録</small></article><article><span>{result ? '今回獲得したコイン' : '今回獲得予定'}</span><b>+{result?.earnedCoins ?? pendingCoins}</b><small>1分 = 1 coin</small></article></section>
    <section className="active-study-list"><div className="section-heading"><div><p className="eyebrow">LIVE</p><h2>今勉強している人</h2></div><span>{studyingNow.length}人</span></div>{studyingNow.length ? studyingNow.map((item, index) => <article key={item.id}><b>{index + 1}</b><div><strong>{item.username || 'クラスメイト'}{item.userId === authUser.uid ? '（あなた）' : ''}</strong><small>勉強中</small></div><time>{formatMinutes(Math.floor(item.elapsedMs / 60000))}</time></article>) : <div className="empty">現在勉強中の人はいません。</div>}</section>
  </div>;
}
