import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  Unsubscribe,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CloudAlliance,
  CloudBattleReport,
  CloudChatChannel,
  CloudChatMessage,
  CloudEmpireSummary,
  CitySaveState,
} from '../types/game';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

const QUERY_FLOOR_TS = Timestamp.fromDate(new Date('2025-01-01T00:00:00Z'));

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();

export function subscribeAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function stripUndefined<T>(val: T): T {
  if (Array.isArray(val)) {
    return val.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (val !== null && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return val;
}

function clip(str: string, maxLen: number, fallback = 'قائد'): string {
  const trimmed = (str || '').trim();
  return (trimmed || fallback).slice(0, maxLen);
}

export async function saveEmpireToCloud(
  user: User,
  saveState: CitySaveState,
  militaryPower: number,
): Promise<void> {
  if (!user.emailVerified) return;
  const userPath = `users/${user.uid}`;
  const empirePath = `empires/${user.uid}`;
  const displayName = clip(user.displayName || 'القائد الأعلى', 60);
  const empireName = clip(saveState.empireName, 60, 'إمبراطورية الأمل');

  try {
    await setDoc(doc(db, 'users', user.uid), {
      ownerUid: user.uid,
      displayName,
      empireName,
      saveSnapshot: stripUndefined(saveState) as unknown as Record<string, unknown>,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  try {
    await setDoc(doc(db, 'empires', user.uid), {
      ownerUid: user.uid,
      empireName,
      commanderName: displayName,
      cityLevel: Math.max(1, Math.min(100, Math.round(saveState.cityLevel || 1))),
      population: Math.max(0, Math.round(saveState.population || 0)),
      militaryPower: Math.max(0, Math.round(militaryPower || 0)),
      aggressionScore: Math.max(0, Math.min(100, Math.round(saveState.military?.aggressionScore || 0))),
      allianceId: clip(saveState.military?.allianceId || '', 64, ''),
      allianceTag: clip(saveState.military?.allianceTag || '', 12, ''),
      visibility: 'public',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, empirePath);
  }
}

export async function loadEmpireFromCloud(user: User): Promise<CitySaveState | null> {
  if (!user.emailVerified) return null;
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (data && data.saveSnapshot && typeof data.saveSnapshot === 'object') {
      return data.saveSnapshot as CitySaveState;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeGlobalChat(
  onData: (messages: CloudChatMessage[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'global_chat';
  const q = query(
    collection(db, path),
    where('createdAt', '>=', QUERY_FLOOR_TS),
    orderBy('createdAt', 'desc'),
    limit(50),
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: CloudChatMessage[] = snap.docs.map((d) => {
        const data = d.data();
        const ts = data.createdAt as Timestamp | null;
        return {
          id: d.id,
          senderUid: String(data.senderUid || ''),
          senderName: String(data.senderName || 'قائد'),
          empireName: String(data.empireName || 'إمبراطورية'),
          allianceTag: String(data.allianceTag || ''),
          channel: (data.channel as CloudChatChannel) || 'world',
          text: String(data.text || ''),
          createdAtMs: ts ? ts.toMillis() : Date.now(),
        };
      });
      onData(list.reverse());
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, path);
    },
  );
}

export async function sendGlobalChatMessage(
  user: User,
  empireName: string,
  allianceTag: string,
  channel: CloudChatChannel,
  text: string,
): Promise<void> {
  const cleanText = text.trim().slice(0, 280);
  if (!cleanText) return;
  const path = 'global_chat';
  try {
    await addDoc(collection(db, path), {
      senderUid: user.uid,
      senderName: clip(user.displayName || 'القائد الأعلى', 60),
      empireName: clip(empireName, 60, 'إمبراطورية الأمل'),
      allianceTag: (allianceTag || '').slice(0, 12),
      channel,
      text: cleanText,
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchPublicEmpires(currentUid: string): Promise<CloudEmpireSummary[]> {
  const path = 'empires';
  try {
    const q = query(
      collection(db, path),
      where('updatedAt', '>=', QUERY_FLOOR_TS),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ts = data.updatedAt as Timestamp | null;
        return {
          ownerUid: String(data.ownerUid || d.id),
          empireName: String(data.empireName || ''),
          commanderName: String(data.commanderName || ''),
          cityLevel: Number(data.cityLevel || 1),
          population: Number(data.population || 0),
          militaryPower: Number(data.militaryPower || 0),
          aggressionScore: Number(data.aggressionScore || 0),
          allianceId: String(data.allianceId || ''),
          allianceTag: String(data.allianceTag || ''),
          updatedAtMs: ts ? ts.toMillis() : Date.now(),
        };
      })
      .filter((e) => e.ownerUid !== currentUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAlliances(): Promise<CloudAlliance[]> {
  const path = 'alliances';
  try {
    const q = query(
      collection(db, path),
      where('createdAt', '>=', QUERY_FLOOR_TS),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        leaderUid: String(data.leaderUid || ''),
        name: String(data.name || ''),
        tag: String(data.tag || ''),
        doctrine: (data.doctrine as CloudAlliance['doctrine']) || 'defense',
        memberCount: Number(data.memberCount || 1),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAllianceInCloud(
  user: User,
  empireName: string,
  name: string,
  tag: string,
  doctrine: CloudAlliance['doctrine'],
): Promise<CloudAlliance> {
  const path = 'alliances';
  const cleanName = clip(name, 50, 'تحالف النخبة');
  const cleanTag = clip(tag.toUpperCase().replace(/[^A-Z0-9\u0600-\u06FF_-]/g, ''), 8, 'EMPR');
  try {
    const ref = await addDoc(collection(db, path), {
      leaderUid: user.uid,
      name: cleanName,
      tag: cleanTag.length >= 2 ? cleanTag : 'ALLY',
      doctrine,
      memberCount: 1,
      visibility: 'public',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'alliances', ref.id, 'members', user.uid), {
      memberUid: user.uid,
      empireName: clip(empireName, 60),
      role: 'leader',
      joinedAt: serverTimestamp(),
    });
    return {
      id: ref.id,
      leaderUid: user.uid,
      name: cleanName,
      tag: cleanTag.length >= 2 ? cleanTag : 'ALLY',
      doctrine,
      memberCount: 1,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinAllianceInCloud(
  user: User,
  alliance: CloudAlliance,
  empireName: string,
  previousAllianceId?: string,
): Promise<void> {
  if (previousAllianceId && previousAllianceId !== alliance.id) {
    try {
      await deleteDoc(doc(db, 'alliances', previousAllianceId, 'members', user.uid));
      await updateDoc(doc(db, 'alliances', previousAllianceId), {
        memberCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Ignore if previous alliance was already dissolved
    }
  }
  const memberPath = `alliances/${alliance.id}/members/${user.uid}`;
  try {
    await setDoc(doc(db, 'alliances', alliance.id, 'members', user.uid), {
      memberUid: user.uid,
      empireName: clip(empireName, 60),
      role: alliance.leaderUid === user.uid ? 'leader' : 'member',
      joinedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'alliances', alliance.id), {
      memberCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function logBattleReportToCloud(
  user: User,
  report: Omit<CloudBattleReport, 'id' | 'attackerUid' | 'createdAtMs'>,
): Promise<void> {
  if (!user.emailVerified) return;
  const path = 'battle_reports';
  try {
    await addDoc(collection(db, path), {
      attackerUid: user.uid,
      attackerEmpire: clip(report.attackerEmpire, 60),
      targetName: clip(report.targetName, 60),
      targetKind: report.targetKind,
      doctrine: clip(report.doctrine, 40),
      troopsSent: Math.max(0, Math.round(report.troopsSent)),
      jetsSent: Math.max(0, Math.round(report.jetsSent)),
      warshipsSent: Math.max(0, Math.round(report.warshipsSent)),
      missilesSent: Math.max(0, Math.round(report.missilesSent)),
      outcome: report.outcome,
      lootCoins: Math.max(0, Math.round(report.lootCoins)),
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchBattleReports(): Promise<CloudBattleReport[]> {
  const path = 'battle_reports';
  try {
    const q = query(
      collection(db, path),
      where('createdAt', '>=', QUERY_FLOOR_TS),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as Timestamp | null;
      return {
        id: d.id,
        attackerUid: String(data.attackerUid || ''),
        attackerEmpire: String(data.attackerEmpire || ''),
        targetName: String(data.targetName || ''),
        targetKind: (data.targetKind as 'nation' | 'player') || 'nation',
        doctrine: String(data.doctrine || ''),
        troopsSent: Number(data.troopsSent || 0),
        jetsSent: Number(data.jetsSent || 0),
        warshipsSent: Number(data.warshipsSent || 0),
        missilesSent: Number(data.missilesSent || 0),
        outcome: (data.outcome as CloudBattleReport['outcome']) || 'victory',
        lootCoins: Number(data.lootCoins || 0),
        createdAtMs: ts ? ts.toMillis() : Date.now(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
