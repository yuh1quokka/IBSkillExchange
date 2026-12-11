import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, Clock3, Maximize2, Minimize2, Sparkles, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useRealtime } from '../hooks/useRealtime';
import { listenActiveStudySessions, listenClassUsers } from '../services/userService';
import LibraryCanvas from '../components/LibraryCanvas';
import '../styles/live-now.css';

const millis = value => value?.toMillis ? value.toMillis() : Number(value) || 0;
const elapsed = (session, now) => (session?.activePeriods || []).reduce((sum, period) => sum + Math.max(0, (millis(period.endAt) || now) - millis(period.startAt)), 0);
const formatDuration = ms => { const minutes = Math.floor(ms / 60000); return `${Math.floor(minutes / 60)}時間${minutes % 60}分`; };

export default function LiveNowPage({ setPage }) {
  const { authUser, profile } = useAuth();
  const [selected, setSelected] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const loungeRef = useRef(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { const syncFullscreen = () => setIsFullscreen(document.fullscreenElement === loungeRef.current); document.addEventListener('fullscreenchange', syncFullscreen); return () => document.removeEventListener('fullscreenchange', syncFullscreen); }, []);
  useEffect(() => { const exitFallback = event => { if (event.key === 'Escape' && !document.fullscreenElement) setIsFullscreen(false); }; window.addEventListener('keydown', exitFallback); return () => window.removeEventListener('keydown', exitFallback); }, []);
  const { data: classmates, error: classError } = useRealtime((ok, fail) => listenClassUsers(profile.classId, ok, fail), [profile.classId]);
  const { data: active, error: activeError } = useRealtime((ok, fail) => listenActiveStudySessions(profile.classId, ok, fail), [profile.classId]);
  const activeByUser = useMemo(() => Object.fromEntries((Array.isArray(active) ? active : []).map(item => [item.userId, { ...item, elapsedMs: elapsed(item, now) }])), [active, now]);
  const seats = Array.isArray(classmates) ? classmates : [];
  const liveCount = Object.keys(activeByUser).length;

  const toggleFullscreen = async () => { if (document.fullscreenElement) { await document.exitFullscreen?.(); return; } if (loungeRef.current?.requestFullscreen) await loungeRef.current.requestFullscreen(); else setIsFullscreen(true); };
  return <div className={`live-now-page ${isFullscreen ? 'lounge-fullscreen-fallback' : ''}`} ref={loungeRef}>
    <header className="simple-header"><button className="lounge-back" onClick={() => setPage('studyRoom')}><ArrowLeft size={15} /> 自主学習室に戻る</button><p className="eyebrow">CLASS LIBRARY STUDY LOUNGE</p><h1>LIVE NOW</h1><p>今勉強している人を、図書館の座席から見つけられます。</p></header>
    {(classError || activeError) && <p className="message error">ライブ情報を読み込めませんでした。</p>}
    <section className="library-scene" aria-label="クラスの学習スペース">
      <div className="library-header"><div><span className="library-kicker"><Sparkles size={14} /> LIVE STUDY LOUNGE</span><h2>今勉強している人</h2></div><div className="library-tools"><strong>{liveCount}人 <small>LIVE</small></strong><button className="lounge-fullscreen-button" onClick={toggleFullscreen}>{isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />} {isFullscreen ? '解除' : '全画面表示'}</button></div></div>
      <LibraryCanvas seats={seats} activeByUser={activeByUser} onSelect={setSelected} />
    </section>
    {selected && <div className="live-detail-backdrop" onClick={() => setSelected(null)}><aside className="live-detail-panel" onClick={event => event.stopPropagation()}><button className="icon-button" onClick={() => setSelected(null)} aria-label="閉じる"><X size={18} /></button><span className="detail-avatar">{selected.student.avatar || '🐻'}</span><h2>{selected.student.username || 'クラスメイト'}</h2>{selected.session ? <><span className="detail-live"><i /> LIVE</span><p><BookOpen size={15} /> {selected.session.subject || 'Other'}</p><p><Clock3 size={15} /> {formatDuration(selected.session.elapsedMs)}</p></> : <p className="detail-idle">今は勉強していません</p>}</aside></div>}
  </div>;
}
