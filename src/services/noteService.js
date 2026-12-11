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

// =========================
// Safe File Name
// =========================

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

// =========================
// Listen Notes
// =========================

export function listenNotes(classId, callback, onError) {
  return onSnapshot(
    query(
      collection(db, 'notes'),
      where('classId', '==', classId),
      orderBy('createdAt', 'desc')
    ),
    async (snapshot) => {
      try {
        const notes = await Promise.all(
          snapshot.docs.map(async (item) => {
            const note = {
              id: item.id,
              ...item.data(),
            };

            const paths = Array.isArray(note.imagePaths)
              ? note.imagePaths.filter(Boolean)
              : [];

            // 保存場所がない場合はそのまま返す
            if (paths.length === 0) {
              return note;
            }

            // =========================
            // 新しいSigned URLを取得
            // =========================

            const imageUrls = await Promise.all(
              paths.map(async (path) => {
                const { data, error } =
                  await supabase.storage
                    .from(BUCKET_NAME)
                    .createSignedUrl(
                      path,
                      60 * 60 * 24
                    );

                if (error) {
                  console.error(
                    '画像URLの取得に失敗しました:',
                    error
                  );

                  return '';
                }

                return data?.signedUrl || '';
              })
            );

            return {
              ...note,
              imageUrls: imageUrls.filter(Boolean),
            };
          })
        );

        callback(notes);
      } catch (error) {
        console.error(
          'ノートの読み込みに失敗しました:',
          error
        );

        if (onError) {
          onError(error);
        }
      }
    },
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

    // =========================
    // Upload Images
    // =========================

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

      // =========================
      // Create Signed URL
      // =========================

      const {
        data,
        error: urlError,
      } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(
          path,
          60 * 60 * 24
        );

      if (urlError) {
        throw urlError;
      }

      imageUrls.push(data.signedUrl);
    }

    // =========================
    // Save Note to Firestore
    // =========================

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
    // =========================
    // Cleanup Uploaded Images
    // =========================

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
    // Upload New Images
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

      // =========================
      // Create Signed URL
      // =========================

      const {
        data,
        error: urlError,
      } = await supabase.storage
        .from(BUCKET_NAME)
        .createSignedUrl(
          path,
          60 * 60 * 24
        );

      if (urlError) {
        throw urlError;
      }

      newUploadedUrls.push(data.signedUrl);
    }

    // =========================
    // Final Images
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
    // Find Deleted Images
    // =========================

    const pathsToDelete = oldPaths.filter(
      (oldPath) =>
        !finalImagePaths.includes(oldPath)
    );

    // =========================
    // Update Firestore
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
    // Delete Removed Images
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
    // =========================
    // Cleanup New Uploads
    // =========================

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

  // =========================
  // Delete Images from Storage
  // =========================

  if (paths.length) {
    const { error } =
      await supabase.storage
        .from(BUCKET_NAME)
        .remove(paths);

    if (error) {
      throw error;
    }
  }

  // =========================
  // Delete Note from Firestore
  // =========================

  await deleteDoc(
    doc(db, 'notes', note.id)
  );
}