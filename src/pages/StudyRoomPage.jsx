import { useEffect, useMemo, useState } from 'react';
import { Pause, Play, RotateCcw, Square } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { useRealtime } from '../hooks/useRealtime';
import { listenMyActiveStudySession, listenTodayStudySessions } from '../services/userService';
import { createActiveStudySession, finalizeStudySession, saveActiveStudySession } from '../services/studyService';
import { tokyoDayKey } from '../utils/helpers';
import { DEFAULT_SUBJECTS, listenUserSubjects } from '../services/progressService';
import '../styles/study.css';

const toMillis = value => value?.toMillis ? value.toMillis() : Number(value) || 0;
const draftKey = uid => `studyRoomDraft:${uid}`;
const newSessionId = () => typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const totalMs = (session, now = Date.now()) => (Array.isArray(session?.activePeriods) ? session.activePeriods : []).reduce((total, period) => total + Math.max(0, (toMillis(period?.endAt) || now) - toMillis(period?.startAt)), 0);
const fromActiveSession = active => active ? {
  // Older live documents did not have sessionId; their uid document id is a stable fallback.
  id: active.sessionId || active.id, status: active.status, subject: active.subject || 'Other', carriedMs: Number(active.carriedMs) || 0, startAt: toMillis(active.startAt), pauseAt: active.pauseAt ? toMillis(active.pauseAt) : null,
  resumeAt: active.resumeAt ? toMillis(active.resumeAt) : null,
  activePeriods: (Array.isArray(active.activePeriods) ? active.activePeriods : []).map(period => ({ startAt: toMillis(period.startAt), endAt: period.endAt ? toMillis(period.endAt) : null, subject: period.subject || active.subject || 'Other' }))
} : null;
const formatDuration = milliseconds => { const seconds = Math.floor(milliseconds / 1000); const hours = Math.floor(seconds / 3600); const minutes = Math.floor((seconds % 3600) / 60); return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; };
const formatMinutes = minutes => { const hours = Math.floor(minutes / 60); const rest = minutes % 60; return hours ? `${hours}時間${rest}分` : `${rest}分`; };

