import { X } from 'lucide-react';
import { useRealtime } from '../hooks/useRealtime';
import { listenLessonStats } from '../services/bookingService';
import { listenClassSkills } from '../services/skillService';

export default function UserProfileModal({ user, classId, onClose }) {
  const { data: stats } = useRealtime((ok, fail) => listenLessonStats(user.uid, ok, fail), [user.uid]);
  const { data: skills } = useRealtime((ok, fail) => listenClassSkills(classId, ok, fail), [classId]);
  const userSkills = (Array.isArray(skills) ? skills : []).filter(skill => skill.userId === user.uid && skill.isActive !== false);
  return <div className="profile-modal-backdrop" onClick={onClose}><section className="user-profile-modal" onClick={event => event.stopPropagation()}><button className="icon-button profile-modal-close" onClick={onClose} aria-label="プロフィールを閉じる"><X size={18} /></button><div className="user-profile-hero"><span className="user-profile-avatar">{user.avatar || '🐻'}</span><div><p className="eyebrow">CLASSMATE PROFILE</p><h2>{user.username || 'クラスメイト'}</h2><span>{user.classId || classId}</span></div></div><div className="user-profile-stats"><div><b>{stats?.taught || 0}</b><span>Lessons Taught</span></div><div><b>{stats?.received || 0}</b><span>Lessons Received</span></div></div><div className="user-profile-skills"><h3>My Skills</h3>{userSkills.length ? userSkills.map(skill => <article key={skill.id}><strong>{skill.title}</strong><span>{skill.subject} · {skill.category}</span></article>) : <p>現在投稿中のスキルはありません。</p>}</div></section></div>;
}
