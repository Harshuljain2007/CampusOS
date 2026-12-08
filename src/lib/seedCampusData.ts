import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_CLASSES_START_DATE,
  FIELD_LIMITS,
  SHARED_PRESET_CONFIG,
  SharedPresetInfo,
  StudentProfile,
  Subject,
  TimetableSlot,
} from '../types/campus';

export async function ensureStudentProfile(user: User): Promise<StudentProfile> {
  const ref = doc(db, 'students', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as StudentProfile;
    }

    const newProfile = {
      uid: user.uid,
      displayName: (user.displayName || user.email?.split('@')[0] || 'AI & DS Student').slice(0, 80),
      email: (user.email || '').slice(0, 120),
      branch: 'B.Tech AI & Data Science',
      semester: 5,
      rollNumber: 'AIDS-2024-042',
      gender: 'MALE' as const,
      targetAttendance: 75,
      currentCgpa: 8.64,
      notificationsEnabled: true,
      examAlertsEnabled: true,
      attendanceAlertsEnabled: true,
      seededDemo: false,
      classesStartDate: DEFAULT_CLASSES_START_DATE,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    const createdSnap = await getDoc(ref);
    return (createdSnap.exists() ? createdSnap.data() : newProfile) as StudentProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${user.uid}`);
  }
}

function futureIsoDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export async function seedBTechStarterWorkspace(uid: string): Promise<void> {
  const studentRef = doc(db, 'students', uid);

  try {
    const snap = await getDoc(studentRef);
    if (snap.exists() && (snap.data() as StudentProfile).seededDemo) {
      return;
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    const subjects = [
      {
        id: 'sub_ml',
        code: 'CS301',
        name: 'Machine Learning',
        faculty: 'Dr. A. Kulkarni',
        credits: 4,
        attendedClasses: 28,
        totalClasses: 34,
        targetPercentage: 75,
        colorHex: '#2563EB',
        gradePoint: 9.0,
      },
      {
        id: 'sub_dl',
        code: 'AI302',
        name: 'Deep Learning & Neural Nets',
        faculty: 'Prof. S. Iyer',
        credits: 4,
        attendedClasses: 21,
        totalClasses: 30,
        targetPercentage: 75,
        colorHex: '#0F172A',
        gradePoint: 8.5,
      },
      {
        id: 'sub_dsa',
        code: 'CS204',
        name: 'Data Structures & Algorithms',
        faculty: 'Dr. R. Deshmukh',
        credits: 4,
        attendedClasses: 32,
        totalClasses: 36,
        targetPercentage: 75,
        colorHex: '#0284C7',
        gradePoint: 9.5,
      },
      {
        id: 'sub_dbms',
        code: 'DS305',
        name: 'Database & Vector Systems',
        faculty: 'Prof. M. Nair',
        credits: 3,
        attendedClasses: 24,
        totalClasses: 29,
        targetPercentage: 75,
        colorHex: '#1D4ED8',
        gradePoint: 8.8,
      },
      {
        id: 'sub_prob',
        code: 'MA301',
        name: 'Probability & Linear Algebra',
        faculty: 'Dr. V. Sharma',
        credits: 3,
        attendedClasses: 22,
        totalClasses: 28,
        targetPercentage: 75,
        colorHex: '#334155',
        gradePoint: 8.2,
      },
    ];

    for (const s of subjects) {
      const ref = doc(collection(db, 'students', uid, 'subjects'), s.id);
      batch.set(ref, {
        ownerId: uid,
        code: s.code,
        name: s.name,
        faculty: s.faculty,
        credits: s.credits,
        attendedClasses: s.attendedClasses,
        totalClasses: s.totalClasses,
        targetPercentage: s.targetPercentage,
        colorHex: s.colorHex,
        gradePoint: s.gradePoint,
        createdAt: now,
        updatedAt: now,
      });
    }

    const timetable = [
      { id: 'tt_mon_1', subjectId: 'sub_ml', subjectName: 'Machine Learning', subjectCode: 'CS301', dayOfWeek: 'MON', startTime: '09:00', endTime: '10:00', room: 'LH-204', slotType: 'LECTURE' },
      { id: 'tt_mon_2', subjectId: 'sub_dl', subjectName: 'Deep Learning & Neural Nets', subjectCode: 'AI302', dayOfWeek: 'MON', startTime: '10:15', endTime: '11:15', room: 'AI-Lab 1', slotType: 'LAB' },
      { id: 'tt_tue_1', subjectId: 'sub_dsa', subjectName: 'Data Structures & Algorithms', subjectCode: 'CS204', dayOfWeek: 'TUE', startTime: '09:00', endTime: '10:00', room: 'LH-102', slotType: 'LECTURE' },
      { id: 'tt_tue_2', subjectId: 'sub_prob', subjectName: 'Probability & Linear Algebra', subjectCode: 'MA301', dayOfWeek: 'TUE', startTime: '11:30', endTime: '12:30', room: 'LH-301', slotType: 'TUTORIAL' },
      { id: 'tt_wed_1', subjectId: 'sub_dbms', subjectName: 'Database & Vector Systems', subjectCode: 'DS305', dayOfWeek: 'WED', startTime: '10:00', endTime: '11:00', room: 'LH-204', slotType: 'LECTURE' },
      { id: 'tt_thu_1', subjectId: 'sub_ml', subjectName: 'Machine Learning', subjectCode: 'CS301', dayOfWeek: 'THU', startTime: '14:00', endTime: '16:00', room: 'DS-Lab 2', slotType: 'LAB' },
      { id: 'tt_fri_1', subjectId: 'sub_dl', subjectName: 'Deep Learning & Neural Nets', subjectCode: 'AI302', dayOfWeek: 'FRI', startTime: '09:30', endTime: '10:30', room: 'LH-208', slotType: 'LECTURE' },
    ];

    for (const slot of timetable) {
      const ref = doc(collection(db, 'students', uid, 'timetable'), slot.id);
      batch.set(ref, {
        ownerId: uid,
        ...slot,
        createdAt: now,
        updatedAt: now,
      });
    }

    const assignments = [
      {
        id: 'asg_1',
        subjectId: 'sub_ml',
        subjectName: 'Machine Learning',
        title: 'Gradient Boosting & Hyperparameter Tuning Lab',
        description: 'Compare XGBoost and LightGBM with 5-fold cross-validation on tabular churn dataset.',
        dueDate: futureIsoDate(3),
        priority: 'HIGH',
        status: 'IN_PROGRESS',
      },
      {
        id: 'asg_2',
        subjectId: 'sub_dl',
        subjectName: 'Deep Learning & Neural Nets',
        title: 'Implement Multi-Head Self-Attention in PyTorch',
        description: 'Build scaled dot-product attention block from scratch and verify tensor shapes.',
        dueDate: futureIsoDate(6),
        priority: 'HIGH',
        status: 'PENDING',
      },
      {
        id: 'asg_3',
        subjectId: 'sub_dbms',
        subjectName: 'Database & Vector Systems',
        title: 'B+ Tree Indexing & Query Execution Plan Report',
        description: 'Benchmark EXPLAIN ANALYZE queries on 100k synthetic student records.',
        dueDate: futureIsoDate(10),
        priority: 'MEDIUM',
        status: 'PENDING',
      },
    ];

    for (const a of assignments) {
      const ref = doc(collection(db, 'students', uid, 'assignments'), a.id);
      batch.set(ref, {
        ownerId: uid,
        ...a,
        createdAt: now,
        updatedAt: now,
      });
    }

    const exams = [
      {
        id: 'exm_1',
        subjectId: 'sub_dl',
        subjectName: 'Deep Learning & Neural Nets',
        title: 'Mid-Semester Examination',
        examType: 'MID_SEM',
        examDate: futureIsoDate(9),
        examTime: '10:00 AM',
        venue: 'Main Block Hall B',
        syllabus: 'Backpropagation, CNN architectures, ResNet skip connections, BatchNorm, Adam optimizer.',
        preparedPercent: 62,
      },
      {
        id: 'exm_2',
        subjectId: 'sub_prob',
        subjectName: 'Probability & Linear Algebra',
        title: 'Eigenvalues & Markov Chains Quiz',
        examType: 'QUIZ',
        examDate: futureIsoDate(4),
        examTime: '02:00 PM',
        venue: 'LH-301',
        syllabus: 'SVD decomposition, PCA covariance matrix, Bayes theorem, Gaussian distributions.',
        preparedPercent: 78,
      },
    ];

    for (const ex of exams) {
      const ref = doc(collection(db, 'students', uid, 'exams'), ex.id);
      batch.set(ref, {
        ownerId: uid,
        ...ex,
        createdAt: now,
        updatedAt: now,
      });
    }

    const notes = [
      {
        id: 'note_1',
        subjectId: 'sub_ml',
        subjectName: 'Machine Learning',
        title: 'Bias-Variance Tradeoff & Regularization Summary',
        content: 'L1 (Lasso) induces sparsity by penalizing |w|. L2 (Ridge) shrinks correlated weights proportionally. Cross-validation estimates generalization error reliably when k=5 or 10.',
        resourceUrl: 'https://scikit-learn.org/stable/modules/cross_validation.html',
        materialType: 'NOTE',
      },
      {
        id: 'note_2',
        subjectId: 'sub_dl',
        subjectName: 'Deep Learning & Neural Nets',
        title: 'Attention Is All You Need — Key Equations',
        content: 'Attention(Q, K, V) = softmax((Q K^T) / sqrt(d_k)) V. Dividing by sqrt(d_k) prevents dot-product magnitudes from pushing softmax into vanishing gradient regions.',
        resourceUrl: 'https://arxiv.org/abs/1706.03762',
        materialType: 'PAPER',
      },
    ];

    for (const n of notes) {
      const ref = doc(collection(db, 'students', uid, 'notes'), n.id);
      batch.set(ref, {
        ownerId: uid,
        ...n,
        createdAt: now,
        updatedAt: now,
      });
    }

    const roadmap = [
      {
        id: 'rm_1',
        phase: 'Phase 1 · Foundations',
        title: 'Python, NumPy, Pandas & Linear Algebra',
        description: 'Vectorized array operations, matrix calculus, probability distributions, and exploratory data analysis.',
        orderIndex: 1,
        status: 'COMPLETED',
        skills: ['Python', 'NumPy', 'Pandas', 'Linear Algebra'],
      },
      {
        id: 'rm_2',
        phase: 'Phase 2 · Core ML',
        title: 'Supervised & Unsupervised Learning',
        description: 'Regression, decision trees, gradient boosting, SVMs, clustering, and rigorous model evaluation.',
        orderIndex: 2,
        status: 'COMPLETED',
        skills: ['Scikit-Learn', 'XGBoost', 'Cross-Validation'],
      },
      {
        id: 'rm_3',
        phase: 'Phase 3 · Deep Learning',
        title: 'Neural Networks, CNNs & Transformers',
        description: 'Autograd in PyTorch, computer vision backbones, sequence modeling, and attention mechanisms.',
        orderIndex: 3,
        status: 'IN_PROGRESS',
        skills: ['PyTorch', 'Transformers', 'CNN'],
      },
      {
        id: 'rm_4',
        phase: 'Phase 4 · Production AI',
        title: 'RAG Systems, Vector DBs & MLOps',
        description: 'Embedding pipelines, retrieval evaluation, FastAPI inference serving, and model monitoring.',
        orderIndex: 4,
        status: 'NOT_STARTED',
        skills: ['FastAPI', 'Docker', 'Embeddings', 'Eval'],
      },
    ];

    for (const r of roadmap) {
      const ref = doc(collection(db, 'students', uid, 'roadmap'), r.id);
      batch.set(ref, {
        ownerId: uid,
        ...r,
        createdAt: now,
        updatedAt: now,
      });
    }

    const notifRef = doc(collection(db, 'students', uid, 'notifications'), 'notif_dl_alert');
    batch.set(notifRef, {
      ownerId: uid,
      title: 'Attendance Alert: Deep Learning & Neural Nets',
      message: 'Current attendance is 70.0% (21/30). Attend the next 5 classes consecutively to cross 75%.',
      category: 'ATTENDANCE',
      isRead: false,
      createdAt: now,
      updatedAt: now,
    });

    await batch.commit();

    await updateDoc(studentRef, {
      seededDemo: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${uid}`);
  }
}

