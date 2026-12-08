import { useCallback, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';
import { isValidHttpUrl } from '../lib/bunkCalculator';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  base64ToBlob,
  deleteLocalFile,
  fileToBase64,
  getLocalFile,
  inferMimeType,
  MAX_ATTACHMENT_FILE_BYTES,
  MAX_SYNCED_FILE_BYTES,
  saveLocalFile,
} from '../lib/localFiles';
import {
  applySharedDefaultPreset,
  ensureStudentProfile,
  publishSharedDefaultPreset,
  seedBTechStarterWorkspace,
} from '../lib/seedCampusData';
import {
  AiChatMessage,
  Assignment,
  AssignmentStatus,
  AttachmentStorageMode,
  AttendanceLog,
  AttendanceLogStatus,
  DayOfWeek,
  DEFAULT_CLASSES_START_DATE,
  Exam,
  ExamType,
  FIELD_LIMITS,
  Holiday,
  MaterialType,
  MilestoneStatus,
  NotificationCategory,
  PriorityLevel,
  RoadmapMilestone,
  SHARED_PRESET_CONFIG,
  SharedPresetInfo,
  SlotType,
  StudentGender,
  StudentNotification,
  StudentProfile,
  StudyMaterial,
  Subject,
  TimetableSlot,
} from '../types/campus';

