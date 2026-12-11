import { doc, runTransaction, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

const asTimestamp = value => Timestamp.fromMillis(value);

const activeSessionData = ({ uid, username, avatar, classId, session }) => ({
  userId: uid, username: username || 'クラスメイト', avatar: avatar || '🐻', subject: session.subject || 'Other', carriedMs: Number(session.carriedMs) || 0, classId: classId || '', sessionId: session.id, status: session.status,
  startAt: asTimestamp(session.startAt), pauseAt: session.pauseAt ? asTimestamp(session.pauseAt) : null,
  resumeAt: session.resumeAt ? asTimestamp(session.resumeAt) : null,
  activePeriods: session.activePeriods.map(period => ({ startAt: asTimestamp(period.startAt), endAt: period.endAt ? asTimestamp(period.endAt) : null, subject: period.subject || session.subject || 'Other' })),
  updatedAt: serverTimestamp()
});

export async function createActiveStudySession(input) {
  const activeRef = doc(db, 'activeStudySessions', input.uid);
  return runTransaction(db, async transaction => {
    const existing = await transaction.get(activeRef);
    if (existing.exists()) return { created: false, activeSession: existing.data() };
    transaction.set(activeRef, activeSessionData(input));
    return { created: true };
  });
}

export async function saveActiveStudySession({ uid, username, avatar, classId, session }) {
  await updateDoc(doc(db, 'activeStudySessions', uid), activeSessionData({ uid, username, avatar, classId, session }));
}

// The pre-generated session id makes settlement idempotent across retries/reloads.
export async function finalizeStudySession({ uid, classId, session }) {
  if (!uid) throw new Error('ユーザー情報を取得できませんでした。再ログインしてお試しください。');
  const periods = session.activePeriods.map(period => ({ ...period, subject: period.subject || session.subject || 'Other' }));
  const groups = [...new Set(periods.map(period => period.subject))].map(subject => {
    const subjectPeriods = periods.filter(period => period.subject === subject);
    const milliseconds = subjectPeriods.reduce((total, period) => total + Math.max(0, period.endAt - period.startAt), 0);
    return { subject, periods: subjectPeriods, milliseconds, studyMinutes: Math.floor(milliseconds / 60000) };
  }).filter(group => group.studyMinutes > 0);
  if (!groups.length) throw new Error('学習時間が1分未満のため、記録できません。');

  const sessionRef = doc(db, 'studySessions', session.id);
  const activeSessionRef = doc(db, 'activeStudySessions', uid);

  return runTransaction(db, async transaction => {
    const snapshots = await Promise.all(groups.map((_, index) => transaction.get(doc(db, 'studySessions', index === 0 ? session.id : `${session.id}-${index}`))));
    snapshots.forEach(snapshot => { if (snapshot.exists() && snapshot.data().userId !== uid) throw new Error('この学習記録を処理する権限がありません。'); });
    groups.forEach((group, index) => {
      if (snapshots[index].exists()) return;
      const id = index === 0 ? session.id : `${session.id}-${index}`;
      const groupPeriods = group.periods.map(period => ({ startAt: asTimestamp(period.startAt), endAt: asTimestamp(period.endAt) }));
      transaction.set(doc(db, 'studySessions', id), {
        userId: uid, classId: classId || '', startAt: asTimestamp(group.periods[0].startAt), endAt: asTimestamp(group.periods[group.periods.length - 1].endAt),
        pauseAt: session.pauseAt ? asTimestamp(session.pauseAt) : null, resumeAt: session.resumeAt ? asTimestamp(session.resumeAt) : null,
        activePeriods: groupPeriods, studyMinutes: group.studyMinutes, subject: group.subject, dayKey: session.dayKey, createdAt: serverTimestamp()
      });
    });
    transaction.delete(activeSessionRef);
    return { alreadyProcessed: snapshots.every(snapshot => snapshot.exists()), studyMinutes: groups.reduce((sum, group) => sum + group.studyMinutes, 0) };
  });
}
