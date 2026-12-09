import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  HashRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  Globe,
  Info,
  Layers,
  LayoutGrid,
  LogIn,
  MailCheck,
  Menu,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Send,
  Server,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type QueryConstraint,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import brandLogoImg from './assets/images/brand_logo.png';
import heroCloudImg from './assets/images/hero_cloud_infrastructure_1796294854731.jpg';
import serviceDnsImg from './assets/images/service_dns_network_1796294854142.jpg';
import serviceWebImg from './assets/images/service_web_architecture_1796294854346.jpg';

// ============================================================================
// 1. Domain Types & Blueprint Constants
// ============================================================================

export type UserRole = 'customer' | 'admin';
export type UserStatus = 'active' | 'suspended';
export type OrderStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  company?: string;
  phone?: string;
  role: UserRole;
  status: UserStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DomainOffering {
  id: string;
  tld: string;
  category: string;
  registerPriceThb: number;
  renewPriceThb: number;
  privacyIncluded: boolean;
  active: boolean;
  description: string;
  updatedAt?: unknown;
}

export interface DomainCheckResult {
  domainName: string;
  tldId: string;
  tld: string;
  available: boolean;
  statusLabel: string;
  reason: string;
  registerPriceThb: number;
  renewPriceThb: number;
  privacyIncluded: boolean;
  isSandbox: true;
}

export interface DomainOrder {
  id?: string;
  orderCode: string;
  userId: string;
  customerEmail: string;
  customerName: string;
  domainName: string;
  tldId: string;
  tld: string;
  years: number;
  quotedPriceThb: number;
  addons: string[];
  status: OrderStatus;
  isSandbox: boolean;
  customerNote?: string;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorName: string;
  action: string;
  targetCollection: 'orders' | 'domains' | 'users' | 'system';
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface RegistrarAdapterInfo {
  adapterName: string;
  mode: 'sandbox' | 'live';
  liveRegistrarConnected: boolean;
  paymentGatewayConnected: boolean;
  disclaimer: string;
}

export interface RegistrarCheckRequest {
  query: string;
  tlds?: string[];
  catalog: DomainOffering[];
}

export interface RegistrarCheckResponse {
  normalizedLabel: string;
  results: DomainCheckResult[];
  adapter: RegistrarAdapterInfo;
}

export interface RegistrarAdapter {
  getInfo(): RegistrarAdapterInfo;
  checkAvailability(req: RegistrarCheckRequest): Promise<RegistrarCheckResponse>;
}

const DEFAULT_TLD_CATALOG: Omit<DomainOffering, 'updatedAt'>[] = [
  {
    id: 'com',
    tld: '.com',
    category: 'ธุรกิจสากล',
    registerPriceThb: 450,
    renewPriceThb: 490,
    privacyIncluded: true,
    active: true,
    description: 'มาตรฐานสากลสำหรับเว็บไซต์บริษัท ร้านค้าออนไลน์ และแพลตฟอร์มเทคโนโลยี',
  },
  {
    id: 'net',
    tld: '.net',
    category: 'เครือข่ายและเทคโนโลยี',
    registerPriceThb: 520,
    renewPriceThb: 560,
    privacyIncluded: true,
    active: true,
    description: 'เหมาะสำหรับผู้ให้บริการโครงสร้างพื้นฐาน ระบบคลาวด์ และเครือข่ายองค์กร',
  },
  {
    id: 'org',
    tld: '.org',
    category: 'องค์กรและสถาบัน',
    registerPriceThb: 480,
    renewPriceThb: 520,
    privacyIncluded: true,
    active: true,
    description: 'สำหรับสมาคม องค์กรไม่แสวงหากำไร สถาบันการศึกษา และโครงการชุมชน',
  },
  {
    id: 'info',
    tld: '.info',
    category: 'พอร์ทัลข้อมูล',
    registerPriceThb: 390,
    renewPriceThb: 590,
    privacyIncluded: false,
    active: true,
    description: 'เหมาะสำหรับศูนย์ข้อมูลองค์กร คู่มือผลิตภัณฑ์ และฐานความรู้สาธารณะ',
  },
  {
    id: 'co-th',
    tld: '.co.th',
    category: 'ธุรกิจในประเทศไทย',
    registerPriceThb: 850,
    renewPriceThb: 850,
    privacyIncluded: false,
    active: true,
    description: 'โดเมนระดับองค์กรสำหรับนิติบุคคลและเครื่องหมายการค้าที่จดทะเบียนในประเทศไทย',
  },
];

const SERVICE_ADDON_PRICING: Record<string, { label: string; priceThb: number; perYear: boolean }> = {
  'DNS Management': { label: 'DNS Management (Anycast Routing)', priceThb: 0, perYear: false },
  'Domain Privacy': { label: 'Domain Privacy (WHOIS Protection)', priceThb: 150, perYear: true },
  'Website Setup': { label: 'Website Setup (Corporate Starter)', priceThb: 2500, perYear: false },
};

const RESERVED_SANDBOX_LABELS = new Set([
  'google',
  'facebook',
  'meta',
  'apple',
  'microsoft',
  'amazon',
  'cloudflare',
  'hg94k',
  'example',
  'admin',
  'test',
  'localhost',
  'domain',
  'line',
  'shopee',
  'lazada',
]);

const KNOWN_TLDS = ['.co.th', '.ac.th', '.or.th', '.com', '.net', '.org', '.info', '.th', '.io'];

function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

function isValidDomainLabel(label: string): boolean {
  if (label.length < 2 || label.length > 63) return false;
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/.test(label);
}

function normalizeDomainQuery(rawInput: string): { label: string; requestedTld: string | null } {
  const cleaned = sanitizeText(rawInput, 120)
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0]
    .trim();

  if (!cleaned) {
    return { label: '', requestedTld: null };
  }

  for (const tld of KNOWN_TLDS) {
    if (cleaned.endsWith(tld) && cleaned.length > tld.length) {
      const base = cleaned
        .slice(0, -tld.length)
        .replace(/[^a-z0-9-]/g, '')
        .replace(/^-+|-+$/g, '');
      return { label: base, requestedTld: tld };
    }
  }

  const firstSegment = cleaned.split('.')[0] || '';
  const normalized = firstSegment.replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '');
  return { label: normalized, requestedTld: null };
}

function evaluateSandboxAvailability(
  label: string,
  tld: string
): { available: boolean; reason: string } {
  const cleanLabel = label.toLowerCase().trim();
  if (!isValidDomainLabel(cleanLabel)) {
    return {
      available: false,
      reason: 'รูปแบบชื่อโดเมนไม่ถูกต้อง (ใช้ตัวอักษรภาษาอังกฤษ a-z, ตัวเลข 0-9 หรือขีดกลาง - ความยาว 2–63 ตัวอักษร)',
    };
  }

  if (RESERVED_SANDBOX_LABELS.has(cleanLabel)) {
    return {
      available: false,
      reason: 'ไม่ว่างในระบบจำลอง (ชื่อสงวนหรือถูกใช้งานแล้วใน Sandbox)',
    };
  }

  if (cleanLabel.endsWith('taken') || (cleanLabel === 'company' && tld === '.com')) {
    return {
      available: false,
      reason: 'ไม่ว่างในระบบจำลอง (มีผู้ถือครองในฐานข้อมูล Sandbox)',
    };
  }

  return {
    available: true,
    reason: 'พร้อมสำหรับส่งคำขอในโหมด Sandbox (ยังไม่ได้ตรวจสอบกับ Registrar จริง)',
  };
}

function calculateOrderQuote(
  registerPriceThb: number,
  years: number,
  addons: string[],
  privacyIncluded: boolean
): number {
  const safePrice = Number.isFinite(registerPriceThb) && registerPriceThb >= 0 ? registerPriceThb : 0;
  const safeYears = Math.min(5, Math.max(1, Math.floor(Number.isFinite(years) ? years : 1)));
  let total = safePrice * safeYears;

  const uniqueAddons = Array.from(new Set(addons));
  for (const addon of uniqueAddons) {
    const config = SERVICE_ADDON_PRICING[addon];
    if (!config) continue;
    if (addon === 'Domain Privacy' && privacyIncluded) continue;
    total += config.perYear ? config.priceThb * safeYears : config.priceThb;
  }

  return Math.round(total);
}

function formatOrderCode(randomSuffix?: string): string {
  const year = new Date().getFullYear();
  const suffix = (randomSuffix || Math.random().toString(36).slice(2, 6))
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, 'X')
    .slice(0, 6);
  return `HG-${year}-${suffix.padEnd(4, '0')}`;
}

function tldToId(tld: string): string {
  return tld.replace(/^\./, '').replace(/\./g, '-').toLowerCase();
}

// ============================================================================
// 2. Client-Side Sandbox Registrar Adapter
// ============================================================================

class SandboxRegistrarAdapter implements RegistrarAdapter {
  getInfo(): RegistrarAdapterInfo {
    return {
      adapterName: 'SandboxRegistrarAdapter',
      mode: 'sandbox',
      liveRegistrarConnected: false,
      paymentGatewayConnected: false,
      disclaimer:
        'ระบบเริ่มต้นอยู่ในโหมด Sandbox: ผลตรวจความว่างเป็นการจำลอง ไม่ใช่การตรวจสอบแบบ Real-time กับ Cloudflare หรือ Registrar จริง และยังไม่มีการจดทะเบียนหรือชำระเงินจริง',
    };
  }

  async checkAvailability(req: RegistrarCheckRequest): Promise<RegistrarCheckResponse> {
    const { label, requestedTld } = normalizeDomainQuery(req.query);
    const sourceCatalog: DomainOffering[] =
      req.catalog.length > 0
        ? req.catalog.filter((item) => item.active)
        : DEFAULT_TLD_CATALOG.map((item) => ({ ...item }));

    const filteredCatalog =
      req.tlds && req.tlds.length > 0
        ? sourceCatalog.filter((item) => req.tlds!.includes(item.tld))
        : sourceCatalog;

    const orderedCatalog = [...filteredCatalog].sort((a, b) => {
      if (requestedTld && a.tld === requestedTld) return -1;
      if (requestedTld && b.tld === requestedTld) return 1;
      return 0;
    });

    const results: DomainCheckResult[] = orderedCatalog.map((item) => {
      const domainName = label ? `${label}${item.tld}` : '';
      const evaluation = label
        ? evaluateSandboxAvailability(label, item.tld)
        : { available: false, reason: 'กรุณากรอกชื่อโดเมนเพื่อตรวจสอบ' };

      return {
        domainName,
        tldId: item.id,
        tld: item.tld,
        available: evaluation.available,
        statusLabel: evaluation.available ? 'ว่าง (Sandbox)' : 'ไม่ว่าง (Sandbox)',
        reason: evaluation.reason,
        registerPriceThb: item.registerPriceThb,
        renewPriceThb: item.renewPriceThb,
        privacyIncluded: item.privacyIncluded,
        isSandbox: true,
      };
    });

    return {
      normalizedLabel: label,
      results,
      adapter: this.getInfo(),
    };
  }
}

const registrarAdapter: RegistrarAdapter = new SandboxRegistrarAdapter();

// ============================================================================
// 3. Firebase Initialization & Structured Error Handler
// ============================================================================

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(firebaseApp);
const googleProvider = new GoogleAuthProvider();

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase configuration error: client appears offline.');
      return false;
    }
    return true;
  }
}

void testFirestoreConnection();

// ============================================================================
// 4. Direct Firestore Data Services (Client-Side, No Server Needed)
// ============================================================================

