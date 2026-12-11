import { useMemo, useState } from 'react';
import { CATEGORIES } from '../constants/options';
import { listenSkills } from '../services/skillService';
import { reserveSkill, listenBookings } from '../services/bookingService';
import { useRealtime } from '../hooks/useRealtime';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import SkillCard from '../components/SkillCard';
import UserProfileModal from '../components/UserProfileModal';
import { listenClassUsers } from '../services/userService';
import '../styles/profile-modal.css';

export default function HomePage({ setPage }) {
  const { profile } = useAuth();
  const showToast = useToast();

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState('');
  const [profileUid, setProfileUid] = useState(null);


  const { data: skillsData, error } = useRealtime(
    (ok, fail) => listenSkills(profile.classId, ok, fail),
    [profile.classId]
  );
  const skills = Array.isArray(skillsData) ? skillsData : [];
  const { data: classUsersData } = useRealtime(
    (ok, fail) => listenClassUsers(profile.classId, ok, fail),
    [profile.classId]
  );
  const classUsers = Array.isArray(classUsersData) ? classUsersData : [];
  const usersById = Object.fromEntries(classUsers.map(user => [user.uid, user]));


  const { data: bookings } = useRealtime(
    (ok, fail) => listenBookings(profile.uid, ok, fail),
    [profile.uid]
  );


  const myBookings = bookings?.made || [];


  const filtered = useMemo(
    () =>
      (skills ?? []).filter(
        s =>
          (!category || s.category === category) &&
          (!search ||
            `${s.title} ${s.subject} ${s.description}`
              .toLowerCase()
              .includes(search.toLowerCase())) &&
          (!date ||
            s.availableDate === date)
      ),
    [skills, search, category, date]
  );


  const reserve = async skill => {
    try {
      await reserveSkill(skill, profile);
      showToast('予約を受け付けました。日程を確認して学び合いを始めましょう。');
    } catch (e) {
      showToast(e.message || '予約に失敗しました。', 'error');
    }
  };
  const editSkill = skill => { localStorage.setItem('editingSkill', JSON.stringify(skill)); setPage('create'); };
  const openNewSkill = () => { localStorage.removeItem('selectedRequest'); localStorage.removeItem('fromRequest'); localStorage.removeItem('editingSkill'); setPage('create'); };
  const profileUser = profileUid ? usersById[profileUid] : null;


  return (
    <>
      <header className="page-header">
        <div>
          <p className="eyebrow">{profile.classId} CLASS</p>
          <h1>こんにちは、{profile.username}さん</h1>
          <p>みんなの得意から、次の一歩を見つけよう。</p>
        </div>

        <button className="progress-link" onClick={() => setPage('progress')}>学習の記録を見る <span>→</span></button>
      </header>


      <section className="search-panel">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="スキル・教科を検索"
        />

        <select
          value={category}
          onChange={e => setCategory(e.target.value)}
        >
          <option value="">すべてのカテゴリー</option>
          {CATEGORIES.map(x => (
            <option key={x}>{x}</option>
          ))}
        </select>

        <input
          type="date"
          value={date}
          onChange={e => setDate(e.target.value)}
        />
      </section>


      <section className="section-heading">
        <div>
          <h2>スキルを探す</h2>
          <p>{filtered.length}件のスキル</p>
        </div>

        <button className="primary" onClick={openNewSkill}>スキルを投稿する</button>
      </section>


      {error && (
        <p className="message error">
          {error}
        </p>
      )}


      <div className="skill-grid">

        {filtered.map(s => (
          <SkillCard
            key={s.id}
            skill={{ ...s, sellerAvatar: usersById[s.userId]?.avatar, sellerName: usersById[s.userId]?.username || s.sellerName }}
            onReserve={reserve}
            onEdit={s.userId === profile.uid ? editSkill : undefined}
            onOpenProfile={setProfileUid}
            reserved={
              myBookings.some(
                b => b.skillId === s.id
              )
            }
          />
        ))}


        {!filtered.length && (
          <div className="empty">
            条件に合うスキルはまだありません。最初の投稿者になりませんか？
          </div>
        )}

      </div>{profileUser && <UserProfileModal user={profileUser} classId={profile.classId} onClose={() => setProfileUid(null)} />}
    </>
  );
}
