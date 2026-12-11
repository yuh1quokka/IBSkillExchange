import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { db } from './firebase';

export const PROGRESS_SUBJECTS = ['Math', 'Chemistry', 'Biology', 'Japanese', 'English', 'History', 'Art', 'Other'];
export const SUBJECT_COLORS = {
  Math: '#86a9df',
  Chemistry: '#aaa0d9',
  Biology: '#8fc8b0',
  Japanese: '#d6a3b4',
  English: '#83b8ba',
  History: '#9caec0',
  Art: '#b59dce',
  Other: '#aeb6c2'
};
export const DEFAULT_SUBJECTS = [...PROGRESS_SUBJECTS];

export function listenUserSubjects(uid, callback, onError) {
  return onSnapshot(doc(db, 'userSubjects', uid), snapshot => callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : { subjects: [], customSubjects: [] }), onError);
}

export function saveUserSubjects(uid, customSubjects) {
  return setDoc(doc(db, 'userSubjects', uid), { userId: uid, customSubjects: [...new Set(customSubjects)].filter(Boolean).slice(0, 40), updatedAt: serverTimestamp() });
}

export function listenLearningGoal(uid, callback, onError) {
  return onSnapshot(doc(db, 'learningGoals', uid), snapshot => callback(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null), onError);
}

export function saveLearningGoal(uid, goal) {
  return setDoc(doc(db, 'learningGoals', uid), {
    userId: uid,
    weeklyMinutes: Number(goal.weeklyMinutes),
    subject: goal.subject || '',
    updatedAt: serverTimestamp()
  });
}

export function deleteLearningGoal(uid) {
  return deleteDoc(doc(db, 'learningGoals', uid));
}

export function listenTestResults(uid, callback, onError) {
  return onSnapshot(query(collection(db, 'testResults'), where('userId', '==', uid), orderBy('testDate', 'asc')), snapshot => callback(snapshot.docs.map(item => ({ id: item.id, ...item.data() }))), onError);
}

export function createTestResult(uid, result) {
  return addDoc(collection(db, 'testResults'), {
    userId: uid,
    subject: result.subject,
    name: result.name.trim(),
    testDate: result.testDate,
    score: Number(result.score),
    maxScore: Number(result.maxScore),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
}

export function updateTestResult(id, result) {
  return updateDoc(doc(db, 'testResults', id), {
    subject: result.subject,
    name: result.name.trim(),
    testDate: result.testDate,
    score: Number(result.score),
    maxScore: Number(result.maxScore),
    updatedAt: serverTimestamp()
  });
}

export function deleteTestResult(id) {
  return deleteDoc(doc(db, 'testResults', id));
}
