import { formatSkillSchedule } from '../utils/helpers';

export default function SkillCard({
  skill,
  onReserve,
  reserved = false,
  onDelete,
  onEdit,
  onOpenProfile
}) {

  const currentStudents = skill.currentStudents || 0;
  const maxStudents = skill.maxStudents || 1;

  const isFull = currentStudents >= maxStudents;

  return (
    <article className="skill-card">

      <div className="card-top">
        <span className="tag">
          {skill.category}
        </span>

        <div className="skill-author">
          {onOpenProfile ? <button className="skill-author-avatar" onClick={() => onOpenProfile(skill.userId)} aria-label={`${skill.sellerName || '投稿者'}のプロフィールを開く`}>{skill.sellerAvatar || '🐻'}</button> : <span className="skill-author-avatar">{skill.sellerAvatar || '🐻'}</span>}
          {onOpenProfile ? <button className="skill-author-name" onClick={() => onOpenProfile(skill.userId)}>{skill.sellerName || '投稿者'}</button> : <span className="skill-author-name-text">{skill.sellerName || '投稿者'}</span>}
        </div>

      </div>

      <h3>{skill.title}</h3>

      <p className="muted">
        {skill.subject}
      </p>

      <p>{skill.description}</p>

      <div className="available">
  📅 {formatSkillSchedule(skill)}
</div>

      <div className="students">
        👥 {currentStudents} / {maxStudents}人予約済み
      </div>

      <footer className="skill-card-actions">
        <div
          style={{
            display: 'flex',
            gap: '8px'
          }}
        >

          {onEdit ? <button onClick={() => onEdit(skill)}>編集</button> : onReserve && (
            <button
              disabled={
                reserved || isFull
              }
              onClick={() =>
                onReserve(skill)
              }
            >
              {reserved
                ? '予約済み'
                : isFull
                  ? '満員'
                  : '予約する'}
            </button>
          )}

          {onDelete && (
            <button
              style={{
                background: '#ef4444',
                color: 'white'
              }}
              onClick={() =>
                onDelete(skill.id)
              }
            >
              削除
            </button>
          )}

        </div>

      </footer>

    </article>
  );

}