function getMillis(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'seconds' in ts &&
    typeof (ts as { seconds: number }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

function formatThaiDateTime(ts: unknown): string {
  const ms = getMillis(ts);
  if (!ms) return 'กำลังบันทึก...';
  return new Intl.DateTimeFormat('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ms));
}

async function fetchDomainCatalog(): Promise<DomainOffering[]> {
  try {
    const snap = await getDocs(collection(db, 'domains'));
    if (snap.empty) {
      return DEFAULT_TLD_CATALOG.map((item) => ({ ...item }));
    }
    const list: DomainOffering[] = [];
    snap.forEach((d) => {
      const data = d.data() as DomainOffering;
      list.push({ ...data, id: d.id });
    });
    return list.sort((a, b) => a.registerPriceThb - b.registerPriceThb);
  } catch (error) {
    console.warn('Unable to load /domains from Firestore, using Sandbox defaults:', error);
    return DEFAULT_TLD_CATALOG.map((item) => ({ ...item }));
  }
}

async function createAuditLog(entry: Omit<AuditLog, 'id' | 'createdAt'>): Promise<void> {
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `auditLogs/${logId}`;
  try {
    await setDoc(doc(db, 'auditLogs', logId), {
      actorUid: sanitizeText(entry.actorUid, 128),
      actorName: sanitizeText(entry.actorName, 100) || 'Admin',
      action: sanitizeText(entry.action, 60),
      targetCollection: entry.targetCollection,
      targetId: sanitizeText(entry.targetId, 128),
      summary: sanitizeText(entry.summary, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function seedDefaultDomainsIfEmpty(actor: { uid: string; name: string }): Promise<void> {
  const path = 'domains';
  try {
    const snap = await getDocs(collection(db, path));
    if (!snap.empty) return;
    for (const item of DEFAULT_TLD_CATALOG) {
      await setDoc(doc(db, path, item.id), {
        ...item,
        updatedAt: serverTimestamp(),
      });
    }
    await createAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'CATALOG_SEEDED',
      targetCollection: 'domains',
      targetId: 'default-tlds',
      summary: 'เริ่มต้นรายการนามสกุลโดเมนมาตรฐาน (.com, .net, .org, .info, .co.th) ใน Sandbox',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function upsertDomainOffering(
  offering: Omit<DomainOffering, 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; name: string }
): Promise<void> {
  const id = tldToId(offering.tld);
  const path = `domains/${id}`;
  const payload = {
    id,
    tld: sanitizeText(offering.tld.toLowerCase(), 20),
    category: sanitizeText(offering.category, 40),
    registerPriceThb: Math.max(0, Math.round(offering.registerPriceThb)),
    renewPriceThb: Math.max(0, Math.round(offering.renewPriceThb)),
    privacyIncluded: Boolean(offering.privacyIncluded),
    active: Boolean(offering.active),
    description: sanitizeText(offering.description, 300),
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'domains', id), payload);
    } else {
      await updateDoc(doc(db, 'domains', id), {
        tld: payload.tld,
        category: payload.category,
        registerPriceThb: payload.registerPriceThb,
        renewPriceThb: payload.renewPriceThb,
        privacyIncluded: payload.privacyIncluded,
        active: payload.active,
        description: payload.description,
        updatedAt: serverTimestamp(),
      });
    }

    await createAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: isNew ? 'DOMAIN_CREATED' : 'DOMAIN_UPDATED',
      targetCollection: 'domains',
      targetId: id,
      summary: `${isNew ? 'เพิ่ม' : 'แก้ไข'}โดเมน ${payload.tld} (ราคาเริ่มต้น ฿${payload.registerPriceThb}, สถานะ ${payload.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'})`,
    });
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

async function deleteDomainOffering(
  domainId: string,
  tld: string,
  actor: { uid: string; name: string }
): Promise<void> {
  const path = `domains/${domainId}`;
  try {
    await deleteDoc(doc(db, 'domains', domainId));
    await createAuditLog({
      actorUid: actor.uid,
      actorName: actor.name,
      action: 'DOMAIN_DELETED',
      targetCollection: 'domains',
      targetId: domainId,
      summary: `ลบรายการนามสกุลโดเมน ${tld} ออกจากระบบ`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

async function submitDomainOrder(params: {
  userId: string;
  customerEmail: string;
  customerName: string;
  domainName: string;
  tldId: string;
  tld: string;
  years: number;
  quotedPriceThb: number;
  addons: string[];
  customerNote?: string;
}): Promise<DomainOrder> {
  const orderId = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const orderCode = formatOrderCode();
  const path = `orders/${orderId}`;

  const payload: Omit<DomainOrder, 'id'> = {
    orderCode,
    userId: params.userId,
    customerEmail: sanitizeText(params.customerEmail, 160),
    customerName: sanitizeText(params.customerName, 100) || 'ลูกค้า HG94K',
    domainName: sanitizeText(params.domainName.toLowerCase(), 120),
    tldId: sanitizeText(params.tldId, 32),
    tld: sanitizeText(params.tld.toLowerCase(), 20),
    years: Math.min(5, Math.max(1, Math.floor(params.years))),
    quotedPriceThb: Math.max(0, Math.round(params.quotedPriceThb)),
    addons: params.addons.slice(0, 6).map((a) => sanitizeText(a, 60)),
    status: 'pending',
    isSandbox: true,
    customerNote: sanitizeText(params.customerNote || '', 400),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'orders', orderId), payload);
    return { id: orderId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

async function fetchCustomerOrders(userId: string): Promise<DomainOrder[]> {
  const path = 'orders';
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as DomainOrder), id: d.id }));
  } catch (error) {
    try {
      const qSimple = query(collection(db, path), where('userId', '==', userId), limit(100));
      const snapSimple = await getDocs(qSimple);
      const rows = snapSimple.docs.map((d) => ({ ...(d.data() as DomainOrder), id: d.id }));
      return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    } catch (innerError) {
      handleFirestoreError(innerError || error, OperationType.LIST, path);
    }
  }
}

async function cancelCustomerOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchAllOrdersForAdmin(): Promise<DomainOrder[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ ...(d.data() as DomainOrder), id: d.id }));
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(200)));
      const rows = snap.docs.map((d) => ({ ...(d.data() as DomainOrder), id: d.id }));
      return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    } catch (innerError) {
      handleFirestoreError(innerError || error, OperationType.LIST, path);
    }
  }
}

async function reviewOrderByAdmin(params: {
  orderId: string;
  orderCode: string;
  domainName: string;
  status: Extract<OrderStatus, 'approved' | 'rejected'>;
  adminNote: string;
  actor: { uid: string; name: string };
}): Promise<void> {
  const path = `orders/${params.orderId}`;
  const cleanNote = sanitizeText(params.adminNote, 400);
  try {
    await updateDoc(doc(db, 'orders', params.orderId), {
      status: params.status,
      adminNote: cleanNote,
      updatedAt: serverTimestamp(),
    });

    await createAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      action: params.status === 'approved' ? 'ORDER_APPROVED' : 'ORDER_REJECTED',
      targetCollection: 'orders',
      targetId: params.orderId,
      summary: `${params.status === 'approved' ? 'อนุมัติ' : 'ปฏิเสธ'}คำขอ ${params.orderCode} (${params.domainName})${cleanNote ? ` — หมายเหตุ: ${cleanNote}` : ''}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchAllUsersForAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => ({ ...(d.data() as UserProfile), uid: d.id }));
    return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function updateUserRoleOrStatusByAdmin(params: {
  targetUid: string;
  targetEmail: string;
  role: UserRole;
  status: UserStatus;
  actor: { uid: string; name: string };
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'users', params.targetUid), {
      role: params.role,
      status: params.status,
      updatedAt: serverTimestamp(),
    });

    await createAuditLog({
      actorUid: params.actor.uid,
      actorName: params.actor.name,
      action: 'USER_UPDATED',
      targetCollection: 'users',
      targetId: params.targetUid,
      summary: `อัปเดตสิทธิ์บัญชี ${params.targetEmail} เป็น role=${params.role}, status=${params.status}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function updateCustomerProfile(
  uid: string,
  data: { displayName: string; company: string; phone: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: sanitizeText(data.displayName, 100) || 'ผู้ใช้งาน HG94K',
      company: sanitizeText(data.company, 120),
      phone: sanitizeText(data.phone, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function fetchAuditLogs(maxItems = 150): Promise<AuditLog[]> {
  const path = 'auditLogs';
  try {
    const constraints: QueryConstraint[] = [orderBy('createdAt', 'desc'), limit(maxItems)];
    const snap = await getDocs(query(collection(db, path), ...constraints));
    return snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }));
  } catch (error) {
    try {
      const snap = await getDocs(query(collection(db, path), limit(maxItems)));
      const rows = snap.docs.map((d) => ({ ...(d.data() as AuditLog), id: d.id }));
      return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
    } catch (innerError) {
      handleFirestoreError(innerError || error, OperationType.LIST, path);
    }
  }
}

// ============================================================================
// 5. AuthContext & Role Management (Firebase Auth + Firestore Rules)
// ============================================================================

const BOOTSTRAP_OWNER_EMAIL = 'tassanaitongyong99@gmail.com';

interface RegistrationMeta {
  displayName?: string;
  company?: string;
  phone?: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  verifiedRole: UserRole;
  loading: boolean;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    company?: string;
    phone?: string;
  }) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [verifiedRole, setVerifiedRole] = useState<UserRole>('customer');
  const [loading, setLoading] = useState(true);

  const inFlightSyncRef = useRef<Map<string, Promise<void>>>(new Map());
  const pendingRegMetaRef = useRef<Map<string, RegistrationMeta>>(new Map());

  const syncUserProfileAndRole = useCallback(async (user: User, extra?: RegistrationMeta) => {
    const existingSync = inFlightSyncRef.current.get(user.uid);
    if (existingSync) {
      return existingSync;
    }

    const syncPromise = (async () => {
      const path = `users/${user.uid}`;
      const userRef = doc(db, 'users', user.uid);
      const emailKey = (user.email || '').toLowerCase();
      const regMeta = extra || pendingRegMetaRef.current.get(emailKey);
      if (emailKey) {
        pendingRegMetaRef.current.delete(emailKey);
      }

      let loadedProfile: UserProfile | null = null;
      let snapExists = false;

      try {
        const snap = await getDoc(userRef);
        snapExists = snap.exists();
        if (snapExists) {
          loadedProfile = snap.data() as UserProfile;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, path);
      }

      const isVerifiedOwner =
        emailKey === BOOTSTRAP_OWNER_EMAIL && user.emailVerified === true;

      if (!snapExists) {
        const initialRole: UserRole = isVerifiedOwner ? 'admin' : 'customer';

        const safeDisplayName =
          sanitizeText(regMeta?.displayName || '', 100) ||
          sanitizeText(user.displayName || '', 100) ||
          sanitizeText((user.email || '').split('@')[0] || '', 100) ||
          'สมาชิก HG94K';

        const newProfile: UserProfile = {
          uid: user.uid,
          email: sanitizeText(user.email || '', 160),
          displayName: safeDisplayName,
          company: sanitizeText(regMeta?.company || '', 120),
          phone: sanitizeText(regMeta?.phone || '', 30),
          role: initialRole,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        try {
          await setDoc(userRef, newProfile);
          loadedProfile = { ...newProfile };
        } catch (error) {
          try {
            const retrySnap = await getDoc(userRef);
            if (retrySnap.exists()) {
              loadedProfile = retrySnap.data() as UserProfile;
            } else {
              handleFirestoreError(error, OperationType.CREATE, path);
            }
          } catch {
            handleFirestoreError(error, OperationType.CREATE, path);
          }
        }
      }

      const effectiveRole: UserRole =
        loadedProfile?.role === 'admin' || isVerifiedOwner ? 'admin' : 'customer';

      setProfile(loadedProfile);
      setVerifiedRole(effectiveRole);
    })();

    inFlightSyncRef.current.set(user.uid, syncPromise);
    try {
      await syncPromise;
    } finally {
      inFlightSyncRef.current.delete(user.uid);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          await syncUserProfileAndRole(user);
        } catch (err) {
          console.error(err);
        }
      } else {
        setProfile(null);
        setVerifiedRole('customer');
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [syncUserProfileAndRole]);

  const loginWithEmail = useCallback(
    async (email: string, password: string) => {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await syncUserProfileAndRole(cred.user);
    },
    [syncUserProfileAndRole]
  );

  const registerWithEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      company?: string;
      phone?: string;
    }) => {
      const normalizedEmail = params.email.trim().toLowerCase();
      const cleanName = sanitizeText(params.displayName, 100);
      pendingRegMetaRef.current.set(normalizedEmail, {
        displayName: cleanName,
        company: params.company,
        phone: params.phone,
      });

      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          params.email.trim(),
          params.password
        );
        if (cleanName) {
          await updateProfile(cred.user, { displayName: cleanName });
        }
        await syncUserProfileAndRole(cred.user, {
          displayName: cleanName,
          company: params.company,
          phone: params.phone,
        });
      } catch (err) {
        pendingRegMetaRef.current.delete(normalizedEmail);
        throw err;
      }
    },
    [syncUserProfileAndRole]
  );

  const loginWithGoogle = useCallback(async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await syncUserProfileAndRole(cred.user);
  }, [syncUserProfileAndRole]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setProfile(null);
    setVerifiedRole('customer');
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await syncUserProfileAndRole(auth.currentUser);
    }
  }, [syncUserProfileAndRole]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        verifiedRole,
        loading,
        loginWithEmail,
        registerWithEmail,
        loginWithGoogle,
        logout,
        requestPasswordReset,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ============================================================================
// 6. Shared UI Components
// ============================================================================

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let readable = 'เกิดข้อผิดพลาดที่ไม่คาดคิดในการแสดงผลระบบ';
    if (error.message.includes('Missing or insufficient permissions')) {
      readable =
        'บัญชีของคุณไม่มีสิทธิ์เข้าถึงข้อมูลส่วนนี้ หรือสิทธิ์การเข้าถึงถูกจำกัดตามนโยบายความปลอดภัย';
    } else if (error.message.includes('Quota exceeded')) {
      readable =
        'โควต้าการใช้งานฐานข้อมูลรายวันเต็มแล้ว กรุณารอรีเซ็ตในวันถัดไปหรือตรวจสอบแพลน Firebase';
    }
    return { hasError: true, message: readable };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="w-12 h-12 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900 mb-2">
              ขออภัย ระบบไม่สามารถดำเนินการต่อได้
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.hash = '#/';
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-800 text-white text-sm font-semibold rounded-lg hover:bg-blue-900 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              กลับสู่หน้าแรก
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap shrink-0 ${light ? '-ml-3.5' : ''}`}>
      <img
        src={brandLogoImg}
        alt="HG94K"
        referrerPolicy="no-referrer"
        className={`w-auto object-contain select-none ${
          light
            ? 'h-10 brightness-[1.07] contrast-[1.08] invert hue-rotate-180 mix-blend-screen'
            : 'h-10 mix-blend-multiply brightness-[1.07] contrast-[1.08]'
        }`}
      />
    </span>
  );
}

function SandboxBanner({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      role="note"
      aria-label="ข้อมูลข้อจำกัดระบบ Sandbox"
      className={`rounded-xl border border-blue-200 bg-blue-50/70 text-slate-800 ${
        compact ? 'px-4 py-3 text-xs' : 'px-5 py-4 text-sm'
      } ${className}`}
    >
      <div className="flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 leading-relaxed">
          <p className="font-semibold text-blue-950">ข้อจำกัดเวอร์ชันเริ่มต้น (Sandbox Mode)</p>
          <p className="text-slate-700">
            การค้นหาโดเมนใช้ข้อมูลจำลองภายในระบบ ยังไม่ได้ตรวจสอบความว่างแบบ Real-time กับ Cloudflare หรือ
            Registrar จริง การส่งคำขอเป็นเพียงการบันทึกคำขอเพื่อรอตรวจสอบในระบบ และยังไม่มีการชำระเงินจริงจนกว่าจะเชื่อมต่อ
            Registrar API และ Payment Gateway
          </p>
        </div>
      </div>
    </div>
  );
}

function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'primary' | 'danger';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onCancel();
      }}
      className="m-auto w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
            tone === 'danger' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-800'
          }`}
        >
          <AlertCircle className="w-5 h-5" />
        </div>
        <div className="space-y-2 flex-1">
          <h3 className="text-base font-bold text-slate-900">{title}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={onConfirm}
          className={`px-4 py-2 text-sm font-semibold text-white rounded-lg transition-colors cursor-pointer disabled:opacity-50 ${
            tone === 'danger' ? 'bg-red-700 hover:bg-red-800' : 'bg-blue-800 hover:bg-blue-900'
          }`}
        >
          {busy ? 'กำลังดำเนินการ...' : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}

