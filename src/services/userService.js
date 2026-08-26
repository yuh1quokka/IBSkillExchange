import { collection, doc, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from './firebase';
import { monthKey } from '../utils/helpers';

export function listenUser(uid, callback, onError) {
  return onSnapshot(
    query(collection(db, 'users'), where('uid', '==', uid)),
    s => {
      console.log("Snapshot empty:", s.empty);
      console.log("Snapshot docs:", s.docs.map(d => d.data()));
      callback(s.empty ? null : s.docs[0].data());
    },
    err => {
      console.error("Firestore Error:", err);
      onError(err);
    }
  );
}

export function listenRanking(classId, callback, onError) {
  return onSnapshot(
    query(
      collection(db, 'users'),
      where('classId', '==', classId),
      where('monthlyContributionKey', '==', monthKey()),
      orderBy('monthlyContributionCoins', 'desc')
    ),
    s => callback(s.docs.map(d => d.data())),
    onError
  );
}

export function listenHistories(uid, callback, onError) {
  return onSnapshot(
    query(
      collection(db, 'histories'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc')
    ),
    s => callback(s.docs.map(d => ({ id: d.id, ...d.data() }))),
    onError
  );
}

export function listenTodayStudySessions(uid, dayKey, callback, onError) {
  return onSnapshot(
    query(collection(db, 'studySessions'), where('userId', '==', uid), where('dayKey', '==', dayKey)),
    snapshot => callback(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export function listenActiveStudySessions(classId, callback, onError) {
  return onSnapshot(
    query(collection(db, 'activeStudySessions'), where('classId', '==', classId), where('status', '==', 'running')),
    snapshot => callback(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))),
    onError
  );
}

export function listenMyActiveStudySession(uid, callback, onError) {
  return onSnapshot(
    doc(db, 'activeStudySessions', uid),
    snapshot => callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
    onError
  );
}
