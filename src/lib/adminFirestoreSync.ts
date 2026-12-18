import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreUnavailableError,
  OperationType,
  testFirestoreConnection,
} from './firebase';
import type {
  AiAccessControlConfig,
  AnnouncementRecord,
  CustomIndicatorRecord,
  CustomTradingToolRecord,
  SubscriptionPackageRecord,
  TerminalSectionPolicy,
} from '../types/admin';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

function assertSignedInVerifiedAdmin(): { uid: string; email: string | null } {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in with your Google Admin account in Firebase first.');
  }
  if (!user.emailVerified) {
    throw new Error('Firebase account email must be verified before writing to Firestore.');
  }
  return { uid: sanitizeId(user.uid), email: user.email };
}

export interface FirebasePublicConfigSummary {
  projectId: string;
  firestoreDatabaseId: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  apiKey: string;
  oAuthClientId: string;
  consoleFirestoreUrl: string;
  consoleAuthUrl: string;
  consoleRulesUrl: string;
}

export function getFirebasePublicSummary(): FirebasePublicConfigSummary {
  const projectId = firebaseConfig.projectId || '';
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  return {
    projectId,
    firestoreDatabaseId: dbId,
    authDomain: firebaseConfig.authDomain || '',
    storageBucket: firebaseConfig.storageBucket || '',
    messagingSenderId: firebaseConfig.messagingSenderId || '',
    appId: firebaseConfig.appId || '',
    apiKey: firebaseConfig.apiKey || '',
    oAuthClientId: (firebaseConfig as { oAuthClientId?: string }).oAuthClientId || '',
    consoleFirestoreUrl: `https://console.firebase.google.com/project/${projectId}/firestore/databases/${dbId}/data`,
    consoleAuthUrl: `https://console.firebase.google.com/project/${projectId}/authentication/users`,
    consoleRulesUrl: `https://console.firebase.google.com/project/${projectId}/firestore/databases/${dbId}/rules`,
  };
}

export async function verifyAdminFirestoreConnectivity(): Promise<{
  connected: boolean;
  checkedAt: string;
}> {
  const connected = await testFirestoreConnection();
  return { connected, checkedAt: new Date().toISOString() };
}