function Header() {
  const { firebaseUser, verifiedRole, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [
    { label: 'หน้าแรก', to: '/' },
    { label: 'ค้นหาโดเมน', to: '/domains' },
    { label: 'บริการ', to: '/services' },
    { label: 'ราคา', to: '/pricing' },
    ...(firebaseUser
      ? verifiedRole === 'admin'
        ? [
            { label: 'บัญชีลูกค้า', to: '/account' },
            { label: 'หลังบ้าน Admin', to: '/admin' },
          ]
        : [{ label: 'บัญชีลูกค้า', to: '/account' }]
      : []),
  ];

  const isActive = (path: string) =>
    path === '/' ? location.pathname === '/' : location.pathname.startsWith(path);

  const handleLogout = async () => {
    setMobileOpen(false);
    await logout();
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        <Link
          to="/"
          aria-label="HG94K Domain & Web Services หน้าแรก"
          className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 rounded"
        >
          <BrandMark />
        </Link>

        <nav
          aria-label="เมนูหลัก"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                isActive(item.to)
                  ? 'text-blue-900 border-blue-800 font-semibold'
                  : 'border-transparent hover:text-slate-900 hover:border-slate-300'
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ออกจากระบบ
            </button>
          ) : (
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              เข้าสู่ระบบ
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'ปิดเมนูนำทาง' : 'เปิดเมนูนำทาง'}
          aria-expanded={mobileOpen}
          className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <nav aria-label="เมนูมือถือ" className="flex flex-col space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive(item.to)
                    ? 'bg-blue-50 text-blue-900 font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="pt-2 border-t border-slate-200 flex flex-col gap-2">
            {firebaseUser ? (
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 px-4 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg text-center cursor-pointer"
              >
                ออกจากระบบ
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg text-center"
                >
                  เข้าสู่ระบบ
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-blue-900 border border-blue-200 hover:bg-blue-50 rounded-lg text-center"
                >
                  สมัครสมาชิก
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-slate-800">
          <div className="md:col-span-2 space-y-4">
            <Link to="/" className="inline-block">
              <BrandMark light />
            </Link>
            <p className="text-base font-medium text-white">มากกว่าโดเมน คืออนาคตของธุรกิจคุณ</p>
            <p className="text-sm text-slate-400 max-w-md leading-relaxed">
              HG94K Domain &amp; Web Services ให้บริการค้นหาและส่งคำขอจดทะเบียนโดเมน
              ระบบจัดการ DNS ความเร็วสูง การปกป้องความเป็นส่วนตัว WHOIS และบริการติดตั้งเว็บไซต์องค์กร
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">บริการและราคา</h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/domains" className="hover:text-white transition-colors">
                  ค้นหาและส่งคำขอโดเมน
                </Link>
              </li>
              <li>
                <Link to="/services" className="hover:text-white transition-colors">
                  Domain &amp; Web Services
                </Link>
              </li>
              <li>
                <Link to="/pricing" className="hover:text-white transition-colors">
                  ตารางราคาโดเมน (Sandbox)
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">บัญชีและการจัดการ</h2>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  เข้าสู่ระบบ
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white transition-colors">
                  สมัครสมาชิกใหม่
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-white transition-colors">
                  บัญชีลูกค้าและประวัติคำขอ
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-white transition-colors">
                  ระบบหลังบ้านผู้ดูแลระบบ
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} HG94K Domain &amp; Web Services. สงวนลิขสิทธิ์</p>
          <p>
            โหมด Sandbox: การค้นหาโดเมนและการส่งคำขอในเวอร์ชันเริ่มต้นเป็นการจำลองเพื่อการทดสอบระบบ
          </p>
        </div>
      </div>
    </footer>
  );
}

// ============================================================================
// 7. Pages
// ============================================================================

const HOME_SERVICE_CARDS = [
  {
    index: '01.',
    title: 'Domain Registration',
    thaiTitle: 'จดทะเบียนโดเมนองค์กร',
    description:
      'ส่งคำขอจดโดเมนมาตรฐานสากล (.com, .net, .org, .info) และโดเมนธุรกิจไทย (.co.th) พร้อมบันทึกประวัติคำขอตรวจสอบสถานะได้ตลอด 24 ชั่วโมง',
    icon: Globe,
  },
  {
    index: '02.',
    title: 'DNS Management',
    thaiTitle: 'จัดการระเบียน DNS ความเร็วสูง',
    description:
      'รองรับการตั้งค่า A, AAAA, CNAME, MX และ TXT Record อย่างเป็นระบบ เพื่อเชื่อมต่อไปยังเซิร์ฟเวอร์อีเมลและโฮสติ้งองค์กรได้อย่างแม่นยำ',
    icon: Server,
  },
  {
    index: '03.',
    title: 'Domain Privacy',
    thaiTitle: 'ปกป้องข้อมูลผู้ถือครอง WHOIS',
    description:
      'ซ่อนข้อมูลอีเมล หมายเลขโทรศัพท์ และที่อยู่ของผู้จดทะเบียนจากการสืบค้นสาธารณะ ลดความเสี่ยงด้านสแปมและฟิชชิ่ง',
    icon: ShieldCheck,
  },
  {
    index: '04.',
    title: 'Website Setup',
    thaiTitle: 'วางโครงสร้างเว็บไซต์ธุรกิจ',
    description:
      'ติดตั้งเว็บไซต์บริษัท Landing Page พร้อม SSL Certificate และ SEO พื้นฐาน ให้แบรนด์ของคุณออนไลน์พร้อมใช้งานทันทีหลังโดเมนพร้อม',
    icon: LayoutGrid,
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'ค้นหาชื่อโดเมนที่ต้องการ',
    detail: 'พิมพ์ชื่อแบรนด์หรือองค์กรเพื่อตรวจสอบสถานะในโหมด Sandbox พร้อมเปรียบเทียบราคาแต่ละ TLD',
  },
  {
    step: '02',
    title: 'ส่งคำขอจดทะเบียนและบริการเสริม',
    detail: 'เลือกระยะเวลา 1–5 ปี และบริการเสริม เช่น DNS Management, Domain Privacy หรือ Website Setup',
  },
  {
    step: '03',
    title: 'ตรวจสอบคำขอโดยทีมงาน HG94K',
    detail: 'ผู้ดูแลระบบตรวจสอบความถูกต้องของชื่อโดเมนและข้อมูลลูกค้า พร้อมบันทึก Log ทุกขั้นตอน',
  },
  {
    step: '04',
    title: 'พร้อมเชื่อมต่อระบบ DNS และเว็บไซต์',
    detail: 'เมื่ออนุมัติคำขอแล้ว ลูกค้าสามารถติดตามสถานะในบัญชีส่วนตัวและเตรียมเชื่อมต่อ Registrar จริงได้ทันที',
  },
];

const FAQ_ITEMS = [
  {
    q: 'ระบบค้นหาโดเมนในหน้านี้เป็นการตรวจสอบกับ Registrar จริงหรือไม่?',
    a: 'ในเวอร์ชันเริ่มต้น (Sandbox) ระบบใช้ข้อมูลจำลองภายในเพื่อสาธิตขั้นตอนการค้นหา คำนวณราคา และส่งคำขอ ยังไม่ได้เชื่อมต่อไปยัง Cloudflare หรือ Registrar แบบ Real-time และยังไม่มีการเรียกเก็บเงินจริง',
  },
  {
    q: 'หากต้องการจดทะเบียน .co.th ต้องเตรียมข้อมูลอะไรบ้าง?',
    a: 'โดยทั่วไปการจดทะเบียนโดเมน .co.th ในประเทศไทยต้องใช้เอกสารรับรองนิติบุคคลหรือทะเบียนเครื่องหมายการค้าที่ตรงกับชื่อโดเมน ในโหมด Sandbox สามารถส่งคำขอเพื่อประเมินราคาเบื้องต้นและรอเจ้าหน้าที่ติดต่อขอเอกสารได้',
  },
  {
    q: 'สามารถติดตามประวัติคำขอจดโดเมนของตนเองได้ที่ไหน?',
    a: 'หลังจากสมัครสมาชิกและเข้าสู่ระบบแล้ว คุณสามารถเข้าหน้า "บัญชีลูกค้า" เพื่อดูสถานะคำขอทั้งหมด ยกเลิกคำขอที่ยังรอตรวจสอบ และแก้ไขข้อมูลติดต่อของคุณได้',
  },
  {
    q: 'HG94K รองรับการเชื่อมต่อ Registrar API และ Payment Gateway ในอนาคตอย่างไร?',
    a: 'สถาปัตยกรรมแยกส่วน RegistrarAdapter ออกจากหน้าเว็บชัดเจน ทำให้สามารถสลับจาก SandboxRegistrarAdapter ไปยัง API ของ Cloudflare Registrar หรือผู้ให้บริการ EPP ได้ทันทีโดยไม่ต้องปรับโครงสร้างหน้าเว็บ',
  },
];

function HomePage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [selectedTld, setSelectedTld] = useState('.com');
  const [catalog, setCatalog] = useState<DomainOffering[]>(
    DEFAULT_TLD_CATALOG.map((item) => ({ ...item }))
  );
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDomainCatalog().then((items) => {
      if (active && items.length > 0) {
        setCatalog(items.filter((i) => i.active));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleHeroSearch = (e: FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (selectedTld) params.set('tld', selectedTld);
    navigate(`/domains?${params.toString()}`);
  };

  return (
    <div>
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center space-y-6">
              <p className="text-sm font-semibold text-blue-800 tracking-wide">
                HG94K Domain &amp; Web Services · โครงสร้างพื้นฐานดิจิทัลสำหรับองค์กร
              </p>
              <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.15]">
                มากกว่าโดเมน คืออนาคตของธุรกิจคุณ
              </h1>
              <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                ค้นหาชื่อโดเมนที่สะท้อนตัวตนองค์กร ส่งคำขอจดทะเบียน จัดการ DNS และวางระบบเว็บไซต์ธุรกิจในมาตรฐานเดียวที่เชื่อถือได้
              </p>

              <form
                onSubmit={handleHeroSearch}
                aria-label="ค้นหาชื่อโดเมน"
                className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row gap-3"
              >
                <div className="flex-1 flex items-center gap-2.5 bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-700/15">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                  <label htmlFor="hero-domain-query" className="sr-only">
                    กรอกชื่อโดเมนที่ต้องการค้นหา
                  </label>
                  <input
                    id="hero-domain-query"
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="กรอกชื่อโดเมน เช่น techbangkok หรือ siamcloud"
                    className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none bg-transparent"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <label htmlFor="hero-tld-select" className="sr-only">
                    เลือกนามสกุลโดเมน
                  </label>
                  <select
                    id="hero-tld-select"
                    value={selectedTld}
                    onChange={(e) => setSelectedTld(e.target.value)}
                    className="h-11 px-3 bg-white border border-slate-200 rounded-lg text-sm font-mono font-medium text-slate-800 focus:outline-none focus:border-blue-700"
                  >
                    {catalog.map((item) => (
                      <option key={item.id} value={item.tld}>
                        {item.tld}
                      </option>
                    ))}
                  </select>

                  <button
                    type="submit"
                    className="h-11 px-6 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    ค้นหาโดเมน
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </form>

              <SandboxBanner compact />
            </div>

            <div className="lg:col-span-5">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!heroImgFailed ? (
                  <img
                    src={heroCloudImg}
                    alt="ศูนย์ปฏิบัติการโครงสร้างพื้นฐานและเทคโนโลยีองค์กร HG94K"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-blue-900 via-blue-800 to-slate-900 flex flex-col items-center justify-center p-8 text-white text-center">
                    <Globe className="w-12 h-12 text-blue-200 mb-3" />
                    <p className="text-lg font-bold">HG94K Enterprise Infrastructure</p>
                    <p className="text-sm text-blue-100 mt-1">Domain &amp; Web Services</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-bold text-slate-900">
                ราคาเริ่มต้นต่อปี (ราคาตัวอย่างในโหมด Sandbox)
              </h2>
              <Link
                to="/pricing"
                className="text-sm font-semibold text-blue-800 hover:text-blue-900 inline-flex items-center gap-1"
              >
                ดูตารางราคาทั้งหมด
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {catalog.slice(0, 5).map((item) => (
                <Link
                  key={item.id}
                  to={`/domains?tld=${encodeURIComponent(item.tld)}`}
                  className="bg-slate-50 hover:bg-blue-50/60 border border-slate-200 hover:border-blue-300 rounded-xl p-4 transition-colors flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-bold text-blue-900">{item.tld}</span>
                    <span className="text-xs text-slate-500 truncate">{item.category}</span>
                  </div>
                  <div className="mt-3">
                    <span className="font-mono tabular-nums text-lg font-bold text-slate-900">
                      ฿{item.registerPriceThb.toLocaleString('th-TH')}
                    </span>
                    <span className="text-xs text-slate-500 ml-1">/ ปี (Sandbox)</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-slate-50 border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="space-y-2 max-w-2xl">
              <p className="text-sm font-semibold text-blue-800">บริการหลักของ HG94K</p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                ครบวงจรตั้งแต่ชื่อโดเมนจนถึงระบบเว็บไซต์พร้อมใช้งาน
              </h2>
            </div>
            <Link
              to="/services"
              className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              รายละเอียดบริการทั้งหมด
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {HOME_SERVICE_CARDS.map((service) => {
              const Icon = service.icon;
              return (
                <div
                  key={service.title}
                  className="bg-white border border-slate-200 rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-sm font-mono font-semibold text-blue-800">
                        {service.index} {service.title}
                      </span>
                      <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900">{service.thaiTitle}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{service.description}</p>
                  </div>
                  <div>
                    <Link
                      to="/services"
                      className="text-sm font-semibold text-blue-800 hover:text-blue-900 inline-flex items-center gap-1"
                    >
                      ดูรายละเอียดบริการ
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 bg-slate-100 min-h-[180px]">
                <img
                  src={serviceDnsImg}
                  alt="ภาพจำลองระบบเครือข่าย DNS และการเชื่อมต่อเซิร์ฟเวอร์"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center space-y-2">
                <p className="text-xs font-semibold text-blue-800">DNS &amp; Routing Architecture</p>
                <h3 className="text-base font-bold text-slate-900">
                  โครงสร้างจัดการ DNS ที่ออกแบบเพื่อความเสถียร
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  รองรับการเปลี่ยน Nameserver และจัดการ Record สำคัญขององค์กรได้อย่างเป็นระบบ
                </p>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-12 items-stretch">
              <div className="sm:col-span-5 bg-slate-100 min-h-[180px]">
                <img
                  src={serviceWebImg}
                  alt="สภาพแวดล้อมการทำงานของทีมวิศวกรรมเว็บไซต์ HG94K"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-6 flex flex-col justify-center space-y-2">
                <p className="text-xs font-semibold text-blue-800">Website Setup</p>
                <h3 className="text-base font-bold text-slate-900">
                  พร้อมขยายสู่เว็บไซต์องค์กรและระบบคลาวด์
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  เชื่อมต่อโดเมนเข้ากับเว็บไซต์มาตรฐานเบราว์เซอร์ที่รองรับทั้ง Desktop, Tablet และ Mobile
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10 space-y-2">
            <p className="text-sm font-semibold text-blue-800">ขั้นตอนการใช้บริการ</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              เริ่มต้นส่งคำขอจดโดเมนได้ใน 4 ขั้นตอนที่โปร่งใส
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {WORKFLOW_STEPS.map((item) => (
              <div key={item.step} className="border border-slate-200 rounded-xl p-6 bg-slate-50/50 space-y-3">
                <span className="inline-block font-mono tabular-nums text-sm font-bold text-blue-800">
                  ขั้นตอน {item.step}
                </span>
                <h3 className="text-base font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-slate-50">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center space-y-2 mb-10">
            <p className="text-sm font-semibold text-blue-800">คำถามที่พบบ่อย</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              ข้อสงสัยเกี่ยวกับการใช้งาน HG94K Sandbox
            </h2>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {FAQ_ITEMS.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-slate-900">{faq.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-slate-600 leading-relaxed">{faq.a}</div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-10 bg-blue-900 text-white rounded-xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold">
                พร้อมตรวจสอบชื่อโดเมนสำหรับธุรกิจของคุณแล้วหรือยัง?
              </h3>
              <p className="text-sm text-blue-100">
                ทดลองค้นหาโดเมนที่ต้องการและบันทึกคำขอในโหมด Sandbox ได้ทันที
              </p>
            </div>
            <Link
              to="/domains"
              className="px-5 py-2.5 bg-white text-blue-900 font-semibold text-sm rounded-lg hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
            >
              เริ่มค้นหาโดเมน
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function DomainsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { firebaseUser, profile } = useAuth();

  const initialQuery = searchParams.get('q') || '';
  const initialTld = searchParams.get('tld') || '';

  const [queryInput, setQueryInput] = useState(initialQuery);
  const [catalog, setCatalog] = useState<DomainOffering[]>(
    DEFAULT_TLD_CATALOG.map((item) => ({ ...item }))
  );
  const [selectedTlds, setSelectedTlds] = useState<string[]>(initialTld ? [initialTld] : []);
  const [results, setResults] = useState<DomainCheckResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  const [selectedDomain, setSelectedDomain] = useState<DomainCheckResult | null>(null);
  const [years, setYears] = useState(1);
  const [addons, setAddons] = useState<string[]>(['DNS Management']);
  const [customerNote, setCustomerNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState('');
  const [submittedOrderCode, setSubmittedOrderCode] = useState<string | null>(null);

  useEffect(() => {
    fetchDomainCatalog().then((items) => {
      if (items.length > 0) {
        setCatalog(items);
      }
    });
  }, []);

  const activeCatalog = useMemo(() => catalog.filter((item) => item.active), [catalog]);

  const runSearch = useCallback(
    async (rawQuery: string, tldFilter: string[], currentCatalog: DomainOffering[]) => {
      const { label } = normalizeDomainQuery(rawQuery);
      if (!rawQuery.trim()) {
        setResults([]);
        setHasSearched(false);
        setSearchError('');
        return;
      }

      if (!label || !isValidDomainLabel(label)) {
        setSearchError(
          'กรุณากรอกชื่อโดเมนภาษาอังกฤษ (a-z, 0-9 หรือขีดกลาง -) ความยาว 2–63 ตัวอักษร'
        );
        setResults([]);
        setHasSearched(true);
        return;
      }

      setSearching(true);
      setSearchError('');
      setHasSearched(true);

      try {
        const adapterResp = await registrarAdapter.checkAvailability({
          query: rawQuery,
          tlds: tldFilter.length > 0 ? tldFilter : undefined,
          catalog: currentCatalog,
        });
        setResults(adapterResp.results);
      } catch {
        setSearchError('เกิดข้อผิดพลาดขณะตรวจสอบชื่อโดเมน กรุณาลองใหม่อีกครั้ง');
      } finally {
        setSearching(false);
      }
    },
    []
  );

  useEffect(() => {
    if (initialQuery) {
      void runSearch(initialQuery, selectedTlds, activeCatalog);
    }
  }, [initialQuery, activeCatalog, runSearch, selectedTlds]);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (queryInput.trim()) params.set('q', queryInput.trim());
    if (selectedTlds.length === 1) params.set('tld', selectedTlds[0]);
    setSearchParams(params);
    void runSearch(queryInput, selectedTlds, activeCatalog);
  };

  const toggleTld = (tld: string) => {
    const next = selectedTlds.includes(tld)
      ? selectedTlds.filter((item) => item !== tld)
      : [...selectedTlds, tld];
    setSelectedTlds(next);
    if (queryInput.trim()) {
      void runSearch(queryInput, next, activeCatalog);
    }
  };

  const clearTldFilter = () => {
    setSelectedTlds([]);
    if (queryInput.trim()) {
      void runSearch(queryInput, [], activeCatalog);
    }
  };

  const toggleAddon = (addonKey: string) => {
    setAddons((prev) =>
      prev.includes(addonKey) ? prev.filter((a) => a !== addonKey) : [...prev, addonKey]
    );
  };

  const computedQuote = useMemo(() => {
    if (!selectedDomain) return 0;
    return calculateOrderQuote(
      selectedDomain.registerPriceThb,
      years,
      addons,
      selectedDomain.privacyIncluded
    );
  }, [selectedDomain, years, addons]);

  const handleOpenOrder = (item: DomainCheckResult) => {
    setSelectedDomain(item);
    setYears(1);
    setAddons(['DNS Management']);
    setCustomerNote('');
    setOrderError('');
    setSubmittedOrderCode(null);
  };

  const handleSubmitOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedDomain || !firebaseUser) return;

    const { label, requestedTld } = normalizeDomainQuery(selectedDomain.domainName);
    const matchedTld =
      catalog.find((item) => item.id === selectedDomain.tldId || item.tld === requestedTld) ||
      DEFAULT_TLD_CATALOG.find((item) => item.id === selectedDomain.tldId || item.tld === requestedTld);

    if (!label || !isValidDomainLabel(label) || !matchedTld) {
      setOrderError('ข้อมูลโดเมนหรือนามสกุล (TLD) ไม่ถูกต้อง');
      return;
    }

    const safeYears = Number.isInteger(years) && years >= 1 && years <= 5 ? years : 1;
    const cleanAddons = addons
      .filter((a) => typeof a === 'string')
      .map((a) => sanitizeText(a, 60))
      .filter(Boolean)
      .slice(0, 6);
    const cleanNote = sanitizeText(customerNote, 400);
    const quotedPriceThb = calculateOrderQuote(
      selectedDomain.registerPriceThb,
      safeYears,
      cleanAddons,
      selectedDomain.privacyIncluded
    );

    setSubmittingOrder(true);
    setOrderError('');
    try {
      const created = await submitDomainOrder({
        userId: firebaseUser.uid,
        customerEmail: firebaseUser.email || profile?.email || '',
        customerName: profile?.displayName || firebaseUser.displayName || 'ลูกค้า HG94K',
        domainName: `${label}${matchedTld.tld}`,
        tldId: matchedTld.id,
        tld: matchedTld.tld,
        years: safeYears,
        quotedPriceThb,
        addons: cleanAddons,
        customerNote: cleanNote,
      });

      setSubmittedOrderCode(created.orderCode);
    } catch (err) {
      setOrderError(
        err instanceof Error && err.message.includes('Missing or insufficient permissions')
          ? 'สิทธิ์การใช้งานไม่เพียงพอสำหรับส่งคำขอ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'
          : 'ไม่สามารถบันทึกคำขอจดโดเมนได้ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setSubmittingOrder(false);
    }
  };

  return (
    <div className="py-10 lg:py-14 bg-slate-50 min-h-[75vh]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-blue-800">ค้นหาและส่งคำขอจดโดเมน</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            ตรวจสอบชื่อโดเมนที่ใช่สำหรับธุรกิจของคุณ
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
            กรอกชื่อโดเมนที่ต้องการและเลือกนามสกุล (TLD) เช่น .com .net .org .info .co.th เพื่อดูสถานะจำลองและราคาตัวอย่าง
          </p>
        </div>

        <SandboxBanner />

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1 flex items-center gap-3 border border-slate-200 rounded-lg px-4 py-3 bg-slate-50 focus-within:bg-white focus-within:border-blue-700 focus-within:ring-2 focus-within:ring-blue-700/15">
              <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              <label htmlFor="domain-search-input" className="sr-only">
                ชื่อโดเมน
              </label>
              <input
                id="domain-search-input"
                type="text"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="พิมพ์ชื่อโดเมน เช่น techbangkok หรือ siamcloud.co.th"
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-6 py-3 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {searching ? 'กำลังตรวจสอบ...' : 'ตรวจสอบโดเมน'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 mr-1">กรองนามสกุล TLD:</span>
            <button
              type="button"
              onClick={clearTldFilter}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                selectedTlds.length === 0
                  ? 'bg-blue-800 text-white border-blue-800'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
              }`}
            >
              ทั้งหมด ({activeCatalog.length})
            </button>
            {activeCatalog.map((item) => {
              const active = selectedTlds.includes(item.tld);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleTld(item.tld)}
                  className={`px-3 py-1.5 text-xs font-mono font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-blue-50 text-blue-900 border-blue-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {item.tld}
                </button>
              );
            })}
          </div>
        </div>

        {searchError && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-5 py-4 text-sm">
            {searchError}
          </div>
        )}

        {hasSearched && !searchError && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                ผลการค้นหาในระบบ Sandbox ({results.length} รายการ)
              </h2>
              <span className="text-xs text-slate-500">
                ราคาที่แสดงเป็นราคาตัวอย่างต่อปี (THB)
              </span>
            </div>

            {searching ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
                ))}
              </div>
            ) : results.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                ไม่พบรายการ TLD ที่ตรงกับตัวกรองของคุณ
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {results.map((item) => (
                  <div
                    key={item.tldId}
                    className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-lg font-bold text-slate-900">
                          {item.domainName}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            item.available ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {item.available ? (
                            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-4 h-4" aria-hidden="true" />
                          )}
                          {item.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {item.reason} ·{' '}
                        {item.privacyIncluded ? 'รวม WHOIS Privacy' : 'ไม่รวม WHOIS Privacy'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between md:justify-end gap-6">
                      <div className="text-left md:text-right">
                        <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                          ฿{item.registerPriceThb.toLocaleString('th-TH')}
                          <span className="text-xs font-sans font-normal text-slate-500"> / ปี</span>
                        </p>
                        <p className="font-mono tabular-nums text-xs text-slate-500">
                          ต่ออายุ ฿{item.renewPriceThb.toLocaleString('th-TH')}/ปี
                        </p>
                      </div>

                      {item.available ? (
                        <button
                          type="button"
                          onClick={() => handleOpenOrder(item)}
                          className="px-4 py-2.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          ส่งคำขอจดโดเมน
                        </button>
                      ) : (
                        <span className="px-4 py-2.5 bg-slate-100 text-slate-500 text-sm font-medium rounded-lg whitespace-nowrap shrink-0">
                          ไม่สามารถส่งคำขอได้
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {!hasSearched && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
            <p className="text-base font-bold text-slate-900">ตัวอย่างการทดสอบค้นหาใน Sandbox</p>
            <p className="text-sm text-slate-600 max-w-xl mx-auto">
              ลองค้นหาชื่อธุรกิจทั่วไป เช่น{' '}
              <span className="font-mono text-blue-800">techbangkok</span> เพื่อดูสถานะว่าง หรือคำสงวน เช่น{' '}
              <span className="font-mono text-blue-800">google</span> เพื่อดูสถานะไม่ว่างในระบบจำลอง
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
              {['techbangkok', 'siamcloud', 'google'].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => {
                    setQueryInput(sample);
                    void runSearch(sample, selectedTlds, activeCatalog);
                  }}
                  className="px-3.5 py-2 text-xs font-mono font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors cursor-pointer"
                >
                  ทดสอบ: {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {selectedDomain && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`ส่งคำขอจดโดเมน ${selectedDomain.domainName}`}
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          >
            <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <p className="text-xs font-semibold text-blue-800">คำขอจดทะเบียนโดเมน (Sandbox)</p>
                  <h3 className="text-xl font-bold font-mono text-slate-900 mt-1">
                    {selectedDomain.domainName}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedDomain(null)}
                  className="text-sm font-semibold text-slate-500 hover:text-slate-900 px-2 py-1 cursor-pointer"
                >
                  ปิด
                </button>
              </div>

              {submittedOrderCode ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 space-y-2">
                    <p className="text-sm font-bold text-blue-950">
                      บันทึกคำขอในระบบ Sandbox สำเร็จแล้ว
                    </p>
                    <p className="text-sm text-slate-700">
                      รหัสคำขอของคุณคือ{' '}
                      <span className="font-mono font-bold text-blue-900">{submittedOrderCode}</span>{' '}
                      สถานะปัจจุบัน: <strong>รอผู้ดูแลระบบตรวจสอบ</strong>
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed pt-1">
                      หมายเหตุโปร่งใส: คำขอนี้เป็นการบันทึกในฐานข้อมูล Firestore โหมด Sandbox เท่านั้น
                      ยังไม่ใช่การจดทะเบียนโดเมนจริงกับ Registrar และยังไม่มีการเรียกเก็บเงินจริง
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedDomain(null)}
                      className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      ค้นหาชื่ออื่นต่อ
                    </button>
                    <Link
                      to="/account"
                      className="px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg inline-flex items-center gap-1.5"
                    >
                      ดูประวัติคำขอของฉัน
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : !firebaseUser ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600 leading-relaxed">
                    กรุณาเข้าสู่ระบบหรือสมัครสมาชิกก่อนส่งคำขอจดโดเมน เพื่อให้ระบบบันทึกคำขอลงในบัญชีลูกค้าของคุณอย่างปลอดภัย
                  </p>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      to={`/register?redirect=${encodeURIComponent(`/domains?q=${selectedDomain.domainName}`)}`}
                      className="px-4 py-2 text-sm font-semibold text-blue-900 border border-blue-200 hover:bg-blue-50 rounded-lg"
                    >
                      สมัครสมาชิก
                    </Link>
                    <Link
                      to={`/login?redirect=${encodeURIComponent(`/domains?q=${selectedDomain.domainName}`)}`}
                      className="px-5 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg"
                    >
                      เข้าสู่ระบบเพื่อส่งคำขอ
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitOrder} className="space-y-4">
                  <div>
                    <label
                      htmlFor="order-years"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      ระยะเวลาที่ต้องการขอจดทะเบียน (ปี)
                    </label>
                    <select
                      id="order-years"
                      value={years}
                      onChange={(e) => setYears(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:border-blue-700"
                    >
                      {[1, 2, 3, 4, 5].map((y) => (
                        <option key={y} value={y}>
                          {y} ปี
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      บริการเสริมที่ต้องการแจ้งความประสงค์
                    </p>
                    {Object.entries(SERVICE_ADDON_PRICING).map(([key, info]) => {
                      const includedFree =
                        key === 'Domain Privacy' && selectedDomain.privacyIncluded;
                      return (
                        <label
                          key={key}
                          className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5 text-sm text-slate-800">
                            <input
                              type="checkbox"
                              checked={addons.includes(key)}
                              onChange={() => toggleAddon(key)}
                              className="w-4 h-4 text-blue-800 rounded border-slate-300"
                            />
                            {info.label}
                          </span>
                          <span className="font-mono tabular-nums text-xs font-semibold text-slate-600">
                            {includedFree || info.priceThb === 0
                              ? 'รวมในแพ็กเกจ'
                              : `+฿${info.priceThb.toLocaleString('th-TH')}${info.perYear ? '/ปี' : ''}`}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="order-note"
                      className="block text-sm font-semibold text-slate-700 mb-1.5"
                    >
                      หมายเหตุเพิ่มเติมถึงทีมงาน (ไม่บังคับ)
                    </label>
                    <textarea
                      id="order-note"
                      rows={2}
                      maxLength={400}
                      value={customerNote}
                      onChange={(e) => setCustomerNote(e.target.value)}
                      placeholder="เช่น ต้องการให้ช่วยตั้งค่า DNS หรือเชื่อมโยงเว็บไซต์บริษัท"
                      className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
                    />
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-500">ประมาณการราคา Sandbox รวม</p>
                      <p className="text-xs text-slate-500">ยังไม่มีการชำระเงินจริง</p>
                    </div>
                    <p className="font-mono tabular-nums text-xl font-extrabold text-blue-900">
                      ฿{computedQuote.toLocaleString('th-TH')}
                    </p>
                  </div>

                  {orderError && (
                    <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                      {orderError}
                    </p>
                  )}

                  <div className="flex items-center justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedDomain(null)}
                      className="px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      ยกเลิก
                    </button>
                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
                    >
                      {submittingOrder ? 'กำลังส่งคำขอ...' : 'ยืนยันส่งคำขอ (Sandbox)'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const SERVICES_DETAIL = [
  {
    id: 'domain-registration',
    number: '01.',
    name: 'Domain Registration',
    thaiName: 'บริการค้นหาและส่งคำขอจดทะเบียนโดเมน',
    icon: Globe,
    summary:
      'บริหารจัดการชื่อโดเมนสำหรับองค์กรและธุรกิจออนไลน์ รองรับนามสกุลยอดนิยม (.com, .net, .org, .info, .co.th) พร้อมระบบติดตามสถานะคำขอแบบโปร่งใส',
    highlights: [
      'รองรับทั้งโดเมนสากล (.com, .net, .org, .info) และโดเมนนิติบุคคลไทย (.co.th)',
      'ส่งคำขอได้ตั้งแต่ 1 ถึง 5 ปี พร้อมการประมาณการค่าใช้จ่ายล่วงหน้าชัดเจน',
      'บันทึกคำขอและสถานะการอนุมัติแบบถาวรในบัญชีลูกค้า',
      'ออกแบบสถาปัตยกรรมรองรับการเชื่อมต่อ Registrar API จริงในอนาคต',
    ],
  },
  {
    id: 'dns-management',
    number: '02.',
    name: 'DNS Management',
    thaiName: 'บริการจัดการระเบียน DNS มาตรฐานองค์กร',
    icon: Server,
    summary:
      'ควบคุมการชี้เส้นทางโดเมนไปยังเว็บเซิร์ฟเวอร์ อีเมลองค์กร และบริการคลาวด์ด้วยโครงสร้าง DNS ที่มีความเสถียรและตรวจสอบความถูกต้องได้ง่าย',
    highlights: [
      'รองรับระเบียนหลักครบถ้วน: A, AAAA, CNAME, MX, TXT, SPF, DKIM และ SRV',
      'ปรับเปลี่ยน Nameserver และตั้งค่า Subdomain ได้อย่างเป็นระบบ',
      'ลดระยะเวลา Propagation ด้วยโครงสร้าง Anycast DNS (เมื่อเชื่อมต่อระบบจริง)',
      'มีทีมวิศวกรให้คำแนะนำการตั้งค่าสำหรับการเชื่อมต่อ Google Workspace หรือ Microsoft 365',
    ],
  },
  {
    id: 'domain-privacy',
    number: '03.',
    name: 'Domain Privacy',
    thaiName: 'บริการปกป้องความเป็นส่วนตัวข้อมูล WHOIS',
    icon: ShieldCheck,
    summary:
      'ปกปิดข้อมูลส่วนบุคคลของผู้ถือครองโดเมนจากการค้นหา WHOIS สาธารณะ เพื่อลดปัญหาสแปม การดึงข้อมูลติดต่ออัตโนมัติ และความเสี่ยงด้านความปลอดภัย',
    highlights: [
      'แทนที่อีเมลและเบอร์โทรจริงในฐานข้อมูล WHOIS สาธารณะด้วยข้อมูลตัวแทนที่ปลอดภัย',
      'ช่วยป้องกันการโจมตีแบบ Phishing และ Domain Hijacking เบื้องต้น',
      'รวมในแพ็กเกจโดเมนสากลหลัก (.com, .net, .org) ตามเงื่อนไขของ TLD',
      'เปิด-ปิดการแสดงผลข้อมูลได้ตามความต้องการขององค์กรเมื่อเชื่อมต่อ Registrar จริง',
    ],
  },
  {
    id: 'website-setup',
    number: '04.',
    name: 'Website Setup',
    thaiName: 'บริการติดตั้งและวางโครงสร้างเว็บไซต์ธุรกิจ',
    icon: LayoutGrid,
    summary:
      'บริการเตรียมความพร้อมเว็บไซต์องค์กรมาตรฐานเบราว์เซอร์ที่รองรับ Desktop, Tablet และ Mobile อย่างสมบูรณ์ พร้อมตั้งค่าความปลอดภัยและการค้นหาเบื้องต้น',
    highlights: [
      'ออกแบบโครงสร้างเว็บไซต์องค์กรที่เปิดใช้งานผ่าน Chrome, Edge และ Safari ได้ทันที',
      'ติดตั้ง HTTPS / SSL Certificate และตั้งค่า Redirect มาตรฐาน',
      'วางโครงสร้าง SEO พื้นฐาน: Title, Meta Description, Open Graph และ Sitemap',
      'เชื่อมต่อกับโดเมนและระบบ DNS ที่อยู่ภายใต้บัญชี HG94K ของคุณได้อย่างลงตัว',
    ],
  },
];

function ServicesPage() {
  return (
    <div className="py-10 lg:py-16 bg-slate-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-3xl space-y-4">
          <p className="text-sm font-semibold text-blue-800">HG94K Service Portfolio</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            บริการด้านโดเมนและโครงสร้างเว็บไซต์ครบวงจร
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            HG94K Domain &amp; Web Services มุ่งเน้นความน่าเชื่อถือและความโปร่งใสในทุกขั้นตอน
            ตั้งแต่การเลือกชื่อโดเมน การดูแล DNS การปกป้องข้อมูล WHOIS ไปจนถึงการติดตั้งเว็บไซต์สำหรับธุรกิจ
          </p>
        </div>

        <SandboxBanner />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {SERVICES_DETAIL.map((service) => {
            const Icon = service.icon;
            return (
              <article
                key={service.id}
                className="bg-white border border-slate-200 rounded-xl p-7 flex flex-col justify-between gap-6"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-mono text-sm font-bold text-blue-800">
                      {service.number} {service.name}
                    </span>
                    <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-800 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900">{service.thaiName}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{service.summary}</p>
                  <ul className="space-y-2.5 pt-2 border-t border-slate-100">
                    {service.highlights.map((point) => (
                      <li key={point} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <Check className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-2">
                  <Link
                    to="/domains"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800 hover:text-blue-900"
                  >
                    ค้นหาโดเมนและเลือกบริการนี้
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>

        <section className="bg-white border border-slate-200 rounded-xl p-7 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800">
              <Layers className="w-4 h-4" aria-hidden="true" />
              <span>สถาปัตยกรรม Service Adapter สำหรับการขยายสู่ Production</span>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              แยกชั้นการเชื่อมต่อ Registrar API และ Payment Gateway อย่างเป็นระบบ
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              ระบบตรวจสอบโดเมนและคำนวณราคาในเว็บไซต์นี้ทำงานผ่านอินเทอร์เฟซกลาง{' '}
              <span className="font-mono text-slate-900">RegistrarAdapter</span> โดยเวอร์ชันเริ่มต้นเชื่อมต่อกับ{' '}
              <span className="font-mono text-slate-900">SandboxRegistrarAdapter</span>{' '}
              เพื่อสาธิตการทำงานอย่างโปร่งใส และสามารถสลับมาใช้งาน Cloudflare Registrar API, EPP Registrar
              หรือระบบชำระเงินจริงได้ทันทีเมื่อได้รับสิทธิ์ API
            </p>
          </div>
          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col gap-3 justify-end">
            <Link
              to="/pricing"
              className="px-5 py-3 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg text-center transition-colors"
            >
              ตรวจสอบตารางราคา (Sandbox)
            </Link>
            <Link
              to="/domains"
              className="px-5 py-3 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg text-center transition-colors"
            >
              ทดลองค้นหาโดเมน
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}

function PricingPage() {
  const [catalog, setCatalog] = useState<DomainOffering[]>(
    DEFAULT_TLD_CATALOG.map((item) => ({ ...item }))
  );
  const [loading, setLoading] = useState(true);
  const [showInactive, setShowInactive] = useState(false);

  useEffect(() => {
    let active = true;
    fetchDomainCatalog()
      .then((items) => {
        if (active && items.length > 0) {
          setCatalog(items);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleRows = showInactive ? catalog : catalog.filter((item) => item.active);

  return (
    <div className="py-10 lg:py-16 bg-slate-50 min-h-[75vh]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-blue-800">อัตราค่าบริการ (Sandbox / ราคาตัวอย่าง)</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            ตารางราคาโดเมนและบริการเสริม
          </h1>
          <p className="text-base text-slate-600 max-w-2xl">
            ราคาทั้งหมดด้านล่างเป็นราคา Sandbox / ราคาตัวอย่างสำหรับการทดสอบระบบและประเมินงบประมาณเบื้องต้น
            จนกว่าจะเชื่อมต่อผู้ให้บริการจดทะเบียนโดเมนและระบบชำระเงินจริง
          </p>
        </div>

        <SandboxBanner />

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">ราคาโดเมนแยกตามนามสกุล (TLD)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                สกุลเงินบาท (THB) · ระบุชัดเจนว่าเป็นราคา Sandbox / ตัวอย่าง
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInactive((prev) => !prev)}
              className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
            >
              {showInactive ? 'แสดงเฉพาะรายการที่เปิดให้บริการ' : 'แสดงรายการทั้งหมด'}
            </button>
          </div>

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 px-6">นามสกุล (TLD)</th>
                    <th className="py-3.5 px-4">หมวดหมู่</th>
                    <th className="py-3.5 px-4 text-right">จดทะเบียน / ปี (Sandbox)</th>
                    <th className="py-3.5 px-4 text-right">ต่ออายุ / ปี (Sandbox)</th>
                    <th className="py-3.5 px-4 text-center">WHOIS Privacy</th>
                    <th className="py-3.5 px-4 text-center">สถานะ</th>
                    <th className="py-3.5 px-6 text-right">ดำเนินการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {visibleRows.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-4 px-6">
                        <span className="font-mono font-bold text-base text-blue-900">{item.tld}</span>
                        <p className="text-xs text-slate-500 mt-0.5 max-w-xs">{item.description}</p>
                      </td>
                      <td className="py-4 px-4 text-slate-700 whitespace-nowrap">{item.category}</td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        ฿{item.registerPriceThb.toLocaleString('th-TH')}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        ฿{item.renewPriceThb.toLocaleString('th-TH')}
                      </td>
                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        {item.privacyIncluded ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 whitespace-nowrap">
                            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                            รวมในแพ็กเกจ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-500 whitespace-nowrap">
                            <Minus className="w-4 h-4 shrink-0" aria-hidden="true" />
                            ตัวเลือกเสริม
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            item.active ? 'text-blue-800' : 'text-slate-400'
                          }`}
                        >
                          {item.active ? 'เปิดให้ส่งคำขอ' : 'ปิดใช้งานชั่วคราว'}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right whitespace-nowrap">
                        {item.active ? (
                          <Link
                            to={`/domains?tld=${encodeURIComponent(item.tld)}`}
                            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-800 hover:text-blue-900"
                          >
                            ตรวจสอบชื่อ
                            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </Link>
                        ) : (
                          <span className="text-xs text-slate-400">งดรับคำขอ</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              บริการเสริมด้าน DNS และเว็บไซต์ (ราคาตัวอย่าง Sandbox)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              สามารถเลือกแนบไปพร้อมกับคำขอจดโดเมนในหน้าค้นหาโดเมนได้
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {Object.entries(SERVICE_ADDON_PRICING).map(([key, info]) => (
              <div key={key} className="border border-slate-200 rounded-xl p-5 bg-slate-50/50 space-y-2">
                <h3 className="text-sm font-bold text-slate-900">{info.label}</h3>
                <p className="font-mono tabular-nums text-xl font-extrabold text-blue-900">
                  {info.priceThb === 0
                    ? '฿0 (รวมกับโดเมน)'
                    : `฿${info.priceThb.toLocaleString('th-TH')}${info.perYear ? ' / ปี' : ' (ครั้งเดียว)'}`}
                </p>
                <p className="text-xs text-slate-500">ราคาประมาณการในโหมด Sandbox</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function mapFirebaseAuthError(err: unknown): { message: string; isProviderDisabled?: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง' };
    case 'auth/too-many-requests':
      return { message: 'มีการพยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่' };
    case 'auth/operation-not-allowed':
      return {
        message:
          'ผู้ดูแลระบบยังไม่ได้เปิดใช้งานวิธีเข้าสู่ระบบด้วย Email/Password ใน Firebase Console (Authentication -> Sign-in method) คุณสามารถใช้ปุ่มเข้าสู่ระบบด้วย Google ด้านล่างได้ทันที',
        isProviderDisabled: true,
      };
    case 'auth/popup-closed-by-user':
      return { message: 'ยกเลิกการเข้าสู่ระบบด้วย Google' };
    default:
      return { message: 'ไม่สามารถเข้าสู่ระบบได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง' };
  }
}

function LoginPage() {
  const { firebaseUser, verifiedRole, loginWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [providerDisabledHelp, setProviderDisabledHelp] = useState(false);

  if (firebaseUser) {
    if (redirectTarget.startsWith('/')) {
      return <Navigate to={redirectTarget} replace />;
    }
    return <Navigate to={verifiedRole === 'admin' ? '/admin' : '/account'} replace />;
  }

  const handleEmailLogin = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setProviderDisabledHelp(false);

    if (!email.trim() || !password) {
      setErrorMsg('กรุณากรอกอีเมลและรหัสผ่าน');
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      if (redirectTarget.startsWith('/')) {
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
      setProviderDisabledHelp(Boolean(mapped.isProviderDisabled));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMsg('');
    setSubmitting(true);
    try {
      await loginWithGoogle();
      if (redirectTarget.startsWith('/')) {
        navigate(redirectTarget, { replace: true });
      }
    } catch (err) {
      const mapped = mapFirebaseAuthError(err);
      setErrorMsg(mapped.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">เข้าสู่ระบบ HG94K</h1>
          <p className="text-sm text-slate-600">
            จัดการคำขอจดโดเมนและตรวจสอบสถานะบริการในบัญชีของคุณ
          </p>
        </div>

        <form onSubmit={handleEmailLogin} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-slate-700 mb-1.5">
              อีเมล
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">
                รหัสผ่าน
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-blue-800 hover:text-blue-900"
              >
                ลืมรหัสผ่าน?
              </Link>
            </div>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15"
            />
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>{errorMsg}</p>
                {providerDisabledHelp && (
                  <p className="text-xs text-red-700">
                    สำหรับผู้ดูแล: เปิดได้ที่ Firebase Console &rarr; Authentication &rarr; Sign-in method &rarr; Email/Password
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            {submitting ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบด้วยอีเมล'}
          </button>
        </form>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="px-3 text-xs text-slate-400">หรือ</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={handleGoogleLogin}
          className="w-full py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          เข้าสู่ระบบด้วย Google
        </button>

        <p className="text-center text-sm text-slate-600">
          ยังไม่มีบัญชีลูกค้า?{' '}
          <Link to="/register" className="font-semibold text-blue-800 hover:text-blue-900">
            สมัครสมาชิกใหม่
          </Link>
        </p>
      </div>
    </div>
  );
}

function RegisterPage() {
  const { firebaseUser, registerWithEmail, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTarget = searchParams.get('redirect') || '/account';

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (firebaseUser) {
    return <Navigate to={redirectTarget.startsWith('/') ? redirectTarget : '/account'} replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!displayName.trim() || !email.trim()) {
      setErrorMsg('กรุณากรอกชื่อ-นามสกุลและอีเมลให้ครบถ้วน');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }

    setSubmitting(true);
    try {
      await registerWithEmail({
        email,
        password,
        displayName,
        company,
        phone,
      });
      navigate(redirectTarget.startsWith('/') ? redirectTarget : '/account', { replace: true });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/email-already-in-use') {
        setErrorMsg('อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบหรือใช้อีเมลอื่น');
      } else if (code === 'auth/invalid-email') {
        setErrorMsg('รูปแบบอีเมลไม่ถูกต้อง');
      } else if (code === 'auth/weak-password') {
        setErrorMsg('รหัสผ่านคาดเดาง่ายเกินไป กรุณาใช้ตัวอักษรและตัวเลขอย่างน้อย 6 ตัว');
      } else if (code === 'auth/operation-not-allowed') {
        setErrorMsg(
          'ยังไม่ได้เปิดใช้งานการสมัครสมาชิกด้วย Email/Password ใน Firebase Console (Authentication -> Sign-in method) คุณสามารถสมัครด้วย Google ด้านล่างได้ทันที'
        );
      } else {
        setErrorMsg('ไม่สามารถสมัครสมาชิกได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">สมัครสมาชิก HG94K</h1>
          <p className="text-sm text-slate-600">
            สร้างบัญชีลูกค้าเพื่อส่งคำขอจดทะเบียนโดเมนและติดตามสถานะในระบบ Sandbox
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="block text-sm font-semibold text-slate-700 mb-1.5">
                ชื่อ-นามสกุล หรือชื่อผู้ติดต่อ
              </label>
              <input
                id="reg-name"
                type="text"
                required
                maxLength={100}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="สมชาย ใจดี"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="reg-email" className="block text-sm font-semibold text-slate-700 mb-1.5">
                อีเมลสำหรับเข้าสู่ระบบ
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                maxLength={160}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="reg-company" className="block text-sm font-semibold text-slate-700 mb-1.5">
                บริษัท / องค์กร (ไม่บังคับ)
              </label>
              <input
                id="reg-company"
                type="text"
                maxLength={120}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="บริษัท ตัวอย่าง จำกัด"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-sm font-semibold text-slate-700 mb-1.5">
                เบอร์โทรศัพท์ (ไม่บังคับ)
              </label>
              <input
                id="reg-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="08X-XXX-XXXX"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="reg-pass" className="block text-sm font-semibold text-slate-700 mb-1.5">
                รหัสผ่าน (อย่างน้อย 6 ตัว)
              </label>
              <input
                id="reg-pass"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            <div>
              <label
                htmlFor="reg-pass-confirm"
                className="block text-sm font-semibold text-slate-700 mb-1.5"
              >
                ยืนยันรหัสผ่าน
              </label>
              <input
                id="reg-pass-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <UserPlus className="w-4 h-4" aria-hidden="true" />
            {submitting ? 'กำลังสร้างบัญชี...' : 'สมัครสมาชิก'}
          </button>
        </form>

        <div className="relative flex items-center">
          <div className="flex-grow border-t border-slate-200" />
          <span className="px-3 text-xs text-slate-400">หรือ</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => void loginWithGoogle()}
          className="w-full py-2.5 px-4 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          สมัคร / เข้าสู่ระบบด้วย Google
        </button>

        <p className="text-center text-sm text-slate-600">
          มีบัญชีอยู่แล้ว?{' '}
          <Link to="/login" className="font-semibold text-blue-800 hover:text-blue-900">
            เข้าสู่ระบบ
          </Link>
        </p>
      </div>
    </div>
  );
}

function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim()) {
      setErrorMsg('กรุณากรอกอีเมลที่ลงทะเบียนไว้');
      return;
    }

    setSubmitting(true);
    try {
      await requestPasswordReset(email);
      setSent(true);
    } catch {
      setErrorMsg('ไม่สามารถส่งอีเมลรีเซ็ตรหัสผ่านได้ กรุณาตรวจสอบอีเมลอีกครั้ง');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-slate-50 flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-7 sm:p-8 space-y-6">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-slate-900">ลืมรหัสผ่าน</h1>
          <p className="text-sm text-slate-600">
            กรอกอีเมลที่ใช้สมัครสมาชิก ระบบจะส่งลิงก์สำหรับตั้งรหัสผ่านใหม่ผ่าน Firebase Authentication
          </p>
        </div>

        {sent ? (
          <div className="rounded-xl border border-blue-200 bg-blue-50 p-5 space-y-3">
            <div className="flex items-center gap-2 text-blue-900 font-bold text-sm">
              <MailCheck className="w-5 h-5" aria-hidden="true" />
              <span>ส่งคำขอรีเซ็ตรหัสผ่านแล้ว</span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              หากอีเมล <span className="font-mono">{email}</span> ลงทะเบียนในระบบไว้
              คุณจะได้รับลิงก์สำหรับตั้งรหัสผ่านใหม่ทางกล่องจดหมาย
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-sm font-semibold text-slate-700 mb-1.5">
                อีเมล
              </label>
              <input
                id="reset-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>

            {errorMsg && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'กำลังส่งคำขอ...' : 'ส่งลิงก์รีเซ็ตรหัสผ่าน'}
            </button>
          </form>
        )}

        <div className="text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-800 hover:text-blue-900"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            กลับไปหน้าเข้าสู่ระบบ
          </Link>
        </div>
      </div>
    </div>
  );
}

function renderOrderStatus(status: OrderStatus) {
  switch (status) {
    case 'approved':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          อนุมัติคำขอแล้ว (Sandbox)
        </span>
      );
    case 'rejected':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          ปฏิเสธคำขอ
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
          ยกเลิกโดยลูกค้า
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          รอผู้ดูแลตรวจสอบ
        </span>
      );
  }
}

function AccountPage() {
  const { firebaseUser, profile, verifiedRole, loading: authLoading, refreshProfile } = useAuth();

  const [displayName, setDisplayName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [orders, setOrders] = useState<DomainOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [cancelTarget, setCancelTarget] = useState<DomainOrder | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setCompany(profile.company || '');
      setPhone(profile.phone || '');
    }
  }, [profile]);

  const loadOrders = useCallback(async () => {
    if (!firebaseUser) return;
    setOrdersLoading(true);
    setOrdersError('');
    try {
      const list = await fetchCustomerOrders(firebaseUser.uid);
      setOrders(list);
    } catch {
      setOrdersError('ไม่สามารถโหลดประวัติคำขอจดโดเมนได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setOrdersLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (firebaseUser) {
      void loadOrders();
    }
  }, [firebaseUser, loadOrders]);

  if (authLoading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12 space-y-4">
        <div className="h-10 w-64 bg-slate-200 rounded-lg animate-pulse" />
        <div className="h-64 bg-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login?redirect=/account" replace />;
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileFeedback(null);
    try {
      await updateCustomerProfile(firebaseUser.uid, { displayName, company, phone });
      await refreshProfile();
      setProfileFeedback({ type: 'ok', text: 'บันทึกข้อมูลโปรไฟล์เรียบร้อยแล้ว' });
    } catch {
      setProfileFeedback({ type: 'err', text: 'ไม่สามารถบันทึกข้อมูลโปรไฟล์ได้' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget?.id) return;
    setCancelling(true);
    try {
      await cancelCustomerOrder(cancelTarget.id);
      setCancelTarget(null);
      await loadOrders();
    } catch {
      setOrdersError('ไม่สามารถยกเลิกคำขอได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="py-10 lg:py-14 bg-slate-50 min-h-[75vh]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-800">บัญชีลูกค้า HG94K</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              ข้อมูลโปรไฟล์และประวัติคำขอโดเมน
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {verifiedRole === 'admin' && (
              <Link
                to="/admin"
                className="px-4 py-2 text-sm font-semibold text-blue-900 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
              >
                ไปยังหลังบ้าน Admin
              </Link>
            )}
            <Link
              to="/domains"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap"
            >
              ส่งคำขอโดเมนใหม่
            </Link>
          </div>
        </div>

        <SandboxBanner compact />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-base font-bold text-slate-900">ข้อมูลผู้ใช้งาน</h2>
              <p className="text-xs text-slate-500 mt-1">
                สิทธิ์การใช้งาน:{' '}
                <span className="font-mono font-semibold text-blue-800">{verifiedRole}</span>
              </p>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">อีเมลบัญชี</label>
                <p className="text-sm font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 truncate">
                  {firebaseUser.email}
                </p>
              </div>

              <div>
                <label htmlFor="acc-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  ชื่อ-นามสกุล
                </label>
                <input
                  id="acc-name"
                  type="text"
                  required
                  maxLength={100}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label
                  htmlFor="acc-company"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  บริษัท / องค์กร
                </label>
                <input
                  id="acc-company"
                  type="text"
                  maxLength={120}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder="ระบุชื่อองค์กร (ถ้ามี)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
                />
              </div>

              <div>
                <label htmlFor="acc-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  เบอร์โทรศัพท์ติดต่อ
                </label>
                <input
                  id="acc-phone"
                  type="tel"
                  maxLength={30}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="08X-XXX-XXXX"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
                />
              </div>

              {profileFeedback && (
                <p
                  className={`text-xs px-3 py-2 rounded-lg border ${
                    profileFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  {profileFeedback.text}
                </p>
              )}

              <button
                type="submit"
                disabled={savingProfile}
                className="w-full py-2.5 px-4 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingProfile ? 'กำลังบันทึก...' : 'บันทึกข้อมูลส่วนตัว'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  ประวัติคำขอจดทะเบียนโดเมน ({orders.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  ข้อมูลถูกจัดเก็บถาวรใน Cloud Firestore สำหรับบัญชีของคุณเท่านั้น
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadOrders()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                รีเฟรช
              </button>
            </div>

            {ordersLoading ? (
              <div className="p-6 space-y-3">
                {[1, 2, 3].map((r) => (
                  <div key={r} className="h-16 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : ordersError ? (
              <div className="p-8 text-center space-y-3">
                <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
                <p className="text-sm text-red-700">{ordersError}</p>
                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  ลองใหม่อีกครั้ง
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Search className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-base font-semibold text-slate-800">ยังไม่มีประวัติคำขอจดโดเมน</p>
                <p className="text-sm text-slate-500">
                  เริ่มต้นค้นหาชื่อโดเมนที่ต้องการและส่งคำขอในโหมด Sandbox ได้ทันที
                </p>
                <Link
                  to="/domains"
                  className="inline-block mt-2 px-4 py-2 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg"
                >
                  ค้นหาโดเมนเลย
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="p-5 sm:p-6 space-y-3 hover:bg-slate-50/60 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-base font-bold text-slate-900">
                          {order.domainName}
                        </span>
                        <span className="text-xs font-mono text-slate-500">{order.orderCode}</span>
                      </div>
                      <div>{renderOrderStatus(order.status)}</div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span>ระยะเวลา: {order.years} ปี</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-800">
                        ประมาณการ ฿{order.quotedPriceThb.toLocaleString('th-TH')} (Sandbox)
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">ส่งเมื่อ {formatThaiDateTime(order.createdAt)}</span>
                    </div>

                    {order.addons.length > 0 && (
                      <p className="text-xs text-slate-600">
                        บริการเสริม: {order.addons.join(' · ')}
                      </p>
                    )}

                    {order.adminNote && (
                      <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                        หมายเหตุจากผู้ดูแลระบบ: {order.adminNote}
                      </p>
                    )}

                    {order.status === 'pending' && (
                      <div className="pt-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setCancelTarget(order)}
                          className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg transition-colors cursor-pointer"
                        >
                          ยกเลิกคำขอนี้
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="ยืนยันการยกเลิกคำขอจดโดเมน"
        description={`คุณต้องการยกเลิกคำขอ ${cancelTarget?.orderCode || ''} สำหรับโดเมน ${cancelTarget?.domainName || ''} ใช่หรือไม่?`}
        confirmLabel="ยืนยันยกเลิกคำขอ"
        tone="danger"
        busy={cancelling}
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}

type AdminTab = 'orders' | 'domains' | 'users' | 'audit';
const PAGE_SIZE = 10;

function PaginationBar({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (next: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
      <span className="tabular-nums">
        หน้า {page} จาก {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          ก่อนหน้า
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="px-3 py-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
        >
          ถัดไป
        </button>
      </div>
    </div>
  );
}

function AdminPage() {
  const { firebaseUser, profile, verifiedRole, loading: authLoading } = useAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const [orders, setOrders] = useState<DomainOrder[]>([]);
  const [domains, setDomains] = useState<DomainOffering[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  const [orderFilter, setOrderFilter] = useState<'all' | OrderStatus>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [orderPage, setOrderPage] = useState(1);

  const [reviewTarget, setReviewTarget] = useState<{
    order: DomainOrder;
    decision: 'approved' | 'rejected';
  } | null>(null);
  const [adminNoteInput, setAdminNoteInput] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  const [domainFormOpen, setDomainFormOpen] = useState(false);
  const [editingDomainIsNew, setEditingDomainIsNew] = useState(true);
  const [domainTld, setDomainTld] = useState('');
  const [domainCategory, setDomainCategory] = useState('ธุรกิจสากล');
  const [domainRegPrice, setDomainRegPrice] = useState(450);
  const [domainRenewPrice, setDomainRenewPrice] = useState(490);
  const [domainPrivacy, setDomainPrivacy] = useState(true);
  const [domainActive, setDomainActive] = useState(true);
  const [domainDesc, setDomainDesc] = useState('');
  const [domainSaveBusy, setDomainSaveBusy] = useState(false);

  const [domainConfirm, setDomainConfirm] = useState<{
    type: 'toggle' | 'delete';
    item: DomainOffering;
  } | null>(null);
  const [domainConfirmBusy, setDomainConfirmBusy] = useState(false);

  const [userConfirm, setUserConfirm] = useState<{
    user: UserProfile;
    nextRole: UserRole;
    nextStatus: UserStatus;
  } | null>(null);
  const [userConfirmBusy, setUserConfirmBusy] = useState(false);
  const [userPage, setUserPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);

  const actor = useMemo(
    () => ({
      uid: firebaseUser?.uid || '',
      name: profile?.displayName || firebaseUser?.displayName || firebaseUser?.email || 'Admin',
    }),
    [firebaseUser, profile]
  );

  const loadAllAdminData = useCallback(async () => {
    if (!firebaseUser || verifiedRole !== 'admin') return;
    setLoading(true);
    setErrorMsg('');
    try {
      await seedDefaultDomainsIfEmpty(actor);
      const [ordersList, domainsList, usersList, logsList] = await Promise.all([
        fetchAllOrdersForAdmin(),
        fetchDomainCatalog(),
        fetchAllUsersForAdmin(),
        fetchAuditLogs(),
      ]);
      setOrders(ordersList);
      setDomains(domainsList);
      setUsers(usersList);
      setAuditLogs(logsList);
    } catch {
      setErrorMsg('ไม่สามารถโหลดข้อมูลหลังบ้านได้ กรุณาตรวจสอบสิทธิ์ผู้ดูแลระบบและการเชื่อมต่อ Firestore');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, verifiedRole, actor]);

  useEffect(() => {
    if (!authLoading && firebaseUser && verifiedRole === 'admin') {
      void loadAllAdminData();
    }
  }, [authLoading, firebaseUser, verifiedRole, loadAllAdminData]);

  const kpis = useMemo(() => {
    const pendingCount = orders.filter((o) => o.status === 'pending').length;
    const approvedOrders = orders.filter((o) => o.status === 'approved');
    const approvedTotalThb = approvedOrders.reduce((acc, o) => acc + (o.quotedPriceThb || 0), 0);
    return {
      members: users.length,
      domains: domains.length,
      totalOrders: orders.length,
      pendingOrders: pendingCount,
      approvedCount: approvedOrders.length,
      approvedTotalThb,
    };
  }, [orders, domains, users]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderFilter !== 'all' && o.status !== orderFilter) return false;
      if (!q) return true;
      return (
        o.domainName.toLowerCase().includes(q) ||
        o.orderCode.toLowerCase().includes(q) ||
        o.customerEmail.toLowerCase().includes(q)
      );
    });
  }, [orders, orderFilter, orderSearch]);

  const orderTotalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const pagedOrders = filteredOrders.slice((orderPage - 1) * PAGE_SIZE, orderPage * PAGE_SIZE);

  const userTotalPages = Math.max(1, Math.ceil(users.length / PAGE_SIZE));
  const pagedUsers = users.slice((userPage - 1) * PAGE_SIZE, userPage * PAGE_SIZE);

  const auditTotalPages = Math.max(1, Math.ceil(auditLogs.length / PAGE_SIZE));
  const pagedAudits = auditLogs.slice((auditPage - 1) * PAGE_SIZE, auditPage * PAGE_SIZE);

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-4">
        <div className="h-10 w-72 bg-slate-200 rounded-lg animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-24 bg-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login?redirect=/admin" replace />;
  }

  if (verifiedRole !== 'admin') {
    return (
      <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-lg bg-red-50 text-red-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">จำกัดสิทธิ์เฉพาะผู้ดูแลระบบ</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            บัญชีปัจจุบันของคุณ ({firebaseUser.email}) อยู่ในสถานะลูกค้าทั่วไป ไม่สามารถเข้าถึงระบบจัดการหลังบ้านได้
          </p>
          <div className="pt-2 flex items-center justify-center gap-3">
            <Link
              to="/account"
              className="px-4 py-2 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg"
            >
              ไปยังบัญชีลูกค้า
            </Link>
            <Link
              to="/"
              className="px-4 py-2 border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold rounded-lg"
            >
              กลับหน้าแรก
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const handleConfirmOrderReview = async () => {
    if (!reviewTarget?.order.id) return;
    setReviewBusy(true);
    try {
      await reviewOrderByAdmin({
        orderId: reviewTarget.order.id,
        orderCode: reviewTarget.order.orderCode,
        domainName: reviewTarget.order.domainName,
        status: reviewTarget.decision,
        adminNote: adminNoteInput,
        actor,
      });
      setReviewTarget(null);
      setAdminNoteInput('');
      await loadAllAdminData();
    } catch {
      setErrorMsg('ไม่สามารถอัปเดตสถานะคำขอได้');
    } finally {
      setReviewBusy(false);
    }
  };

  const openNewDomainForm = () => {
    setEditingDomainIsNew(true);
    setDomainTld('');
    setDomainCategory('ธุรกิจสากล');
    setDomainRegPrice(450);
    setDomainRenewPrice(490);
    setDomainPrivacy(true);
    setDomainActive(true);
    setDomainDesc('');
    setDomainFormOpen(true);
  };

  const openEditDomainForm = (item: DomainOffering) => {
    setEditingDomainIsNew(false);
    setDomainTld(item.tld);
    setDomainCategory(item.category);
    setDomainRegPrice(item.registerPriceThb);
    setDomainRenewPrice(item.renewPriceThb);
    setDomainPrivacy(item.privacyIncluded);
    setDomainActive(item.active);
    setDomainDesc(item.description);
    setDomainFormOpen(true);
  };

  const handleSaveDomainForm = async (e: FormEvent) => {
    e.preventDefault();
    const formattedTld = domainTld.startsWith('.')
      ? domainTld.trim().toLowerCase()
      : `.${domainTld.trim().toLowerCase()}`;
    if (!/^\.[a-z0-9.]+$/.test(formattedTld)) {
      setErrorMsg('รูปแบบ TLD ไม่ถูกต้อง เช่น .com หรือ .co.th');
      return;
    }
    setDomainSaveBusy(true);
    try {
      await upsertDomainOffering(
        {
          id: tldToId(formattedTld),
          tld: formattedTld,
          category: domainCategory,
          registerPriceThb: Number(domainRegPrice),
          renewPriceThb: Number(domainRenewPrice),
          privacyIncluded: domainPrivacy,
          active: domainActive,
          description: domainDesc,
        },
        editingDomainIsNew,
        actor
      );
      setDomainFormOpen(false);
      await loadAllAdminData();
    } catch {
      setErrorMsg('ไม่สามารถบันทึกข้อมูลโดเมนได้ กรุณาตรวจสอบข้อมูลอีกครั้ง');
    } finally {
      setDomainSaveBusy(false);
    }
  };

  const handleConfirmDomainAction = async () => {
    if (!domainConfirm) return;
    setDomainConfirmBusy(true);
    try {
      if (domainConfirm.type === 'toggle') {
        await upsertDomainOffering(
          {
            ...domainConfirm.item,
            active: !domainConfirm.item.active,
          },
          false,
          actor
        );
      } else {
        await deleteDomainOffering(domainConfirm.item.id, domainConfirm.item.tld, actor);
      }
      setDomainConfirm(null);
      await loadAllAdminData();
    } catch {
      setErrorMsg('ไม่สามารถอัปเดตรายการโดเมนได้');
    } finally {
      setDomainConfirmBusy(false);
    }
  };

  const handleConfirmUserChange = async () => {
    if (!userConfirm) return;
    setUserConfirmBusy(true);
    try {
      await updateUserRoleOrStatusByAdmin({
        targetUid: userConfirm.user.uid,
        targetEmail: userConfirm.user.email,
        role: userConfirm.nextRole,
        status: userConfirm.nextStatus,
        actor,
      });
      setUserConfirm(null);
      await loadAllAdminData();
    } catch {
      setErrorMsg('ไม่สามารถอัปเดตสิทธิ์สมาชิกได้');
    } finally {
      setUserConfirmBusy(false);
    }
  };

  return (
    <div className="py-8 lg:py-12 bg-slate-50 min-h-[80vh]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-blue-800">HG94K Admin Console</p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              ระบบจัดการหลังบ้าน (Sandbox)
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadAllAdminData()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            รีเฟรชข้อมูลทั้งหมด
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500">สมาชิกทั้งหมด</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {kpis.members}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500">โดเมน (TLD) ในระบบ</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {kpis.domains}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-slate-500">คำขอทั้งหมด</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
              {kpis.totalOrders}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-semibold text-amber-700">คำขอรอตรวจสอบ</p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-amber-700 mt-1">
              {kpis.pendingOrders}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5 col-span-2 md:col-span-1">
            <p className="text-xs font-semibold text-emerald-700">
              อนุมัติแล้ว ({kpis.approvedCount} คำขอ)
            </p>
            <p className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
              ฿{kpis.approvedTotalThb.toLocaleString('th-TH')}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl px-5 py-4 text-sm flex items-center justify-between gap-4">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="text-xs font-semibold underline cursor-pointer"
            >
              ปิด
            </button>
          </div>
        )}

        <div
          role="tablist"
          aria-label="หมวดหมู่การจัดการหลังบ้าน"
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'orders'}
            onClick={() => setActiveTab('orders')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'orders'
                ? 'bg-blue-800 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Clock className="w-4 h-4" aria-hidden="true" />
            คำขอจดโดเมน ({orders.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'domains'}
            onClick={() => setActiveTab('domains')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'domains'
                ? 'bg-blue-800 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Globe className="w-4 h-4" aria-hidden="true" />
            จัดการโดเมนและราคา ({domains.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'users'}
            onClick={() => setActiveTab('users')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'bg-blue-800 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            รายชื่อสมาชิก ({users.length})
          </button>
          <button
            role="tab"
            type="button"
            aria-selected={activeTab === 'audit'}
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              activeTab === 'audit'
                ? 'bg-blue-800 text-white'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            Audit Log ({auditLogs.length})
          </button>
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : activeTab === 'orders' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'pending', 'approved', 'rejected', 'cancelled'] as const).map(
                  (statusKey) => (
                    <button
                      key={statusKey}
                      type="button"
                      onClick={() => {
                        setOrderFilter(statusKey);
                        setOrderPage(1);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        orderFilter === statusKey
                          ? 'bg-blue-800 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {statusKey === 'all'
                        ? 'ทั้งหมด'
                        : statusKey === 'pending'
                          ? 'รอตรวจสอบ'
                          : statusKey === 'approved'
                            ? 'อนุมัติแล้ว'
                            : statusKey === 'rejected'
                              ? 'ปฏิเสธแล้ว'
                              : 'ยกเลิกแล้ว'}
                    </button>
                  )
                )}
              </div>
              <input
                type="search"
                value={orderSearch}
                onChange={(e) => {
                  setOrderSearch(e.target.value);
                  setOrderPage(1);
                }}
                placeholder="ค้นหารหัสคำขอ โดเมน หรืออีเมลลูกค้า..."
                className="px-3.5 py-2 border border-slate-200 rounded-lg text-sm w-full md:w-72 focus:outline-none focus:border-blue-700"
              />
            </div>

            {pagedOrders.length === 0 ? (
              <div className="p-12 text-center text-sm text-slate-500">
                ไม่พบคำขอจดโดเมนที่ตรงกับเงื่อนไข
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-5">รหัส / โดเมน</th>
                      <th className="py-3.5 px-4">ลูกค้า</th>
                      <th className="py-3.5 px-4 text-right">ราคา Sandbox</th>
                      <th className="py-3.5 px-4">สถานะ</th>
                      <th className="py-3.5 px-4">วันที่ส่ง</th>
                      <th className="py-3.5 px-5 text-right">การจัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pagedOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <p className="font-mono font-bold text-slate-900">{order.domainName}</p>
                          <p className="font-mono text-xs text-slate-500">
                            {order.orderCode} · {order.years} ปี
                          </p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-medium text-slate-900">{order.customerName}</p>
                          <p className="text-xs font-mono text-slate-500">{order.customerEmail}</p>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          ฿{order.quotedPriceThb.toLocaleString('th-TH')}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {order.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                              รอตรวจสอบ
                            </span>
                          )}
                          {order.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              อนุมัติแล้ว
                            </span>
                          )}
                          {order.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-700">
                              <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                              ปฏิเสธแล้ว
                            </span>
                          )}
                          {order.status === 'cancelled' && (
                            <span className="text-xs font-semibold text-slate-500">ยกเลิกแล้ว</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatThaiDateTime(order.createdAt)}
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {order.status !== 'cancelled' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ order, decision: 'approved' });
                                  setAdminNoteInput(order.adminNote || '');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer"
                              >
                                อนุมัติ
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewTarget({ order, decision: 'rejected' });
                                  setAdminNoteInput(order.adminNote || '');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                              >
                                ปฏิเสธ
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <PaginationBar
              page={orderPage}
              totalPages={orderTotalPages}
              onChange={setOrderPage}
            />
          </div>
        ) : activeTab === 'domains' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">รายการโดเมนและราคา Sandbox</h2>
                <p className="text-xs text-slate-500">
                  แก้ไขราคา เพิ่ม TLD ใหม่ หรือปิดใช้งาน TLD ชั่วคราว
                </p>
              </div>
              <button
                type="button"
                onClick={openNewDomainForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                เพิ่ม TLD ใหม่
              </button>
            </div>

            {domains.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                ยังไม่มีรายการ TLD ในระบบ
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-5">TLD</th>
                      <th className="py-3.5 px-4">หมวดหมู่</th>
                      <th className="py-3.5 px-4 text-right">จดใหม่/ปี</th>
                      <th className="py-3.5 px-4 text-right">ต่ออายุ/ปี</th>
                      <th className="py-3.5 px-4 text-center">สถานะ</th>
                      <th className="py-3.5 px-5 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {domains.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 font-mono font-bold text-blue-900">{item.tld}</td>
                        <td className="py-3.5 px-4 text-slate-700">{item.category}</td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                          ฿{item.registerPriceThb.toLocaleString('th-TH')}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600">
                          ฿{item.renewPriceThb.toLocaleString('th-TH')}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`text-xs font-semibold ${
                              item.active ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          >
                            {item.active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => openEditDomainForm(item)}
                            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                          >
                            แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => setDomainConfirm({ type: 'toggle', item })}
                            className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                          >
                            {item.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDomainConfirm({ type: 'delete', item })}
                            className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 rounded-lg cursor-pointer"
                          >
                            ลบ
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : activeTab === 'users' ? (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                รายชื่อสมาชิกและสิทธิ์ (ไม่แสดงรหัสผ่านหรือ Token)
              </h2>
            </div>
            {pagedUsers.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                ยังไม่มีข้อมูลสมาชิกในระบบ
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-5">ชื่อ-นามสกุล</th>
                      <th className="py-3.5 px-4">อีเมล</th>
                      <th className="py-3.5 px-4">Role</th>
                      <th className="py-3.5 px-4">สถานะ</th>
                      <th className="py-3.5 px-5 text-right">ปรับสิทธิ์</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pagedUsers.map((u) => {
                      const isSelf = u.uid === firebaseUser.uid;
                      return (
                        <tr key={u.uid} className="hover:bg-slate-50/70">
                          <td className="py-3.5 px-5">
                            <p className="font-semibold text-slate-900">{u.displayName}</p>
                            {u.company && <p className="text-xs text-slate-500">{u.company}</p>}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-xs text-slate-700">{u.email}</td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`font-mono text-xs font-bold ${
                                u.role === 'admin' ? 'text-blue-800' : 'text-slate-700'
                              }`}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <span
                              className={
                                u.status === 'active'
                                  ? 'text-emerald-700 font-semibold'
                                  : 'text-red-700 font-semibold'
                              }
                            >
                              {u.status === 'active' ? 'ใช้งานปกติ' : 'ระงับชั่วคราว'}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            {isSelf ? (
                              <span className="text-xs text-slate-400">บัญชีปัจจุบัน</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setUserConfirm({
                                    user: u,
                                    nextRole: u.role === 'admin' ? 'customer' : 'admin',
                                    nextStatus: u.status,
                                  })
                                }
                                className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer"
                              >
                                {u.role === 'admin' ? 'เปลี่ยนเป็น customer' : 'ตั้งเป็น admin'}
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar page={userPage} totalPages={userTotalPages} onChange={setUserPage} />
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 border-b border-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                Audit Log (บันทึกผู้กระทำ รายการ และเวลาแบบไม่สามารถแก้ไขได้)
              </h2>
            </div>
            {pagedAudits.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">ยังไม่มีบันทึก Audit Log</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-3.5 px-5">เวลา</th>
                      <th className="py-3.5 px-4">ผู้ดำเนินการ</th>
                      <th className="py-3.5 px-4">การกระทำ</th>
                      <th className="py-3.5 px-5">รายละเอียด</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {pagedAudits.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5 text-xs font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatThaiDateTime(log.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-slate-800 whitespace-nowrap">
                          {log.actorName}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-blue-800 whitespace-nowrap">
                          {log.action}
                        </td>
                        <td className="py-3.5 px-5 text-xs text-slate-700">{log.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <PaginationBar
              page={auditPage}
              totalPages={auditTotalPages}
              onChange={setAuditPage}
            />
          </div>
        )}
      </div>

      {reviewTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              {reviewTarget.decision === 'approved' ? 'ยืนยันอนุมัติคำขอ (Sandbox)' : 'ยืนยันปฏิเสธคำขอ'}
            </h3>
            <p className="text-sm text-slate-600">
              รหัสคำขอ <span className="font-mono font-bold">{reviewTarget.order.orderCode}</span> สำหรับ{' '}
              <span className="font-mono font-bold">{reviewTarget.order.domainName}</span>
            </p>
            <div>
              <label
                htmlFor="admin-review-note"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                หมายเหตุผู้ดูแลระบบ (จะแสดงให้ลูกค้าเห็นในหน้าบัญชี)
              </label>
              <textarea
                id="admin-review-note"
                rows={3}
                maxLength={400}
                value={adminNoteInput}
                onChange={(e) => setAdminNoteInput(e.target.value)}
                placeholder="ระบุหมายเหตุการตรวจสอบ..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:border-blue-700"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => setReviewTarget(null)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => void handleConfirmOrderReview()}
                className={`px-4 py-2 text-sm font-semibold text-white rounded-lg cursor-pointer ${
                  reviewTarget.decision === 'approved'
                    ? 'bg-blue-800 hover:bg-blue-900'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {reviewBusy
                  ? 'กำลังบันทึก...'
                  : reviewTarget.decision === 'approved'
                    ? 'ยืนยันอนุมัติ'
                    : 'ยืนยันปฏิเสธ'}
              </button>
            </div>
          </div>
        </div>
      )}

      {domainFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveDomainForm}
            className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4"
          >
            <h3 className="text-lg font-bold text-slate-900">
              {editingDomainIsNew ? 'เพิ่มนามสกุลโดเมน (TLD) ใหม่' : `แก้ไขข้อมูล ${domainTld}`}
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dom-tld" className="block text-xs font-semibold text-slate-700 mb-1">
                  นามสกุล (เช่น .io)
                </label>
                <input
                  id="dom-tld"
                  type="text"
                  required
                  disabled={!editingDomainIsNew}
                  value={domainTld}
                  onChange={(e) => setDomainTld(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono disabled:bg-slate-100"
                />
              </div>
              <div>
                <label htmlFor="dom-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                  หมวดหมู่
                </label>
                <input
                  id="dom-cat"
                  type="text"
                  required
                  maxLength={40}
                  value={domainCategory}
                  onChange={(e) => setDomainCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label htmlFor="dom-reg" className="block text-xs font-semibold text-slate-700 mb-1">
                  ราคาจดใหม่ (บาท)
                </label>
                <input
                  id="dom-reg"
                  type="number"
                  required
                  min={0}
                  max={1000000}
                  value={domainRegPrice}
                  onChange={(e) => setDomainRegPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="dom-ren" className="block text-xs font-semibold text-slate-700 mb-1">
                  ราคาต่ออายุ (บาท)
                </label>
                <input
                  id="dom-ren"
                  type="number"
                  required
                  min={0}
                  max={1000000}
                  value={domainRenewPrice}
                  onChange={(e) => setDomainRenewPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dom-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                คำอธิบาย
              </label>
              <textarea
                id="dom-desc"
                rows={2}
                maxLength={300}
                value={domainDesc}
                onChange={(e) => setDomainDesc(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={domainPrivacy}
                  onChange={(e) => setDomainPrivacy(e.target.checked)}
                />
                รวม WHOIS Privacy
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={domainActive}
                  onChange={(e) => setDomainActive(e.target.checked)}
                />
                เปิดใช้งาน
              </label>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDomainFormOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={domainSaveBusy}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-800 hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {domainSaveBusy ? 'กำลังบันทึก...' : 'บันทึกข้อมูลโดเมน'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(domainConfirm)}
        title={domainConfirm?.type === 'delete' ? 'ยืนยันลบรายการ TLD' : 'ยืนยันเปลี่ยนสถานะ TLD'}
        description={
          domainConfirm?.type === 'delete'
            ? `ต้องการลบ ${domainConfirm.item.tld} ออกจากแค็ตตาล็อกหรือไม่?`
            : `ต้องการ${domainConfirm?.item.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}โดเมน ${domainConfirm?.item.tld || ''} ใช่หรือไม่?`
        }
        tone={domainConfirm?.type === 'delete' ? 'danger' : 'primary'}
        busy={domainConfirmBusy}
        onConfirm={() => void handleConfirmDomainAction()}
        onCancel={() => setDomainConfirm(null)}
      />

      <ConfirmDialog
        open={Boolean(userConfirm)}
        title="ยืนยันการเปลี่ยนสิทธิ์ผู้ใช้งาน"
        description={`ต้องการเปลี่ยนสิทธิ์ของ ${userConfirm?.user.email || ''} เป็น ${userConfirm?.nextRole || ''} ใช่หรือไม่?`}
        busy={userConfirmBusy}
        onConfirm={() => void handleConfirmUserChange()}
        onCancel={() => setUserConfirm(null)}
      />
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 sm:p-10 text-center space-y-5">
        <p className="font-mono tabular-nums text-4xl font-extrabold text-blue-800">404</p>
        <h1 className="text-2xl font-bold text-slate-900">ไม่พบหน้าเว็บไซต์ที่คุณต้องการ</h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          ลิงก์ที่เปิดอาจถูกย้าย หรือพิมพ์ URL ไม่ถูกต้อง กรุณากลับไปยังหน้าแรกหรือหน้าค้นหาโดเมนของ HG94K
        </p>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-800 hover:bg-blue-900 text-white text-sm font-semibold rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            กลับหน้าแรก
          </Link>
          <Link
            to="/domains"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-slate-200 hover:bg-slate-50 text-slate-800 text-sm font-semibold rounded-lg transition-colors"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            ค้นหาโดเมน
          </Link>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 8. Root Application Shell (Single-File Client App)
// ============================================================================

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <HashRouter>
          <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
            <Header />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/domains" element={<DomainsPage />} />
                <Route path="/services" element={<ServicesPage />} />
                <Route path="/pricing" element={<PricingPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/account" element={<AccountPage />} />
                <Route path="/admin" element={<AdminPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </HashRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