export async function fetchSharedPresetInfo(): Promise<SharedPresetInfo | null> {
  const path = `sharedPresets/${SHARED_PRESET_CONFIG.PRESET_ID}`;
  try {
    const snap = await getDoc(doc(db, 'sharedPresets', SHARED_PRESET_CONFIG.PRESET_ID));
    if (!snap.exists()) return null;
    return {
      id: snap.id,
      ...(snap.data() as Omit<SharedPresetInfo, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function publishSharedDefaultPreset(
  user: User,
  profile: StudentProfile | null,
  subjects: Subject[],
  timetable: TimetableSlot[]
): Promise<SharedPresetInfo> {
  const email = user.email?.toLowerCase() ?? '';
  if (email !== SHARED_PRESET_CONFIG.PUBLISHER_EMAIL) {
    throw new Error(`Only ${SHARED_PRESET_CONFIG.PUBLISHER_EMAIL} can publish this default preset.`);
  }
  if (subjects.length === 0) {
    throw new Error('Add at least one course before publishing as default.');
  }

  const presetId = SHARED_PRESET_CONFIG.PRESET_ID;
  const presetRef = doc(db, 'sharedPresets', presetId);
  const validSubjects = subjects.slice(0, 30);
  const validSlots = timetable
    .filter(
      (slot) =>
        ['MON', 'TUE', 'WED', 'THU', 'FRI'].includes(slot.dayOfWeek) &&
        FIELD_LIMITS.TIME_REGEX.test(slot.startTime) &&
        FIELD_LIMITS.TIME_REGEX.test(slot.endTime)
    )
    .slice(0, 60);

  const classesStartDate =
    profile?.classesStartDate && FIELD_LIMITS.DATE_REGEX.test(profile.classesStartDate)
      ? profile.classesStartDate
      : DEFAULT_CLASSES_START_DATE;
  const branch = (profile?.branch || 'B.Tech AI & Data Science').trim().slice(0, FIELD_LIMITS.BRANCH_MAX);
  const semester = Math.min(8, Math.max(1, Math.round(profile?.semester ?? 5)));
  const targetAttendance = Math.min(100, Math.max(50, Number(profile?.targetAttendance ?? 75)));

  try {
    const existingPresetSnap = await getDoc(presetRef);
    if (!existingPresetSnap.exists()) {
      await setDoc(presetRef, {
        publisherUid: user.uid,
        publisherEmail: SHARED_PRESET_CONFIG.PUBLISHER_EMAIL,
        targetEmail: SHARED_PRESET_CONFIG.RECIPIENT_EMAIL,
        classesStartDate,
        branch,
        semester,
        targetAttendance,
        subjectCount: validSubjects.length,
        slotCount: validSlots.length,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(presetRef, {
        classesStartDate,
        branch,
        semester,
        targetAttendance,
        subjectCount: validSubjects.length,
        slotCount: validSlots.length,
        updatedAt: serverTimestamp(),
      });
    }

    const [existingSubsSnap, existingSlotsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'sharedPresets', presetId, 'subjects'),
          where('publisherEmail', '==', SHARED_PRESET_CONFIG.PUBLISHER_EMAIL),
          where('targetEmail', '==', SHARED_PRESET_CONFIG.RECIPIENT_EMAIL)
        )
      ),
      getDocs(
        query(
          collection(db, 'sharedPresets', presetId, 'timetable'),
          where('publisherEmail', '==', SHARED_PRESET_CONFIG.PUBLISHER_EMAIL),
          where('targetEmail', '==', SHARED_PRESET_CONFIG.RECIPIENT_EMAIL)
        )
      ),
    ]);

    const existingSubIds = new Set(existingSubsSnap.docs.map((d) => d.id));
    const existingSlotIds = new Set(existingSlotsSnap.docs.map((d) => d.id));
    const nextSubIds = new Set(validSubjects.map((s) => s.id));
    const nextSlotIds = new Set(validSlots.map((s) => s.id));

    const batch = writeBatch(db);
    const now = serverTimestamp();

    for (const docSnap of existingSubsSnap.docs) {
      if (!nextSubIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
      }
    }

    for (const docSnap of existingSlotsSnap.docs) {
      if (!nextSlotIds.has(docSnap.id)) {
        batch.delete(docSnap.ref);
      }
    }

    for (const s of validSubjects) {
      const ref = doc(db, 'sharedPresets', presetId, 'subjects', s.id);
      const payload = {
        code: s.code.trim().toUpperCase().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
        name: s.name.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        faculty: s.faculty.trim().slice(0, FIELD_LIMITS.FACULTY_MAX),
        credits: Math.min(6, Math.max(1, Number(s.credits) || 3)),
        targetPercentage: Math.min(100, Math.max(50, Number(s.targetPercentage) || 75)),
        colorHex: FIELD_LIMITS.HEX_REGEX.test(s.colorHex) ? s.colorHex : '#2563EB',
        gradePoint: Math.min(10, Math.max(0, Number(s.gradePoint) || 8.5)),
        updatedAt: now,
      };
      if (existingSubIds.has(s.id)) {
        batch.update(ref, payload);
      } else {
        batch.set(ref, {
          publisherUid: user.uid,
          publisherEmail: SHARED_PRESET_CONFIG.PUBLISHER_EMAIL,
          targetEmail: SHARED_PRESET_CONFIG.RECIPIENT_EMAIL,
          ...payload,
          createdAt: now,
        });
      }
    }

    for (const slot of validSlots) {
      const ref = doc(db, 'sharedPresets', presetId, 'timetable', slot.id);
      const payload = {
        subjectId: slot.subjectId,
        subjectName: slot.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        subjectCode: slot.subjectCode.trim().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
        dayOfWeek: slot.dayOfWeek,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room.trim().slice(0, FIELD_LIMITS.ROOM_MAX),
        slotType: slot.slotType,
        updatedAt: now,
      };
      if (existingSlotIds.has(slot.id)) {
        batch.update(ref, payload);
      } else {
        batch.set(ref, {
          publisherUid: user.uid,
          publisherEmail: SHARED_PRESET_CONFIG.PUBLISHER_EMAIL,
          targetEmail: SHARED_PRESET_CONFIG.RECIPIENT_EMAIL,
          ...payload,
          createdAt: now,
        });
      }
    }

    await batch.commit();

    const updatedSnap = await getDoc(presetRef);
    return {
      id: updatedSnap.id,
      ...(updatedSnap.data() as Omit<SharedPresetInfo, 'id'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `sharedPresets/${presetId}`);
  }
}

export async function applySharedDefaultPreset(
  uid: string,
  userEmail: string | null | undefined
): Promise<{
  applied: boolean;
  addedSubjects: number;
  addedSlots: number;
}> {
  if ((userEmail?.toLowerCase() ?? '') !== SHARED_PRESET_CONFIG.RECIPIENT_EMAIL) {
    return { applied: false, addedSubjects: 0, addedSlots: 0 };
  }

  const presetId = SHARED_PRESET_CONFIG.PRESET_ID;
  const presetRef = doc(db, 'sharedPresets', presetId);

  try {
    const presetSnap = await getDoc(presetRef);
    if (!presetSnap.exists()) {
      return { applied: false, addedSubjects: 0, addedSlots: 0 };
    }
    const presetData = presetSnap.data() as Omit<SharedPresetInfo, 'id'>;

    const [presetSubsSnap, presetSlotsSnap, studentSubsSnap, studentSlotsSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'sharedPresets', presetId, 'subjects'),
          where('publisherEmail', '==', SHARED_PRESET_CONFIG.PUBLISHER_EMAIL),
          where('targetEmail', '==', SHARED_PRESET_CONFIG.RECIPIENT_EMAIL)
        )
      ),
      getDocs(
        query(
          collection(db, 'sharedPresets', presetId, 'timetable'),
          where('publisherEmail', '==', SHARED_PRESET_CONFIG.PUBLISHER_EMAIL),
          where('targetEmail', '==', SHARED_PRESET_CONFIG.RECIPIENT_EMAIL)
        )
      ),
      getDocs(query(collection(db, 'students', uid, 'subjects'), where('ownerId', '==', uid))),
      getDocs(query(collection(db, 'students', uid, 'timetable'), where('ownerId', '==', uid))),
    ]);

    if (presetSubsSnap.empty && presetSlotsSnap.empty) {
      return { applied: false, addedSubjects: 0, addedSlots: 0 };
    }

    const existingSubsById = new Map<string, Subject>();
    const existingSubsByCode = new Map<string, Subject>();
    for (const d of studentSubsSnap.docs) {
      const sub = { id: d.id, ...(d.data() as Omit<Subject, 'id'>) };
      existingSubsById.set(sub.id, sub);
      existingSubsByCode.set(sub.code.trim().toUpperCase(), sub);
    }

    const existingSlotIds = new Set(studentSlotsSnap.docs.map((d) => d.id));
    const existingSlotSignatures = new Set(
      studentSlotsSnap.docs.map((d) => {
        const s = d.data() as Omit<TimetableSlot, 'id'>;
        return `${s.dayOfWeek}|${s.startTime}|${s.endTime}|${s.subjectCode.trim().toUpperCase()}`;
      })
    );

    const subjectIdMap = new Map<string, string>();
    const batch = writeBatch(db);
    const now = serverTimestamp();
    let addedSubjects = 0;
    let addedSlots = 0;

    for (const d of presetSubsSnap.docs) {
      const data = d.data() as {
        code: string;
        name: string;
        faculty: string;
        credits: number;
        targetPercentage: number;
        colorHex: string;
        gradePoint: number;
      };
      const normCode = data.code.trim().toUpperCase();
      const matched = existingSubsById.get(d.id) ?? existingSubsByCode.get(normCode);
      if (matched) {
        subjectIdMap.set(d.id, matched.id);
        continue;
      }

      const targetRef = doc(db, 'students', uid, 'subjects', d.id);
      subjectIdMap.set(d.id, d.id);
      batch.set(targetRef, {
        ownerId: uid,
        code: normCode.slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
        name: data.name.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        faculty: data.faculty.trim().slice(0, FIELD_LIMITS.FACULTY_MAX),
        credits: Math.min(6, Math.max(1, Number(data.credits) || 3)),
        attendedClasses: 0,
        totalClasses: 0,
        targetPercentage: Math.min(100, Math.max(50, Number(data.targetPercentage) || 75)),
        colorHex: FIELD_LIMITS.HEX_REGEX.test(data.colorHex) ? data.colorHex : '#2563EB',
        gradePoint: Math.min(10, Math.max(0, Number(data.gradePoint) || 8.5)),
        createdAt: now,
        updatedAt: now,
      });
      addedSubjects += 1;
    }

    for (const d of presetSlotsSnap.docs) {
      const data = d.data() as {
        subjectId: string;
        subjectName: string;
        subjectCode: string;
        dayOfWeek: TimetableSlot['dayOfWeek'];
        startTime: string;
        endTime: string;
        room: string;
        slotType: TimetableSlot['slotType'];
      };
      const sig = `${data.dayOfWeek}|${data.startTime}|${data.endTime}|${data.subjectCode.trim().toUpperCase()}`;
      if (existingSlotIds.has(d.id) || existingSlotSignatures.has(sig)) {
        continue;
      }

      const mappedSubjectId = subjectIdMap.get(data.subjectId) ?? data.subjectId;
      const targetRef = doc(db, 'students', uid, 'timetable', d.id);
      batch.set(targetRef, {
        ownerId: uid,
        subjectId: mappedSubjectId,
        subjectName: data.subjectName.trim().slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        subjectCode: data.subjectCode.trim().slice(0, FIELD_LIMITS.SUBJECT_CODE_MAX),
        dayOfWeek: data.dayOfWeek,
        startTime: data.startTime,
        endTime: data.endTime,
        room: data.room.trim().slice(0, FIELD_LIMITS.ROOM_MAX),
        slotType: data.slotType,
        createdAt: now,
        updatedAt: now,
      });
      addedSlots += 1;
    }

    if (addedSubjects > 0 || addedSlots > 0) {
      await batch.commit();
    }

    await updateDoc(doc(db, 'students', uid), {
      branch: presetData.branch || 'B.Tech AI & Data Science',
      semester: presetData.semester || 5,
      targetAttendance: presetData.targetAttendance || 75,
      classesStartDate: presetData.classesStartDate || DEFAULT_CLASSES_START_DATE,
      seededDemo: true,
      updatedAt: serverTimestamp(),
    });

    return { applied: true, addedSubjects, addedSlots };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `students/${uid}`);
  }
}
