import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import {
  listenNotes,
  createNote,
  updateNote,
  deleteNote,
} from '../services/noteService';

const SUBJECTS = [
  { key: 'Math', label: 'Math', icon: '🧮' },
  { key: 'Chemistry', label: 'Chemistry', icon: '🧪' },
  { key: 'Biology', label: 'Biology', icon: '🌿' },
  { key: 'Japanese', label: 'Japanese', icon: '📖' },
  { key: 'English', label: 'English', icon: '🗣️' },
  { key: 'History', label: 'History', icon: '🏛️' },
  { key: 'Art', label: 'Art', icon: '🎨' },
  { key: 'Others', label: 'Others', icon: '📚' },
];

function getTimeAgo(note) {
  const value =
    note.createdAt ||
    note.created_at ||
    note.timestamp;

  if (!value) return '';

  let date;

  if (value?.toDate) {
    date = value.toDate();
  } else if (value?.seconds) {
    date = new Date(value.seconds * 1000);
  } else {
    date = new Date(value);
  }

  if (Number.isNaN(date.getTime())) return '';

  const diff = Date.now() - date.getTime();
  const minutes = Math.floor(diff / 60000);

  if (minutes < 1) return 'たった今';
  if (minutes < 60) return `${minutes}分前`;

  const hours = Math.floor(minutes / 60);

  if (hours < 24) return `${hours}時間前`;

  const days = Math.floor(hours / 24);

  if (days < 7) return `${days}日前`;

  return date.toLocaleDateString('ja-JP');
}

function getSubject(note) {
  return note.subject || note.category || 'Others';
}

function getSubjectInfo(subject) {
  return (
    SUBJECTS.find((item) => item.key === subject) || {
      key: subject,
      label: subject,
      icon: '📚',
    }
  );
}