export async function registerAdminUidInFirestore(
  targetUid?: string,
  meta?: { email?: string; displayName?: string; role?: string }
): Promise<{ uid: string }> {
  const actor = assertSignedInVerifiedAdmin();
  const uid = sanitizeId(targetUid?.trim() || actor.uid);
  const path = `admins/${uid}`;
  try {
    await setDoc(doc(db, 'admins', uid), {
      uid,
      email: (meta?.email || actor.email || 'admin@ahtrading.com').slice(0, 160),
      displayName: (meta?.displayName || auth.currentUser?.displayName || 'AH Admin').slice(0, 80),
      role: (meta?.role || 'SUPER_ADMIN').slice(0, 40),
      updatedAt: serverTimestamp(),
    });
    return { uid };
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function removeAdminUidFromFirestore(targetUid: string): Promise<void> {
  assertSignedInVerifiedAdmin();
  const uid = sanitizeId(targetUid);
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncSectionPoliciesToFirestore(
  policies: TerminalSectionPolicy[]
): Promise<{ syncedCount: number }> {
  assertSignedInVerifiedAdmin();
  if (!policies.length) return { syncedCount: 0 };
  const batch = writeBatch(db);
  for (const policy of policies.slice(0, 400)) {
    const sectionId = sanitizeId(policy.sectionId);
    const mode =
      policy.mode === 'ACTIVE' ||
      policy.mode === 'LOCK_AH' ||
      policy.mode === 'HIDDEN' ||
      policy.mode === 'MAINTENANCE'
        ? policy.mode
        : 'ACTIVE';
    const requiredTier =
      policy.requiredTier === 'FREE' ||
      policy.requiredTier === 'PAID' ||
      policy.requiredTier === 'VIP' ||
      policy.requiredTier === 'FULL_ACCESS'
        ? policy.requiredTier
        : 'FREE';

    batch.set(doc(db, 'adminSectionPolicies', sectionId), {
      sectionId,
      label: (policy.label || sectionId).slice(0, 80),
      mode,
      requiredTier,
      priceUsd: Math.max(0, Number(policy.priceUsd) || 0),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return { syncedCount: Math.min(policies.length, 400) };
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.WRITE, 'adminSectionPolicies');
  }
}

export async function syncPackagesToFirestore(
  packages: SubscriptionPackageRecord[]
): Promise<{ syncedCount: number }> {
  assertSignedInVerifiedAdmin();
  if (!packages.length) return { syncedCount: 0 };
  const batch = writeBatch(db);
  for (const pkg of packages.slice(0, 400)) {
    const packageId = sanitizeId(pkg.id);
    batch.set(doc(db, 'adminPackages', packageId), {
      packageId,
      name: (pkg.name || packageId).slice(0, 80),
      priceUsd: Math.max(0, Number(pkg.priceUsd) || 0),
      grantsFullAccess: Boolean(pkg.grantsFullAccess),
      enabled: Boolean(pkg.enabled),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
    return { syncedCount: Math.min(packages.length, 400) };
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.WRITE, 'adminPackages');
  }
}

export async function syncAnnouncementsToFirestore(
  announcements: AnnouncementRecord[]
): Promise<{ syncedCount: number }> {
  assertSignedInVerifiedAdmin();
  if (!announcements.length) return { syncedCount: 0 };
  let syncedCount = 0;
  for (const item of announcements.slice(0, 100)) {
    const docId = sanitizeId(item.id);
    const ref = doc(db, 'adminAnnouncements', docId);
    const severity =
      item.severity === 'INFO' ||
      item.severity === 'GOLD' ||
      item.severity === 'WARNING' ||
      item.severity === 'CRITICAL'
        ? item.severity
        : 'INFO';
    const payload = {
      title: (item.title || 'Announcement').slice(0, 120),
      message: (item.message || 'Update').slice(0, 500),
      severity,
      active: Boolean(item.active),
    };
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      syncedCount += 1;
    } catch (err) {
      if (isFirestoreUnavailableError(err)) {
        throw new Error('Firestore backend is currently unreachable or offline.');
      }
      handleFirestoreError(err, OperationType.WRITE, `adminAnnouncements/${docId}`);
    }
  }
  return { syncedCount };
}

export async function writeAdminAuditLogToFirestore(
  action: string,
  target: string,
  details: string
): Promise<void> {
  const actor = assertSignedInVerifiedAdmin();
  const logId = sanitizeId(`audit_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorId: actor.uid,
      action: action.slice(0, 80) || 'ADMIN_ACTION',
      target: target.slice(0, 128) || 'system',
      details: details.slice(0, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    if (isFirestoreUnavailableError(err)) return;
    handleFirestoreError(err, OperationType.CREATE, `auditLogs/${logId}`);
  }
}

export async function syncCustomIndicatorsToFirestore(
  indicators: CustomIndicatorRecord[]
): Promise<{ syncedCount: number }> {
  assertSignedInVerifiedAdmin();
  if (!indicators.length) return { syncedCount: 0 };
  let syncedCount = 0;
  for (const ind of indicators.slice(0, 100)) {
    const docId = sanitizeId(ind.id);
    const ref = doc(db, 'customIndicators', docId);
    const payload = {
      key: sanitizeId(ind.key),
      name: (ind.name || docId).slice(0, 80),
      description: (ind.description || '').slice(0, 500),
      placement: ind.placement === 'PANE' ? 'PANE' : 'OVERLAY',
      tsSource: (ind.tsSource || '').slice(0, 64000),
      reactSource: (ind.reactSource || '').slice(0, 64000),
      compiledJs: (ind.compiledJs || '').slice(0, 64000),
      compiledUiJs: (ind.compiledUiJs || '').slice(0, 64000),
      defaultStyleJson: JSON.stringify(ind.defaultStyle || {}).slice(0, 2000),
      defaultParamsJson: JSON.stringify(ind.defaultParams || {}).slice(0, 4000),
      paramsSchemaJson: JSON.stringify(ind.paramsSchema || []).slice(0, 8000),
      version: Math.max(1, Math.floor(Number(ind.version) || 1)),
      status: ind.status,
      enabled: Boolean(ind.enabled),
      published: Boolean(ind.published),
      accessTier: ind.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
      updatedAt: serverTimestamp(),
    };
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      syncedCount += 1;
    } catch (err) {
      if (isFirestoreUnavailableError(err)) {
        throw new Error('Firestore backend is currently unreachable or offline.');
      }
      handleFirestoreError(err, OperationType.WRITE, `customIndicators/${docId}`);
    }
  }
  return { syncedCount };
}

export async function syncCustomToolsToFirestore(
  tools: CustomTradingToolRecord[]
): Promise<{ syncedCount: number }> {
  assertSignedInVerifiedAdmin();
  if (!tools.length) return { syncedCount: 0 };
  let syncedCount = 0;
  for (const tool of tools.slice(0, 100)) {
    const docId = sanitizeId(tool.id);
    const ref = doc(db, 'customTradingTools', docId);
    const payload = {
      key: sanitizeId(tool.key),
      name: (tool.name || docId).slice(0, 80),
      description: (tool.description || '').slice(0, 500),
      category: (tool.category || 'CUSTOM').slice(0, 32),
      tsSource: (tool.tsSource || '').slice(0, 64000),
      reactSource: (tool.reactSource || '').slice(0, 64000),
      compiledJs: (tool.compiledJs || '').slice(0, 64000),
      compiledUiJs: (tool.compiledUiJs || '').slice(0, 64000),
      defaultStyleJson: JSON.stringify(tool.defaultStyle || {}).slice(0, 2000),
      version: Math.max(1, Math.floor(Number(tool.version) || 1)),
      status: tool.status,
      enabled: Boolean(tool.enabled),
      published: Boolean(tool.published),
      accessTier: tool.accessTier === 'LOCK_AH' ? 'LOCK_AH' : 'FREE',
      updatedAt: serverTimestamp(),
    };
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
      syncedCount += 1;
    } catch (err) {
      if (isFirestoreUnavailableError(err)) {
        throw new Error('Firestore backend is currently unreachable or offline.');
      }
      handleFirestoreError(err, OperationType.WRITE, `customTradingTools/${docId}`);
    }
  }
  return { syncedCount };
}

export type InspectableCollection =
  | 'admins'
  | 'adminSectionPolicies'
  | 'adminPackages'
  | 'adminAnnouncements'
  | 'adminPaymentRequests'
  | 'customIndicators'
  | 'customTradingTools'
  | 'users';

export async function fetchFirestoreCollectionPreview(
  colName: InspectableCollection
): Promise<Array<Record<string, unknown> & { id: string }>> {
  assertSignedInVerifiedAdmin();
  try {
    const snap = await getDocs(query(collection(db, colName), limit(50)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Record<string, unknown>),
    }));
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function reviewFirestorePaymentRequest(
  requestId: string,
  decision: 'APPROVED' | 'REJECTED'
): Promise<void> {
  assertSignedInVerifiedAdmin();
  const safeId = sanitizeId(requestId);
  try {
    await updateDoc(doc(db, 'adminPaymentRequests', safeId), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.UPDATE, `adminPaymentRequests/${safeId}`);
  }
}

export async function syncAiAccessConfigToFirestore(config: AiAccessControlConfig): Promise<void> {
  assertSignedInVerifiedAdmin();
  try {
    await setDoc(doc(db, 'adminSystemConfig', 'ai_access_policy'), {
      configId: 'ai_access_policy',
      payloadJson: JSON.stringify(config).slice(0, 32000),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isFirestoreUnavailableError(err)) {
      throw new Error('Firestore backend is currently unreachable or offline.');
    }
    handleFirestoreError(err, OperationType.WRITE, 'adminSystemConfig/ai_access_policy');
  }
}

