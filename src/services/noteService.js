import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

import { db } from './firebase';
import { supabase } from './supabase';

const BUCKET_NAME = 'note-images';

const safeFileName = (file, index) => {
  const extension = file.name.includes('.')
    ? file.name
        .slice(file.name.lastIndexOf('.'))
        .replace(/[^.a-zA-Z0-9]/g, '')
    : '';

  return `${index}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}${extension}`;
};

export function listenNotes(classId, callback, onError) {
  return onSnapshot(
    query(
      collection(db, 'notes'),
      where('classId', '==', classId),
      orderBy('createdAt', 'desc')
    ),
    (snapshot) =>
      callback(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        }))
      ),
    onError
  );
}

// =========================
// Create Note
// =========================

export async function createNote({
  profile,
  files,
  title,
  subject,
}) {
  if (!files.length) {
    throw new Error(
      'ノート写真を1枚以上選択してください。'
    );
  }

  const noteRef = doc(collection(db, 'notes'));

  const imagePaths = files.map(
    (file, index) =>
      `${profile.uid}/${noteRef.id}/${safeFileName(
        file,
        index
      )}`
  );

  try {
    const imageUrls = [];

    for (
      let index = 0;
      index < files.length;
      index++
    ) {
      const file = files[index];
      const path = imagePaths[index];

      const { error: uploadError } =
        await supabase.storage
          .from(BUCKET_NAME)
          .upload(path, file, {
            contentType: file.type || 'image/jpeg',
            upsert: false,
          });

      if (uploadError) {
        throw uploadError;
      }

      const {
        data,
        error: urlError,
      } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(
          path,
          60 * 60 * 24 * 7
        );

      if (urlError) {
        throw urlError;
      }

      imageUrls.push(data.signedUrl);
    }

    await setDoc(noteRef, {
  uid: profile.uid,
  username: profile.username || 'クラスメイト',
  avatar: profile.avatar || '👤',
  classId: profile.classId || '',
  title: title.trim(),
  subject: subject || 'Others',
  imageUrls,
  imagePaths,
  createdAt: serverTimestamp(),
});

  } catch (error) {
    await Promise.all(
      imagePaths.map((path) =>
        supabase.storage
          .from(BUCKET_NAME)
          .remove([path])
          .catch(() => undefined)
      )
    );

    throw error;
  }
}

// =========================
// Update Note
// =========================

export async function updateNote({
  note,
  title,
  subject,
  existingImages,
  existingPaths,
  newFiles,
}) {
  const cleanedTitle =
    title.trim() || '無題のノート';

  if (
    existingImages.length + newFiles.length ===
    0
  ) {
    throw new Error(
      'ノート写真を1枚以上残してください。'
    );
  }

  const oldPaths = Array.isArray(note.imagePaths)
    ? note.imagePaths.filter(Boolean)
    : [];

  const newUploadedPaths = [];
  const newUploadedUrls = [];

  try {
    // =========================
    // 新しい画像をアップロード
    // =========================

    for (
      let index = 0;
      index < newFiles.length;
      index++
    ) {
      const file = newFiles[index];

      const path = `${note.uid}/${note.id}/${safeFileName(
        file,
        index
      )}`;

      const { error: uploadError } =
        await supabase.storage
          .from(BUCKET_NAME)
          .upload(path, file, {
            contentType: file.type || 'image/jpeg',
            upsert: false,
          });

      if (uploadError) {
        throw uploadError;
      }

      newUploadedPaths.push(path);

      const {
        data,
        error: urlError,
      } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(
          path,
          60 * 60 * 24 * 7
        );

      if (urlError) {
        throw urlError;
      }

      newUploadedUrls.push(data.signedUrl);
    }

    // =========================
    // 最終的に残す画像
    // =========================

    const finalImageUrls = [
      ...existingImages,
      ...newUploadedUrls,
    ];

    const finalImagePaths = [
      ...existingPaths,
      ...newUploadedPaths,
    ];

    // =========================
    // 削除された古い画像を判定
    // =========================

    const pathsToDelete = oldPaths.filter(
      (oldPath) =>
        !finalImagePaths.includes(oldPath)
    );

    // =========================
    // Firestore更新
    // =========================

    await updateDoc(
      doc(db, 'notes', note.id),
      {
        title: cleanedTitle,
        subject: subject || 'Others',
        imageUrls: finalImageUrls,
        imagePaths: finalImagePaths,
      }
    );

    // =========================
    // Storageから削除
    // =========================

    if (pathsToDelete.length > 0) {
      const {
        error: deleteError,
      } = await supabase.storage
        .from(BUCKET_NAME)
        .remove(pathsToDelete);

      if (deleteError) {
        console.error(
          '削除した画像のStorage処理に失敗しました:',
          deleteError
        );
      }
    }
  } catch (error) {
    // Firestore更新前に新規アップロードで失敗した場合、
    // 新しくアップロードした画像だけ削除
    if (newUploadedPaths.length > 0) {
      await supabase.storage
        .from(BUCKET_NAME)
        .remove(newUploadedPaths)
        .catch(() => undefined);
    }

    throw error;
  }
}

// =========================
// Delete Note
// =========================

export async function deleteNote(note) {
  const paths = Array.isArray(note.imagePaths)
    ? note.imagePaths
    : [];

  if (paths.length) {
    const { error } =
      await supabase.storage
        .from(BUCKET_NAME)
        .remove(paths);

    if (error) {
      throw error;
    }
  }

  await deleteDoc(
    doc(db, 'notes', note.id)
  );
}