export default function NotesPage() {
  const { profile } = useAuth();

  const [notes, setNotes] = useState([]);

  // 投稿フォーム
  const [title, setTitle] = useState('');
  const [files, setFiles] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('Math');

  // フィルター
  const [filterSubject, setFilterSubject] = useState('all');

  // 状態
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [showPostForm, setShowPostForm] = useState(false);

  // 編集
  const [editingNote, setEditingNote] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingSubject, setEditingSubject] = useState('Math');
  const [editingExistingImages, setEditingExistingImages] = useState([]);
  const [editingExistingPaths, setEditingExistingPaths] = useState([]);
  const [editingNewFiles, setEditingNewFiles] = useState([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // 画像モーダル
  const [selectedNoteImages, setSelectedNoteImages] = useState([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  useEffect(() => {
    if (!profile?.classId) return;

    return listenNotes(
      profile.classId,
      setNotes,
      (error) => setMessage(error.message)
    );
  }, [profile?.classId]);

  // =========================
  // Keyboard
  // =========================

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!selectedNoteImages.length) return;

      if (event.key === 'Escape') {
        closeImageModal();
        return;
      }

      if (selectedNoteImages.length <= 1) return;

      if (event.key === 'ArrowLeft') {
        showPreviousImage();
      }

      if (event.key === 'ArrowRight') {
        showNextImage();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedNoteImages, selectedImageIndex]);

  const filteredNotes = useMemo(() => {
    if (filterSubject === 'all') {
      return notes;
    }

    return notes.filter(
      (note) => getSubject(note) === filterSubject
    );
  }, [notes, filterSubject]);

  // =========================
  // Create
  // =========================

  const handleCreate = async () => {
    if (!files.length) {
      setMessage('ノート写真を選択してください。');
      return;
    }

    if (!selectedSubject) {
      setMessage('教科を選択してください。');
      return;
    }

    try {
      setLoading(true);
      setMessage('');

      await createNote({
        profile,
        files,
        title: title.trim() || '無題のノート',
        subject: selectedSubject,
      });

      setTitle('');
      setFiles([]);
      setSelectedSubject('Math');

      const input = document.getElementById('note-files');

      if (input) {
        input.value = '';
      }

      setShowPostForm(false);
    } catch (error) {
      setMessage(error.message || '投稿に失敗しました。');
    } finally {
      setLoading(false);
    }
  };

  // =========================
  // Edit
  // =========================

  const openEditModal = (note) => {
    const images = Array.isArray(note.imageUrls)
      ? note.imageUrls.filter(Boolean)
      : [];

    const paths = Array.isArray(note.imagePaths)
      ? note.imagePaths.filter(Boolean)
      : [];

    setEditingNote(note);
    setEditingTitle(note.title || '');
    setEditingSubject(getSubject(note));
    setEditingExistingImages([...images]);
    setEditingExistingPaths([...paths]);
    setEditingNewFiles([]);
    setMessage('');
  };

  const closeEditModal = () => {
    if (savingEdit) return;

    setEditingNote(null);
    setEditingTitle('');
    setEditingSubject('Math');
    setEditingExistingImages([]);
    setEditingExistingPaths([]);
    setEditingNewFiles([]);
  };

  // 既存画像を削除
  const removeExistingImage = (index) => {
    setEditingExistingImages((currentImages) =>
      currentImages.filter((_, imageIndex) => imageIndex !== index)
    );

    setEditingExistingPaths((currentPaths) =>
      currentPaths.filter((_, pathIndex) => pathIndex !== index)
    );
  };

  // 新しく追加した画像を削除
  const removeNewFile = (index) => {
    setEditingNewFiles((currentFiles) =>
      currentFiles.filter((_, fileIndex) => fileIndex !== index)
    );
  };

  // 編集画面で写真追加
  const handleEditFileChange = (event) => {
    const newFiles = Array.from(event.target.files || []);

    if (!newFiles.length) {
      return;
    }

    setEditingNewFiles((currentFiles) => [
      ...currentFiles,
      ...newFiles,
    ]);

    // 同じファイルを再選択できるようにする
    event.target.value = '';
  };

  const handleSaveEdit = async () => {
    if (!editingNote) return;

    const cleanTitle =
      editingTitle.trim() || '無題のノート';

    if (
      editingExistingImages.length +
        editingNewFiles.length ===
      0
    ) {
      setMessage('ノート写真を1枚以上残してください。');
      return;
    }

    try {
      setSavingEdit(true);
      setMessage('');

      await updateNote({
        note: editingNote,
        title: cleanTitle,
        subject: editingSubject,
        existingImages: editingExistingImages,
        existingPaths: editingExistingPaths,
        newFiles: editingNewFiles,
      });

      closeEditModal();
    } catch (error) {
      setMessage(error.message || '編集に失敗しました。');
    } finally {
      setSavingEdit(false);
    }
  };

  // =========================
  // Delete
  // =========================

  const handleDelete = async (note) => {
    if (!window.confirm('このノートを削除しますか？')) {
      return;
    }

    try {
      setMessage('');
      await deleteNote(note);
    } catch (error) {
      setMessage(error.message || '削除に失敗しました。');
    }
  };

  // =========================
  // Image Modal
  // =========================

  const openImageModal = (images, index = 0) => {
    if (!Array.isArray(images) || images.length === 0) {
      return;
    }

    const safeIndex = Math.max(
      0,
      Math.min(index, images.length - 1)
    );

    setSelectedNoteImages([...images]);
    setSelectedImageIndex(safeIndex);
  };

  const closeImageModal = () => {
    setSelectedNoteImages([]);
    setSelectedImageIndex(0);
  };

  const showPreviousImage = () => {
    setSelectedImageIndex((currentIndex) => {
      if (!selectedNoteImages.length) {
        return 0;
      }

      if (currentIndex <= 0) {
        return selectedNoteImages.length - 1;
      }

      return currentIndex - 1;
    });
  };

  const showNextImage = () => {
    setSelectedImageIndex((currentIndex) => {
      if (!selectedNoteImages.length) {
        return 0;
      }

      if (currentIndex >= selectedNoteImages.length - 1) {
        return 0;
      }

      return currentIndex + 1;
    });
  };

  // =========================
  // Create file selection
  // =========================

  const handleFileChange = (event) => {
    const newFiles = Array.from(event.target.files || []);

    if (!newFiles.length) {
      return;
    }

    setFiles((currentFiles) => [
      ...currentFiles,
      ...newFiles,
    ]);

    event.target.value = '';
  };

  // =========================
  // JSX
  // =========================

  return (
    <div className="notes-page">

      <style>{`
        .notes-page {
          min-height: 100vh;
          background: #faf9ff;
          padding: 28px 24px 100px;
          box-sizing: border-box;
        }

        .notes-container {
          max-width: 1100px;
          margin: 0 auto;
        }

        .notes-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          margin-bottom: 24px;
        }

        .notes-title-area {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .notes-title-icon {
          width: 48px;
          height: 48px;
          border-radius: 16px;
          background: #eee9ff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 25px;
        }

        .notes-title {
          margin: 0;
          font-size: 28px;
          font-weight: 800;
          color: #29243b;
        }

        .notes-subtitle {
          margin: 3px 0 0;
          color: #918ba5;
          font-size: 13px;
        }

        .post-button {
          border: none;
          background: #8b78d8;
          color: white;
          border-radius: 14px;
          padding: 12px 18px;
          font-size: 14px;
          font-weight: 700;
          cursor: pointer;
          box-shadow: 0 5px 14px rgba(139, 120, 216, 0.2);
          transition: 0.2s;
        }

        .post-button:hover {
          transform: translateY(-1px);
          background: #7966c8;
        }

        .subject-filter {
          display: flex;
          gap: 9px;
          overflow-x: auto;
          padding: 4px 2px 12px;
          margin-bottom: 18px;
          scrollbar-width: none;
        }

        .subject-filter::-webkit-scrollbar {
          display: none;
        }

        .subject-button {
          flex: 0 0 auto;
          border: 1px solid #e8e3f2;
          background: white;
          color: #756f86;
          border-radius: 13px;
          padding: 9px 13px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: 0.2s;
        }

        .subject-button:hover {
          border-color: #cfc5ed;
          background: #f8f5ff;
        }

        .subject-button.active {
          background: #eee9ff;
          border-color: #d7cef4;
          color: #6855b2;
        }

        .post-form {
          background: white;
          border: 1px solid #eeeaf5;
          border-radius: 20px;
          padding: 20px;
          max-width: 470px;
          margin: 0 auto 24px;
          box-shadow: 0 8px 24px rgba(54, 43, 91, 0.07);
        }

        .post-form h2 {
          margin: 0 0 15px;
          font-size: 18px;
          color: #302a42;
        }

        .post-form input[type="text"],
        .edit-input {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid #e8e3f0;
          background: #faf9fd;
          border-radius: 12px;
          padding: 11px 13px;
          outline: none;
          font-size: 14px;
          margin-bottom: 13px;
        }

        .post-form input[type="text"]:focus,
        .edit-input:focus {
          border-color: #b9ace5;
          background: white;
        }

        .form-label {
          display: block;
          font-size: 12px;
          font-weight: 700;
          color: #777086;
          margin-bottom: 8px;
        }

        .post-subjects {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-bottom: 15px;
        }

        .post-subject-button {
          border: 1px solid #e9e4f1;
          background: #faf9fd;
          border-radius: 10px;
          padding: 7px 10px;
          font-size: 12px;
          color: #706a7d;
          cursor: pointer;
        }

        .post-subject-button.active {
          background: #eee9ff;
          border-color: #cfc4ed;
          color: #6651ad;
          font-weight: 700;
        }

        .file-input {
          width: 100%;
          font-size: 12px;
          margin-bottom: 15px;
        }

        .selected-files {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin: -4px 0 14px;
        }

        .selected-file {
          background: #f3f0fb;
          color: #746c84;
          border-radius: 8px;
          padding: 5px 8px;
          font-size: 10px;
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .form-actions {
          display: flex;
          gap: 8px;
        }

        .submit-button,
        .cancel-button {
          flex: 1;
          border: none;
          border-radius: 11px;
          padding: 10px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 700;
        }

        .submit-button {
          background: #8b78d8;
          color: white;
        }

        .submit-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .cancel-button {
          background: #f1eef7;
          color: #6d667a;
        }

        .message {
          max-width: 700px;
          margin: 0 auto 18px;
          padding: 10px 13px;
          border-radius: 11px;
          font-size: 13px;
        }

        .message.error {
          background: #fff0f1;
          color: #b75d68;
        }

        .notes-section-title {
          margin: 8px 0 14px;
          font-size: 17px;
          color: #383145;
        }

        .notes-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }

        .note-card {
          background: white;
          border: 1px solid #eeeaf4;
          border-radius: 18px;
          overflow: hidden;
          box-shadow: 0 6px 18px rgba(55, 44, 87, 0.055);
        }

        .note-card-content {
          padding: 16px;
        }

        .note-user {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 10px;
        }

        .user-icon {
          width: 30px;
          height: 30px;
          border-radius: 50%;
          background: #eee9ff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 15px;
          flex-shrink: 0;
        }

        .user-info {
          min-width: 0;
        }

        .username {
          margin: 0;
          color: #4b4559;
          font-size: 12px;
          font-weight: 700;
        }

        .post-time {
          margin: 1px 0 0;
          color: #aaa4b3;
          font-size: 10px;
        }

        .note-title {
          margin: 0 0 8px;
          color: #302a3c;
          font-size: 15px;
          font-weight: 800;
          line-height: 1.4;
        }

        .subject-tag {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          background: #f3f0ff;
          color: #6d5bb1;
          border-radius: 8px;
          padding: 4px 7px;
          font-size: 10px;
          font-weight: 700;
          margin-bottom: 10px;
        }

        .note-images {
          display: grid;
          grid-template-columns: 1fr;
          gap: 7px;
        }

        .note-image {
          width: 100%;
          aspect-ratio: 4 / 3;
          object-fit: contain;
          display: block;
          border-radius: 11px;
          background: #f2f0f5;
          cursor: zoom-in;
          transition: transform 0.18s ease, opacity 0.18s ease;
        }

        .note-image:hover {
          opacity: 0.92;
          transform: scale(1.01);
        }

        .image-count {
          margin-top: 7px;
          color: #98919f;
          font-size: 10px;
          cursor: pointer;
        }

        .image-count:hover {
          color: #7563b5;
        }

        .note-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-top: 10px;
          padding-top: 9px;
          border-top: 1px solid #f0edf4;
        }

        .social-actions {
          display: flex;
          gap: 12px;
          color: #a29baa;
          font-size: 11px;
        }

        .social-item {
          display: flex;
          align-items: center;
          gap: 3px;
        }

        .owner-actions {
          display: flex;
          gap: 5px;
        }

        .small-action {
          border: none;
          background: #f5f2fa;
          color: #777080;
          border-radius: 7px;
          padding: 5px 7px;
          font-size: 9px;
          cursor: pointer;
        }

        .small-action.delete {
          color: #b66a72;
        }

        .empty-notes {
          text-align: center;
          background: white;
          border: 1px dashed #ddd7e9;
          border-radius: 18px;
          padding: 40px 20px;
          color: #9690a0;
          font-size: 13px;
        }

        /* =========================
           Edit Modal
        ========================= */

        .edit-modal {
          position: fixed;
          inset: 0;
          z-index: 9998;
          background: rgba(25, 21, 35, 0.55);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          box-sizing: border-box;
        }

        .edit-modal-card {
          width: 100%;
          max-width: 520px;
          max-height: 90vh;
          overflow-y: auto;
          background: white;
          border-radius: 22px;
          padding: 22px;
          box-sizing: border-box;
          box-shadow: 0 20px 50px rgba(38, 30, 58, 0.2);
        }

        .edit-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          margin-bottom: 18px;
        }

        .edit-header h2 {
          margin: 0;
          color: #302a42;
          font-size: 19px;
        }

        .edit-close {
          width: 34px;
          height: 34px;
          border: none;
          border-radius: 50%;
          background: #f3f0f7;
          color: #6d667a;
          font-size: 20px;
          cursor: pointer;
        }

        .edit-image-section {
          margin-bottom: 18px;
        }

        .edit-image-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 9px;
          margin-bottom: 10px;
        }

        .edit-image-item {
          position: relative;
          aspect-ratio: 1;
          border-radius: 12px;
          overflow: hidden;
          background: #f2f0f5;
          border: 1px solid #ebe7f1;
        }

        .edit-image-item img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }

        .edit-image-remove {
          position: absolute;
          top: 5px;
          right: 5px;
          width: 26px;
          height: 26px;
          border: none;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.94);
          color: #b55f69;
          font-size: 17px;
          cursor: pointer;
          box-shadow: 0 2px 7px rgba(0, 0, 0, 0.12);
        }

        .new-file-label {
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 55px;
          border: 1px dashed #cfc7df;
          border-radius: 12px;
          background: #faf9fd;
          color: #776e88;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
        }

        .new-file-label:hover {
          background: #f5f1fc;
        }

        .new-file-input {
          display: none;
        }

        .edit-file-list {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 9px;
        }

        .edit-file-item {
          display: flex;
          align-items: center;
          gap: 5px;
          max-width: 100%;
          background: #f2eff8;
          border-radius: 8px;
          padding: 5px 7px;
          color: #756d82;
          font-size: 9px;
        }

        .edit-file-remove {
          border: none;
          background: transparent;
          color: #b35e68;
          cursor: pointer;
          font-size: 12px;
          padding: 0;
        }

        .edit-actions {
          display: flex;
          gap: 8px;
          margin-top: 20px;
        }

        .edit-save,
        .edit-cancel {
          flex: 1;
          border: none;
          border-radius: 12px;
          padding: 11px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
        }

        .edit-save {
          background: #8b78d8;
          color: white;
        }

        .edit-save:disabled {
          opacity: 0.55;
          cursor: not-allowed;
        }

        .edit-cancel {
          background: #f1eef7;
          color: #6d667a;
        }

        /* =========================
           Image Modal
        ========================= */

        .image-modal {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(25, 21, 35, 0.9);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 24px;
          box-sizing: border-box;
        }

        .image-modal-content {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .image-modal img {
          max-width: 82vw;
          max-height: 84vh;
          width: auto;
          height: auto;
          object-fit: contain;
          border-radius: 8px;
          box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3);
          background: white;
          user-select: none;
        }

        .image-modal-close {
          position: absolute;
          top: 4px;
          right: 4px;
          width: 42px;
          height: 42px;
          border: none;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.92);
          color: #4b4559;
          font-size: 25px;
          line-height: 1;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 5;
        }

        .image-nav-button {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          width: 50px;
          height: 50px;
          border: none;
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.9);
          color: #514a62;
          font-size: 32px;
          line-height: 1;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 4;
          box-shadow: 0 5px 15px rgba(0, 0, 0, 0.15);
        }

        .image-nav-button.left {
          left: 18px;
        }

        .image-nav-button.right {
          right: 18px;
        }

        .image-position {
          position: absolute;
          left: 50%;
          bottom: 12px;
          transform: translateX(-50%);
          background: rgba(30, 26, 40, 0.7);
          color: white;
          padding: 6px 12px;
          border-radius: 20px;
          font-size: 12px;
          font-weight: 600;
          z-index: 4;
        }

        @media (max-width: 600px) {
          .notes-page {
            padding: 18px 12px 90px;
          }

          .notes-header {
            margin-bottom: 15px;
          }

          .notes-title-area {
            gap: 8px;
          }

          .notes-title-icon {
            width: 40px;
            height: 40px;
            border-radius: 13px;
            font-size: 21px;
          }

          .notes-title {
            font-size: 21px;
          }

          .notes-subtitle {
            font-size: 10px;
          }

          .post-button {
            padding: 9px 11px;
            border-radius: 11px;
            font-size: 11px;
          }

          .subject-filter {
            gap: 6px;
            margin-bottom: 13px;
          }

          .subject-button {
            padding: 7px 9px;
            border-radius: 10px;
            font-size: 10px;
          }

          .post-form {
            max-width: 340px;
            padding: 15px;
            border-radius: 16px;
            margin-bottom: 18px;
          }

          .post-form h2 {
            font-size: 16px;
          }

          .notes-grid {
            gap: 12px;
          }

          .note-card {
            border-radius: 14px;
          }

          .note-card-content {
            padding: 11px;
          }

          .note-user {
            gap: 5px;
            margin-bottom: 7px;
          }

          .user-icon {
            width: 26px;
            height: 26px;
            font-size: 12px;
          }

          .username {
            font-size: 9px;
          }

          .post-time {
            font-size: 8px;
          }

          .note-title {
            font-size: 12px;
            margin-bottom: 6px;
          }

          .subject-tag {
            font-size: 8px;
            padding: 3px 5px;
            margin-bottom: 7px;
          }

          .note-image {
            border-radius: 8px;
          }

          .image-count {
            font-size: 8px;
            margin-top: 4px;
          }

          .note-actions {
            margin-top: 7px;
            padding-top: 7px;
          }

          .social-actions {
            gap: 6px;
            font-size: 8px;
          }

          .small-action {
            padding: 4px 5px;
            font-size: 8px;
          }

          .notes-section-title {
            font-size: 14px;
            margin-bottom: 9px;
          }

          .edit-modal {
            padding: 10px;
          }

          .edit-modal-card {
            padding: 16px;
            border-radius: 18px;
            max-height: 92vh;
          }

          .edit-header h2 {
            font-size: 16px;
          }

          .edit-image-grid {
            grid-template-columns: repeat(3, 1fr);
            gap: 6px;
          }

          .edit-image-remove {
            width: 23px;
            height: 23px;
            font-size: 15px;
          }

          .image-modal {
            padding: 10px;
          }

          .image-modal img {
            max-width: 88vw;
            max-height: 82vh;
            border-radius: 5px;
          }

          .image-modal-close {
            top: 2px;
            right: 2px;
            width: 38px;
            height: 38px;
            font-size: 22px;
          }

          .image-nav-button {
            width: 40px;
            height: 40px;
            font-size: 25px;
          }

          .image-nav-button.left {
            left: 4px;
          }

          .image-nav-button.right {
            right: 4px;
          }

          .image-position {
            bottom: 7px;
            font-size: 10px;
            padding: 5px 10px;
          }
        }
      `}</style>

      <div className="notes-container">

        {/* Header */}
        <header className="notes-header">

          <div className="notes-title-area">

            <div className="notes-title-icon">
              📒
            </div>

            <div>
              <h1 className="notes-title">
                ノート
              </h1>

              <p className="notes-subtitle">
                みんなのノートを共有しよう
              </p>
            </div>

          </div>

          <button
            className="post-button"
            onClick={() => {
              setMessage('');
              setShowPostForm(true);
            }}
          >
            ＋ 投稿する
          </button>

        </header>

        {/* Subject Filter */}
        <div className="subject-filter">

          <button
            className={`subject-button ${
              filterSubject === 'all' ? 'active' : ''
            }`}
            onClick={() => setFilterSubject('all')}
          >
            📚 All
          </button>

          {SUBJECTS.map((subject) => (
            <button
              key={subject.key}
              className={`subject-button ${
                filterSubject === subject.key ? 'active' : ''
              }`}
              onClick={() => setFilterSubject(subject.key)}
            >
              <span>{subject.icon}</span>
              <span>{subject.label}</span>
            </button>
          ))}

        </div>

        {/* Post Form */}
        {showPostForm && (
          <section className="post-form">

            <h2>📤 ノートを投稿</h2>

            <label className="form-label">
              タイトル
            </label>

            <input
              type="text"
              placeholder="例：Chemistry Chapter 3"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />

            <label className="form-label">
              教科
            </label>

            <div className="post-subjects">

              {SUBJECTS.map((subject) => (
                <button
                  key={subject.key}
                  type="button"
                  className={`post-subject-button ${
                    selectedSubject === subject.key
                      ? 'active'
                      : ''
                  }`}
                  onClick={() =>
                    setSelectedSubject(subject.key)
                  }
                >
                  {subject.icon} {subject.label}
                </button>
              ))}

            </div>

            <label className="form-label">
              ノート写真
            </label>

            <input
              id="note-files"
              className="file-input"
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileChange}
            />

            {files.length > 0 && (
              <>
                <p
                  style={{
                    fontSize: '11px',
                    color: '#8d8797',
                    margin: '-5px 0 8px',
                  }}
                >
                  📷 {files.length}枚選択中
                </p>

                <div className="selected-files">

                  {files.map((file, index) => (
                    <span
                      className="selected-file"
                      key={`${file.name}-${file.lastModified}-${index}`}
                    >
                      {index + 1}. {file.name}
                    </span>
                  ))}

                </div>
              </>
            )}

            <div className="form-actions">

              <button
                className="cancel-button"
                onClick={() => {
                  setShowPostForm(false);
                  setMessage('');
                  setTitle('');
                  setFiles([]);
                  setSelectedSubject('Math');

                  const input =
                    document.getElementById('note-files');

                  if (input) {
                    input.value = '';
                  }
                }}
                disabled={loading}
              >
                キャンセル
              </button>

              <button
                className="submit-button"
                onClick={handleCreate}
                disabled={loading}
              >
                {loading ? '投稿中...' : '投稿する'}
              </button>

            </div>

          </section>
        )}

        {message && (
          <p className="message error">
            {message}
          </p>
        )}

        {/* Notes */}
        <section>

          <h2 className="notes-section-title">
            {filterSubject === 'all'
              ? 'みんなのノート'
              : `${getSubjectInfo(filterSubject).icon} ${filterSubject} のノート`}
          </h2>

          {filteredNotes.length === 0 ? (
            <div className="empty-notes">
              📭
              <br />
              <span>
                この教科にはまだノートがありません。
              </span>
            </div>
          ) : (
            <div className="notes-grid">

              {filteredNotes.map((note) => {

                const subject = getSubject(note);
                const subjectInfo =
                  getSubjectInfo(subject);

                const images = Array.isArray(note.imageUrls)
                  ? note.imageUrls.filter(Boolean)
                  : [];

                return (
                  <article
                    className="note-card"
                    key={note.id}
                  >

                    <div className="note-card-content">

                      <div className="note-user">

                        <div className="user-icon">
{note.avatar || '👤'}
</div>

                        <div className="user-info">

                          <p className="username">
                            {note.username || 'ユーザー'}
                          </p>

                          <p className="post-time">
                            {getTimeAgo(note)}
                          </p>

                        </div>

                      </div>

                      <h3 className="note-title">
                        {note.title || '無題のノート'}
                      </h3>

                      <div className="subject-tag">
                        {subjectInfo.icon} {subjectInfo.label}
                      </div>

                      {images.length > 0 && (
                        <>
                          <div className="note-images">

                            <img
                              className="note-image"
                              src={images[0]}
                              alt={`${note.title || 'ノート'} 1`}
                              loading="lazy"
                              onClick={() =>
                                openImageModal(images, 0)
                              }
                            />

                          </div>

                          <p
                            className="image-count"
                            onClick={() =>
                              openImageModal(images, 0)
                            }
                          >
                            📷 {images.length}枚
                            {images.length > 1
                              ? ' ・ タップして見る'
                              : ''}
                          </p>
                        </>
                      )}

                      <div className="note-actions">

                        <div className="social-actions">

                          <span className="social-item">
                            ♡ 0
                          </span>

                          <span className="social-item">
                            💬 0
                          </span>

                          <span className="social-item">
                            🔖
                          </span>

                        </div>

                        {note.uid === profile?.uid && (
                          <div className="owner-actions">

                            <button
                              className="small-action"
                              onClick={() =>
                                openEditModal(note)
                              }
                            >
                              編集
                            </button>

                            <button
                              className="small-action delete"
                              onClick={() =>
                                handleDelete(note)
                              }
                            >
                              削除
                            </button>

                          </div>
                        )}

                      </div>

                    </div>

                  </article>
                );
              })}

            </div>
          )}

        </section>

      </div>

      {/* =========================
          Edit Modal
      ========================= */}

      {editingNote && (
        <div
          className="edit-modal"
          onClick={closeEditModal}
        >

          <div
            className="edit-modal-card"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <div className="edit-header">

              <h2>
                ✏️ ノートを編集
              </h2>

              <button
                className="edit-close"
                onClick={closeEditModal}
                disabled={savingEdit}
              >
                ×
              </button>

            </div>

            <label className="form-label">
              タイトル
            </label>

            <input
              className="edit-input"
              type="text"
              value={editingTitle}
              onChange={(event) =>
                setEditingTitle(event.target.value)
              }
              placeholder="ノートのタイトル"
            />

            <label className="form-label">
              教科
            </label>

            <div className="post-subjects">

              {SUBJECTS.map((subject) => (
                <button
                  key={subject.key}
                  type="button"
                  className={`post-subject-button ${
                    editingSubject === subject.key
                      ? 'active'
                      : ''
                  }`}
                  onClick={() =>
                    setEditingSubject(subject.key)
                  }
                >
                  {subject.icon} {subject.label}
                </button>
              ))}

            </div>

            <div className="edit-image-section">

              <label className="form-label">
                ノート写真
              </label>

              {editingExistingImages.length > 0 && (
                <div className="edit-image-grid">

                  {editingExistingImages.map(
                    (image, index) => (
                      <div
                        className="edit-image-item"
                        key={`${image}-${index}`}
                      >

                        <img
                          src={image}
                          alt={`ノート写真 ${index + 1}`}
                        />

                        <button
                          type="button"
                          className="edit-image-remove"
                          onClick={() =>
                            removeExistingImage(index)
                          }
                          disabled={savingEdit}
                        >
                          ×
                        </button>

                      </div>
                    )
                  )}

                </div>
              )}

              <label className="new-file-label">
                ＋ 写真を追加
                <input
                  className="new-file-input"
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleEditFileChange}
                  disabled={savingEdit}
                />
              </label>

              {editingNewFiles.length > 0 && (
                <div className="edit-file-list">

                  {editingNewFiles.map(
                    (file, index) => (
                      <div
                        className="edit-file-item"
                        key={`${file.name}-${file.lastModified}-${index}`}
                      >

                        <span>
                          📷 {file.name}
                        </span>

                        <button
                          type="button"
                          className="edit-file-remove"
                          onClick={() =>
                            removeNewFile(index)
                          }
                          disabled={savingEdit}
                        >
                          ×
                        </button>

                      </div>
                    )
                  )}

                </div>
              )}

            </div>

            <div className="edit-actions">

              <button
                className="edit-cancel"
                onClick={closeEditModal}
                disabled={savingEdit}
              >
                キャンセル
              </button>

              <button
                className="edit-save"
                onClick={handleSaveEdit}
                disabled={savingEdit}
              >
                {savingEdit ? '保存中...' : '保存する'}
              </button>

            </div>

          </div>

        </div>
      )}

      {/* =========================
          Image Preview Modal
      ========================= */}

      {selectedNoteImages.length > 0 && (

        <div
          className="image-modal"
          onClick={closeImageModal}
        >

          <div
            className="image-modal-content"
            onClick={(event) =>
              event.stopPropagation()
            }
          >

            <button
              className="image-modal-close"
              onClick={closeImageModal}
              aria-label="画像を閉じる"
            >
              ×
            </button>

            {selectedNoteImages.length > 1 && (
              <button
                className="image-nav-button left"
                onClick={showPreviousImage}
                aria-label="前の画像"
              >
                ‹
              </button>
            )}

            <img
              key={`${selectedNoteImages[selectedImageIndex]}-${selectedImageIndex}`}
              src={selectedNoteImages[selectedImageIndex]}
              alt={`拡大されたノート ${selectedImageIndex + 1}`}
              draggable="false"
            />

            {selectedNoteImages.length > 1 && (
              <button
                className="image-nav-button right"
                onClick={showNextImage}
                aria-label="次の画像"
              >
                ›
              </button>
            )}

            {selectedNoteImages.length > 1 && (
              <div className="image-position">
                {selectedImageIndex + 1} / {selectedNoteImages.length}
              </div>
            )}

          </div>

        </div>
      )}

    </div>
  );
}