export function useCampusData() {
  const { user, authReady } = useAuth();
  const uid = user?.uid ?? null;

  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);
  const [presetBusy, setPresetBusy] = useState(false);
  const [sharedPresetInfo, setSharedPresetInfo] = useState<SharedPresetInfo | null>(null);
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [timetable, setTimetable] = useState<TimetableSlot[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [notes, setNotes] = useState<StudyMaterial[]>([]);
  const [roadmap, setRoadmap] = useState<RoadmapMilestone[]>([]);
  const [notifications, setNotifications] = useState<StudentNotification[]>([]);
  const [aiChats, setAiChats] = useState<AiChatMessage[]>([]);
  const [attendanceLogs, setAttendanceLogs] = useState<AttendanceLog[]>([]);
  const [holidays, setHolidays] = useState<Holiday[]>([]);

  const normalizedEmail = user?.email?.toLowerCase() ?? '';
  const isPresetPublisher = normalizedEmail === SHARED_PRESET_CONFIG.PUBLISHER_EMAIL;
  const isPresetRecipient = normalizedEmail === SHARED_PRESET_CONFIG.RECIPIENT_EMAIL;

  useEffect(() => {
    if (!authReady) return;
    if (!uid || !user) {
      setProfile(null);
      setSharedPresetInfo(null);
      setSubjects([]);
      setTimetable([]);
      setAssignments([]);
      setExams([]);
      setNotes([]);
      setRoadmap([]);
      setNotifications([]);
      setAiChats([]);
      setAttendanceLogs([]);
      setHolidays([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    ensureStudentProfile(user)
      .then(async (loaded) => {
        if (cancelled) return;
        if (
          (user.email?.toLowerCase() ?? '') === SHARED_PRESET_CONFIG.RECIPIENT_EMAIL &&
          !loaded.seededDemo
        ) {
          try {
            await applySharedDefaultPreset(user.uid, user.email);
          } catch {
            // Preset may not be published yet; recipient can apply manually later.
          }
        }
        if (!cancelled) {
          setProfile(loaded);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setLoading(false);
          throw err;
        }
      });

    const unsubs: Array<() => void> = [];

    if (
      (user.email?.toLowerCase() ?? '') === SHARED_PRESET_CONFIG.PUBLISHER_EMAIL ||
      (user.email?.toLowerCase() ?? '') === SHARED_PRESET_CONFIG.RECIPIENT_EMAIL
    ) {
      unsubs.push(
        onSnapshot(
          doc(db, 'sharedPresets', SHARED_PRESET_CONFIG.PRESET_ID),
          (snap) => {
            if (snap.exists()) {
              setSharedPresetInfo({
                id: snap.id,
                ...(snap.data() as Omit<SharedPresetInfo, 'id'>),
              });
            } else {
              setSharedPresetInfo(null);
            }
          },
          (err) =>
            handleFirestoreError(
              err,
              OperationType.GET,
              `sharedPresets/${SHARED_PRESET_CONFIG.PRESET_ID}`
            )
        )
      );
    }

    unsubs.push(
      onSnapshot(
        doc(db, 'students', uid),
        (snap) => {
          if (snap.exists()) {
            setProfile(snap.data() as StudentProfile);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `students/${uid}`)
      )
    );

    const subPath = (col: string) => `students/${uid}/${col}`;

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('subjects')), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Subject, 'id'>) }));
          rows.sort((a, b) => a.code.localeCompare(b.code));
          setSubjects(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('subjects'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('timetable')), where('ownerId', '==', uid), limit(60)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<TimetableSlot, 'id'>) }));
          rows.sort((a, b) => a.startTime.localeCompare(b.startTime));
          setTimetable(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('timetable'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('assignments')), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Assignment, 'id'>) }));
          rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
          setAssignments(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('assignments'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('exams')), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Exam, 'id'>) }));
          rows.sort((a, b) => a.examDate.localeCompare(b.examDate));
          setExams(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('exams'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('notes')), where('ownerId', '==', uid), limit(50)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyMaterial, 'id'>) }));
          setNotes(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('notes'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, subPath('roadmap')),
          where('ownerId', '==', uid),
          orderBy('orderIndex', 'asc'),
          limit(40)
        ),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoadmapMilestone, 'id'>) }));
          setRoadmap(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('roadmap'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('notifications')), where('ownerId', '==', uid), limit(30)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentNotification, 'id'>) }));
          setNotifications(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('notifications'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, subPath('aiChats')),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'asc'),
          limit(60)
        ),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AiChatMessage, 'id'>) }));
          setAiChats(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('aiChats'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('attendanceLogs')), where('ownerId', '==', uid), limit(120)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AttendanceLog, 'id'>) }));
          rows.sort((a, b) => b.date.localeCompare(a.date));
          setAttendanceLogs(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('attendanceLogs'))
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, subPath('holidays')), where('ownerId', '==', uid), limit(120)),
        (snap) => {
          const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Holiday, 'id'>) }));
          rows.sort((a, b) => b.date.localeCompare(a.date));
          setHolidays(rows);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, subPath('holidays'))
      )
    );

    return () => {
      cancelled = true;
      for (const unsub of unsubs) {
        unsub();
      }
    };
  }, [authReady, uid, user]);

  const loadStarterWorkspace = useCallback(async () => {
    if (!uid) return;
    setSeeding(true);
    try {
      await seedBTechStarterWorkspace(uid);
    } finally {
      setSeeding(false);
    }
  }, [uid]);

  const publishDefaultForRecipient = useCallback(async () => {
    if (!user) return null;
    setPresetBusy(true);
    try {
      const updated = await publishSharedDefaultPreset(user, profile, subjects, timetable);
      setSharedPresetInfo(updated);
      return updated;
    } finally {
      setPresetBusy(false);
    }
  }, [user, profile, subjects, timetable]);

  const applySharedDefault = useCallback(async () => {
    if (!user || !uid) return { applied: false, addedSubjects: 0, addedSlots: 0 };
    setPresetBusy(true);
    try {
      return await applySharedDefaultPreset(uid, user.email);
    } finally {
      setPresetBusy(false);
    }
  }, [user, uid]);

  const updateProfile = useCallback(
    async (patch: {
      displayName: string;
      branch: string;
      semester: number;
      rollNumber: string;
      gender?: StudentGender;
      targetAttendance: number;
      currentCgpa: number;
      classesStartDate?: string;
      notificationsEnabled: boolean;
      examAlertsEnabled: boolean;
      attendanceAlertsEnabled: boolean;
    }) => {
      if (!uid) return;
      const cleanName = patch.displayName.trim().slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX);
      const cleanBranch = patch.branch.trim().slice(0, FIELD_LIMITS.BRANCH_MAX);
      if (!cleanName || !cleanBranch) {
        throw new Error('Display name and branch are required.');
      }
      const resolvedGender: StudentGender =
        patch.gender === 'FEMALE' || (patch.gender == null && profile?.gender === 'FEMALE')
          ? 'FEMALE'
          : 'MALE';
      const startDate =
        patch.classesStartDate && FIELD_LIMITS.DATE_REGEX.test(patch.classesStartDate)
          ? patch.classesStartDate
          : profile?.classesStartDate || DEFAULT_CLASSES_START_DATE;
      const path = `students/${uid}`;
      try {
        await updateDoc(doc(db, 'students', uid), {
          displayName: cleanName,
          branch: cleanBranch,
          semester: Math.min(8, Math.max(1, Math.round(patch.semester))),
          rollNumber: patch.rollNumber.trim().slice(0, FIELD_LIMITS.ROLL_MAX),
          gender: resolvedGender,
          targetAttendance: Math.min(100, Math.max(50, Number(patch.targetAttendance) || 75)),
          currentCgpa: Math.min(10, Math.max(0, Number(patch.currentCgpa) || 0)),
          classesStartDate: startDate,
          notificationsEnabled: Boolean(patch.notificationsEnabled),
          examAlertsEnabled: Boolean(patch.examAlertsEnabled),
          attendanceAlertsEnabled: Boolean(patch.attendanceAlertsEnabled),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, profile?.classesStartDate, profile?.gender]
  );

  const updateStudentGender = useCallback(
    async (gender: StudentGender) => {
      if (!uid) return;
      const resolvedGender: StudentGender = gender === 'FEMALE' ? 'FEMALE' : 'MALE';
      const path = `students/${uid}`;
      try {
        await updateDoc(doc(db, 'students', uid), {
          gender: resolvedGender,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const addSubject = useCallback(
    async (input: {
      code: string;
      name: string;
      faculty: string;
      credits: number;
      attendedClasses: number;
      totalClasses: number;
      targetPercentage: number;
      colorHex: string;
      gradePoint: number;
    }) => {
      if (!uid) return;
      const code = input.code.trim().toUpperCase().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX);
      const name = input.name.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX);
      if (!code || !name) throw new Error('Subject code and name are required.');
      const total = Math.min(500, Math.max(0, Math.round(input.totalClasses)));
      const attended = Math.min(total, Math.max(0, Math.round(input.attendedClasses)));
      const colorHex = FIELD_LIMITS.HEX_REGEX.test(input.colorHex) ? input.colorHex : '#2563EB';
      const path = `students/${uid}/subjects`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          code,
          name,
          faculty: input.faculty.trim().slice(0, FIELD_LIMITS.FACULTY_MAX),
          credits: Math.min(6, Math.max(1, Number(input.credits) || 3)),
          attendedClasses: attended,
          totalClasses: total,
          targetPercentage: Math.min(100, Math.max(50, Number(input.targetPercentage) || 75)),
          colorHex,
          gradePoint: Math.min(10, Math.max(0, Number(input.gradePoint) || 8.5)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const markSubjectAttendance = useCallback(
    async (subject: Subject, attendedDelta: number, totalDelta: number) => {
      if (!uid) return;
      const nextTotal = Math.min(500, Math.max(0, subject.totalClasses + totalDelta));
      const nextAttended = Math.min(nextTotal, Math.max(0, subject.attendedClasses + attendedDelta));
      const path = `students/${uid}/subjects/${subject.id}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'subjects', subject.id), {
          attendedClasses: nextAttended,
          totalClasses: nextTotal,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const updateSubjectDetails = useCallback(
    async (
      subjectId: string,
      patch: {
        code: string;
        name: string;
        faculty: string;
        credits: number;
        attendedClasses: number;
        totalClasses: number;
        targetPercentage: number;
        colorHex: string;
        gradePoint: number;
      }
    ) => {
      if (!uid) return;
      const cleanCode = patch.code.trim().toUpperCase().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX);
      const cleanName = patch.name.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX);
      if (!cleanCode || !cleanName) {
        throw new Error('Subject code and name are required.');
      }
      const total = Math.min(500, Math.max(0, Math.round(patch.totalClasses)));
      const attended = Math.min(total, Math.max(0, Math.round(patch.attendedClasses)));
      const path = `students/${uid}/subjects/${subjectId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'subjects', subjectId), {
          code: cleanCode,
          name: cleanName,
          faculty: patch.faculty.trim().slice(0, FIELD_LIMITS.FACULTY_MAX),
          credits: Math.min(6, Math.max(1, Number(patch.credits) || 3)),
          attendedClasses: attended,
          totalClasses: total,
          targetPercentage: Math.min(100, Math.max(50, Number(patch.targetPercentage) || 75)),
          colorHex: FIELD_LIMITS.HEX_REGEX.test(patch.colorHex) ? patch.colorHex : '#2563EB',
          gradePoint: Math.min(10, Math.max(0, Number(patch.gradePoint) ?? 8.5)),
          updatedAt: serverTimestamp(),
        });
        const linkedSlots = timetable.filter(
          (slot) =>
            slot.subjectId === subjectId &&
            (slot.subjectCode !== cleanCode || slot.subjectName !== cleanName)
        );
        if (linkedSlots.length > 0) {
          await Promise.all(
            linkedSlots.map((slot) =>
              updateDoc(doc(db, 'students', uid, 'timetable', slot.id), {
                subjectId,
                subjectCode: cleanCode,
                subjectName: cleanName,
                dayOfWeek: slot.dayOfWeek,
                startTime: slot.startTime,
                endTime: slot.endTime,
                room: slot.room,
                slotType: slot.slotType,
                updatedAt: serverTimestamp(),
              }).catch(() => {})
            )
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, timetable]
  );

  const deleteSubject = useCallback(
    async (subjectId: string) => {
      if (!uid) return;
      const path = `students/${uid}/subjects/${subjectId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'subjects', subjectId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const addTimetableSlot = useCallback(
    async (input: {
      subjectId: string;
      subjectName: string;
      subjectCode: string;
      dayOfWeek: DayOfWeek;
      startTime: string;
      endTime: string;
      room: string;
      slotType: SlotType;
    }) => {
      if (!uid) return;
      if (!FIELD_LIMITS.TIME_REGEX.test(input.startTime) || !FIELD_LIMITS.TIME_REGEX.test(input.endTime)) {
        throw new Error('Start and end times must use HH:MM 24-hour format.');
      }
      const path = `students/${uid}/timetable`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          subjectId: input.subjectId,
          subjectName: input.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          subjectCode: input.subjectCode.trim().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
          dayOfWeek: input.dayOfWeek,
          startTime: input.startTime,
          endTime: input.endTime,
          room: input.room.trim().slice(0, FIELD_LIMITS.ROOM_MAX),
          slotType: input.slotType,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const updateTimetableSlot = useCallback(
    async (
      slotId: string,
      patch: {
        subjectId: string;
        subjectName: string;
        subjectCode: string;
        dayOfWeek: DayOfWeek;
        startTime: string;
        endTime: string;
        room: string;
        slotType: SlotType;
      }
    ) => {
      if (!uid) return;
      if (!FIELD_LIMITS.TIME_REGEX.test(patch.startTime) || !FIELD_LIMITS.TIME_REGEX.test(patch.endTime)) {
        throw new Error('Start and end times must use HH:MM 24-hour format.');
      }
      const path = `students/${uid}/timetable/${slotId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'timetable', slotId), {
          subjectId: patch.subjectId,
          subjectName: patch.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          subjectCode: patch.subjectCode.trim().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
          dayOfWeek: patch.dayOfWeek,
          startTime: patch.startTime,
          endTime: patch.endTime,
          room: patch.room.trim().slice(0, FIELD_LIMITS.ROOM_MAX),
          slotType: patch.slotType,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteTimetableSlot = useCallback(
    async (slotId: string) => {
      if (!uid) return;
      const path = `students/${uid}/timetable/${slotId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'timetable', slotId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const uploadAttachmentForStudent = useCallback(
    async (file: File) => {
      if (!uid) throw new Error('Sign in required to attach files.');
      if (file.size <= 0) {
        throw new Error('Selected file is empty.');
      }
      if (file.size > MAX_ATTACHMENT_FILE_BYTES) {
        throw new Error('File must be 25 MB or smaller.');
      }
      const attachmentId = `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const attachmentName = (file.name.trim() || 'document').slice(0, 180);
      const attachmentMimeType = inferMimeType(file).slice(0, 120);
      const attachmentSize = Math.round(file.size);

      await saveLocalFile(attachmentId, file, attachmentName, attachmentMimeType);

      let attachmentStorage: AttachmentStorageMode = 'LOCAL';
      if (attachmentSize <= MAX_SYNCED_FILE_BYTES) {
        const contentBase64 = await fileToBase64(file);
        if (contentBase64.length > 0 && contentBase64.length <= 700000) {
          const attPath = `students/${uid}/attachments/${attachmentId}`;
          try {
            await setDoc(doc(db, 'students', uid, 'attachments', attachmentId), {
              ownerId: uid,
              fileName: attachmentName,
              mimeType: attachmentMimeType,
              sizeBytes: attachmentSize,
              contentBase64,
              createdAt: serverTimestamp(),
            });
            attachmentStorage = 'SYNCED';
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, attPath);
          }
        }
      }

      return {
        attachmentId,
        attachmentName,
        attachmentMimeType,
        attachmentSize,
        attachmentStorage,
      };
    },
    [uid]
  );

  const resolveAttachmentBlob = useCallback(
    async (
      attachmentId: string,
      mimeType?: string,
      storage?: AttachmentStorageMode
    ): Promise<{ blob: Blob; name: string; mimeType: string } | null> => {
      const local = await getLocalFile(attachmentId);
      if (local) {
        return {
          blob: local.blob,
          name: local.name,
          mimeType: local.mimeType || mimeType || 'application/octet-stream',
        };
      }
      if (storage === 'SYNCED' && uid) {
        const attPath = `students/${uid}/attachments/${attachmentId}`;
        try {
          const snap = await getDoc(doc(db, 'students', uid, 'attachments', attachmentId));
          if (!snap.exists()) return null;
          const data = snap.data() as {
            fileName: string;
            mimeType: string;
            contentBase64: string;
          };
          const blob = base64ToBlob(data.contentBase64, data.mimeType || mimeType || 'application/octet-stream');
          await saveLocalFile(attachmentId, blob, data.fileName, data.mimeType);
          return {
            blob,
            name: data.fileName,
            mimeType: data.mimeType,
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, attPath);
        }
      }
      return null;
    },
    [uid]
  );

  const addAssignment = useCallback(
    async (input: {
      subjectId: string;
      subjectName: string;
      title: string;
      description: string;
      dueDate: string;
      priority: PriorityLevel;
      file?: File | null;
    }) => {
      if (!uid) return;
      const title = input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      if (!title || !FIELD_LIMITS.DATE_REGEX.test(input.dueDate)) {
        throw new Error('Assignment title and valid YYYY-MM-DD due date are required.');
      }
      const attachmentMeta = input.file ? await uploadAttachmentForStudent(input.file) : null;
      const path = `students/${uid}/assignments`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          subjectId: input.subjectId,
          subjectName: input.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          description: input.description.trim().slice(0, FIELD_LIMITS.DESC_MAX),
          dueDate: input.dueDate,
          priority: input.priority,
          status: 'PENDING' as AssignmentStatus,
          ...(attachmentMeta ?? {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, uploadAttachmentForStudent]
  );

  const attachFileToAssignment = useCallback(
    async (assignmentId: string, file: File) => {
      if (!uid) return;
      const existing = assignments.find((a) => a.id === assignmentId);
      const attachmentMeta = await uploadAttachmentForStudent(file);
      const path = `students/${uid}/assignments/${assignmentId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'assignments', assignmentId), {
          ...attachmentMeta,
          updatedAt: serverTimestamp(),
        });
        if (existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, assignments, uploadAttachmentForStudent]
  );

  const updateAssignment = useCallback(
    async (
      assignmentId: string,
      patch: {
        subjectId: string;
        subjectName: string;
        title: string;
        description: string;
        dueDate: string;
        priority: PriorityLevel;
        status: AssignmentStatus;
        file?: File | null;
        removeAttachment?: boolean;
      }
    ) => {
      if (!uid) return;
      const title = patch.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      if (!title || !FIELD_LIMITS.DATE_REGEX.test(patch.dueDate)) {
        throw new Error('Assignment title and valid YYYY-MM-DD due date are required.');
      }
      const existing = assignments.find((a) => a.id === assignmentId);
      const attachmentMeta = patch.file ? await uploadAttachmentForStudent(patch.file) : null;
      const path = `students/${uid}/assignments/${assignmentId}`;
      try {
        const payload: Record<string, unknown> = {
          subjectId: patch.subjectId,
          subjectName: patch.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          description: patch.description.trim().slice(0, FIELD_LIMITS.DESC_MAX),
          dueDate: patch.dueDate,
          priority: patch.priority,
          status: patch.status,
          updatedAt: serverTimestamp(),
        };
        if (attachmentMeta) {
          Object.assign(payload, attachmentMeta);
        } else if (patch.removeAttachment) {
          payload.attachmentId = deleteField();
          payload.attachmentName = deleteField();
          payload.attachmentMimeType = deleteField();
          payload.attachmentSize = deleteField();
          payload.attachmentStorage = deleteField();
        }
        await updateDoc(doc(db, 'students', uid, 'assignments', assignmentId), payload);
        if ((attachmentMeta || patch.removeAttachment) && existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, assignments, uploadAttachmentForStudent]
  );

  const updateAssignmentStatus = useCallback(
    async (assignmentId: string, status: AssignmentStatus) => {
      if (!uid) return;
      const path = `students/${uid}/assignments/${assignmentId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'assignments', assignmentId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteAssignment = useCallback(
    async (assignmentId: string) => {
      if (!uid) return;
      const existing = assignments.find((a) => a.id === assignmentId);
      const path = `students/${uid}/assignments/${assignmentId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'assignments', assignmentId));
        if (existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid, assignments]
  );

  const addExam = useCallback(
    async (input: {
      subjectId: string;
      subjectName: string;
      title: string;
      examType: ExamType;
      examDate: string;
      examTime: string;
      venue: string;
      syllabus: string;
    }) => {
      if (!uid) return;
      const title = input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      if (!title || !FIELD_LIMITS.DATE_REGEX.test(input.examDate)) {
        throw new Error('Exam title and valid YYYY-MM-DD exam date are required.');
      }
      const path = `students/${uid}/exams`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          subjectId: input.subjectId,
          subjectName: input.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          examType: input.examType,
          examDate: input.examDate,
          examTime: input.examTime.trim().slice(0, 20),
          venue: input.venue.trim().slice(0, 60),
          syllabus: input.syllabus.trim().slice(0, FIELD_LIMITS.SYLLABUS_MAX),
          preparedPercent: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const updateExam = useCallback(
    async (
      examId: string,
      patch: {
        subjectId: string;
        subjectName: string;
        title: string;
        examType: ExamType;
        examDate: string;
        examTime: string;
        venue: string;
        syllabus: string;
        preparedPercent: number;
      }
    ) => {
      if (!uid) return;
      const title = patch.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      if (!title || !FIELD_LIMITS.DATE_REGEX.test(patch.examDate)) {
        throw new Error('Exam title and valid YYYY-MM-DD exam date are required.');
      }
      const path = `students/${uid}/exams/${examId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'exams', examId), {
          subjectId: patch.subjectId,
          subjectName: patch.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          examType: patch.examType,
          examDate: patch.examDate,
          examTime: patch.examTime.trim().slice(0, 20),
          venue: patch.venue.trim().slice(0, 60),
          syllabus: patch.syllabus.trim().slice(0, FIELD_LIMITS.SYLLABUS_MAX),
          preparedPercent: Math.min(100, Math.max(0, Math.round(patch.preparedPercent))),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const updateExamPrepared = useCallback(
    async (examId: string, preparedPercent: number) => {
      if (!uid) return;
      const clamped = Math.min(100, Math.max(0, Math.round(preparedPercent)));
      const path = `students/${uid}/exams/${examId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'exams', examId), {
          preparedPercent: clamped,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteExam = useCallback(
    async (examId: string) => {
      if (!uid) return;
      const path = `students/${uid}/exams/${examId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'exams', examId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const addNote = useCallback(
    async (input: {
      subjectId: string;
      subjectName: string;
      title: string;
      content: string;
      resourceUrl: string;
      materialType: MaterialType;
      file?: File | null;
    }) => {
      if (!uid) return;
      const title = input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      const resourceUrl = input.resourceUrl.trim().slice(0, FIELD_LIMITS.URL_MAX);
      if (!title) throw new Error('Note title is required.');
      if (!isValidHttpUrl(resourceUrl)) {
        throw new Error('Resource URL must start with http:// or https://');
      }
      const attachmentMeta = input.file ? await uploadAttachmentForStudent(input.file) : null;
      const path = `students/${uid}/notes`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          subjectId: input.subjectId,
          subjectName: input.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          content: input.content.trim().slice(0, FIELD_LIMITS.CONTENT_MAX),
          resourceUrl,
          materialType: input.materialType,
          ...(attachmentMeta ?? {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, uploadAttachmentForStudent]
  );

  const attachFileToNote = useCallback(
    async (noteId: string, file: File) => {
      if (!uid) return;
      const existing = notes.find((n) => n.id === noteId);
      const attachmentMeta = await uploadAttachmentForStudent(file);
      const path = `students/${uid}/notes/${noteId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'notes', noteId), {
          ...attachmentMeta,
          updatedAt: serverTimestamp(),
        });
        if (existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, notes, uploadAttachmentForStudent]
  );

  const updateNote = useCallback(
    async (
      noteId: string,
      patch: {
        subjectId: string;
        subjectName: string;
        title: string;
        content: string;
        resourceUrl: string;
        materialType: MaterialType;
        file?: File | null;
        removeAttachment?: boolean;
      }
    ) => {
      if (!uid) return;
      const title = patch.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      const resourceUrl = patch.resourceUrl.trim().slice(0, FIELD_LIMITS.URL_MAX);
      if (!title) throw new Error('Note title is required.');
      if (!isValidHttpUrl(resourceUrl)) {
        throw new Error('Resource URL must start with http:// or https://');
      }
      const existing = notes.find((n) => n.id === noteId);
      const attachmentMeta = patch.file ? await uploadAttachmentForStudent(patch.file) : null;
      const path = `students/${uid}/notes/${noteId}`;
      try {
        const payload: Record<string, unknown> = {
          subjectId: patch.subjectId,
          subjectName: patch.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
          title,
          content: patch.content.trim().slice(0, FIELD_LIMITS.CONTENT_MAX),
          resourceUrl,
          materialType: patch.materialType,
          updatedAt: serverTimestamp(),
        };
        if (attachmentMeta) {
          Object.assign(payload, attachmentMeta);
        } else if (patch.removeAttachment) {
          payload.attachmentId = deleteField();
          payload.attachmentName = deleteField();
          payload.attachmentMimeType = deleteField();
          payload.attachmentSize = deleteField();
          payload.attachmentStorage = deleteField();
        }
        await updateDoc(doc(db, 'students', uid, 'notes', noteId), payload);
        if ((attachmentMeta || patch.removeAttachment) && existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid, notes, uploadAttachmentForStudent]
  );

  const deleteNote = useCallback(
    async (noteId: string) => {
      if (!uid) return;
      const existing = notes.find((n) => n.id === noteId);
      const path = `students/${uid}/notes/${noteId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'notes', noteId));
        if (existing?.attachmentId) {
          await deleteLocalFile(existing.attachmentId);
          if (existing.attachmentStorage === 'SYNCED') {
            await deleteDoc(doc(db, 'students', uid, 'attachments', existing.attachmentId)).catch(() => {});
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid, notes]
  );

  const addRoadmapMilestone = useCallback(
    async (input: {
      phase: string;
      title: string;
      description: string;
      skills: string[];
    }) => {
      if (!uid) return;
      const title = input.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      const phase = input.phase.trim().slice(0, FIELD_LIMITS.PHASE_MAX);
      if (!title || !phase) throw new Error('Phase and title are required.');
      const cleanSkills = input.skills
        .map((s) => s.trim().slice(0, FIELD_LIMITS.SKILL_ITEM_MAX))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.SKILLS_MAX_ITEMS);
      const nextOrder = roadmap.length > 0 ? Math.max(...roadmap.map((r) => r.orderIndex)) + 1 : 1;
      const path = `students/${uid}/roadmap`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          phase,
          title,
          description: input.description.trim().slice(0, FIELD_LIMITS.ROADMAP_DESC_MAX),
          orderIndex: Math.min(100, nextOrder),
          status: 'NOT_STARTED' as MilestoneStatus,
          skills: cleanSkills,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid, roadmap]
  );

  const updateRoadmapMilestone = useCallback(
    async (
      milestoneId: string,
      patch: {
        phase: string;
        title: string;
        description: string;
        orderIndex: number;
        status: MilestoneStatus;
        skills: string[];
      }
    ) => {
      if (!uid) return;
      const title = patch.title.trim().slice(0, FIELD_LIMITS.TITLE_MAX);
      const phase = patch.phase.trim().slice(0, FIELD_LIMITS.PHASE_MAX);
      if (!title || !phase) throw new Error('Phase and title are required.');
      const cleanSkills = patch.skills
        .map((s) => s.trim().slice(0, FIELD_LIMITS.SKILL_ITEM_MAX))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.SKILLS_MAX_ITEMS);
      const path = `students/${uid}/roadmap/${milestoneId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'roadmap', milestoneId), {
          phase,
          title,
          description: patch.description.trim().slice(0, FIELD_LIMITS.ROADMAP_DESC_MAX),
          orderIndex: Math.min(100, Math.max(0, Math.round(patch.orderIndex))),
          status: patch.status,
          skills: cleanSkills,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const updateMilestoneStatus = useCallback(
    async (milestoneId: string, status: MilestoneStatus) => {
      if (!uid) return;
      const path = `students/${uid}/roadmap/${milestoneId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'roadmap', milestoneId), {
          status,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteRoadmapMilestone = useCallback(
    async (milestoneId: string) => {
      if (!uid) return;
      const path = `students/${uid}/roadmap/${milestoneId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'roadmap', milestoneId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const createNotification = useCallback(
    async (input: { title: string; message: string; category: NotificationCategory }) => {
      if (!uid) return;
      const path = `students/${uid}/notifications`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          title: input.title.trim().slice(0, 140),
          message: input.message.trim().slice(0, 500),
          category: input.category,
          isRead: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const updateNotification = useCallback(
    async (
      notificationId: string,
      patch: {
        title: string;
        message: string;
        category: NotificationCategory;
        isRead: boolean;
      }
    ) => {
      if (!uid) return;
      const title = patch.title.trim().slice(0, 140);
      const message = patch.message.trim().slice(0, 500);
      if (!title || !message) {
        throw new Error('Alert title and message are required.');
      }
      const path = `students/${uid}/notifications/${notificationId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'notifications', notificationId), {
          title,
          message,
          category: patch.category,
          isRead: Boolean(patch.isRead),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string, isRead = true) => {
      if (!uid) return;
      const path = `students/${uid}/notifications/${notificationId}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'notifications', notificationId), {
          isRead,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const deleteNotification = useCallback(
    async (notificationId: string) => {
      if (!uid) return;
      const path = `students/${uid}/notifications/${notificationId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'notifications', notificationId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const saveAiChatMessage = useCallback(
    async (role: 'user' | 'assistant', subjectContext: string, content: string) => {
      if (!uid) return;
      const path = `students/${uid}/aiChats`;
      try {
        await addDoc(collection(db, path), {
          ownerId: uid,
          role,
          subjectContext: subjectContext.trim().slice(0, 100),
          content: content.trim().slice(0, FIELD_LIMITS.CONTENT_MAX),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [uid]
  );

  const deleteAiChatMessage = useCallback(
    async (messageId: string) => {
      if (!uid) return;
      const path = `students/${uid}/aiChats/${messageId}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'aiChats', messageId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const logDailyAttendance = useCallback(
    async (
      subject: Subject,
      date: string,
      slotKey: string,
      nextStatus: AttendanceLogStatus
    ) => {
      if (!uid) return;
      if (!FIELD_LIMITS.DATE_REGEX.test(date)) {
        throw new Error('Date must be in YYYY-MM-DD format.');
      }
      const classesStartDate = profile?.classesStartDate || DEFAULT_CLASSES_START_DATE;
      if (date < classesStartDate) {
        throw new Error(`Classes start from ${classesStartDate}. Dates before semester start cannot be logged.`);
      }
      const dayOfWeekIdx = new Date(`${date}T12:00:00`).getDay();
      if (dayOfWeekIdx === 0 || dayOfWeekIdx === 6) {
        throw new Error('Saturday and Sunday are weekend off days and are excluded from attendance.');
      }
      if (holidays.some((h) => h.date === date)) {
        throw new Error('This date is marked as a holiday. Remove the holiday status to log lectures.');
      }
      const cleanSlotKey = slotKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48) || 'daily';
      const logId = `${date}_${subject.id}_${cleanSlotKey}`.slice(0, 128);
      const logRef = doc(db, 'students', uid, 'attendanceLogs', logId);
      const subjectRef = doc(db, 'students', uid, 'subjects', subject.id);

      const getAttendedDelta = (s: AttendanceLogStatus | null) => (s === 'PRESENT' ? 1 : 0);
      const getTotalDelta = (s: AttendanceLogStatus | null) =>
        s === 'PRESENT' || s === 'ABSENT' ? 1 : 0;

      try {
        await runTransaction(db, async (tx) => {
          const [logSnap, subSnap] = await Promise.all([tx.get(logRef), tx.get(subjectRef)]);
          if (!subSnap.exists()) {
            throw new Error('Subject record not found.');
          }
          const oldStatus = logSnap.exists()
            ? ((logSnap.data() as { status: AttendanceLogStatus }).status ?? null)
            : null;
          if (oldStatus === nextStatus) return;

          const subData = subSnap.data() as { attendedClasses: number; totalClasses: number };
          const dAttended = getAttendedDelta(nextStatus) - getAttendedDelta(oldStatus);
          const dTotal = getTotalDelta(nextStatus) - getTotalDelta(oldStatus);

          const nextTotal = Math.min(500, Math.max(0, subData.totalClasses + dTotal));
          const nextAttended = Math.min(
            nextTotal,
            Math.max(0, subData.attendedClasses + dAttended)
          );

          tx.update(subjectRef, {
            attendedClasses: nextAttended,
            totalClasses: nextTotal,
            updatedAt: serverTimestamp(),
          });

          if (!logSnap.exists()) {
            tx.set(logRef, {
              ownerId: uid,
              subjectId: subject.id,
              subjectName: subject.name.slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
              subjectCode: subject.code.slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
              date,
              slotKey: cleanSlotKey,
              status: nextStatus,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(logRef, {
              status: nextStatus,
              updatedAt: serverTimestamp(),
            });
          }
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `students/${uid}/attendanceLogs/${logId}`);
      }
    },
    [uid, holidays, profile?.classesStartDate]
  );

  const deleteAttendanceLog = useCallback(
    async (log: AttendanceLog) => {
      if (!uid) return;
      const logRef = doc(db, 'students', uid, 'attendanceLogs', log.id);
      const subjectRef = doc(db, 'students', uid, 'subjects', log.subjectId);

      const dAttended = log.status === 'PRESENT' ? -1 : 0;
      const dTotal = log.status === 'PRESENT' || log.status === 'ABSENT' ? -1 : 0;

      try {
        await runTransaction(db, async (tx) => {
          const [logSnap, subSnap] = await Promise.all([tx.get(logRef), tx.get(subjectRef)]);
          if (!logSnap.exists()) return;

          if (subSnap.exists() && (dAttended !== 0 || dTotal !== 0)) {
            const subData = subSnap.data() as { attendedClasses: number; totalClasses: number };
            const nextTotal = Math.min(500, Math.max(0, subData.totalClasses + dTotal));
            const nextAttended = Math.min(
              nextTotal,
              Math.max(0, subData.attendedClasses + dAttended)
            );
            tx.update(subjectRef, {
              attendedClasses: nextAttended,
              totalClasses: nextTotal,
              updatedAt: serverTimestamp(),
            });
          }

          tx.delete(logRef);
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `students/${uid}/attendanceLogs/${log.id}`);
      }
    },
    [uid]
  );

  const markDayHoliday = useCallback(
    async (date: string, reason = 'College Holiday / Chutti') => {
      if (!uid) return;
      if (!FIELD_LIMITS.DATE_REGEX.test(date)) {
        throw new Error('Date must be in YYYY-MM-DD format.');
      }
      const cleanReason = reason.trim().slice(0, 120) || 'College Holiday';
      const holidayRef = doc(db, 'students', uid, 'holidays', date);
      const logsOnDate = attendanceLogs.filter((l) => l.date === date);
      const uniqueSubjectIds = Array.from(new Set(logsOnDate.map((l) => l.subjectId)));

      try {
        if (logsOnDate.length === 0) {
          if (!holidays.some((h) => h.date === date)) {
            await setDoc(holidayRef, {
              ownerId: uid,
              date,
              reason: cleanReason,
              createdAt: serverTimestamp(),
            });
          }
          return;
        }

        await runTransaction(db, async (tx) => {
          const logRefs = logsOnDate.map((l) => doc(db, 'students', uid, 'attendanceLogs', l.id));
          const subjectRefs = uniqueSubjectIds.map((id) => doc(db, 'students', uid, 'subjects', id));

          const [holidaySnap, logSnaps, subSnaps] = await Promise.all([
            tx.get(holidayRef),
            Promise.all(logRefs.map((ref) => tx.get(ref))),
            Promise.all(subjectRefs.map((ref) => tx.get(ref))),
          ]);

          const deltaBySubject = new Map<string, { attended: number; total: number }>();
          for (const logSnap of logSnaps) {
            if (!logSnap.exists()) continue;
            const data = logSnap.data() as { subjectId: string; status: AttendanceLogStatus };
            const prev = deltaBySubject.get(data.subjectId) ?? { attended: 0, total: 0 };
            if (data.status === 'PRESENT') {
              prev.attended -= 1;
              prev.total -= 1;
            } else if (data.status === 'ABSENT') {
              prev.total -= 1;
            }
            deltaBySubject.set(data.subjectId, prev);
          }

          subSnaps.forEach((subSnap, idx) => {
            if (!subSnap.exists()) return;
            const subId = uniqueSubjectIds[idx];
            const delta = deltaBySubject.get(subId);
            if (!delta || (delta.attended === 0 && delta.total === 0)) return;
            const subData = subSnap.data() as { attendedClasses: number; totalClasses: number };
            const nextTotal = Math.min(500, Math.max(0, subData.totalClasses + delta.total));
            const nextAttended = Math.min(
              nextTotal,
              Math.max(0, subData.attendedClasses + delta.attended)
            );
            tx.update(subjectRefs[idx], {
              attendedClasses: nextAttended,
              totalClasses: nextTotal,
              updatedAt: serverTimestamp(),
            });
          });

          logSnaps.forEach((logSnap, idx) => {
            if (logSnap.exists()) {
              tx.delete(logRefs[idx]);
            }
          });

          if (!holidaySnap.exists()) {
            tx.set(holidayRef, {
              ownerId: uid,
              date,
              reason: cleanReason,
              createdAt: serverTimestamp(),
            });
          }
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `students/${uid}/holidays/${date}`);
      }
    },
    [uid, attendanceLogs, holidays]
  );

  const updateHolidayReason = useCallback(
    async (date: string, reason: string) => {
      if (!uid) return;
      if (!FIELD_LIMITS.DATE_REGEX.test(date)) {
        throw new Error('Date must be in YYYY-MM-DD format.');
      }
      const cleanReason = reason.trim().slice(0, 120) || 'College Holiday';
      const path = `students/${uid}/holidays/${date}`;
      try {
        await updateDoc(doc(db, 'students', uid, 'holidays', date), {
          reason: cleanReason,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    [uid]
  );

  const removeDayHoliday = useCallback(
    async (date: string) => {
      if (!uid) return;
      if (!FIELD_LIMITS.DATE_REGEX.test(date)) {
        throw new Error('Date must be in YYYY-MM-DD format.');
      }
      const path = `students/${uid}/holidays/${date}`;
      try {
        await deleteDoc(doc(db, 'students', uid, 'holidays', date));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  return {
    loading,
    seeding,
    presetBusy,
    isPresetPublisher,
    isPresetRecipient,
    sharedPresetInfo,
    profile,
    subjects,
    timetable,
    assignments,
    exams,
    notes,
    roadmap,
    notifications,
    aiChats,
    attendanceLogs,
    holidays,
    loadStarterWorkspace,
    publishDefaultForRecipient,
    applySharedDefault,
    updateProfile,
    updateStudentGender,
    addSubject,
    markSubjectAttendance,
    updateSubjectDetails,
    deleteSubject,
    addTimetableSlot,
    updateTimetableSlot,
    deleteTimetableSlot,
    addAssignment,
    updateAssignment,
    attachFileToAssignment,
    updateAssignmentStatus,
    deleteAssignment,
    addExam,
    updateExam,
    updateExamPrepared,
    deleteExam,
    addNote,
    updateNote,
    attachFileToNote,
    deleteNote,
    resolveAttachmentBlob,
    addRoadmapMilestone,
    updateRoadmapMilestone,
    updateMilestoneStatus,
    deleteRoadmapMilestone,
    createNotification,
    updateNotification,
    markNotificationRead,
    deleteNotification,
    saveAiChatMessage,
    deleteAiChatMessage,
    logDailyAttendance,
    deleteAttendanceLog,
    markDayHoliday,
    updateHolidayReason,
    removeDayHoliday,
  };
}
