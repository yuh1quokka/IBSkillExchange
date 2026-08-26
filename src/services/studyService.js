import { doc, runTransaction, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';

const asTimestamp = value => Timestamp.fromMillis(value);

const activeSessionData = ({ uid, username, classId, session }) => ({
  userId: uid, username: username || 'クラスメイト', classId: classId || '', sessionId: session.id, status: session.status,
  startAt: asTimestamp(session.startAt), pauseAt: session.pauseAt ? asTimestamp(session.pauseAt) : null,
  resumeAt: session.resumeAt ? asTimestamp(session.resumeAt) : null,
  activePeriods: session.activePeriods.map(period => ({ startAt: asTimestamp(period.startAt), endAt: period.endAt ? asTimestamp(period.endAt) : null })),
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

export async function saveActiveStudySession({ uid, username, classId, session }) {
  await updateDoc(doc(db, 'activeStudySessions', uid), activeSessionData({ uid, username, classId, session }));
}

// The pre-generated session id makes settlement idempotent across retries/reloads.
export async function finalizeStudySession({ uid, classId, session }) {
  if (!uid) throw new Error('ユーザー情報を取得できませんでした。再ログインしてお試しください。');
  const studyMinutes = Math.floor(session.studyMs / 60000);
  if (studyMinutes < 1) throw new Error('学習時間が1分未満のため、記録できません。');

  const sessionRef = doc(db, 'studySessions', session.id);
  const userRef = doc(db, 'users', uid);
  const historyRef = doc(db, 'histories', `study_${session.id}`);
  const activeSessionRef = doc(db, 'activeStudySessions', uid);

  return runTransaction(db, async transaction => {
    const existing = await transaction.get(sessionRef);
    if (existing.exists()) {
      const saved = existing.data();
      if (saved.userId !== uid) throw new Error('この学習記録を処理する権限がありません。');
      transaction.delete(activeSessionRef);
      return { alreadyProcessed: true, earnedCoins: Number(saved.earnedCoins) || 0, studyMinutes: Number(saved.studyMinutes) || 0 };
    }

    const userSnapshot = await transaction.get(userRef);
    if (!userSnapshot.exists()) throw new Error('ユーザー情報が見つかりません。');
    const earnedCoins = studyMinutes;
    const activePeriods = session.activePeriods.map(period => ({ startAt: asTimestamp(period.startAt), endAt: asTimestamp(period.endAt) }));

    transaction.set(sessionRef, {
      userId: uid, classId: classId || '', startAt: asTimestamp(session.startAt), endAt: asTimestamp(session.endAt),
      pauseAt: session.pauseAt ? asTimestamp(session.pauseAt) : null, resumeAt: session.resumeAt ? asTimestamp(session.resumeAt) : null,
      activePeriods, studyMinutes, earnedCoins, dayKey: session.dayKey, createdAt: serverTimestamp()
    });
    transaction.update(userRef, { currentCoins: (Number(userSnapshot.data().currentCoins) || 0) + earnedCoins });
    transaction.set(historyRef, {
      userId: uid, classId: classId || '', type: 'earned', amount: earnedCoins,
      description: `自主学習 ${studyMinutes}分`, studySessionId: session.id, createdAt: serverTimestamp()
    });
    transaction.delete(activeSessionRef);
    return { alreadyProcessed: false, earnedCoins, studyMinutes };
  });
}