export default function StudyRoomPage({ setPage }) {
  const { authUser, profile } = useAuth();
  const toast = useToast();
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [session, setSession] = useState(() => { try { const saved = localStorage.getItem(draftKey(authUser.uid)); return saved ? JSON.parse(saved) : null; } catch { return null; } });
  const today = tokyoDayKey(now);
  const { data: sessions, error } = useRealtime((ok, fail) => listenTodayStudySessions(authUser.uid, today, ok, fail), [authUser.uid, today]);
  const { data: myActiveSession, loading: myActiveLoading, error: myActiveError } = useRealtime((ok, fail) => listenMyActiveStudySession(authUser.uid, ok, fail), [authUser.uid]);
  const { data: subjectData } = useRealtime((ok, fail) => listenUserSubjects(authUser.uid, ok, fail), [authUser.uid]);
  const subjects = [...DEFAULT_SUBJECTS, ...(subjectData?.customSubjects || [])];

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

  const elapsedMs = totalMs(session, now) + (session?.carriedMs || 0);
  // useRealtime starts with null before the first Firestore snapshot arrives.
  // Treat null, undefined, and malformed values like an empty record list.
  const safeSessions = Array.isArray(sessions) ? sessions : [];
  const todayMinutes = useMemo(
    () => safeSessions.reduce((sum, item) => sum + (Number(item?.studyMinutes) || 0), 0),
    [safeSessions]
  );
  const syncActive = next => saveActiveStudySession({ uid: authUser.uid, username: profile.username, avatar: profile.avatar, classId: profile.classId, session: next });
  const start = async () => {
    if (busy) return;
    const startedAt = Date.now();
    if (!session?.subject) {
      toast('勉強する教科を選択してください。', 'error');
      return;
    }
    const next = { id: newSessionId(), status: 'running', subject: session.subject, carriedMs: session.carriedMs || 0, startAt: startedAt, pauseAt: null, resumeAt: null, activePeriods: [{ startAt: startedAt, endAt: null, subject: session.subject }] };
    setBusy(true);
    try {
      const created = await createActiveStudySession({ uid: authUser.uid, username: profile.username, avatar: profile.avatar, classId: profile.classId, session: next });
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
    const next = { ...session, status: 'running', resumeAt, activePeriods: [...session.activePeriods, { startAt: resumeAt, endAt: null, subject: session.subject }] };
    setBusy(true);
    try { await syncActive(next); setNow(resumeAt); setSession(next); } catch (resumeError) { toast(resumeError.message || '再開状態を保存できませんでした。', 'error'); } finally { setBusy(false); }
  };
  const changeSubject = async subject => {
    if (!subject || !session || session.status !== 'running' || subject === session.subject || busy) return;
    const changedAt = Date.now();
    const next = { ...session, subject, activePeriods: [...session.activePeriods.slice(0, -1).map(period => ({ ...period })), { ...session.activePeriods[session.activePeriods.length - 1], endAt: changedAt }, { startAt: changedAt, endAt: null, subject }] };
    setBusy(true);
    try { await syncActive(next); setSession(next); setNow(changedAt); toast(`${subject}に切り替えました。`); } catch (changeError) { toast(changeError.message || '教科を変更できませんでした。', 'error'); } finally { setBusy(false); }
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
      toast(settled.alreadyProcessed ? 'この学習記録はすでに保存されています。' : `${settled.studyMinutes}分の学習を記録しました。`);
    } catch (finishError) { toast(finishError.message || '学習記録の保存に失敗しました。通信を確認して、もう一度お試しください。', 'error'); } finally { setBusy(false); }
  };
  const status = session?.status || 'idle';

  return <div className="study-room">
    <header className="simple-header"><p className="eyebrow">STUDY ROOM</p><h1>自主学習室</h1><p>集中した時間を記録して、自分の学習の成長を見つけましょう。</p></header>
    {(error || myActiveError) && <p className="message error">{error ? `今日の学習時間を読み込めませんでした。${error}` : `進行中の学習状態を読み込めませんでした。${myActiveError}`}</p>}
    <section className="study-room-card"><span className={`study-status ${status}`}>{status === 'running' ? '学習中' : status === 'paused' ? '一時停止中' : status === 'finished' ? '記録完了' : '開始前'}</span><button className="lounge-link" onClick={() => setPage('liveNow')}>LIVE STUDY LOUNGE <span>→</span></button>{status === 'idle' && <label className="study-subject-picker">勉強する教科<select value={session?.subject || ''} onChange={event => setSession(current => ({ ...(current || { id: newSessionId(), status: 'idle', activePeriods: [] }), subject: event.target.value }))}><option value="">教科を選択</option>{subjects.map(subject => <option key={subject}>{subject}</option>)}</select></label>}<div className="study-timer" aria-label="現在の学習時間">{formatDuration(elapsedMs)}</div><p>停止中の時間は学習時間に含まれません。</p><div className="study-actions">
      {status === 'idle' && <button className="primary study-action" onClick={start} disabled={busy || myActiveLoading || !session?.subject}><Play size={18} fill="currentColor" /> {myActiveLoading ? '同期中…' : '勉強開始'}</button>}
      {status === 'running' && <><button className="outline study-action" onClick={pause} disabled={busy}><Pause size={18} fill="currentColor" /> 一時停止</button><button className="primary study-action" onClick={finish} disabled={busy}><Square size={16} fill="currentColor" /> {busy ? '記録中…' : '勉強終了'}</button></>}
      {status === 'paused' && <><button className="primary study-action" onClick={resume} disabled={busy}><Play size={18} fill="currentColor" /> 再開</button><button className="outline study-action" onClick={finish} disabled={busy}><Square size={16} fill="currentColor" /> {busy ? '記録中…' : '勉強終了'}</button></>}
      {status === 'running' && <label className="study-subject-switch">教科変更<select value={session.subject} onChange={event => changeSubject(event.target.value)} disabled={busy}>{subjects.map(subject => <option key={subject}>{subject}</option>)}</select></label>}
      {status === 'finished' && result && <div className="study-finish-options"><p>{formatMinutes(result.studyMinutes)}を記録しました。次の学習をどうしますか？</p><button className="outline study-action" onClick={() => { setResult(null); setSession({ id: newSessionId(), status: 'idle', subject: '', activePeriods: [] }); }} disabled={busy}><RotateCcw size={16} /> リセットして新しく始める</button><button className="primary study-action" onClick={() => { setResult(null); setSession({ id: newSessionId(), status: 'idle', subject: session.subject, carriedMs: result.studyMinutes * 60000, activePeriods: [] }); }} disabled={busy}><Play size={16} fill="currentColor" /> 続きから再開</button></div>}
    </div></section>
    <section className="study-summary"><article><span>今日の学習時間</span><b>{formatMinutes(todayMinutes)}</b><small>日本時間で当日に確定した記録</small></article><article><span>学習セッション</span><b>{safeSessions.length}</b><small>これまでに記録した回数</small></article></section>
  </div>;
}
