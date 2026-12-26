"use client";

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  getFreshDbBookings,
  deleteDbTreasuryTransfer,
  getDbExpenses,
  getDbTreasuryTransfers,
  saveDbTreasuryTransfer,
  updateDbBookingStatus,
  updateDbTreasuryTransfer,
} from '@/lib/actions/db';
import { formatTreasuryUnitName, formatDateDMY } from '@/lib/utils';
import {
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  CreditCard,
  Edit3,
  Lock,
  Plus,
  Receipt,
  Smartphone,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// طرق الدفع والتحويل المدعومة مع تمييز لوني واضح وفاقع لكل محفظة
const PAYMENT_METHODS = [
  {
    id: 'cash',
    label: 'كاش',
    icon: Banknote,
    color: 'text-emerald-800 bg-emerald-100/90 border-emerald-300',
    activeBg: 'bg-emerald-600 text-white shadow-sm',
    cardBorder: 'border-emerald-300 hover:border-emerald-500',
    cardBg: 'bg-emerald-50/50 hover:bg-emerald-50/80',
    cardSelected: 'border-emerald-600 bg-emerald-50/95 ring-2 ring-emerald-500/30 shadow-md',
    textColor: 'text-emerald-950',
    badgeColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  {
    id: 'visa',
    label: 'فيزا',
    icon: CreditCard,
    color: 'text-sky-800 bg-sky-100/90 border-sky-300',
    activeBg: 'bg-sky-600 text-white shadow-sm',
    cardBorder: 'border-sky-300 hover:border-sky-500',
    cardBg: 'bg-sky-50/50 hover:bg-sky-50/80',
    cardSelected: 'border-sky-600 bg-sky-50/95 ring-2 ring-sky-500/30 shadow-md',
    textColor: 'text-sky-950',
    badgeColor: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  {
    id: 'instapay',
    label: 'إنستا باي / حساب بنكي',
    icon: Zap,
    color: 'text-purple-800 bg-purple-100/90 border-purple-300',
    activeBg: 'bg-purple-600 text-white shadow-sm',
    cardBorder: 'border-purple-300 hover:border-purple-500',
    cardBg: 'bg-purple-50/50 hover:bg-purple-50/80',
    cardSelected: 'border-purple-600 bg-purple-50/95 ring-2 ring-purple-500/30 shadow-md',
    textColor: 'text-purple-950',
    badgeColor: 'bg-purple-100 text-purple-800 border-purple-200',
  },
  {
    id: 'vodafone_cash',
    label: 'فودافون كاش',
    icon: Smartphone,
    color: 'text-red-800 bg-red-100/90 border-red-300',
    activeBg: 'bg-red-600 text-white shadow-sm',
    cardBorder: 'border-red-300 hover:border-red-500',
    cardBg: 'bg-red-50/50 hover:bg-red-50/80',
    cardSelected: 'border-red-600 bg-red-50/95 ring-2 ring-red-500/30 shadow-md',
    textColor: 'text-red-950',
    badgeColor: 'bg-red-100 text-red-800 border-red-200',
  },
] as const;

type PaymentMethodId = typeof PAYMENT_METHODS[number]['id'];

// طرق الدفع والتحويل المدعومة
const detectPaymentMethod = (text: string | null | undefined = ''): { id: PaymentMethodId; label: string } => {
  if (!text) return { id: 'cash', label: 'كاش' };
  const raw = String(text).trim();

  // 1) فحص وسم [طريقة: ...] أو [طريقة الدفع: ...] أو [طريقة_الدفع: ...] بدقة
  const tagMatch = raw.match(/\[(?:طريقة|طريقة الدفع|طريقة_الدفع|payment_method|method):\s*([^\]]+)\]/i);
  if (tagMatch) {
    const rawTag = tagMatch[1].trim();
    if (/فيزا|visa|ماستر|master/i.test(rawTag)) {
      return { id: 'visa', label: 'فيزا' };
    }
    if (/إنستا|انستا|instapay|حساب بنكي|بنك|تحويل بنكي/i.test(rawTag)) {
      return { id: 'instapay', label: 'إنستا باي / حساب بنكي' };
    }
    if (/فودافون|vodafone/i.test(rawTag)) {
      return { id: 'vodafone_cash', label: 'فودافون كاش' };
    }
    return { id: 'cash', label: 'كاش' };
  }

  // 2) فحص مباشر لأي ذكر للفيزا أو فودافون كاش أو إنستا باي في النص الأصلي الكامل
  if (/فيزا|visa|ماستر|master/i.test(raw)) {
    return { id: 'visa', label: 'فيزا' };
  }
  if (/فودافون|vodafone/i.test(raw)) {
    return { id: 'vodafone_cash', label: 'فودافون كاش' };
  }
  if (/إنستا|انستا|instapay|حساب بنكي|بنك|تحويل بنكي/i.test(raw)) {
    return { id: 'instapay', label: 'إنستا باي / حساب بنكي' };
  }

  return { id: 'cash', label: 'كاش' };
};

// Robust date parser: supports YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ISO
const parseDateYM = (dateStr: any): { year: number; month: number } | null => {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymd) return { year: +ymd[1], month: +ymd[2] - 1 };
  const dmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmy) return { year: +dmy[3], month: +dmy[2] - 1 };
  const d = new Date(s);
  if (!isNaN(d.getTime())) return { year: d.getFullYear(), month: d.getMonth() };
  return null;
};

// Extracts target accounting month (حساب شهر) from transfer metadata/notes if set, otherwise falls back to transfer date
const getTransferTargetYM = (t: TreasuryTransfer): { year: number; month: number } | null => {
  const combined = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
  const tagMatch = combined.match(/\[(?:حساب_شهر|شهر_التقرير|حساب|شهر|target_month):\s*(\d{4})[-/](\d{1,2})\]/);
  if (tagMatch) {
    const y = parseInt(tagMatch[1], 10);
    const m = parseInt(tagMatch[2], 10) - 1; // 0-indexed
    return { year: y, month: m };
  }
  return parseDateYM(t.transfer_date);
};

const parsePaymentSplitsFromString = (raw: string, fallbackTotal: number = 0): Array<{ method: string; amount: number | string }> => {
  if (!raw || !raw.trim()) {
    return [{ method: 'كاش', amount: fallbackTotal > 0 ? fallbackTotal : '' }];
  }
  const clean = raw.trim().replace(/(\d),(\d{3})\b/g, '$1$2');
  const parts = clean.split(/[|+\n،]+/).map(p => p.trim()).filter(Boolean);
  const parsed: Array<{ method: string; amount: number | string }> = [];

  for (const part of parts) {
    const colonMatch = part.match(/^(.*?)\s*[:=]\s*(\d+(?:\.\d+)?)/);
    if (colonMatch) {
      let m = colonMatch[1].replace(/ج\.?م|جنيه/g, '').trim();
      let a = parseFloat(colonMatch[2]) || '';
      parsed.push({ method: m || 'كاش', amount: a });
      continue;
    }

    const revMatch = part.match(/^(\d+(?:\.\d+)?)\s*(?:ج\.?م|جنيه)?\s*(.*)$/);
    if (revMatch && revMatch[2].trim()) {
      let a = parseFloat(revMatch[1]) || '';
      let m = revMatch[2].trim() || 'كاش';
      parsed.push({ method: m, amount: a });
      continue;
    }

    if (part) {
      parsed.push({ method: part, amount: fallbackTotal > 0 && parsed.length === 0 ? fallbackTotal : '' });
    }
  }

  return parsed.length > 0 ? parsed : [{ method: 'كاش', amount: fallbackTotal > 0 ? fallbackTotal : '' }];
};

// دالة ذكية لتفصيل مدفوعات الحجز حسب طرق الدفع الفعلية وتوزيعها بدقة
const getBookingPaymentSplits = (b: any, paidAmount: number): Array<{ methodId: PaymentMethodId; methodLabel: string; amount: number }> => {
  if (!paidAmount || paidAmount <= 0) return [];

  const rawMethod = String(b.paymentMethod || '').trim();
  const rawNotes = String(b.notes || '').trim();

  // 1) فحص المبالغ المجزأة إذا كانت بصيغة مثل: "فودافون كاش: 1000 | إنستا باي: 2000"
  if (rawMethod.includes(':') || rawMethod.includes('|')) {
    const splits = parsePaymentSplitsFromString(rawMethod, paidAmount);
    const valid = splits.filter(s => s.amount !== '' && !isNaN(Number(s.amount)) && Number(s.amount) > 0);
    if (valid.length > 0) {
      const sumSplits = valid.reduce((acc, s) => acc + (Number(s.amount) || 0), 0);
      const diff = paidAmount - sumSplits;
      return valid.map((s, idx) => {
        const detected = detectPaymentMethod(s.method);
        const extra = (idx === 0 && diff > 0) ? diff : 0;
        return {
          methodId: detected.id,
          methodLabel: detected.label,
          amount: (Number(s.amount) || 0) + extra,
        };
      });
    }
  }

  // 2) طريقة موحدة: الاعتماد أولاً على paymentMethod الأصلي الصريح، فإن لم يوجد فعلى وسوم الملاحظات
  const primaryText = rawMethod || rawNotes;
  const detected = detectPaymentMethod(primaryText);
  return [{
    methodId: detected.id,
    methodLabel: detected.label,
    amount: paidAmount,
  }];
};

const CONFIRMED_STATUSES = ['approved', 'مؤكد', 'مؤكد/دخول', 'مغادر/تنظيف', 'مغادر/تم'];

const parseArabicNumberString = (raw: string): number | null => {
  if (!raw) return null;
  let s = raw
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .trim()
    .toLowerCase();

  const kMatch = s.match(/^(\d+(?:[.,]\d+)?)\s*(?:k|ك|ألف|الف)/i);
  if (kMatch) {
    const base = parseFloat(kMatch[1].replace(/,/g, '.'));
    return isNaN(base) ? null : Math.round(base * 1000);
  }

  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(s)) {
    s = s.replace(/[.,]/g, '');
    const val = parseFloat(s);
    return isNaN(val) ? null : val;
  }

  s = s.replace(/,/g, '');
  const val = parseFloat(s);
  return isNaN(val) ? null : val;
};

const extractRemainingFromText = (text: string): number | null => {
  if (!text) return null;
  const s = text
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase();

  const regex = /(?:متبقي|باقي|باقى|دين|علية|عليها|مستحق)\s*[:=+\-–—]?\s*(\+?\s*\d[\d.,]*\s*(?:k|ك|ألف|الف)?)/i;
  const match = s.match(regex);
  if (match && match[1]) {
    const rawNum = match[1].replace(/^\+/, '').trim();
    const parsed = parseArabicNumberString(rawNum);
    if (parsed !== null && parsed > 0) return parsed;
  }
  return null;
};

type TreasuryTransfer = {
  id: string;
  amount: number;
  handed_by: string;
  received_by: string;
  transfer_date: string;
  notes?: string;
  clean_user_note?: string;
  type?: string;
  reason?: string;
  actor?: string;
  time?: string;
  status?: string;
  approved_by?: string;
};

const isTransferApproved = (t: TreasuryTransfer): boolean => {
  if (!t) return false;
  if (t.approved_by && t.approved_by.trim() !== '') return true;
  if (t.status && (t.status.includes('تم الموافقة') || t.status === 'APPROVED' || t.status === 'معتمد')) return true;
  const raw = `${t.notes || ''} ${t.handed_by || ''}`;
  if (raw.includes('[اعتماد:')) return true;
  return false;
};

const getTransferApprover = (t: TreasuryTransfer): string => {
  if (!t) return '';
  if (t.approved_by && t.approved_by.trim()) return t.approved_by.trim();
  const raw = `${t.notes || ''} ${t.handed_by || ''}`;
  const m = raw.match(/\[اعتماد:\s*([^\]]+)\]/);
  if (m) return m[1].trim();
  if (t.status && t.status.includes('بواسطة:')) {
    const sMatch = t.status.match(/بواسطة:\s*([^\]]+)/);
    if (sMatch) return sMatch[1].trim();
  }
  return '';
};

const getCleanTransferNote = (transfer: TreasuryTransfer): string => {
  if (transfer.clean_user_note && transfer.clean_user_note.trim()) {
    return transfer.clean_user_note.trim();
  }
  const raw = transfer.notes || '';
  const noteMatch = raw.match(/\[ملاحظة:\s*([^\]]+)\]/);
  if (noteMatch) return noteMatch[1].trim();

  return raw
    .replace(/\[(طريقة|نوع|سبب|المستلم|وقت|حساب_شهر|شهر|اعتماد|حالة):[^\]]+\]/g, '')
    .replace(/\[[^\]]+\]/g, '')
    .trim();
};

const cleanDisplayNotes = (notes: string | null | undefined): string => {
  if (!notes) return '';
  let cleaned = String(notes)
    .replace(/\[(?:مدفوع|متبقي|باقي|طريقة|طريقة الدفع|حساب خالص|اعتماد|تاريخ[^\]]*|مسؤول الحجز|مسئول الحجز|المستلم|المسلم|سبب|رقم(?:_الحجز)?):[^\]]*\]/gi, '')
    .replace(/\[حساب خالص\]/gi, '')
    .replace(/\|\s*\|/g, '|')
    .replace(/^[\s|+,.\-]+|[\s|+,.\-]+$/g, '')
    .trim();
  if (/^[\s|+,.\-—]+$/.test(cleaned)) return '';
  return cleaned;
};

const money = (value: number) => `${Math.round(value).toLocaleString('ar-EG')} ج.م`;

export default function TreasuryPage() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [bookings, setBookings] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [transfers, setTransfers] = useState<TreasuryTransfer[]>([]);

  // نموذج إضافة تحويل أو سحب
  const [form, setForm] = useState<{
    amount: string;
    handedBy: string;
    receivedBy: string;
    method: PaymentMethodId;
    date: string;
    targetMonth: number;
    targetYear: number;
    notes: string;
    type: 'deposit' | 'withdrawal';
    approvedStatus: 'PENDING' | 'APPROVED';
  }>({
    amount: '',
    handedBy: '',
    receivedBy: 'الخزنة الكبيرة',
    method: 'cash' as PaymentMethodId,
    date: today.toISOString().slice(0, 10),
    targetMonth: today.getMonth(),
    targetYear: today.getFullYear(),
    notes: '',
    type: 'deposit',
    approvedStatus: 'PENDING',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  // فلتر مراجعة التحويلات حسب طريقة الدفع
  const [transferFilter, setTransferFilter] = useState<'all' | 'electronic' | PaymentMethodId>('all');

  // المربع النشط المختار من شجرة الخزنة (عند النقر يفتح ما يخصه فوراً)
  type DetailBoxId = 'cash' | 'instapay' | 'vodafone' | 'uncollected' | 'expenses' | 'total_expected' | 'collected_net' | 'net_expected' | 'big_treasury';
  const [activeBox, setActiveBox] = useState<DetailBoxId>('cash');

  // تبويب الجداول والعمليات الموحد بالأسفل (يمنع التكرار نهائياً)
  const [recordsTab, setRecordsTab] = useState<'bookings' | 'deposits' | 'withdrawals' | 'expenses'>('bookings');
  const [showDepositForm, setShowDepositForm] = useState(false);
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);

  const handleSelectBox = (boxId: DetailBoxId) => {
    setActiveBox(boxId);
    if (boxId === 'expenses') {
      setRecordsTab('expenses');
    } else if (boxId === 'cash') {
      // الخزنة الفرعية تعرض إجمالي الفلوس فقط في الكارت بدون فتح أي جدول بالأسفل
      return;
    } else if (boxId === 'instapay') {
      setTransferFilter('electronic');
      setRecordsTab('deposits');
    } else if (boxId === 'vodafone') {
      setTransferFilter('vodafone_cash');
      setRecordsTab('deposits');
    } else if (boxId === 'big_treasury') {
      setTransferFilter('all');
      setRecordsTab('deposits');
    } else if (boxId === 'uncollected') {
      setBookingFilter('pending');
      setRecordsTab('bookings');
    } else if (boxId === 'collected_net') {
      setBookingFilter('completed');
      setRecordsTab('bookings');
    } else if (boxId === 'total_expected' || boxId === 'net_expected') {
      setBookingFilter('all');
      setRecordsTab('bookings');
    }
    
    setTimeout(() => {
      const el = document.getElementById('records-workspace');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  // طي وفتح قسم شجرة الخزنة وحسابات الشهر
  const [isTreeExpanded, setIsTreeExpanded] = useState(true);

  // فلتر وبحث جدول الحجوزات
  const [bookingFilter, setBookingFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [bookingSearchQuery, setBookingSearchQuery] = useState('');
  const [mobileBookingLayout, setMobileBookingLayout] = useState<'cards' | 'table'>('cards');
  const [mobileDepositsLayout, setMobileDepositsLayout] = useState<'cards' | 'table'>('cards');
  const [mobileWithdrawalsLayout, setMobileWithdrawalsLayout] = useState<'cards' | 'table'>('cards');
  const [mobileExpensesLayout, setMobileExpensesLayout] = useState<'cards' | 'table'>('cards');

  // نافذة تعديل المدفوع والمتبقي للحجز
  const [editingBooking, setEditingBooking] = useState<any | null>(null);
  const [editPaidInput, setEditPaidInput] = useState<string>('');
  const [editNotesInput, setEditNotesInput] = useState<string>('');
  const [editSplits, setEditSplits] = useState<Array<{ method: string; amount: number | string }>>([
    { method: 'كاش', amount: '' }
  ]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // نافذة تعديل حركة التحويل (المبلغ / طريقة الدفع / الملاحظات / الشهر المستهدف)
  const [editingTransfer, setEditingTransfer] = useState<any | null>(null);
  const [editTransferMethod, setEditTransferMethod] = useState<PaymentMethodId>('cash');
  const [editTransferAmount, setEditTransferAmount] = useState<string>('');
  const [editTransferNotes, setEditTransferNotes] = useState<string>('');
  const [editTransferDate, setEditTransferDate] = useState<string>('');
  const [editTransferMonth, setEditTransferMonth] = useState<number>(today.getMonth());
  const [editTransferYear, setEditTransferYear] = useState<number>(today.getFullYear());
  const [isSavingTransferEdit, setIsSavingTransferEdit] = useState(false);

  // حالة تركيب الصفحة في المتصفح لضمان عمل createPortal بشكل صحيح
  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // قفل تمرير الصفحة بالكامل عند فتح أي نافذة منبثقة لمنع التوهان
  useEffect(() => {
    if (editingBooking || editingTransfer) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [editingBooking, editingTransfer]);

  // مزامنة تلقائية لنموذج التحويل والسحب عند تغيير الشهر أو السنة في رأس الصفحة
  useEffect(() => {
    const isCurrent = today.getMonth() === month && today.getFullYear() === year;
    const defaultDate = isCurrent
      ? today.toISOString().slice(0, 10)
      : `${year}-${String(month + 1).padStart(2, '0')}-01`;

    setForm(prev => ({
      ...prev,
      date: defaultDate,
      targetMonth: month,
      targetYear: year,
    }));
    setWithdrawDate(defaultDate);
  }, [month, year]);

  // --- Owner detection ---
  const [adminInfo, setAdminInfo] = useState<any>(() => {
    if (typeof window !== 'undefined') {
      try {
        return JSON.parse(sessionStorage.getItem('adminInfo') || '{}');
      } catch {
        return {};
      }
    }
    return {};
  });
  useEffect(() => {
    const info = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem('adminInfo') || '{}') : {};
    setAdminInfo(info);
  }, []);

  // السحب والاعتماد للخزنة الكبيرة يتاح حصرياً لمؤمن ومدحت فقط فقط
  const isOwner = useMemo(() => {
    const username = (adminInfo?.username || '').toLowerCase().trim();
    const name = (adminInfo?.name || '').toLowerCase().trim();

    const isMo2men = username === 'mo2men' || name.includes('مؤمن') || name.includes('مأمون');
    const isMedhat = username === 'medhat' || name.includes('مدحت');

    return isMo2men || isMedhat;
  }, [adminInfo]);

  const approverDisplayName = useMemo(() => {
    return (adminInfo?.name?.includes('مدحت') || adminInfo?.username?.toLowerCase() === 'medhat') ? 'مدحت' : 'مؤمن';
  }, [adminInfo]);

  const defaultOwnerName = approverDisplayName;

  const [togglingTransferId, setTogglingTransferId] = useState<string | null>(null);

  const handleToggleTransferApproval = async (transfer: TreasuryTransfer) => {
    if (!isOwner) {
      alert('عفواً، اعتماد حركات التوريد مقتصر حصرياً على مؤمن ومدحت فقط');
      return;
    }
    if (togglingTransferId) return;

    const currentlyApproved = isTransferApproved(transfer);
    const newApprovedBy = currentlyApproved ? '' : approverDisplayName;
    const newStatus = currentlyApproved ? 'PENDING' : `تم الموافقة بواسطة: ${approverDisplayName}`;

    // Optimistic Update
    setTransfers(prev =>
      prev.map(item =>
        item.id === transfer.id
          ? { ...item, status: newStatus, approved_by: newApprovedBy }
          : item
      )
    );
    setTogglingTransferId(transfer.id);

    try {
      await updateDbTreasuryTransfer(transfer.id, {
        approved_by: newApprovedBy,
        status: newStatus,
      });
      const freshData = await getDbTreasuryTransfers(true);
      setTransfers(freshData || []);
    } catch (error: any) {
      console.error('Error toggling transfer approval:', error);
      alert('حدث خطأ أثناء تحديث حالة الاعتماد: ' + (error.message || 'خطأ غير معروف'));
      const freshData = await getDbTreasuryTransfers(true);
      setTransfers(freshData || []);
    } finally {
      setTogglingTransferId(null);
    }
  };

  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawReason, setWithdrawReason] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<PaymentMethodId>('cash');
  const [withdrawDate, setWithdrawDate] = useState(today.toISOString().slice(0, 10));
  const [withdrawBy, setWithdrawBy] = useState('مؤمن');
  const [isSavingWithdraw, setIsSavingWithdraw] = useState(false);
  const [withdrawError, setWithdrawError] = useState('');
  const [withdrawSuccess, setWithdrawSuccess] = useState('');

  useEffect(() => {
    if (adminInfo?.name?.includes('مدحت') || adminInfo?.username?.toLowerCase() === 'medhat') {
      setWithdrawBy('مدحت');
    } else {
      setWithdrawBy('مؤمن');
    }
  }, [adminInfo]);

  const loadData = async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [transferData, bookingData, expenseData] = await Promise.all([
        getDbTreasuryTransfers(true),
        getFreshDbBookings(Date.now().toString(), true),
        getDbExpenses(true),
      ]);
      setTransfers(transferData || []);
      setBookings(bookingData || []);
      setExpenses(expenseData || []);
    } catch (e) {
      console.error('Treasury data load error:', e);
      setError('فشل تحميل بيانات الخزنة. تأكد من الاتصال وحاول مرة أخرى.');
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  // ── الحسابات الشهرية المفلترة بالشهر والسنة (فصل كل شهر بالكامل على حدة) ──
  // حجوزات الشهر المؤكدة بحسب تاريخ الدخول (شهر بشهر دون خلط بين الشهور)
  const monthlyBookings = useMemo(() => (bookings || []).filter((booking) => {
    if (!booking) return false;
    const isApproved = CONFIRMED_STATUSES.includes(String(booking.status)) || booking.status === 'approved' || booking.status === 'مؤكد';
    if (!isApproved) return false;

    // فلترة دقيقة وصارمة بحسب شهر وسنة تاريخ الدخول checkIn (تمنع تسريب شهر 9 في شهر 10 نهائياً)
    const parsed = parseDateYM(booking.checkIn);
    return parsed ? parsed.month === month && parsed.year === year : false;
  }), [bookings, month, year]);

  // خريطة رقم الحجز الشهري لكل حجز (#1, #2, ... #N)
  const monthlyBookingNumberMap = useMemo(() => {
    const list = [...monthlyBookings].sort((a: any, b: any) => {
      const getExplicit = (item: any) => {
        if (item.bookingNumber && !isNaN(Number(item.bookingNumber))) return Number(item.bookingNumber);
        const m = String(item.notes || '').match(/\[رقم(?:_الحجز)?:\s*(\d+)\]/i);
        return m ? Number(m[1]) : null;
      };
      const numA = getExplicit(a);
      const numB = getExplicit(b);
      if (numA !== null && numB !== null) return numA - numB;
      if (numA !== null) return -1;
      if (numB !== null) return 1;

      if (a.checkIn !== b.checkIn) {
        return (a.checkIn || '').localeCompare(b.checkIn || '');
      }
      const tA = a.timestamp || a.createdAt || a.bookingDate || '';
      const tB = b.timestamp || b.createdAt || b.bookingDate || '';
      if (tA && tB && tA !== tB) return tA.localeCompare(tB);
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    const map = new Map<string, number>();
    list.forEach((b: any, index: number) => {
      const explicitMatch = String(b.notes || '').match(/\[رقم(?:_الحجز)?:\s*(\d+)\]/i);
      const no = b.bookingNumber && !isNaN(Number(b.bookingNumber))
        ? Number(b.bookingNumber)
        : explicitMatch
        ? Number(explicitMatch[1])
        : index + 1;
      map.set(String(b.id), no);
    });
    return map;
  }, [monthlyBookings]);

  // احتساب المقبوض الفعلي والمتبقي وتوزيع طرق الدفع لكل حجز
  const {
    totalRevenueCollected,
    totalRemainingUncollected,
    totalCommissions,
    bookingsWithBreakdown,
    pendingBookings,
    completedBookings,
    totalCashRevenueCollected,
    totalVisaRevenueCollected,
    totalVodafoneRevenueCollected,
    totalInstapayRevenueCollected,
    totalElectronicRevenueCollected,
    automatedElectronicDeposits,
  } = useMemo(() => {
    let revPaid = 0;
    let revCash = 0;
    let revVisa = 0;
    let revVodafone = 0;
    let revInstapay = 0;
    let revElectronic = 0;
    let remUncollected = 0;
    let comm = 0;
    const autoElectronic: Array<any> = [];

    const list = monthlyBookings.map((b) => {
      const total = Number(b.totalAmount || 0);
      const bComm = Number(b.commission || 0);
      comm += bComm;

      let p = b.paidAmount !== undefined ? Number(b.paidAmount) : undefined;
      let r = b.remainingAmount !== undefined ? Number(b.remainingAmount) : undefined;

      if (p === undefined || r === undefined) {
        const combined = `${b.notes || ''} ${b.paymentInfo || ''}`.toLowerCase();
        const rem = extractRemainingFromText(combined);
        if (rem !== null) {
          r = rem;
          p = Math.max(0, total - rem);
        } else if (b.paymentStatus === 'خالص') {
          p = total;
          r = 0;
        } else {
          p = 0;
          r = total;
        }
      }

      revPaid += p;
      remUncollected += r;

      const splits = getBookingPaymentSplits(b, p);
      let bCash = 0;
      let bVisa = 0;
      let bVodafone = 0;
      let bInstapay = 0;

      splits.forEach((s) => {
        if (s.methodId === 'cash') bCash += s.amount;
        else if (s.methodId === 'visa') bVisa += s.amount;
        else if (s.methodId === 'vodafone_cash') bVodafone += s.amount;
        else if (s.methodId === 'instapay') bInstapay += s.amount;
      });

      revCash += bCash;
      revVisa += bVisa;
      revVodafone += bVodafone;
      revInstapay += bInstapay;
      revElectronic += (bVisa + bVodafone + bInstapay);

      const bookingPerson = b.bookingManager ? `مسؤول الحجز: ${b.bookingManager}` : (b.name ? `العميل: ${b.name}` : 'حجز');
      const unitInfo = formatTreasuryUnitName(b.studio || b.apartmentId) || 'الوحدة';
      const bookingDateStr = b.bookingDate || b.checkIn || today.toISOString().slice(0, 10);
      const customNotesClean = cleanDisplayNotes(b.notes);

      if (bVisa > 0) {
        autoElectronic.push({
          id: `booking-${b.id}-visa`,
          bookingId: b.id,
          amount: bVisa,
          methodId: 'visa' as PaymentMethodId,
          methodLabel: 'فيزا',
          handed_by: bookingPerson,
          received_by: 'حساب الفيزا (الخزنة الكبيرة)',
          notes: customNotesClean ? `${unitInfo} — ${customNotesClean}` : `${unitInfo} (حجز ${bookingDateStr})`,
          transfer_date: bookingDateStr,
          isAutomatic: true,
          booking: b,
        });
      }

      if (bVodafone > 0) {
        autoElectronic.push({
          id: `booking-${b.id}-vodafone`,
          bookingId: b.id,
          amount: bVodafone,
          methodId: 'vodafone_cash' as PaymentMethodId,
          methodLabel: 'فودافون كاش',
          handed_by: bookingPerson,
          received_by: 'محفظة فودافون كاش (الخزنة الكبيرة)',
          notes: customNotesClean ? `${unitInfo} — ${customNotesClean}` : `${unitInfo} (حجز ${bookingDateStr})`,
          transfer_date: bookingDateStr,
          isAutomatic: true,
          booking: b,
        });
      }

      if (bInstapay > 0) {
        autoElectronic.push({
          id: `booking-${b.id}-instapay`,
          bookingId: b.id,
          amount: bInstapay,
          methodId: 'instapay' as PaymentMethodId,
          methodLabel: 'إنستا باي / حساب بنكي',
          handed_by: bookingPerson,
          received_by: 'حساب إنستا باي / البنك (الخزنة الكبيرة)',
          notes: customNotesClean ? `${unitInfo} — ${customNotesClean}` : `${unitInfo} (حجز ${bookingDateStr})`,
          transfer_date: bookingDateStr,
          isAutomatic: true,
          booking: b,
        });
      }

      const isElec = (bVisa + bVodafone + bInstapay) > 0;

      return {
        ...b,
        bookingMonthlyNo: monthlyBookingNumberMap.get(String(b.id)) || 0,
        calculatedPaid: p,
        calculatedRemaining: r,
        isFullyPaid: r === 0,
        isElectronicPayment: isElec,
        cashPaid: bCash,
        visaPaid: bVisa,
        vodafonePaid: bVodafone,
        instapayPaid: bInstapay,
      };
    });

    // ترتيب الحجوزات تصاعدياً بحسب رقم الحجز الشهري (#1, #2, #3, ...) لضمان ثبات الترتيب
    list.sort((a, b) => (a.bookingMonthlyNo || 0) - (b.bookingMonthlyNo || 0));

    return {
      totalRevenueCollected: revPaid,
      totalCashRevenueCollected: revCash,
      totalVisaRevenueCollected: revVisa,
      totalVodafoneRevenueCollected: revVodafone,
      totalInstapayRevenueCollected: revInstapay,
      totalElectronicRevenueCollected: revElectronic,
      totalRemainingUncollected: remUncollected,
      totalCommissions: comm,
      bookingsWithBreakdown: list,
      pendingBookings: list.filter(b => !b.isFullyPaid),
      completedBookings: list.filter(b => b.isFullyPaid),
      automatedElectronicDeposits: autoElectronic,
    };
  }, [monthlyBookings, monthlyBookingNumberMap]);

  // مصروفات الشهر (كلها تخصم بالكامل من الخزنة الصغيرة فقط)
  const monthlyExpenses = useMemo(() => (expenses || []).filter((expense) => {
    if (!expense || expense.status === 'REJECTED' || expense.status === 'مرفوض') return false;
    const parsed = parseDateYM(expense.date);
    return parsed ? parsed.month === month && parsed.year === year : false;
  }), [expenses, month, year]);

  const totalExpenses = useMemo(() => {
    return monthlyExpenses.reduce((sum, e) => sum + (Number(e?.amount) || 0), 0);
  }, [monthlyExpenses]);

  // تحويلات الشهر اليدوية (من الخزنة الصغيرة إلى الخزنة الكبيرة) - تتبع الشهر المستهدف المخصص
  const monthlyDeposits = useMemo(() => (transfers || []).filter((t) => {
    if (!t) return false;
    const isWithdraw = t.type === 'withdrawal' || (t.notes || '').includes('[نوع: سحب') || (t.handed_by || '').includes('[نوع: سحب');
    const parsed = getTransferTargetYM(t);
    return !isWithdraw && parsed ? parsed.month === month && parsed.year === year : false;
  }), [transfers, month, year]);

  // تقسيم التوريدات اليدوية للخزنة الكبيرة: كاش فقط مقابل إلكتروني
  const totalCashDepositedToBig = useMemo(() => {
    return monthlyDeposits.reduce((sum, t) => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      const method = detectPaymentMethod(fullText).id;
      return method === 'cash' ? sum + (Number(t?.amount) || 0) : sum;
    }, 0);
  }, [monthlyDeposits]);

  const totalManualElectronicDepositedToBig = useMemo(() => {
    return monthlyDeposits.reduce((sum, t) => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      const method = detectPaymentMethod(fullText).id;
      return method !== 'cash' ? sum + (Number(t?.amount) || 0) : sum;
    }, 0);
  }, [monthlyDeposits]);

  // سحوبات الخزنة الكبيرة في هذا الشهر (سحب من الإدارة) - تتبع الشهر المستهدف المخصص
  const monthlyWithdrawals = useMemo(() => (transfers || []).filter((t) => {
    if (!t) return false;
    const isWithdraw = t.type === 'withdrawal' || (t.notes || '').includes('[نوع: سحب') || (t.handed_by || '').includes('[نوع: سحب');
    const parsed = getTransferTargetYM(t);
    return isWithdraw && parsed ? parsed.month === month && parsed.year === year : false;
  }), [transfers, month, year]);

  // تقسيم مسحوبات الإدارة حسب طريقة الدفع (كاش، فيزا، فودافون كاش، إنستا باي)
  const withdrawalsBreakdown = useMemo(() => {
    let cash = 0;
    let visa = 0;
    let vodafone = 0;
    let instapay = 0;
    monthlyWithdrawals.forEach((w) => {
      const fullText = `${w.notes || ''} ${w.handed_by || ''} ${w.received_by || ''}`;
      const mid = detectPaymentMethod(fullText).id;
      const amt = Number(w.amount) || 0;
      if (mid === 'visa') visa += amt;
      else if (mid === 'vodafone_cash') vodafone += amt;
      else if (mid === 'instapay') instapay += amt;
      else cash += amt;
    });
    return {
      cash,
      visa,
      vodafone,
      instapay,
      total: cash + visa + vodafone + instapay,
    };
  }, [monthlyWithdrawals]);

  const totalWithdrawnFromBig = useMemo(() => {
    return withdrawalsBreakdown.total;
  }, [withdrawalsBreakdown]);

  // إجمالي فيزا بالكامل (من الحجوزات أوتوماتيك + أي تحويل يدوي مسجل)
  const totalVisaTreasury = useMemo(() => {
    const manualVisa = monthlyDeposits.reduce((sum, t) => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      return detectPaymentMethod(fullText).id === 'visa' ? sum + (Number(t?.amount) || 0) : sum;
    }, 0);
    return (totalVisaRevenueCollected || 0) + manualVisa;
  }, [monthlyDeposits, totalVisaRevenueCollected]);

  // إجمالي فودافون كاش بالكامل (من الحجوزات أوتوماتيك + أي تحويل يدوي مسجل)
  const totalVodafoneTreasury = useMemo(() => {
    const manualVodafone = monthlyDeposits.reduce((sum, t) => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      return detectPaymentMethod(fullText).id === 'vodafone_cash' ? sum + (Number(t?.amount) || 0) : sum;
    }, 0);
    return (totalVodafoneRevenueCollected || 0) + manualVodafone;
  }, [monthlyDeposits, totalVodafoneRevenueCollected]);

  // إجمالي إنستا باي والحساب البنكي بالكامل (من الحجوزات أوتوماتيك + أي تحويل يدوي مسجل)
  const totalInstapayTreasury = useMemo(() => {
    const manualInstapay = monthlyDeposits.reduce((sum, t) => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      return detectPaymentMethod(fullText).id === 'instapay' ? sum + (Number(t?.amount) || 0) : sum;
    }, 0);
    return (totalInstapayRevenueCollected || 0) + manualInstapay;
  }, [monthlyDeposits, totalInstapayRevenueCollected]);

  // إجمالي الوارد للخزنة الكبيرة = كاش مورد من الصغيرة + فودافون كاش كله + إنستا باي وبنك كله + فيزا كلها
  const totalBigTreasuryInflow = useMemo(() => {
    return totalCashDepositedToBig + totalVodafoneTreasury + totalInstapayTreasury + totalVisaTreasury;
  }, [totalCashDepositedToBig, totalVodafoneTreasury, totalInstapayTreasury, totalVisaTreasury]);

  // 1) رصيد الخزنة الكبيرة الفعلي = إجمالي الوارد للخزنة الكبيرة − مسحوبات الشركاء
  const bigTreasuryBalance = useMemo(() => {
    return totalBigTreasuryInflow - totalWithdrawnFromBig;
  }, [totalBigTreasuryInflow, totalWithdrawnFromBig]);

  // 2) رصيد الخزنة الفرعية = كاش الحجوزات المقبوض − المصروفات − ما تم تحويله كاش فقط للكبيرة (مطابق تماماً للورقة)
  const smallTreasuryBalance = useMemo(() => {
    return (totalCashRevenueCollected || 0) - (totalExpenses || 0) - (totalCashDepositedToBig || 0);
  }, [totalCashRevenueCollected, totalExpenses, totalCashDepositedToBig]);

  // الإجمالي الشامل لصافي أرباح الشهر المقبوضة فعلياً
  const grossTreasury = useMemo(() => {
    return (totalRevenueCollected || 0) - (totalCommissions || 0) - (totalExpenses || 0);
  }, [totalRevenueCollected, totalCommissions, totalExpenses]);

  // دمج كل حركات الخزنة الكبيرة (التوريدات اليدوية + تحويلات الحجوزات الإلكترونية التلقائية)
  const allBigTreasuryRecords = useMemo(() => {
    const manualRecords = monthlyDeposits.map(t => {
      const fullText = `${t.notes || ''} ${t.handed_by || ''} ${t.received_by || ''}`;
      const method = detectPaymentMethod(fullText);
      return {
        id: t.id,
        amount: Number(t.amount) || 0,
        methodId: method.id,
        methodLabel: method.label,
        handed_by: t.handed_by,
        received_by: t.received_by,
        notes: getCleanTransferNote(t),
        transfer_date: t.transfer_date,
        isAutomatic: false,
        rawTransfer: t,
        booking: null,
      };
    });

    const combined = [...manualRecords, ...automatedElectronicDeposits];
    return combined.sort((a, b) => (b.transfer_date || '').localeCompare(a.transfer_date || ''));
  }, [monthlyDeposits, automatedElectronicDeposits]);

  // ── تفصيل رصيد الخزنة الكبيرة وتجميعات طرق الدفع (كاش، فيزا، إنستا باي / بنك، فودافون كاش) ──
  const bigTreasuryByMethod = useMemo(() => {
    const summary: Record<PaymentMethodId, { deposited: number; withdrawn: number; balance: number; count: number }> = {
      cash: { deposited: totalCashDepositedToBig, withdrawn: 0, balance: totalCashDepositedToBig, count: 0 },
      visa: { deposited: totalVisaTreasury, withdrawn: 0, balance: totalVisaTreasury, count: 0 },
      instapay: { deposited: totalInstapayTreasury, withdrawn: 0, balance: totalInstapayTreasury, count: 0 },
      vodafone_cash: { deposited: totalVodafoneTreasury, withdrawn: 0, balance: totalVodafoneTreasury, count: 0 },
    };

    allBigTreasuryRecords.forEach(r => {
      const mid = r.methodId as PaymentMethodId;
      if (summary[mid]) {
        summary[mid].count += 1;
      }
    });

    monthlyWithdrawals.forEach(w => {
      const fullText = `${w.notes || ''} ${w.handed_by || ''} ${w.received_by || ''}`;
      const method = detectPaymentMethod(fullText).id;
      if (summary[method]) {
        summary[method].withdrawn += Number(w.amount) || 0;
        summary[method].balance = summary[method].deposited - summary[method].withdrawn;
      }
    });

    return summary;
  }, [totalCashDepositedToBig, totalVisaTreasury, totalInstapayTreasury, totalVodafoneTreasury, allBigTreasuryRecords, monthlyWithdrawals]);

  // ── الحسابات المحاسبية المطابقة لشجرة الورقة بالمليم ──
  const totalAccountMonth = (totalRevenueCollected || 0) + (totalRemainingUncollected || 0);
  const monthExpensesAmount = totalExpenses || 0;
  const totalNetExpectedProfit = totalAccountMonth - monthExpensesAmount;
  const uncollectedAmount = totalRemainingUncollected || 0;
  const collectedNetProfit = totalRevenueCollected || 0;
  const branchCashTreasury = smallTreasuryBalance;
  const bankInstapayTreasury = totalInstapayTreasury;
  const visaTreasury = totalVisaTreasury;
  const vodafoneCashTreasury = totalVodafoneTreasury;

  // فلترة سجل التوريدات حسب طريقة الدفع المختارة
  const filteredDeposits = useMemo(() => {
    if (transferFilter === 'all') return allBigTreasuryRecords;
    if (transferFilter === 'electronic') return allBigTreasuryRecords.filter((r) => r.methodId !== 'cash');
    return allBigTreasuryRecords.filter((r) => r.methodId === transferFilter);
  }, [allBigTreasuryRecords, transferFilter]);

  // إرسال تحويل أو سحب
  const submitTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!Number(form.amount) || !form.handedBy.trim() || !form.receivedBy.trim() || !form.date) {
      setError('اكتب المبلغ واسم المسلم والمستلم والتاريخ.');
      return;
    }
    setIsSaving(true);
    setError('');
    try {
      const methodObj = PAYMENT_METHODS.find(m => m.id === form.method) || PAYMENT_METHODS[0];
      const customNotes = form.notes.trim();
      const isWithdrawal = (form.type === 'withdrawal' && isOwner);

      // السحب يقتصر حصرياً على الإدارة
      const finalReceiver = isWithdrawal
        ? 'سحب من الإدارة'
        : form.receivedBy;

      const targetM = form.targetMonth !== undefined ? form.targetMonth : month;
      const targetY = form.targetYear || year;
      const monthTag = `[حساب_شهر: ${targetY}-${String(targetM + 1).padStart(2, '0')}]`;
      const typeTag = isWithdrawal ? '[نوع: سحب]' : '';
      const combinedNotes = `${typeTag} [طريقة: ${methodObj.label}] ${monthTag}${customNotes ? ` ${customNotes}` : ''}`.trim();

      const initialStatus = isWithdrawal
        ? `تم الموافقة بواسطة: ${approverDisplayName}`
        : (isOwner && form.approvedStatus === 'APPROVED' ? `تم الموافقة بواسطة: ${approverDisplayName}` : 'PENDING');
      const initialApprovedBy = isWithdrawal
        ? approverDisplayName
        : (isOwner && form.approvedStatus === 'APPROVED' ? approverDisplayName : '');

      await saveDbTreasuryTransfer({
        amount: form.amount,
        type: isWithdrawal ? 'withdrawal' : 'deposit',
        handed_by: isWithdrawal ? 'الخزنة الكبيرة' : form.handedBy,
        received_by: finalReceiver,
        reason: isWithdrawal ? (customNotes || 'سحب من الخزنة الكبيرة') : undefined,
        transfer_date: form.date,
        notes: combinedNotes,
        status: initialStatus,
        approved_by: initialApprovedBy,
      });
      setForm({
        amount: '',
        handedBy: '',
        receivedBy: 'الخزنة الكبيرة',
        method: form.method,
        date: form.date,
        targetMonth: month,
        targetYear: year,
        notes: '',
        type: 'deposit',
        approvedStatus: 'PENDING',
      });
      await loadData();
    } catch (saveError) {
      console.error(saveError);
      setError('فشل حفظ حركة التحويل.');
    } finally {
      setIsSaving(false);
    }
  };

  // فتح نافذة تعديل حركة التحويل (مؤمن ومدحت فقط)
  const openTransferEditModal = (transfer: TreasuryTransfer) => {
    if (!isOwner) {
      alert('عفواً، تعديل حركات التوريد مقتصر حصرياً على مؤمن ومدحت فقط.');
      return;
    }
    if (isTransferApproved(transfer)) {
      alert('لا يمكن تعديل هذه الحركة لأنها معتمدة رسمياً ومقفلة ضد التعديل. لإجراء تعديل، يجب أولاً إلغاء الاعتماد بواسطة مؤمن أو مدحت.');
      return;
    }
    const fullText = `${transfer.notes || ''} ${transfer.handed_by || ''} ${transfer.received_by || ''}`;
    const detected = detectPaymentMethod(fullText).id;
    const cleanNotes = getCleanTransferNote(transfer);
    const targetYM = getTransferTargetYM(transfer);

    setEditingTransfer(transfer);
    setEditTransferMethod(detected);
    setEditTransferAmount(String(transfer.amount || ''));
    setEditTransferNotes(cleanNotes);
    setEditTransferDate(transfer.transfer_date || '');
    setEditTransferMonth(targetYM ? targetYM.month : month);
    setEditTransferYear(targetYM ? targetYM.year : year);
  };

  // حفظ تعديل حركة التحويل
  const handleSaveTransferEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      setError('غير مصرح لك بالتعديل.');
      return;
    }
    if (!editingTransfer) return;
    if (isTransferApproved(editingTransfer)) {
      alert('لا يمكن تعديل حركة معتمدة.');
      return;
    }
    const amt = parseFloat(editTransferAmount);
    if (!amt || amt <= 0) { setError('المبلغ غير صحيح'); return; }

    setIsSavingTransferEdit(true);
    try {
      const methodObj = PAYMENT_METHODS.find(m => m.id === editTransferMethod) || PAYMENT_METHODS[0];
      const customNotes = editTransferNotes.trim();
      const monthTag = `[حساب_شهر: ${editTransferYear}-${String(editTransferMonth + 1).padStart(2, '0')}]`;
      const newNotes = `[طريقة: ${methodObj.label}] ${monthTag}${customNotes ? ` ${customNotes}` : ''}`;

      await updateDbTreasuryTransfer(editingTransfer.id, {
        amount: amt,
        transfer_date: editTransferDate || editingTransfer.transfer_date,
        notes: newNotes,
      });

      setEditingTransfer(null);
      await loadData();
    } catch (err: any) {
      console.error('Failed to update transfer:', err);
      setError('فشل تعديل حركة التحويل.');
    } finally {
      setIsSavingTransferEdit(false);
    }
  };

  // حذف حركة تحويل (مؤمن ومدحت فقط)
  const removeTransfer = async (id: string) => {
    if (!isOwner) {
      alert('عفواً، حذف حركات التوريد مقتصر حصرياً على مؤمن ومدحت فقط.');
      return;
    }
    const target = transfers.find(t => t.id === id);
    const isWithdrawTarget = target && (target.type === 'withdrawal' || (target.notes || '').includes('[نوع: سحب') || (target.handed_by || '').includes('[نوع: سحب'));
    if (target && isTransferApproved(target) && !isWithdrawTarget) {
      alert('لا يمكن حذف هذه الحركة لأنها معتمدة رسمياً ومقفلة ضد الحذف. لإجراء حذف، يجب أولاً إلغاء الاعتماد بواسطة مؤمن أو مدحت.');
      return;
    }
    if (!window.confirm('هل تريد حذف هذه الحركة بالتأكيد؟')) return;
    try {
      await deleteDbTreasuryTransfer(id);
      setTransfers((current) => current.filter((transfer) => transfer.id !== id));
    } catch (deleteError) {
      console.error(deleteError);
      setError('فشل حذف الحركة.');
    }
  };

  // سحب من الخزنة الكبيرة (خاص بمؤمن ومدحت فقط - سحب من الإدارة)
  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) {
      setWithdrawError('غير مصرح لك بإجراء سحب من الخزنة الكبيرة.');
      return;
    }
    const amt = parseFloat(withdrawAmount);
    if (!amt || amt <= 0) { setWithdrawError('أدخل مبلغ صحيح'); return; }
    if (!withdrawReason.trim()) { setWithdrawError('اكتب سبب السحب'); return; }
    setIsSavingWithdraw(true);
    setWithdrawError('');
    try {
      const actorName = 'سحب من الإدارة';
      const methodObj = PAYMENT_METHODS.find(m => m.id === withdrawMethod) || PAYMENT_METHODS[0];
      const monthTag = `[حساب_شهر: ${year}-${String(month + 1).padStart(2, '0')}]`;
      await saveDbTreasuryTransfer({
        amount: String(amt),
        type: 'withdrawal',
        handed_by: 'الخزنة الكبيرة',
        received_by: actorName,
        reason: withdrawReason.trim(),
        transfer_date: withdrawDate,
        notes: `[نوع: سحب] [طريقة: ${methodObj.label}] ${monthTag} [سبب: ${withdrawReason.trim()}] [المستلم: ${actorName}]`,
        status: `تم الموافقة بواسطة: ${approverDisplayName}`,
        approved_by: approverDisplayName,
      });
      setWithdrawAmount('');
      setWithdrawReason('');
      setWithdrawSuccess('✅ تم تسجيل السحب بنجاح');
      setTimeout(() => setWithdrawSuccess(''), 3000);
      await loadData();
    } catch (err: any) {
      setWithdrawError('فشل التسجيل: ' + (err.message || ''));
    } finally {
      setIsSavingWithdraw(false);
    }
  };

  // سداد كامل الباقي للحجز
  const markBookingAsFullyPaid = async (booking: any) => {
    if (!window.confirm(`تأكيد استلام كامل المبلغ المتبقي (${money(booking.calculatedRemaining)}) لحجز العميل "${booking.name || 'عميل'}"؟`)) return;
    const targetId = booking.id;
    setMarkingId(targetId);
    setError('');
    try {
      const total = Number(booking.totalAmount || 0);
      const commission = Number(booking.commission || 0);
      const targetAmount = commission > 0 ? Math.max(0, total - commission) : total;
      const cleanNotes = (booking.notes || '').replace(/\[مدفوع:[^\]]+\]/g, '').replace(/\[متبقي:[^\]]+\]/g, '').replace(/\[حساب خالص\]/g, '').trim();

      await updateDbBookingStatus(booking.id, {
        paidAmount: targetAmount,
        remainingAmount: 0,
        paymentStatus: 'خالص',
        paymentInfo: 'خالص',
        notes: cleanNotes,
      });
      await loadData(true); // Silent reload!

      setTimeout(() => {
        const rowEl = document.getElementById(`booking-row-${targetId}`);
        if (rowEl) {
          rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          rowEl.classList.add('ring-4', 'ring-emerald-400', 'bg-emerald-100/70');
          setTimeout(() => {
            rowEl.classList.remove('ring-4', 'ring-emerald-400', 'bg-emerald-100/70');
          }, 2500);
        }
      }, 80);
    } catch (err: any) {
      console.error('Failed to mark booking as fully paid:', err);
      setError('فشل تحديث حالة الحجز.');
    } finally {
      setMarkingId(null);
    }
  };

  // فتح نافذة تعديل المدفوع والمتبقي للحجز
  const openEditModal = (booking: any) => {
    setEditingBooking(booking);
    const paid = booking.calculatedPaid ?? booking.totalAmount ?? '';
    setEditPaidInput(String(paid));
    setEditNotesInput(booking.notes || '');
    setEditSplits(parsePaymentSplitsFromString(booking.paymentMethod, Number(paid) || 0));
  };

  const handleAddEditSplit = () => {
    const currentTotal = editSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const bookingTotal = Number(editingBooking?.totalAmount || 0);
    const bookingComm = Number(editingBooking?.commission || 0);
    const netTarget = bookingComm > 0 ? Math.max(0, bookingTotal - bookingComm) : bookingTotal;
    const remaining = Math.max(0, netTarget - currentTotal);
    setEditSplits(prev => [
      ...prev,
      { method: 'فيزا', amount: remaining > 0 ? remaining : '' }
    ]);
  };

  const handleRemoveEditSplit = (idx: number) => {
    if (editSplits.length <= 1) {
      setEditSplits([{ method: 'كاش', amount: '' }]);
      return;
    }
    setEditSplits(prev => prev.filter((_, i) => i !== idx));
  };

  const handleUpdateEditSplit = (idx: number, field: 'method' | 'amount', val: any) => {
    setEditSplits(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: val };
      return next;
    });
  };

  const handleFillRemainingEditSplit = () => {
    const currentTotal = editSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const bookingTotal = Number(editingBooking?.totalAmount || 0);
    const bookingComm = Number(editingBooking?.commission || 0);
    const netTarget = bookingComm > 0 ? Math.max(0, bookingTotal - bookingComm) : bookingTotal;
    const remaining = Math.max(0, netTarget - currentTotal);
    if (remaining > 0) {
      setEditSplits(prev => [
        ...prev,
        { method: 'فيزا', amount: remaining }
      ]);
    }
  };

  // حفظ تعديل المدفوع والمتبقي للحجز
  const handleSavePaymentBreakdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBooking) return;
    const total = Number(editingBooking.totalAmount || 0);
    const commission = Number(editingBooking.commission || 0);
    const netTarget = commission > 0 ? Math.max(0, total - commission) : total;

    const validSplits = editSplits.filter(s => s.method && s.amount !== '' && !isNaN(Number(s.amount)));
    const totalSplits = validSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
    const paid = Math.min(netTarget, Math.max(0, totalSplits));
    const remaining = Math.max(0, netTarget - paid);
    const isClean = netTarget > 0 ? remaining === 0 : paid > 0;

    const formattedPaymentMethod = validSplits.length > 0
      ? validSplits.map(s => `${s.method}: ${s.amount} ج.م`).join(' | ')
      : (editingBooking.paymentMethod || 'كاش');

    const savedBookingId = editingBooking.id;
    setIsSavingEdit(true);
    try {
      let notes = editNotesInput.trim();
      notes = notes
        .replace(/\[مدفوع:[^\]]+\]/g, '')
        .replace(/\[متبقي:[^\]]+\]/g, '')
        .replace(/\[طريقة:[^\]]+\]/g, '')
        .replace(/\[طريقة الدفع:[^\]]+\]/g, '')
        .replace(/\[حساب خالص\]/g, '')
        .replace(/\[تاريخ الحجز:[^\]]+\]/g, '')
        .trim();
      notes = notes.replace(/^\|\s*|\s*\|$/g, '').trim();

      const paymentInfoVal = isClean
        ? 'خالص'
        : (paid > 0 ? `مدفوع: ${paid} | متبقي: ${remaining}` : `متبقي: ${remaining}`);

      await updateDbBookingStatus(editingBooking.id, {
        paidAmount: paid,
        remainingAmount: remaining,
        paymentMethod: formattedPaymentMethod,
        paymentStatus: isClean ? 'خالص' : 'باقي',
        paymentInfo: paymentInfoVal,
        notes: notes,
      });

      setEditingBooking(null);
      await loadData(true); // Silent reload so DOM isn't destroyed!

      // البقاء في نفس المكان مع إضاءة تمييزية هادئة دون قفز الشاشة
      setTimeout(() => {
        const rowEl = document.getElementById(`booking-row-${savedBookingId}`);
        if (rowEl) {
          rowEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          rowEl.classList.add('ring-4', 'ring-emerald-400', 'bg-emerald-100/70');
          setTimeout(() => {
            rowEl.classList.remove('ring-4', 'ring-emerald-400', 'bg-emerald-100/70');
          }, 2500);
        }
      }, 80);
    } catch (err: any) {
      console.error('Failed to update payment amounts:', err);
      setError('فشل حفظ المبالغ المدفوعة.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // قائمة الحجوزات المعروضة مع دعم الفلترة السريعة والبحث برقم الحجز أو العميل أو الوحدة
  const displayedBookings = useMemo(() => {
    let source = bookingsWithBreakdown;
    if (bookingFilter === 'pending') source = pendingBookings;
    else if (bookingFilter === 'completed') source = completedBookings;

    const q = bookingSearchQuery.trim().toLowerCase();
    if (!q) return source;

    const cleanNum = q.replace(/^#/, '');

    return source.filter((b) => {
      // 1. البحث برقم الحجز الشهري أو الرقم المكتوب
      if (cleanNum && (String(b.bookingMonthlyNo) === cleanNum || String(b.bookingMonthlyNo).includes(cleanNum) || String(b.bookingNumber || '').includes(cleanNum))) {
        return true;
      }
      // 2. البحث باسم العميل
      if ((b.name || '').toLowerCase().includes(q)) return true;
      // 3. البحث برقم الهاتف
      if ((b.phone || '').includes(q)) return true;
      // 4. البحث باسم الوحدة / الاستوديو
      const unitName = formatTreasuryUnitName(b.apartmentId || b.studio) || '';
      if (unitName.toLowerCase().includes(q)) return true;
      if (String(b.apartmentId || '').toLowerCase().includes(q)) return true;
      if (String(b.studio || '').toLowerCase().includes(q)) return true;
      // 5. البحث بالملاحظات أو طريقة الدفع
      if ((b.paymentMethod || '').toLowerCase().includes(q)) return true;
      if ((b.notes || '').toLowerCase().includes(q)) return true;

      return false;
    });
  }, [bookingFilter, bookingsWithBreakdown, pendingBookings, completedBookings, bookingSearchQuery]);

  // خيارات السنوات
  const yearOptions = useMemo(() => {
    const currentY = today.getFullYear();
    const list: number[] = [];
    for (let y = currentY - 3; y <= currentY + 1; y++) {
      list.push(y);
    }
    return list;
  }, []);

  return (
    <div className="space-y-8 animate-fade-in" dir="rtl">
      {/* ── العنوان وفلتر التاريخ ── */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-5 bg-white p-6 md:p-8 rounded-[2rem] border-2 border-[#EAE4D9] shadow-sm">
        <div className="text-center md:text-right">
          <h1 className="text-3xl md:text-4xl font-black text-[#2A2723]">الخزنة</h1>
          <p className="text-xs md:text-sm font-bold text-[#7A7061] mt-2">
            متابعة حركة النقدية المحصلة بين <span className="text-[#C1A68D] font-black">الخزنة الصغيرة</span> و <span className="text-[#2A2723] font-black">الخزنة الكبيرة</span> ومراجعة التحويلات (كاش / إنستا باي وبنك / فودافون كاش)
          </p>
        </div>
        <div className="flex gap-2 bg-[#FDFBF7] p-2 rounded-2xl border border-[#EAE4D9] shadow-sm mx-auto md:mx-0">
          <select
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
            className="bg-white rounded-xl px-4 py-2 text-xs font-black outline-none cursor-pointer border border-[#EAE4D9]"
          >
            {MONTHS_AR.map((name, index) => <option key={name} value={index}>{name}</option>)}
          </select>
          <select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="bg-white rounded-xl px-4 py-2 text-xs font-black outline-none cursor-pointer border border-[#EAE4D9]"
          >
            {yearOptions.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </div>
      </header>

      {error && <div className="bg-red-50 border border-red-200 text-red-600 rounded-2xl p-4 text-xs font-black">{error}</div>}

      {/* ── شجرة الخزنة المحاسبية التفاعلية (طبق الأصل لرسمة الورقة بالمليم) ── */}
      <section className={`bg-gradient-to-b from-[#FDFBF7] via-white to-[#F8F5EE] border-2 border-[#D8C7B5] rounded-[2.5rem] shadow-xl transition-all ${isTreeExpanded ? 'p-6 md:p-8 space-y-6' : 'p-4 md:p-6'}`}>
        
        {/* شريط الإرشاد والتوجيه */}
        <div className={`flex flex-col md:flex-row items-center justify-between gap-3 ${isTreeExpanded ? 'pb-4 border-b border-[#EAE4D9]' : ''}`}>
          <button
            type="button"
            onClick={() => setIsTreeExpanded(prev => !prev)}
            className="flex items-center gap-3 text-right cursor-pointer group"
          >
            <div className="w-3.5 h-9 bg-amber-500 rounded-full shrink-0" />
            <div>
              <h2 className="text-xl md:text-2xl font-black text-[#2A2723] group-hover:text-amber-700 transition-colors">
                شجرة الخزنة وحسابات شهر {MONTHS_AR[month]} {year}
              </h2>
              <p className="text-xs text-[#7A7061] font-bold mt-0.5">
                {isTreeExpanded
                  ? 'انقر على أي مربع في الشجرة لفتح ما يخصه فوراً في الجدول بالأسفل 👇'
                  : 'تم طي الشجرة — اضغط لفتحها وعرض حسابات الشهر'}
              </p>
            </div>
          </button>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <div className="text-xs font-black bg-amber-50 text-amber-950 px-4 py-2.5 rounded-2xl border-2 border-amber-300 shadow-sm flex items-center gap-2">
              <span className="text-amber-800">المربع المفتوح حالياً:</span>
              <strong className="underline text-sm font-black">
                {activeBox === 'cash' && '🟢 خزنة فرعية (كاش)'}
                {activeBox === 'instapay' && '🔵 حوالات بنكية / انستاباي / فيزا'}
                {activeBox === 'vodafone' && '🔴 ف كاش / محفظة'}
                {activeBox === 'uncollected' && '⏳ مبالغ لم يتم تحصيلها'}
                {activeBox === 'expenses' && '💸 مصروفات شهر'}
                {activeBox === 'total_expected' && '📋 إجمالي الحساب للشهر'}
                {activeBox === 'collected_net' && '✨ ما تم تحصيله'}
                {activeBox === 'net_expected' && '🏆 صافي الربح الشهري الكلي'}
              </strong>
            </div>
            <button
              type="button"
              onClick={() => setIsTreeExpanded(prev => !prev)}
              aria-expanded={isTreeExpanded}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border-2 border-[#D8C7B5] bg-white hover:bg-amber-50 hover:border-amber-400 text-[#2A2723] text-xs font-black shadow-sm transition-all cursor-pointer"
            >
              {isTreeExpanded ? (
                <>
                  <span>إخفاء</span>
                  <ChevronUp size={16} className="text-amber-600" />
                </>
              ) : (
                <>
                  <span>فتح الشجرة</span>
                  <ChevronDown size={16} className="text-amber-600" />
                </>
              )}
            </button>
          </div>
        </div>

        {isTreeExpanded && (
        <>
        {/* ── الشريط المحاسبي الموحد للشهر (موجز الحساب والمصروفات والأرباح) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          
          {/* 1. إجمالي الحساب */}
          <button
            type="button"
            onClick={() => handleSelectBox('total_expected')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative ${
              activeBox === 'total_expected'
                ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-400'
                : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold opacity-75 block">إجمالي الحساب (الشهر)</span>
            <span className="text-lg md:text-xl font-black block mt-1">{isLoading ? '...' : money(totalAccountMonth)}</span>
            <span className="text-[9px] opacity-70 block mt-0.5">المقبوض + المتبقي</span>
          </button>

          {/* 2. المصروفات */}
          <button
            type="button"
            onClick={() => handleSelectBox('expenses')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative ${
              activeBox === 'expenses'
                ? 'bg-rose-900 text-white border-rose-900 shadow-md ring-2 ring-rose-400'
                : 'bg-rose-50/70 hover:bg-rose-100/70 border-rose-200 text-rose-950 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold opacity-75 flex items-center justify-between">
              <span>مصروفات شهر</span>
              <span className="text-[9px] bg-rose-200 text-rose-900 px-1 rounded font-black">− طرح</span>
            </span>
            <span className={`text-lg md:text-xl font-black block mt-1 ${activeBox === 'expenses' ? 'text-white' : 'text-rose-700'}`}>
              {isLoading ? '...' : money(monthExpensesAmount)}
            </span>
            <span className="text-[9px] opacity-70 block mt-0.5">{monthlyExpenses.length} مصروف مسجل</span>
          </button>

          {/* 3. صافي الربح الكلي */}
          <button
            type="button"
            onClick={() => handleSelectBox('net_expected')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative ${
              activeBox === 'net_expected'
                ? 'bg-emerald-900 text-white border-emerald-950 shadow-md ring-2 ring-emerald-400'
                : 'bg-emerald-50/80 hover:bg-emerald-100/80 border-emerald-300 text-emerald-950 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold opacity-75 flex items-center justify-between">
              <span>صافي الربح الكلي</span>
              <span className="text-[9px] bg-emerald-200 text-emerald-900 px-1 rounded font-black">= صافي</span>
            </span>
            <span className={`text-lg md:text-xl font-black block mt-1 ${activeBox === 'net_expected' ? 'text-white' : 'text-emerald-800'}`}>
              {isLoading ? '...' : money(totalNetExpectedProfit)}
            </span>
            <span className="text-[9px] opacity-70 block mt-0.5">الحساب − المصروفات</span>
          </button>

          {/* 4. تحت التحصيل */}
          <button
            type="button"
            onClick={() => handleSelectBox('uncollected')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative ${
              activeBox === 'uncollected'
                ? 'bg-amber-600 text-white border-amber-700 shadow-md ring-2 ring-amber-400'
                : 'bg-amber-50 hover:bg-amber-100/70 border-amber-300 text-amber-950 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold opacity-75 flex items-center justify-between">
              <span>تحت التحصيل</span>
              <span className="text-[9px] bg-amber-200 text-amber-950 px-1 rounded font-black">⏳ معلق</span>
            </span>
            <span className={`text-lg md:text-xl font-black block mt-1 ${activeBox === 'uncollected' ? 'text-white' : 'text-amber-800'}`}>
              {isLoading ? '...' : money(uncollectedAmount)}
            </span>
            <span className="text-[9px] opacity-70 block mt-0.5">{pendingBookings.length} حجز عليه باقي</span>
          </button>

          {/* 5. ما تم تحصيله */}
          <button
            type="button"
            onClick={() => handleSelectBox('collected_net')}
            className={`p-4 rounded-2xl border-2 text-right transition-all cursor-pointer relative col-span-2 sm:col-span-1 ${
              activeBox === 'collected_net'
                ? 'bg-teal-800 text-white border-teal-900 shadow-md ring-2 ring-teal-400'
                : 'bg-teal-50/80 hover:bg-teal-100/80 border-teal-300 text-teal-950 shadow-2xs'
            }`}
          >
            <span className="text-[10px] font-bold opacity-75 flex items-center justify-between">
              <span>ما تم تحصيله</span>
              <span className="text-[9px] bg-teal-200 text-teal-950 px-1 rounded font-black">✓ محصل</span>
            </span>
            <span className={`text-lg md:text-xl font-black block mt-1 ${activeBox === 'collected_net' ? 'text-white' : 'text-teal-800'}`}>
              {isLoading ? '...' : money(collectedNetProfit)}
            </span>
            <span className="text-[9px] opacity-70 block mt-0.5">المحصل الفعلي بالخزائن</span>
          </button>

        </div>

        {/* ── أسهم التفرع للمستوى الثالث: تفريعة ما تم تحصيله إلى 3 خانات فقط ── */}
        <div className="flex items-center justify-center gap-3 text-stone-400 font-bold text-xs py-1">
          <div className="h-0.5 flex-1 bg-stone-200" />
          <span className="bg-stone-100 text-stone-700 px-4 py-1.5 rounded-full border border-stone-300 text-xs font-black shadow-xs">
            ⬇️ تفريعة ما تم تحصيله (1. خزنة فرعية كاش + 2. حوالات بنكية وإنستاباي + 3. فودافون كاش) ⬇️
          </span>
          <div className="h-0.5 flex-1 bg-stone-200" />
        </div>

        {/* ── الثلاثة كروت الأساسية جنباً إلى جنب (الخزنة الفرعية + إنستاباي + فودافون كاش) ── */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* 1. خزنة فرعية (كاش فقط) 🟢 */}
          <div
            className="p-5 rounded-2xl border-2 border-emerald-300 bg-emerald-50 text-emerald-950 shadow-sm text-right flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-sm md:text-base flex items-center gap-1.5 text-emerald-950">
                  <Wallet size={18} className="text-emerald-700" /> خزنة فرعية (درج الكاش)
                </span>
                <span className="text-[10px] md:text-xs font-black px-2.5 py-1 rounded-full border bg-emerald-200 text-emerald-900 border-emerald-300">
                  كاش نقدي 🟢
                </span>
              </div>
              <div className="text-2xl md:text-3xl font-black text-emerald-900 my-2">
                {isLoading ? '...' : money(branchCashTreasury)}
              </div>
            </div>

            <div className="pt-2 border-t border-emerald-200 mt-2 space-y-1.5 text-[11px] font-bold text-emerald-900">
              <div className="flex justify-between items-center">
                <span className="opacity-80">💵 كاش مقبوض من الحجوزات:</span>
                <span className="font-black font-mono">{isLoading ? '...' : money(totalCashRevenueCollected || 0)}</span>
              </div>
              <div className="flex justify-between items-center text-rose-700">
                <span>💸 مصروفات (تخرج من الكاش):</span>
                <span className="font-black font-mono">− {isLoading ? '...' : money(totalExpenses || 0)}</span>
              </div>
              <div className="flex justify-between items-center text-amber-800">
                <span>⬇️ تحول كاش للخزنة الكبيرة:</span>
                <span className="font-black font-mono">− {isLoading ? '...' : money(totalCashDepositedToBig || 0)}</span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-emerald-300/80 font-black text-emerald-950 text-xs">
                <span>المتبقي في الخزنة الفرعية:</span>
                <span className="font-mono">{isLoading ? '...' : money(branchCashTreasury)}</span>
              </div>
            </div>
          </div>

          {/* 2. حوالات بنكية / إنستا باي / فيزا 🔵 */}
          <button
            type="button"
            onClick={() => handleSelectBox('instapay')}
            className={`p-5 rounded-2xl border-2 text-right transition-all cursor-pointer relative flex flex-col justify-between ${
              activeBox === 'instapay'
                ? 'bg-blue-700 text-white border-blue-800 shadow-2xl ring-4 ring-blue-400/50 scale-[1.02]'
                : 'bg-blue-50 hover:bg-blue-100/80 border-blue-300 text-blue-950 shadow-sm'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-sm md:text-base flex items-center gap-1.5">
                  <Zap size={18} /> حوالات بنكية / إنستا باي / فيزا
                </span>
                <span className={`text-[10px] md:text-xs font-black px-2.5 py-1 rounded-full border ${
                  activeBox === 'instapay' ? 'bg-white text-blue-800 border-white' : 'bg-blue-200 text-blue-900 border-blue-300'
                }`}>
                  إلكتروني 🔵
                </span>
              </div>
              <div className="text-xl md:text-2xl font-black my-2">{isLoading ? '...' : money(bankInstapayTreasury + visaTreasury)}</div>
            </div>
            <div className={`text-[11px] font-bold pt-2 border-t mt-1.5 leading-relaxed space-y-1 ${
              activeBox === 'instapay' ? 'border-white/20 text-blue-100' : 'border-blue-200 text-blue-800'
            }`}>
              <div className="flex justify-between items-center">
                <span>⚡ إنستا باي وبنك:</span>
                <span className="font-mono font-black">{isLoading ? '...' : money(bankInstapayTreasury)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>💳 مدفوعات فيزا:</span>
                <span className="font-mono font-black">{isLoading ? '...' : money(visaTreasury)}</span>
              </div>
            </div>
          </button>

          {/* 3. فودافون كاش 🔴 */}
          <button
            type="button"
            onClick={() => handleSelectBox('vodafone')}
            className={`p-5 rounded-2xl border-2 text-right transition-all cursor-pointer relative flex flex-col justify-between ${
              activeBox === 'vodafone'
                ? 'bg-rose-700 text-white border-rose-800 shadow-2xl ring-4 ring-rose-400/50 scale-[1.02]'
                : 'bg-rose-50 hover:bg-rose-100/80 border-rose-300 text-rose-950 shadow-sm'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-black text-sm md:text-base flex items-center gap-1.5">
                  <Smartphone size={18} /> فودافون كاش
                </span>
                <span className={`text-[10px] md:text-xs font-black px-2.5 py-1 rounded-full border ${
                  activeBox === 'vodafone' ? 'bg-white text-rose-800 border-white' : 'bg-rose-200 text-rose-900 border-rose-300'
                }`}>
                  محفظة 🔴
                </span>
              </div>
              <div className="text-xl md:text-2xl font-black my-2">{isLoading ? '...' : money(vodafoneCashTreasury)}</div>
            </div>
            <div className={`text-[11px] font-bold pt-2 border-t mt-1.5 leading-relaxed ${
              activeBox === 'vodafone' ? 'border-white/20 text-rose-100' : 'border-rose-200 text-rose-800'
            }`}>
              إجمالي رصيد ومحفظة فودافون كاش
            </div>
          </button>

        </div>

        {/* ── الخزنة الكبيرة (الرئيسية) 🏦 تحت الثلاثة كروت بمفردها ── */}
        <div className="pt-2">
          <div className="flex items-center justify-center gap-3 text-stone-400 font-bold text-xs py-1 mb-3">
            <div className="h-0.5 flex-1 bg-stone-200" />
            <span className="bg-stone-900 text-amber-300 px-4 py-1.5 rounded-full border border-stone-800 text-xs font-black shadow-xs">
              🏦 الخزنة الكبيرة (الرئيسية) — توريد الكاش والمسحوبات ⬇️
            </span>
            <div className="h-0.5 flex-1 bg-stone-200" />
          </div>

          <div
            onClick={() => handleSelectBox('big_treasury')}
            className={`p-6 rounded-2xl border-2 transition-all cursor-pointer relative shadow-md ${
              activeBox === 'big_treasury'
                ? 'bg-slate-900 text-white border-slate-950 ring-4 ring-amber-400/50 shadow-2xl scale-[1.01]'
                : 'bg-slate-900/95 hover:bg-slate-900 text-white border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-amber-400 font-black text-base md:text-lg flex items-center gap-2">
                    <Building2 size={22} /> الخزنة الكبيرة (الرئيسية)
                  </span>
                  <span className="text-[10px] bg-amber-400 text-slate-950 font-black px-2.5 py-0.5 rounded-full">
                    الرصيد الفعلي الحالي
                  </span>
                  {activeBox === 'big_treasury' && (
                    <span className="text-[10px] bg-white/20 text-white font-bold px-2 py-0.5 rounded-md">
                      محدد للتفاصيل بالأسفل ✓
                    </span>
                  )}
                </div>
                <div className="text-3xl md:text-4xl font-black text-amber-300 mt-2">
                  {isLoading ? '...' : money(bigTreasuryBalance)}
                </div>
                <p className="text-xs text-slate-400 font-bold mt-1">
                  إجمالي الوارد للخزنة الكبيرة مخصوماً منه مسحوبات الإدارة
                </p>
              </div>

              {/* أزرار سريعة لتوريد الكاش أو سحب الأرباح */}
              <div className="flex flex-wrap items-center gap-2.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => {
                    setRecordsTab('deposits');
                    setShowDepositForm(true);
                    setTimeout(() => {
                      document.getElementById('treasury-records-center')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 50);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-1.5 active:scale-95 cursor-pointer"
                >
                  <Plus size={15} />
                  <span>توريد كاش من الصغيرة للكبيرة</span>
                </button>
                {isOwner && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecordsTab('withdrawals');
                      setShowWithdrawForm(true);
                      setTimeout(() => {
                        document.getElementById('treasury-records-center')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                      }, 50);
                    }}
                    className="bg-rose-600 hover:bg-rose-700 text-white font-black text-xs px-4 py-2.5 rounded-xl transition-all shadow-sm flex items-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <ArrowDownLeft size={15} />
                    <span>سحب من الإدارة</span>
                  </button>
                )}
              </div>
            </div>

            {/* إحصائيات حركة الخزنة الكبيرة السريعة */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 text-xs font-bold">
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col justify-between">
                <span className="text-slate-300 flex items-center gap-1.5 text-[11px]">
                  <Banknote size={14} className="text-emerald-400" /> كاش مورد من الصغيرة:
                </span>
                <span className="text-sm font-black text-emerald-400 mt-1">{money(totalCashDepositedToBig)}</span>
              </div>
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col justify-between">
                <span className="text-slate-300 flex items-center gap-1.5 text-[11px]">
                  <Smartphone size={14} className="text-rose-400" /> فودافون كاش:
                </span>
                <span className="text-sm font-black text-rose-400 mt-1">{money(totalVodafoneTreasury)}</span>
              </div>
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col justify-between">
                <span className="text-slate-300 flex items-center gap-1.5 text-[11px]">
                  <Zap size={14} className="text-purple-400" /> إنستا باي / بنك:
                </span>
                <span className="text-sm font-black text-purple-400 mt-1">{money(totalInstapayTreasury)}</span>
              </div>
              <div className="bg-slate-800/80 p-3 rounded-xl border border-slate-700 flex flex-col justify-between">
                <span className="text-slate-300 flex items-center gap-1.5 text-[11px]">
                  <ArrowUpRight size={14} className="text-amber-400" /> مسحوبات الإدارة:
                </span>
                {isOwner ? (
                  <div className="mt-1">
                    <span className="text-sm font-black text-amber-400">− {money(withdrawalsBreakdown.total)}</span>
                    <div className="flex flex-wrap gap-1 mt-1 text-[10px]">
                      <span className="bg-slate-900/80 text-emerald-300 px-1.5 py-0.5 rounded font-black border border-slate-700">كاش: {money(withdrawalsBreakdown.cash)}</span>
                      <span className="bg-slate-900/80 text-rose-300 px-1.5 py-0.5 rounded font-black border border-slate-700">فودافون: {money(withdrawalsBreakdown.vodafone)}</span>
                      <span className="bg-slate-900/80 text-purple-300 px-1.5 py-0.5 rounded font-black border border-slate-700">إنستا: {money(withdrawalsBreakdown.instapay)}</span>
                    </div>
                  </div>
                ) : (
                  <span className="text-xs font-bold text-slate-400 mt-1">خاص بالإدارة 🔒</span>
                )}
              </div>
            </div>
          </div>
        </div>
        </>
        )}

      </section>

      {/* ── لوحة إدارة السجلات والعمليات الموحدة (Master Operations & Records Tab Bar) ── */}
      <section id="records-workspace" className="scroll-mt-6">
        {/* شريط التبويبات الرئيسي الموحد مع أزرار الإجراءات السريعة */}
        <div className="bg-white border-2 border-stone-200 rounded-[2rem] p-4 md:p-5 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-4 mb-6">
          {/* تبويبات الجداول الرئيسية */}
          <div className="flex flex-wrap items-center justify-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => setRecordsTab('bookings')}
              className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs md:text-sm font-black transition-all cursor-pointer ${
                recordsTab === 'bookings'
                  ? 'bg-emerald-700 text-white shadow-md shadow-emerald-700/20 scale-[1.02]'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <Banknote size={18} />
              <span>حسابات الحجوزات ({monthlyBookings.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setRecordsTab('deposits')}
              className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs md:text-sm font-black transition-all cursor-pointer ${
                recordsTab === 'deposits'
                  ? 'bg-indigo-700 text-white shadow-md shadow-indigo-700/20 scale-[1.02]'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <ArrowDownRight size={18} />
              <span>سجل الخزنة الكبيرة ({allBigTreasuryRecords.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setRecordsTab('expenses')}
              className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs md:text-sm font-black transition-all cursor-pointer ${
                recordsTab === 'expenses'
                  ? 'bg-rose-800 text-white shadow-md shadow-rose-800/20 scale-[1.02]'
                  : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
              }`}
            >
              <Receipt size={18} />
              <span>مصروفات الشهر ({monthlyExpenses.length})</span>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => setRecordsTab('withdrawals')}
                className={`flex items-center gap-2 px-5 py-3 rounded-2xl text-xs md:text-sm font-black transition-all cursor-pointer ${
                  recordsTab === 'withdrawals'
                    ? 'bg-rose-700 text-white shadow-md shadow-rose-700/20 scale-[1.02]'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                <Receipt size={18} />
                <span>مسحوبات الإدارة ({monthlyWithdrawals.length})</span>
              </button>
            )}
          </div>

          {/* أزرار الإجراءات السريعة (فتح نماذج التوريد أو السحب بضغطة زر دون تكرار أو زحمة) */}
          <div className="flex flex-wrap items-center justify-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => {
                setRecordsTab('deposits');
                setShowDepositForm(prev => !prev);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                showDepositForm && recordsTab === 'deposits'
                  ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-400'
                  : 'bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
              }`}
            >
              <Plus size={15} />
              <span>{showDepositForm && recordsTab === 'deposits' ? 'إخفاء نموذج التوريد ✕' : 'تسجيل توريد كاش ➕'}</span>
            </button>

            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setRecordsTab('withdrawals');
                  setShowWithdrawForm(prev => !prev);
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer ${
                  showWithdrawForm && recordsTab === 'withdrawals'
                    ? 'bg-red-700 text-white shadow-sm ring-2 ring-red-400'
                    : 'bg-rose-50 text-rose-900 border border-rose-200 hover:bg-rose-100'
                }`}
              >
                <ArrowDownLeft size={15} />
                <span>{showWithdrawForm && recordsTab === 'withdrawals' ? 'إخفاء نموذج السحب ✕' : 'تسجيل سحب أرباح ➖'}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── تبويب توريدات الخزنة الكبيرة (النموذج القابل للطي + الجدول) ── */}
      {recordsTab === 'deposits' && (
        <section className="space-y-6 animate-fade-in">
          {/* نموذج التوريد القابل للطي والإخفاء */}
          {showDepositForm && (
            <div id="transfer-entry-form" className="scroll-mt-6 bg-gradient-to-b from-amber-50/70 via-orange-50/20 to-white border-2 border-amber-300 rounded-[2.5rem] p-6 md:p-8 shadow-md">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-6">
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-amber-950 flex items-center gap-2">
                    <ArrowUpRight size={24} className="text-amber-600" />
                    نقل مبلغ من الخزنة الصغيرة إلى الخزنة الكبيرة (توريد)
                  </h2>
                  <p className="text-xs font-bold text-amber-900/80 mt-1">
                    تسجيل تحويل النقدية المحصلة مع تحديد طريقة التحويل لتسميعها فوراً في الخزنة الكبيرة
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDepositForm(false)}
                  className="text-amber-900 hover:text-black font-black text-xs bg-amber-200/70 hover:bg-amber-300 px-3.5 py-2 rounded-xl transition cursor-pointer"
                >
                  إخفاء النموذج ✕
                </button>
              </div>

              <form onSubmit={submitTransfer} className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8 gap-3 items-end">
                <label className="text-[10px] font-black text-[#7A7061]">
                  المبلغ
                  <input
                    required
                    type="number"
                    min="1"
                    value={form.amount}
                    onChange={(event) => setForm({ ...form, amount: event.target.value })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-amber-400"
                    placeholder="0"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  طريقة التحويل
                  <select
                    value={form.method}
                    onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethodId })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-3 py-3 text-xs font-black bg-white cursor-pointer outline-none focus:border-amber-400"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>{pm.label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  المسلّم (من)
                  <input
                    required
                    value={form.handedBy}
                    onChange={(event) => setForm({ ...form, handedBy: event.target.value })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-amber-400"
                    placeholder="اسم الأدمن المسلّم"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  المستلم (إلى)
                  <input
                    required
                    value={form.receivedBy}
                    onChange={(event) => setForm({ ...form, receivedBy: event.target.value })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-amber-400"
                    placeholder="الخزنة الكبيرة"
                  />
                </label>
                <label className="text-[10px] font-black text-amber-950 bg-amber-100/70 p-1.5 rounded-xl border border-amber-300">
                  تسميع في حساب شهر
                  <select
                    value={form.targetMonth !== undefined ? form.targetMonth : month}
                    onChange={(e) => setForm({ ...form, targetMonth: Number(e.target.value) })}
                    className="mt-1.5 w-full border border-amber-300 rounded-xl px-2 py-2 text-xs font-black bg-white cursor-pointer outline-none focus:border-amber-500"
                  >
                    {MONTHS_AR.map((name, index) => (
                      <option key={name} value={index}>
                        {name} {year} {index === month ? '⭐ (المعروض)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  التاريخ
                  <input
                    required
                    type="date"
                    value={form.date}
                    onChange={(event) => setForm({ ...form, date: event.target.value })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-amber-400"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  ملاحظة
                  <input
                    placeholder="ملاحظات التحويل..."
                    value={form.notes}
                    onChange={(event) => setForm({ ...form, notes: event.target.value })}
                    className="mt-2 w-full border-2 border-amber-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-amber-400"
                  />
                </label>
                {isOwner && (
                  <label className="text-[10px] font-black text-emerald-950 bg-emerald-50/90 p-1.5 rounded-xl border border-emerald-300">
                    حالة الاعتماد
                    <select
                      value={form.approvedStatus}
                      onChange={(e) => setForm({ ...form, approvedStatus: e.target.value as 'PENDING' | 'APPROVED' })}
                      className="mt-1.5 w-full border border-emerald-300 rounded-xl px-2 py-2 text-xs font-black bg-white cursor-pointer outline-none focus:border-emerald-500"
                    >
                      <option value="PENDING">⏳ غير معتمد (قيد الوصول)</option>
                      <option value="APPROVED">✅ معتمد فوراً ({approverDisplayName})</option>
                    </select>
                  </label>
                )}
                <div className="col-span-full flex justify-end mt-2">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="bg-[#2A2723] hover:bg-black text-white rounded-xl px-8 py-3.5 font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 h-[46px] transition-colors cursor-pointer shadow-md"
                  >
                    <Plus size={16} /> {isSaving ? 'جاري التحويل...' : 'تسجيل التحويل'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* جدول حركات التوريد مع الفلترة والتعديل */}
          <div className="bg-gradient-to-b from-indigo-50/90 via-blue-50/30 to-white border-2 border-indigo-300 rounded-[2.5rem] overflow-hidden shadow-lg p-6 md:p-8">
        <div className="flex flex-col items-center text-center justify-center gap-3 mb-6">
          <h2 className="text-2xl md:text-3xl font-black text-indigo-950 flex items-center justify-center gap-3">
            <ArrowDownRight size={28} className="text-indigo-600" />
            سجل حركات وتوريدات الخزنة الكبيرة
          </h2>
          <p className="text-xs md:text-base font-bold text-indigo-900/80">
            يضم كاش التوريد من الخزنة الصغيرة + كل تحويلات فودافون كاش وإنستاباي المسجلة تلقائياً من الحوافظ والحجوزات
          </p>

          {/* تبويبات الفلترة السريعة */}
          <div className="flex flex-wrap items-center justify-center gap-2 bg-white/90 p-2 rounded-2xl border-2 border-indigo-200 shadow-sm mt-1">
            <button
              onClick={() => setTransferFilter('all')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                transferFilter === 'all' ? 'bg-indigo-950 text-white shadow-sm' : 'text-[#7A7061] hover:text-indigo-900'
              }`}
            >
              الكل ({allBigTreasuryRecords.length})
            </button>
            {PAYMENT_METHODS.map((pm) => {
              const count = bigTreasuryByMethod[pm.id]?.count || 0;
              const isSelected = transferFilter === pm.id;
              return (
                <button
                  key={pm.id}
                  onClick={() => setTransferFilter(pm.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    isSelected ? pm.activeBg : 'text-[#7A7061] hover:text-indigo-900'
                  }`}
                >
                  {pm.label} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* ملخص إجماليات التحويلات */}
        <div className="bg-indigo-100/60 px-6 py-3.5 rounded-2xl border-2 border-indigo-200 mb-4 flex flex-wrap items-center justify-between gap-4 text-xs font-bold text-indigo-950 shadow-sm">
          <div className="flex items-center gap-4">
            <span>إجمالي الوارد المعروض: <strong className="text-base text-indigo-900 font-black">{money(filteredDeposits.reduce((sum, t: any) => sum + (Number(t.amount) || 0), 0))}</strong></span>
            <span>عدد الحركات: <strong className="text-indigo-900 font-black">{filteredDeposits.length}</strong></span>
          </div>
          {transferFilter !== 'all' && (
            <span className="text-xs font-black text-indigo-900 bg-white px-3 py-1 rounded-lg border border-indigo-200 shadow-sm">
              مفلتر حالياً: {transferFilter === 'electronic' ? 'التحويلات الإلكترونية (إنستا باي + فيزا + فودافون)' : PAYMENT_METHODS.find(m => m.id === transferFilter)?.label}
            </span>
          )}
        </div>

        {/* أزرار التبديل للموبايل: بطاقات مريحة أو جدول */}
        <div className="flex md:hidden items-center justify-between bg-white/90 px-3.5 py-2.5 rounded-2xl mb-3 border-2 border-indigo-200">
          <span className="text-[11px] font-black text-indigo-950">طريقة العرض على الموبايل:</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobileDepositsLayout('cards')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                mobileDepositsLayout === 'cards'
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'bg-white text-indigo-900 hover:bg-indigo-50 border border-indigo-200'
              }`}
            >
              📱 كروت
            </button>
            <button
              type="button"
              onClick={() => setMobileDepositsLayout('table')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                mobileDepositsLayout === 'table'
                  ? 'bg-indigo-700 text-white shadow-xs'
                  : 'bg-white text-indigo-900 hover:bg-indigo-50 border border-indigo-200'
              }`}
            >
              📊 جدول
            </button>
          </div>
        </div>

        {/* عرض البطاقات للموبايل */}
        <div className={`${mobileDepositsLayout === 'cards' ? 'block' : 'hidden'} md:hidden space-y-3 mb-4`}>
          {filteredDeposits.length === 0 ? (
            <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-indigo-200 text-[#7A7061] font-bold text-xs">
              لا توجد حركات مسجلة في هذا التبويب
            </div>
          ) : (
            filteredDeposits.map((record: any, idx: number) => {
              const methodObj = PAYMENT_METHODS.find(m => m.id === record.methodId) || PAYMENT_METHODS[0];
              const MethodIcon = methodObj.icon;
              const isAuto = record.isAutomatic;
              const rawTransfer = record.rawTransfer;
              const approved = isAuto ? true : isTransferApproved(rawTransfer);
              const approver = isAuto ? (record.booking?.bookingManager || 'تلقائي من الحجز') : getTransferApprover(rawTransfer);
              const bookingObj = record.booking;
              const bookingMonthlyNo = bookingObj ? monthlyBookingNumberMap.get(String(bookingObj.id)) : null;

              return (
                <div
                  key={record.id || idx}
                  className={`rounded-2xl border-2 p-4 shadow-sm space-y-3 font-bold transition-all ${
                    approved ? 'border-indigo-200 bg-white' : 'border-amber-300 bg-amber-50/50'
                  }`}
                >
                  {/* رأس البطاقة: التاريخ + رقم الحجز + المسلسل */}
                  <div className="flex items-center justify-between border-b border-indigo-100/70 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black text-indigo-950 bg-indigo-100 px-2.5 py-0.5 rounded-lg border border-indigo-200 font-mono">
                        #{idx + 1}
                      </span>
                      <span className="text-xs font-bold text-[#7A7061]">{record.transfer_date}</span>
                    </div>
                    {bookingObj ? (
                      <span className="inline-flex items-center justify-center bg-amber-100 text-amber-950 font-black text-xs px-2.5 py-1 rounded-xl border border-amber-300 shadow-xs">
                        حجز #{bookingMonthlyNo || '—'}
                      </span>
                    ) : (() => {
                      const match = (record.notes || '').match(/حجز\s*#?(\d+)/i);
                      return match ? (
                        <span className="inline-flex items-center justify-center bg-amber-100 text-amber-950 font-black text-xs px-2.5 py-1 rounded-xl border border-amber-300 shadow-xs">
                          حجز #{match[1]}
                        </span>
                      ) : (
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 font-black px-2 py-0.5 rounded-lg border border-emerald-200">
                          توريد نقدية 💵
                        </span>
                      );
                    })()}
                  </div>

                  {/* البيان / المصدر + المبلغ */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      {bookingObj ? (
                        <>
                          <div className="font-black text-[#2A2723] text-sm">{bookingObj.name || 'عميل'}</div>
                          <div className="text-[11px] text-[#C1A68D] font-black flex items-center gap-1">
                            <span>🏠 {formatTreasuryUnitName(bookingObj.studio || bookingObj.apartmentId)}</span>
                            {bookingObj.checkIn && (
                              <span className="text-[10px] text-gray-500 font-mono font-normal">({formatDateDMY(bookingObj.checkIn)})</span>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="font-black text-emerald-800 flex items-center gap-1.5 text-xs">
                          <Wallet size={14} className="text-emerald-600 shrink-0" />
                          <span>توريد كاش من الخزنة الفرعية</span>
                        </div>
                      )}
                    </div>
                    <div className="text-left shrink-0">
                      <div className="text-base font-black text-indigo-950">{money(Number(record.amount))}</div>
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[10px] font-black border mt-1 ${methodObj.color}`}>
                        <MethodIcon size={12} />
                        {methodObj.label}
                      </span>
                    </div>
                  </div>

                  {/* أطراف المعاملة */}
                  <div className="bg-[#FAF7F2] p-2.5 rounded-xl border border-[#EAE4D9]/60 text-xs flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-[#7A7061] block">مسلم (من):</span>
                      <span className="font-bold text-[#2A2723]">{record.handed_by}</span>
                    </div>
                    <span className="text-stone-400 font-bold">⬅️</span>
                    <div>
                      <span className="text-[10px] text-[#7A7061] block">مستلم (إلى):</span>
                      <span className="font-bold text-[#7A7061]">{record.received_by}</span>
                    </div>
                  </div>

                  {/* الملاحظات */}
                  {record.notes && (
                    <div className="text-[11px] text-[#2A2723] bg-white p-2 rounded-xl border border-stone-200">
                      <span className="text-[10px] text-[#7A7061] font-bold block mb-0.5">ملاحظات:</span>
                      {record.notes}
                    </div>
                  )}

                  {/* حالة الاعتماد والإجراءات */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-indigo-100/70">
                    <div>
                      {isAuto ? (
                        <div className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-xl border border-emerald-200 font-black text-[11px]">
                          <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                          <span>معتمد بالحجز ✅</span>
                        </div>
                      ) : isOwner ? (
                        <button
                          type="button"
                          disabled={togglingTransferId === rawTransfer?.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (rawTransfer) handleToggleTransferApproval(rawTransfer);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs transition-all border active:scale-95 cursor-pointer ${
                            approved
                              ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600'
                              : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300'
                          }`}
                        >
                          {togglingTransferId === rawTransfer?.id ? (
                            <span className="text-[10px]">جاري التحديث...</span>
                          ) : approved ? (
                            <span>✓ معتمد ({approver || approverDisplayName})</span>
                          ) : (
                            <span>⏳ اضغط للاعتماد</span>
                          )}
                        </button>
                      ) : (
                        approved ? (
                          <div className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-xl border border-emerald-200 font-black text-[11px]">
                            <CheckCircle2 size={13} className="text-emerald-600 shrink-0" />
                            <span>معتمد ✅</span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 bg-amber-50 text-amber-800 px-2.5 py-1 rounded-xl border border-amber-200 font-black text-[11px]">
                            <Clock size={13} className="text-amber-600 shrink-0" />
                            <span>قيد الوصول ⏳</span>
                          </div>
                        )
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isAuto ? (
                        <button
                          type="button"
                          onClick={() => openEditModal(record.booking)}
                          className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl font-black text-xs inline-flex items-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          <Edit3 size={12} />
                          <span>تعديل الحافظة</span>
                        </button>
                      ) : approved ? (
                        <span className="text-[10px] text-gray-500 bg-gray-100 px-2.5 py-1 rounded-xl border border-gray-200 font-black">
                          🔒 مغلق
                        </span>
                      ) : isOwner && rawTransfer ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openTransferEditModal(rawTransfer)}
                            className="bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 px-2.5 py-1.5 rounded-xl font-black text-[10px] inline-flex items-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95"
                          >
                            <Edit3 size={12} />
                            تعديل
                          </button>
                          <button
                            onClick={() => removeTransfer(rawTransfer.id)}
                            className="text-red-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      ) : (
                        <span className="text-[10px] text-gray-400 font-bold bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-200">
                          عرض فقط 🔒
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className={`${mobileDepositsLayout === 'table' ? 'block' : 'hidden'} md:block overflow-x-auto rounded-2xl border-2 border-indigo-300 shadow-sm bg-white custom-scrollbar-horizontal pb-2`}>
          <table className="w-full min-w-[1200px] text-right text-xs border-collapse">
            <thead className="bg-gradient-to-r from-blue-950 via-indigo-900 to-blue-950 text-white font-black">
              <tr>
                <th className="p-4 text-white text-center w-12 whitespace-nowrap">#</th>
                <th className="p-4 text-white whitespace-nowrap">التاريخ</th>
                <th className="p-4 text-white text-center whitespace-nowrap">رقم الحجز</th>
                <th className="p-4 text-white">بيان الحجز / المصدر</th>
                <th className="p-4 text-white">المبلغ</th>
                <th className="p-4 text-white">طريقة التحويل</th>
                <th className="p-4 text-white">مسلم (من)</th>
                <th className="p-4 text-white">مستلم (إلى)</th>
                <th className="p-4 text-white">ملاحظة</th>
                <th className="p-4 text-center text-white">حالة الاعتماد</th>
                <th className="p-4 text-center text-white">تعديل / حذف</th>
              </tr>
            </thead>
            <tbody>
              {filteredDeposits.length === 0 ? (
                <tr><td colSpan={11} className="p-10 text-center text-[#7A7061] font-bold">لا توجد حركات مسجلة في هذا التبويب</td></tr>
              ) : (
                filteredDeposits.map((record: any, idx: number) => {
                  const methodObj = PAYMENT_METHODS.find(m => m.id === record.methodId) || PAYMENT_METHODS[0];
                  const MethodIcon = methodObj.icon;
                  const isAuto = record.isAutomatic;
                  const rawTransfer = record.rawTransfer;
                  const approved = isAuto ? true : isTransferApproved(rawTransfer);
                  const approver = isAuto ? (record.booking?.bookingManager || 'تلقائي من الحجز') : getTransferApprover(rawTransfer);

                  const bookingObj = record.booking;
                  const bookingMonthlyNo = bookingObj ? monthlyBookingNumberMap.get(String(bookingObj.id)) : null;

                  return (
                    <tr
                      key={record.id}
                      className={`border-t font-bold transition-colors ${
                        approved
                          ? 'border-indigo-100/70 hover:bg-indigo-50/30 bg-white'
                          : 'border-amber-200/80 bg-amber-50/40 hover:bg-amber-50/70'
                      }`}
                    >
                      {/* 1. مسلسل حركة التوريد */}
                      <td className="p-4 text-center text-[#7A7061] font-black">{idx + 1}</td>

                      {/* 2. التاريخ */}
                      <td className="p-4 text-[#7A7061] whitespace-nowrap">
                        <div className="font-bold text-[#2A2723]">{record.transfer_date}</div>
                        {!isAuto && rawTransfer && (() => {
                          const targetYM = getTransferTargetYM(rawTransfer);
                          const actualYM = parseDateYM(rawTransfer.transfer_date);
                          if (targetYM && actualYM && (targetYM.month !== actualYM.month || targetYM.year !== actualYM.year)) {
                            return (
                              <span className="inline-block mt-1 px-2 py-0.5 rounded-lg text-[9px] font-black bg-indigo-100 text-indigo-900 border border-indigo-300">
                                🏷️ حساب {MONTHS_AR[targetYM.month]} {targetYM.year} (مبكّر)
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </td>

                      {/* 3. رقم الحجز في الشهر (مثلاً #24) */}
                      <td className="p-4 text-center whitespace-nowrap">
                        {bookingObj ? (
                          <span className="inline-flex items-center justify-center bg-amber-100 text-amber-950 font-black text-xs px-2.5 py-1 rounded-xl border border-amber-300 shadow-xs">
                            #{bookingMonthlyNo || '—'}
                          </span>
                        ) : (() => {
                          const match = (record.notes || '').match(/حجز\s*#?(\d+)/i);
                          return match ? (
                            <span className="inline-flex items-center justify-center bg-amber-100 text-amber-950 font-black text-xs px-2.5 py-1 rounded-xl border border-amber-300 shadow-xs">
                              #{match[1]}
                            </span>
                          ) : (
                            <span className="text-[#A59D90] font-bold">—</span>
                          );
                        })()}
                      </td>

                      {/* 4. بيان الحجز / المصدر (الحجز ده بتاع إيه بالظبط) */}
                      <td className="p-4">
                        {bookingObj ? (
                          <div className="space-y-0.5 min-w-[140px]">
                            <div className="font-black text-[#2A2723] text-xs md:text-sm">
                              {bookingObj.name || 'عميل'}
                            </div>
                            <div className="text-[11px] text-[#C1A68D] font-black flex items-center gap-1.5">
                              <span>🏠 {formatTreasuryUnitName(bookingObj.studio || bookingObj.apartmentId)}</span>
                              {bookingObj.checkIn && (
                                <span className="text-[10px] text-gray-500 font-mono font-normal">({formatDateDMY(bookingObj.checkIn)})</span>
                              )}
                            </div>
                          </div>
                        ) : (
                          <div className="font-black text-emerald-800 flex items-center gap-1.5 min-w-[140px]">
                            <Wallet size={14} className="text-emerald-600 shrink-0" />
                            <span>توريد كاش من الخزنة الفرعية</span>
                          </div>
                        )}
                      </td>

                      {/* 5. المبلغ */}
                      <td className="p-4 text-[#2A2723] font-black text-sm whitespace-nowrap">{money(Number(record.amount))}</td>

                      {/* 6. طريقة التحويل */}
                      <td className="p-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-black border ${methodObj.color}`}>
                          <MethodIcon size={14} />
                          {methodObj.label}
                        </span>
                      </td>

                      {/* 7. مسلم (من) */}
                      <td className="p-4 text-[#2A2723] whitespace-nowrap">
                        <div className="font-bold">{record.handed_by}</div>
                        {isAuto && (
                          <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 font-black inline-block mt-0.5">
                            ⚡ حجز إلكتروني تلقائي
                          </span>
                        )}
                      </td>

                      {/* 8. مستلم (إلى) */}
                      <td className="p-4 text-[#7A7061] whitespace-nowrap">{record.received_by}</td>

                      {/* 9. ملاحظة */}
                      <td className="p-4 text-[#2A2723] max-w-xs break-words" title={record.notes}>
                        {record.notes ? (
                          <span className="text-[#2A2723] font-semibold">{record.notes}</span>
                        ) : (
                          <span className="text-[#A59D90] font-normal">—</span>
                        )}
                      </td>

                      {/* عمود حالة الاعتماد (Approve) */}
                      <td className="p-4 text-center whitespace-nowrap">
                        {isAuto ? (
                          <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-200 font-black text-xs">
                            <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                            <span>معتمد بالحجز ✅</span>
                          </div>
                        ) : isOwner ? (
                          <button
                            type="button"
                            disabled={togglingTransferId === rawTransfer.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleTransferApproval(rawTransfer);
                            }}
                            title={approved ? "اضغط لإلغاء الاعتماد (فتح للتعديل)" : "اضغط للاعتماد الفوري بضغطة واحدة"}
                            className={`group/btn relative inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-2xl font-black text-xs transition-all duration-200 shadow-sm active:scale-95 cursor-pointer border select-none ${
                              approved
                                ? 'bg-emerald-500 hover:bg-emerald-600 text-white border-emerald-600 shadow-emerald-500/20'
                                : 'bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 shadow-amber-500/10'
                            }`}
                          >
                            {togglingTransferId === rawTransfer.id ? (
                              <div className="flex items-center gap-2 px-2 py-0.5">
                                <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                                <span className="text-[10px]">جاري التحديث...</span>
                              </div>
                            ) : approved ? (
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-white text-emerald-600 flex items-center justify-center text-xs font-black shadow-xs shrink-0">✓</span>
                                <div className="flex flex-col text-right leading-tight">
                                  <span className="text-[11px] font-black">
                                    معتمد ({approver || approverDisplayName})
                                  </span>
                                  <span className="text-[9px] text-emerald-100 font-bold opacity-80 group-hover/btn:opacity-100">اضغط للإلغاء ✕</span>
                                </div>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="w-5 h-5 rounded-full bg-amber-400/80 text-amber-950 flex items-center justify-center text-xs font-black shadow-xs shrink-0">⏳</span>
                                <div className="flex flex-col text-right leading-tight">
                                  <span className="text-[11px] font-black text-amber-950">غير معتمد</span>
                                  <span className="text-[9px] text-emerald-800 font-black bg-emerald-100/90 px-1.5 py-0.5 rounded-md mt-0.5 group-hover/btn:bg-emerald-200">⚡ اضغط للموافقة</span>
                                </div>
                              </div>
                            )}
                          </button>
                        ) : (
                          approved ? (
                            <div className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-full border border-emerald-200 font-black text-xs">
                              <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />
                              <span>معتمد ✅ {approver ? `(${approver})` : ''}</span>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5 bg-amber-50 text-amber-800 px-3 py-1.5 rounded-full border border-amber-200 font-black text-xs">
                              <Clock size={14} className="text-amber-600 shrink-0" />
                              <span>قيد الوصول ⏳</span>
                            </div>
                          )
                        )}
                      </td>

                      {/* عمود الإجراءات */}
                      <td className="p-4 text-center">
                        {isAuto ? (
                          <button
                            type="button"
                            onClick={() => openEditModal(record.booking)}
                            title="تعديل طريقة الدفع أو المبلغ في الحافظة"
                            className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl font-black text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
                          >
                            <Edit3 size={12} />
                            <span>تعديل الحافظة</span>
                          </button>
                        ) : approved ? (
                          <div
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 text-gray-500 border border-gray-200 text-[10px] font-black select-none shadow-xs"
                            title="هذه الحركة معتمدة ومقفلة ضد التعديل. لإجراء تعديل يجب على الإدارة إلغاء الاعتماد أولاً."
                          >
                            <Lock size={12} className="text-gray-400 shrink-0" />
                            <span>مغلق ضد التعديل 🔒</span>
                          </div>
                        ) : isOwner ? (
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              onClick={() => openTransferEditModal(rawTransfer)}
                              title="تعديل طريقة الدفع أو المبلغ (خاص بمؤمن ومدحت)"
                              className="bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white border border-blue-200 px-2.5 py-1.5 rounded-xl font-black text-[10px] inline-flex items-center gap-1 transition-all cursor-pointer shadow-xs active:scale-95"
                            >
                              <Edit3 size={12} />
                              تعديل الطريقة
                            </button>
                            <button
                              onClick={() => removeTransfer(rawTransfer.id)}
                              title="حذف الحركة (خاص بمؤمن ومدحت)"
                              className="text-red-400 hover:text-red-600 hover:bg-red-50 transition-colors p-1.5 rounded-lg cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-gray-400 font-bold bg-gray-50 px-2.5 py-1 rounded-lg border border-gray-200 select-none">
                            عرض فقط 🔒
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            </table>
          </div>
        </div>
      </section>
      )}

      {/* ── نافذة تعديل حركة التحويل (طريقة الدفع / المبلغ / الملاحظات) ── */}
      {isMounted && editingTransfer && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in overflow-y-auto" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="bg-white border-2 border-[#EAE4D9] rounded-[2rem] w-full max-w-md p-6 shadow-2xl space-y-5 animate-scale-in my-auto max-h-[92vh] overflow-y-auto" dir="rtl">
            <div className="flex items-center justify-between border-b border-[#EAE4D9]/60 pb-3">
              <div>
                <h3 className="text-base font-black text-[#2A2723]">تعديل طريقة التحويل وبيانات الحركة</h3>
                <p className="text-[11px] font-bold text-[#7A7061] mt-0.5">
                  من: {editingTransfer.handed_by} ⬅️ إلى: {editingTransfer.received_by} ({editingTransfer.transfer_date})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTransfer(null)}
                className="text-[#7A7061] hover:text-black font-black text-xl p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveTransferEdit} className="space-y-4">
              <div>
                <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                  طريقة التحويل الصحيحة
                </label>
                <div className="grid grid-cols-1 gap-2">
                  {PAYMENT_METHODS.map((pm) => {
                    const Icon = pm.icon;
                    const isSelected = editTransferMethod === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setEditTransferMethod(pm.id)}
                        className={`p-3 rounded-xl border-2 flex items-center justify-between font-black text-xs transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#2A2723] bg-[#FDFBF7] ring-2 ring-[#2A2723]/10 text-[#2A2723]'
                            : 'border-[#EAE4D9] bg-white text-[#7A7061] hover:border-[#C1A68D]'
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Icon size={16} />
                          {pm.label}
                        </span>
                        {isSelected && <span className="text-emerald-600 font-black">✓ محدد</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                  مبلغ التحويل
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  value={editTransferAmount}
                  onChange={(e) => setEditTransferAmount(e.target.value)}
                  className="w-full border border-[#EAE4D9] rounded-xl px-4 py-2.5 text-sm font-black bg-[#FDFBF7] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                    تسميع في حساب شهر
                  </label>
                  <select
                    value={editTransferMonth}
                    onChange={(e) => setEditTransferMonth(Number(e.target.value))}
                    className="w-full border border-[#EAE4D9] rounded-xl px-3 py-2.5 text-xs font-black bg-[#FDFBF7] outline-none cursor-pointer"
                  >
                    {MONTHS_AR.map((name, index) => (
                      <option key={name} value={index}>{name} {editTransferYear}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                    تاريخ المعاملة الفعلي
                  </label>
                  <input
                    type="date"
                    value={editTransferDate}
                    onChange={(e) => setEditTransferDate(e.target.value)}
                    className="w-full border border-[#EAE4D9] rounded-xl px-3 py-2 text-xs font-black bg-[#FDFBF7] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                  ملاحظات التحويل
                </label>
                <input
                  value={editTransferNotes}
                  onChange={(e) => setEditTransferNotes(e.target.value)}
                  className="w-full border border-[#EAE4D9] rounded-xl px-4 py-2.5 text-xs font-bold bg-[#FDFBF7] outline-none"
                  placeholder="ملاحظة إضافية..."
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSavingTransferEdit}
                  className="flex-1 bg-[#2A2723] hover:bg-black text-white font-black py-3 rounded-xl text-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSavingTransferEdit ? 'جاري الحفظ...' : 'حفظ التعديل وتحديث الخزنة 💾'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingTransfer(null)}
                  className="px-4 bg-[#FDFBF7] hover:bg-white border border-[#EAE4D9] text-[#7A7061] font-black rounded-xl text-xs transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}


      {/* ── قسم السحب من الخزنة الكبيرة (خاص بـ Owner: مؤمن ومدحت فقط) ── */}
      {recordsTab === 'withdrawals' && isOwner && (
        <section className="space-y-6 animate-fade-in">
          {/* نموذج السحب القابل للطي والإخفاء */}
          {showWithdrawForm && (
            <div id="withdraw-entry-form" className="scroll-mt-6 bg-gradient-to-b from-rose-100/70 via-red-50/30 to-white border-2 border-rose-300 rounded-[2.5rem] p-6 md:p-8 shadow-lg">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-6">
                <div>
                  <h2 className="text-xl md:text-2xl font-black text-red-700 flex items-center gap-2">
                    <ArrowDownLeft size={24} className="text-red-600" />
                    تسجيل سحب من الإدارة
                  </h2>
                  <p className="text-xs font-bold text-red-900/80 mt-1">
                    حدد طريقة السحب (كاش، فودافون كاش، إنستا باي / بنك) والسبب ليتم قيده وحفظه للإدارة
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWithdrawForm(false)}
                  className="text-red-900 hover:text-black font-black text-xs bg-rose-200/70 hover:bg-rose-300 px-3.5 py-2 rounded-xl transition cursor-pointer"
                >
                  إخفاء النموذج ✕
                </button>
              </div>

              {withdrawError && <div className="bg-red-50 border border-red-200 text-red-600 rounded-xl p-3 text-xs font-black mb-4">{withdrawError}</div>}
              {withdrawSuccess && <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl p-3 text-xs font-black mb-4">{withdrawSuccess}</div>}

              <form onSubmit={handleWithdrawSubmit} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
                <label className="text-[10px] font-black text-[#7A7061]">
                  المبلغ المسحوب
                  <input
                    required
                    type="number"
                    min="1"
                    value={withdrawAmount}
                    onChange={e => setWithdrawAmount(e.target.value)}
                    className="mt-2 w-full border-2 border-red-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-red-400"
                    placeholder="0"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  طريقة السحب
                  <select
                    value={withdrawMethod}
                    onChange={e => setWithdrawMethod(e.target.value as PaymentMethodId)}
                    className="mt-2 w-full border-2 border-red-200 rounded-xl px-3 py-3 text-xs font-black bg-white cursor-pointer outline-none focus:border-red-400"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm.id} value={pm.id}>{pm.label}</option>
                    ))}
                  </select>
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  الجهة المستلمة
                  <input
                    readOnly
                    value="سحب من الإدارة"
                    className="mt-2 w-full border-2 border-red-200 rounded-xl px-4 py-3 text-sm font-black bg-stone-100 text-stone-700 outline-none cursor-default"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061] sm:col-span-2">
                  السبب / البيان
                  <input
                    required
                    value={withdrawReason}
                    onChange={e => setWithdrawReason(e.target.value)}
                    className="mt-2 w-full border-2 border-red-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-red-400"
                    placeholder="بيان السحب (مصروفات إدارية / التزامات...)"
                  />
                </label>
                <label className="text-[10px] font-black text-[#7A7061]">
                  التاريخ
                  <input
                    required
                    type="date"
                    value={withdrawDate}
                    onChange={e => setWithdrawDate(e.target.value)}
                    className="mt-2 w-full border-2 border-red-200 rounded-xl px-4 py-3 text-sm font-black bg-white outline-none focus:border-red-400"
                  />
                </label>
                <button
                  disabled={isSavingWithdraw}
                  className="sm:col-span-6 bg-red-600 hover:bg-red-700 text-white rounded-xl px-4 py-3 font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50 h-[46px] transition-colors cursor-pointer shadow-md shadow-red-600/20"
                >
                  <ArrowDownLeft size={16} /> {isSavingWithdraw ? 'جاري تسجيل السحب...' : 'تسجيل سحب من الإدارة'}
                </button>
              </form>
            </div>
          )}

          {/* جدول وبطاقات سحوبات الخزنة الكبيرة */}
          <div className="rounded-[2.5rem] border-2 border-rose-300 bg-white shadow-lg p-6 md:p-8">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mb-6 text-center sm:text-right">
              <div>
                <h3 className="text-xl md:text-2xl font-black text-rose-950 flex items-center justify-center sm:justify-start gap-2">
                  <Receipt size={24} className="text-rose-600" />
                  سجل مسحوبات الإدارة من الخزنة الكبيرة لهذا الشهر
                </h3>
                <p className="text-xs font-bold text-stone-500 mt-1">
                  سجل خاص بحسابات مؤمن ومدحت فقط — مقسم حسب طرق السحب (كاش، فودافون كاش، إنستا باي)
                </p>
              </div>
            </div>

            {/* بطاقات الإحصائيات الأربعة المقسمة حسب طريقة السحب */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
              <div className="bg-rose-50 border border-rose-200 p-4 rounded-2xl flex flex-col justify-between">
                <span className="text-[11px] font-bold text-rose-800">إجمالي مسحوبات الإدارة</span>
                <span className="text-lg font-black text-rose-700 mt-1">{money(withdrawalsBreakdown.total)}</span>
                <span className="text-[10px] text-rose-600 font-bold mt-0.5">{monthlyWithdrawals.length} حركة</span>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex flex-col justify-between">
                <span className="text-[11px] font-bold text-emerald-800 flex items-center gap-1">
                  <Banknote size={14} className="text-emerald-600" /> سحب كاش
                </span>
                <span className="text-lg font-black text-emerald-700 mt-1">{money(withdrawalsBreakdown.cash)}</span>
                <span className="text-[10px] text-emerald-600 font-bold mt-0.5">من الكاش المورد</span>
              </div>
              <div className="bg-red-50 border border-red-200 p-4 rounded-2xl flex flex-col justify-between">
                <span className="text-[11px] font-bold text-red-800 flex items-center gap-1">
                  <Smartphone size={14} className="text-red-600" /> سحب فودافون كاش
                </span>
                <span className="text-lg font-black text-red-700 mt-1">{money(withdrawalsBreakdown.vodafone)}</span>
                <span className="text-[10px] text-red-600 font-bold mt-0.5">من محفظة فودافون</span>
              </div>
              <div className="bg-purple-50 border border-purple-200 p-4 rounded-2xl flex flex-col justify-between">
                <span className="text-[11px] font-bold text-purple-800 flex items-center gap-1">
                  <Zap size={14} className="text-purple-600" /> سحب إنستا باي / بنك
                </span>
                <span className="text-lg font-black text-purple-700 mt-1">{money(withdrawalsBreakdown.instapay)}</span>
                <span className="text-[10px] text-purple-600 font-bold mt-0.5">من الحساب البنكي</span>
              </div>
            </div>

            {/* أزرار التبديل للموبايل: بطاقات مريحة أو جدول */}
            <div className="flex md:hidden items-center justify-between bg-rose-100/70 px-3.5 py-2.5 rounded-2xl mb-3 border-2 border-rose-200">
              <span className="text-[11px] font-black text-rose-950">طريقة العرض على الموبايل:</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMobileWithdrawalsLayout('cards')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    mobileWithdrawalsLayout === 'cards'
                      ? 'bg-rose-700 text-white shadow-xs'
                      : 'bg-white text-rose-900 hover:bg-rose-50 border border-rose-200'
                  }`}
                >
                  📱 كروت
                </button>
                <button
                  type="button"
                  onClick={() => setMobileWithdrawalsLayout('table')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    mobileWithdrawalsLayout === 'table'
                      ? 'bg-rose-700 text-white shadow-xs'
                      : 'bg-white text-rose-900 hover:bg-rose-50 border border-rose-200'
                  }`}
                >
                  📊 جدول
                </button>
              </div>
            </div>

            {/* عرض البطاقات للموبايل */}
            <div className={`${mobileWithdrawalsLayout === 'cards' ? 'block' : 'hidden'} md:hidden space-y-3 mb-4`}>
              {monthlyWithdrawals.length === 0 ? (
                <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-rose-200 text-[#7A7061] font-bold text-xs">
                  لا يوجد أي سحب من الخزنة الكبيرة في هذا الشهر
                </div>
              ) : (
                monthlyWithdrawals.map(w => {
                  const fullText = `${w.notes || ''} ${w.handed_by || ''} ${w.received_by || ''}`;
                  const method = detectPaymentMethod(fullText);
                  const methodObj = PAYMENT_METHODS.find(m => m.id === method.id) || PAYMENT_METHODS[0];
                  const MethodIcon = methodObj.icon;

                  const reasonMatch = (w.notes || '').match(/\[سبب:\s*([^\]]+)\]/);
                  const reason = reasonMatch ? reasonMatch[1] : (w.notes?.replace(/\[[^\]]+\]/g, '').trim() || '—');

                  return (
                    <div
                      key={w.id}
                      className="rounded-2xl border-2 border-rose-200 bg-white p-4 shadow-sm space-y-3 font-bold"
                    >
                      <div className="flex items-center justify-between border-b border-rose-100 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-black text-red-600">{money(Number(w.amount))}</span>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black border ${methodObj.color}`}>
                          <MethodIcon size={13} />
                          {methodObj.label}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-[#7A7061]">الجهة:</span>
                          <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 font-black text-xs">
                            سحب من الإدارة
                          </span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-[11px] text-[#7A7061]">التاريخ:</span>
                          <span className="font-mono text-stone-700">{w.transfer_date}</span>
                        </div>
                        <div className="bg-rose-50/60 p-2.5 rounded-xl border border-rose-100 text-xs text-stone-800">
                          <span className="text-[10px] text-rose-700 font-black block mb-0.5">السبب / البيان:</span>
                          {reason}
                        </div>
                      </div>

                      <div className="flex items-center justify-end pt-2 border-t border-rose-100">
                        <button
                          onClick={() => removeTransfer(w.id)}
                          className="flex items-center gap-1.5 text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer"
                        >
                          <Trash2 size={13} />
                          <span>حذف السحب</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className={`${mobileWithdrawalsLayout === 'table' ? 'block' : 'hidden'} md:block overflow-x-auto rounded-2xl border-2 border-rose-300 bg-white shadow-sm`}>
              <table className="w-full text-right text-xs">
                <thead className="bg-gradient-to-r from-red-950 via-rose-900 to-red-950 text-white font-black">
                  <tr>
                    <th className="p-4 text-white">المبلغ</th>
                    <th className="p-4 text-white">طريقة السحب</th>
                    <th className="p-4 text-white">الجهة المستلمة</th>
                    <th className="p-4 text-white">السبب / البيان</th>
                    <th className="p-4 text-white">التاريخ</th>
                    <th className="p-4 text-white text-center">حذف</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyWithdrawals.length === 0 ? (
                    <tr><td colSpan={6} className="p-8 text-center text-[#7A7061] font-bold">لا يوجد أي سحب من الخزنة الكبيرة في هذا الشهر</td></tr>
                  ) : (
                    monthlyWithdrawals.map(w => {
                      const fullText = `${w.notes || ''} ${w.handed_by || ''} ${w.received_by || ''}`;
                      const method = detectPaymentMethod(fullText);
                      const methodObj = PAYMENT_METHODS.find(m => m.id === method.id) || PAYMENT_METHODS[0];
                      const MethodIcon = methodObj.icon;

                      const reasonMatch = (w.notes || '').match(/\[سبب:\s*([^\]]+)\]/);
                      const reason = reasonMatch ? reasonMatch[1] : (w.notes?.replace(/\[[^\]]+\]/g, '').trim() || '—');
                      return (
                        <tr key={w.id} className="border-t border-rose-100 font-bold hover:bg-rose-50/40 transition-colors">
                          <td className="p-4 text-red-600 font-black">{money(Number(w.amount))}</td>
                          <td className="p-4">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-black border ${methodObj.color}`}>
                              <MethodIcon size={13} />
                              {methodObj.label}
                            </span>
                          </td>
                          <td className="p-4">
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 font-black text-xs border border-rose-200">
                              سحب من الإدارة
                            </span>
                          </td>
                          <td className="p-4 text-[#7A7061]">{reason}</td>
                          <td className="p-4">{w.transfer_date}</td>
                          <td className="p-4 text-center">
                            <button
                              onClick={() => removeTransfer(w.id)}
                              className="text-red-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-colors cursor-pointer"
                              title="حذف حركة السحب"
                            >
                              <Trash2 size={15} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ── جدول مصروفات الشهر (يفتح عند الضغط على كارت المصروفات) ── */}
      {recordsTab === 'expenses' && (
        <section className="bg-white border-2 border-rose-300 rounded-[2.5rem] p-6 md:p-8 shadow-lg space-y-4 animate-fade-in">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-[#EAE4D9]/60 pb-4">
            <div>
              <h2 className="text-xl md:text-2xl font-black text-rose-950 flex items-center gap-2">
                <Receipt size={24} className="text-rose-600" />
                مصروفات شهر {MONTHS_AR[month]} {year} ({monthlyExpenses.length} مصروف مسجل)
              </h2>
              <p className="text-xs font-bold text-[#7A7061] mt-0.5">
                إجمالي المصروفات: <span className="font-black text-rose-700 text-sm">{money(totalExpenses)}</span>
              </p>
            </div>
            <a
              href="/admin/dashboard/reports?tab=expenses"
              className="bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 font-black text-xs px-4 py-2.5 rounded-xl transition"
            >
              إدارة المصروفات بالتفصيل ↗
            </a>
          </div>

          {/* أزرار التبديل للموبايل للمصروفات */}
          <div className="flex md:hidden items-center justify-between bg-stone-100/80 px-3.5 py-2.5 rounded-2xl mb-3 border border-stone-200">
            <span className="text-[11px] font-black text-stone-700">طريقة العرض على الموبايل:</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMobileExpensesLayout('cards')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  mobileExpensesLayout === 'cards'
                    ? 'bg-rose-800 text-white shadow-xs'
                    : 'bg-white text-stone-700 hover:bg-stone-50 border border-stone-200'
                }`}
              >
                📱 كروت
              </button>
              <button
                type="button"
                onClick={() => setMobileExpensesLayout('table')}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  mobileExpensesLayout === 'table'
                    ? 'bg-rose-800 text-white shadow-xs'
                    : 'bg-white text-stone-700 hover:bg-stone-50 border border-stone-200'
                }`}
              >
                📊 جدول
              </button>
            </div>
          </div>

          {/* بطاقات الموبايل لمصروفات الخزنة */}
          <div className={`${mobileExpensesLayout === 'cards' ? 'block' : 'hidden'} md:hidden space-y-3 mb-4`}>
            {monthlyExpenses.length === 0 ? (
              <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-rose-200 text-[#7A7061] font-bold text-xs">
                لا توجد مصروفات مسجلة لهذا الشهر
              </div>
            ) : (
              monthlyExpenses.map((exp: any, idx: number) => {
                const branchLabel = exp.branch === '12' ? 'مزار 1 و 2' : exp.branch === '3' ? 'مزار 3' : exp.branch === '4' ? 'زكي رستم' : exp.branch === '5' ? 'سيتي ستارز' : exp.branch === '6' ? 'عباس الرئيسي' : 'عام';
                return (
                  <div key={exp.id || idx} className="rounded-2xl border-2 border-rose-200 bg-white p-4 shadow-sm space-y-2.5 font-bold">
                    <div className="flex items-center justify-between border-b border-rose-100 pb-2">
                      <span className="text-base font-black text-rose-700">{money(Number(exp.amount) || 0)}</span>
                      <span className="text-[10px] font-black bg-stone-100 text-stone-700 px-2 py-0.5 rounded-lg border border-stone-200">
                        {branchLabel}
                      </span>
                    </div>
                    <div className="text-xs text-stone-900 font-black">{exp.description || '—'}</div>
                    <div className="grid grid-cols-2 gap-2 text-[11px] bg-rose-50/40 p-2.5 rounded-xl border border-rose-100 text-stone-700">
                      <div>
                        <span className="text-[10px] text-stone-500 block">التاريخ:</span>
                        <span className="font-mono">{exp.date || '—'}</span>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone-500 block">الآمر بالصرف:</span>
                        <span>{exp.ordered_by || '—'}</span>
                      </div>
                    </div>
                    {(exp.from_entity || exp.to_entity) && (
                      <div className="text-[10px] text-stone-500 bg-stone-50 p-2 rounded-xl border border-stone-200">
                        من: <strong className="text-stone-700">{exp.from_entity || 'الخزنة'}</strong> ⬅️ إلى: <strong className="text-stone-700">{exp.to_entity || '—'}</strong>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className={`${mobileExpensesLayout === 'table' ? 'block' : 'hidden'} md:block overflow-x-auto rounded-2xl border border-rose-200 shadow-sm`}>
            <table className="w-full text-right text-xs">
              <thead className="bg-gradient-to-r from-stone-900 via-rose-950 to-stone-900 text-white font-black">
                <tr>
                  <th className="p-4 text-center w-12">#</th>
                  <th className="p-4">المبلغ</th>
                  <th className="p-4">البيان / السبب</th>
                  <th className="p-4">التاريخ</th>
                  <th className="p-4">الآمر بالصرف</th>
                  <th className="p-4">من ⬅️ إلى</th>
                  <th className="p-4">القسم / الفرع</th>
                </tr>
              </thead>
              <tbody>
                {monthlyExpenses.length === 0 ? (
                  <tr><td colSpan={7} className="p-10 text-center text-[#7A7061] font-bold">لا توجد مصروفات مسجلة لهذا الشهر</td></tr>
                ) : (
                  monthlyExpenses.map((exp: any, idx: number) => {
                    const branchLabel = exp.branch === '12' ? 'مزار 1 و 2' : exp.branch === '3' ? 'مزار 3' : exp.branch === '4' ? 'زكي رستم' : exp.branch === '5' ? 'سيتي ستارز' : exp.branch === '6' ? 'عباس الرئيسي' : 'عام';
                    return (
                      <tr key={exp.id || idx} className="border-t border-stone-200 hover:bg-rose-50/30 transition-colors font-bold">
                        <td className="p-4 text-center text-stone-500 font-black">{idx + 1}</td>
                        <td className="p-4 text-rose-700 font-black text-sm">{money(Number(exp.amount) || 0)}</td>
                        <td className="p-4 text-stone-900 font-black">{exp.description || '—'}</td>
                        <td className="p-4 text-stone-600 font-mono text-[11px]">{exp.date || '—'}</td>
                        <td className="p-4 text-stone-700">{exp.ordered_by || '—'}</td>
                        <td className="p-4 text-stone-600 text-[11px]">{exp.from_entity || 'الخزنة'} ⬅️ {exp.to_entity || '—'}</td>
                        <td className="p-4">
                          <span className="inline-block px-2.5 py-1 rounded-lg text-[10px] font-black bg-stone-100 text-stone-700 border border-stone-200">
                            {branchLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── جدول حركة الحجوزات (المقبوض والمتبقي بدقة) ── */}
      {recordsTab === 'bookings' && (
      <section className="bg-gradient-to-b from-emerald-50/90 via-teal-50/30 to-white border-2 border-emerald-300 rounded-[2.5rem] p-6 md:p-8 shadow-lg overflow-hidden animate-fade-in">
        <div className="flex flex-col items-center text-center justify-center gap-2.5 mb-6">
          <h2 className="text-2xl md:text-3xl font-black text-emerald-950 flex items-center justify-center gap-3">
            <Banknote size={28} className="text-emerald-600" />
            حسابات حجوزات الشهر (المقبوض فعلياً والمتبقي)
          </h2>
          <p className="text-xs md:text-base font-bold text-emerald-900/80">
            كل حجز يوضح كم تم دفعه فعلياً (دخل الخزنة) وكم المتبقي على العميل (خارج الخزنة)
          </p>

          {/* تبويبات الفلترة والبحث السريع برقم الحجز */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white/90 p-3 rounded-2xl border-2 border-emerald-200 mt-2 shadow-sm w-full">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setBookingFilter('all')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  bookingFilter === 'all' ? 'bg-[#2A2723] text-white shadow-sm' : 'text-[#7A7061] hover:text-[#2A2723]'
                }`}
              >
                الكل ({bookingsWithBreakdown.length})
              </button>
              <button
                onClick={() => setBookingFilter('pending')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  bookingFilter === 'pending' ? 'bg-amber-600 text-white shadow-sm' : 'text-amber-800 hover:text-amber-900'
                }`}
              >
                عليه متبقي ({pendingBookings.length})
              </button>
              <button
                onClick={() => setBookingFilter('completed')}
                className={`px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                  bookingFilter === 'completed' ? 'bg-emerald-600 text-white shadow-sm' : 'text-emerald-700 hover:text-emerald-800'
                }`}
              >
                خالص ({completedBookings.length})
              </button>
            </div>

            {/* مربع البحث السريع برقم الحجز أو العميل أو الوحدة */}
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <input
                type="text"
                value={bookingSearchQuery}
                onChange={(e) => setBookingSearchQuery(e.target.value)}
                placeholder="🔍 ابحث برقم الحجز (مثال 27 أو #27)، اسم العميل، الوحدة..."
                className="w-full bg-[#FAF7F2] border border-emerald-300 rounded-xl pr-3.5 pl-8 py-2 text-xs font-black text-[#2A2723] outline-none focus:border-emerald-600 focus:bg-white transition-all shadow-inner"
              />
              {bookingSearchQuery && (
                <button
                  type="button"
                  onClick={() => setBookingSearchQuery('')}
                  className="absolute left-2.5 top-2 text-[#7A7061] hover:text-black font-black text-xs"
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>

        {displayedBookings.length === 0 ? (
          <div className="p-8 text-center bg-white rounded-2xl border-2 border-dashed border-emerald-200">
            <CheckCircle2 size={32} className="mx-auto text-emerald-600 mb-2" />
            <p className="text-xs font-black text-[#2A2723]">
              {bookingSearchQuery ? `لا توجد نتائج بحث مطابقة لـ "${bookingSearchQuery}"` : 'لا توجد حجوزات في هذا التبويب لهذا الشهر'}
            </p>
          </div>
        ) : (
          <>
            {/* أزرار التبديل للموبايل: بطاقات مريحة أو جدول */}
            <div className="flex md:hidden items-center justify-between bg-stone-100/80 px-3 py-2 rounded-xl mb-3 border border-stone-200/60">
              <span className="text-[11px] font-black text-[#7A7061]">طريقة العرض على الموبايل:</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMobileBookingLayout('cards')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    mobileBookingLayout === 'cards'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-white text-[#7A7061] hover:bg-stone-50 border border-stone-200'
                  }`}
                >
                  📱 كروت
                </button>
                <button
                  type="button"
                  onClick={() => setMobileBookingLayout('table')}
                  className={`px-3 py-1 rounded-lg text-xs font-black transition-all cursor-pointer ${
                    mobileBookingLayout === 'table'
                      ? 'bg-emerald-700 text-white shadow-xs'
                      : 'bg-white text-[#7A7061] hover:bg-stone-50 border border-stone-200'
                  }`}
                >
                  📊 جدول
                </button>
              </div>
            </div>

            {/* عرض البطاقات للموبايل (بدون أي سكرول أفقي نهائياً) */}
            <div className={`${mobileBookingLayout === 'cards' ? 'block' : 'hidden'} md:hidden space-y-3`}>
              {displayedBookings.map((b) => (
                <div
                  key={b.id}
                  id={`booking-card-${b.id}`}
                  className="bg-white border-2 border-emerald-200/90 rounded-2xl p-4 shadow-sm space-y-3 font-bold"
                >
                  {/* رأس البطاقة: رقم الحجز + الوحدة + العميل */}
                  <div className="flex items-center justify-between border-b border-[#EAE4D9]/60 pb-2.5">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center justify-center min-w-[34px] px-2 py-1 rounded-xl bg-emerald-100 text-emerald-950 border border-emerald-300 font-black text-xs font-mono shadow-xs">
                        #{b.bookingMonthlyNo || '—'}
                      </span>
                      <div>
                        <div className="font-black text-sm text-[#2A2723]">{b.name || 'عميل'}</div>
                        <div className="text-[10px] text-[#7A7061] font-mono">{b.phone || '—'}</div>
                      </div>
                    </div>
                    <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-xl border border-emerald-200">
                      {formatTreasuryUnitName(b.apartmentId || b.studio)}
                    </span>
                  </div>

                  {/* التفاصيل المالية والتواريخ */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-[#FDFBF7] p-2.5 rounded-xl border border-[#EAE4D9]/60">
                      <span className="text-[10px] text-[#7A7061] block font-bold mb-0.5">الدخول ⬅️ الخروج:</span>
                      <span className="font-bold text-[#2A2723] text-[11px] block" dir="ltr">{formatDateDMY(b.checkIn)} ⬅️ {formatDateDMY(b.checkOut)}</span>
                    </div>
                    <div className="bg-[#FDFBF7] p-2.5 rounded-xl border border-[#EAE4D9]/60">
                      <span className="text-[10px] text-[#7A7061] block font-bold mb-0.5">إجمالي الحجز:</span>
                      <span className="font-black text-[#2A2723] text-sm block">{money(Number(b.totalAmount) || 0)}</span>
                    </div>
                  </div>

                  {/* حالة الدفع والمدفوع والمتبقي */}
                  <div className="flex items-center justify-between bg-emerald-50/50 p-3 rounded-xl border border-emerald-100/80">
                    <div>
                      <span className="text-[10px] text-emerald-800 font-bold block mb-0.5">تم دفع (بالخزنة) 🟢:</span>
                      <span className="font-black text-emerald-700 text-sm">{money(b.calculatedPaid)}</span>
                      {b.paymentMethod && (
                        <div className="mt-1">
                          <span className="inline-block text-[10px] font-black bg-blue-50 text-blue-900 border border-blue-200 px-2 py-0.5 rounded-lg shadow-2xs">
                            💳 {b.paymentMethod}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="text-left">
                      <span className="text-[10px] text-amber-800 font-bold block mb-0.5">المتبقي (خارجها) ⏳:</span>
                      {b.calculatedRemaining > 0 ? (
                        <span className="text-rose-600 font-black text-sm block">متبقي {money(b.calculatedRemaining)}</span>
                      ) : (
                        <span className="text-emerald-700 font-black text-xs block">خالص ✔️</span>
                      )}
                    </div>
                  </div>

                  {cleanDisplayNotes(b.notes) && (
                    <div className="text-[11px] text-[#7A7061] bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                      <span className="font-black text-[#2A2723]">ملاحظات: </span>
                      {cleanDisplayNotes(b.notes)}
                    </div>
                  )}

                  {/* الأزرار والإجراءات */}
                  <div className="flex items-center gap-2 pt-1 border-t border-[#EAE4D9]/50">
                    <button
                      type="button"
                      onClick={() => openEditModal(b)}
                      className="flex-1 bg-[#FDFBF7] hover:bg-emerald-50 text-[#2A2723] hover:text-emerald-900 border border-[#EAE4D9] hover:border-emerald-300 py-2.5 rounded-xl font-black text-xs inline-flex items-center justify-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer"
                    >
                      <Edit3 size={13} className="text-emerald-700" />
                      تعديل المدفوع
                    </button>
                    {!b.isFullyPaid && (
                      <button
                        type="button"
                        disabled={markingId === b.id}
                        onClick={() => markBookingAsFullyPaid(b)}
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-2.5 rounded-xl font-black text-xs inline-flex items-center justify-center gap-1.5 transition-all shadow-sm shadow-emerald-600/20 active:scale-95 cursor-pointer"
                      >
                        <CheckCircle2 size={13} />
                        {markingId === b.id ? '...' : 'سداد الباقي'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* عرض الجدول المعتاد (للشاشات الأكبر أو باختيار المستخدم) - بدون تداخل ولا sticky */}
            <div className={`${mobileBookingLayout === 'table' ? 'block' : 'hidden'} md:block overflow-x-auto rounded-2xl border-2 border-emerald-400 bg-white shadow-sm custom-scrollbar-horizontal pb-2`}>
              <table className="w-full min-w-[1250px] text-right text-xs border-collapse">
                <thead className="bg-gradient-to-r from-emerald-950 via-teal-900 to-emerald-950 text-white font-black">
                  <tr>
                    <th className="p-4 text-center text-white w-14 whitespace-nowrap"># رقم الحجز</th>
                    <th className="p-4 text-white whitespace-nowrap">العميل</th>
                    <th className="p-4 text-white whitespace-nowrap">الوحدة</th>
                    <th className="p-4 text-white whitespace-nowrap">الدخول - الخروج</th>
                    <th className="p-4 text-white whitespace-nowrap">إجمالي الحجز</th>
                    <th className="p-4 bg-emerald-800/80 text-emerald-100 whitespace-nowrap">تم دفع (بالخزنة) 🟢</th>
                    <th className="p-4 text-white whitespace-nowrap">طريقة الدفع 💳</th>
                    <th className="p-4 bg-amber-800/80 text-amber-100 whitespace-nowrap">المتبقي (خارجها) ⏳</th>
                    <th className="p-4 text-white whitespace-nowrap">الملاحظات</th>
                    <th className="p-4 text-center text-white whitespace-nowrap">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedBookings.map((b) => (
                    <tr
                      key={b.id}
                      id={`booking-row-${b.id}`}
                      className="border-t border-[#EAE4D9]/60 font-bold hover:bg-[#FDFBF7] transition-all duration-300"
                    >
                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <span className="inline-flex items-center justify-center min-w-[34px] px-2 py-1 rounded-xl bg-emerald-100 text-emerald-950 border border-emerald-300 font-black text-xs font-mono shadow-xs">
                            #{b.bookingMonthlyNo || '—'}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditModal(b)}
                            className="p-1 text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
                            title="تعديل حساب الحجز سريعاً"
                          >
                            <Edit3 size={13} />
                          </button>
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="font-black text-[#2A2723]">{b.name || 'عميل'}</div>
                        <div className="text-[10px] text-[#7A7061] font-mono">{b.phone || '—'}</div>
                      </td>
                      <td className="p-4 text-[#C1A68D] font-black">{formatTreasuryUnitName(b.apartmentId || b.studio)}</td>
                      <td className="p-4 text-[#7A7061] text-[11px]" dir="ltr">{formatDateDMY(b.checkIn)} ⬅️ {formatDateDMY(b.checkOut)}</td>
                      <td className="p-4 font-black text-[#2A2723]">{money(Number(b.totalAmount) || 0)}</td>
                      <td className="p-4 bg-emerald-50/30 font-black text-emerald-700 text-sm">
                        {money(b.calculatedPaid)}
                      </td>
                      <td className="p-4">
                        {b.paymentMethod ? (
                          <span className="inline-block text-[11px] font-black bg-blue-50 text-blue-900 border border-blue-200 px-2.5 py-1 rounded-xl max-w-xs break-words shadow-sm">
                            {b.paymentMethod}
                          </span>
                        ) : (
                          <span className="text-[#A59D90] font-normal text-xs">—</span>
                        )}
                      </td>
                      <td className="p-4 bg-amber-50/30 font-black text-sm">
                        {b.calculatedRemaining > 0 ? (
                          <span className="text-rose-600 font-black">متبقي {money(b.calculatedRemaining)}</span>
                        ) : (
                          <span className="text-emerald-700 font-black text-xs">خالص ✔️</span>
                        )}
                      </td>
                      <td className="p-4 text-xs font-bold text-[#2A2723] max-w-[280px] break-words" title={cleanDisplayNotes(b.notes)}>
                        {cleanDisplayNotes(b.notes) || '—'}
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(b)}
                            className="bg-[#FDFBF7] hover:bg-emerald-50 text-[#7A7061] hover:text-emerald-800 border border-[#EAE4D9] hover:border-emerald-300 px-2.5 py-1.5 rounded-xl font-black text-[10px] inline-flex items-center gap-1 transition-all shadow-sm active:scale-95 cursor-pointer whitespace-nowrap"
                            title="تعديل المبلغ المدفوع والمتبقي"
                          >
                            <Edit3 size={12} className="text-emerald-700" />
                            تعديل المدفوع
                          </button>
                          {!b.isFullyPaid && (
                            <button
                              type="button"
                              disabled={markingId === b.id}
                              onClick={() => markBookingAsFullyPaid(b)}
                              className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-2.5 py-1.5 rounded-xl font-black text-[10px] inline-flex items-center gap-1 transition-all shadow-sm shadow-emerald-600/20 active:scale-95 cursor-pointer whitespace-nowrap"
                              title="سداد كامل المبلغ المتبقي بضغطة زر"
                            >
                              <CheckCircle2 size={12} />
                              {markingId === b.id ? '...' : 'سداد الباقي'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
      )}

      {/* ── نافذة تعديل المدفوع والمتبقي للحجز ── */}
      {isMounted && editingBooking && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in overflow-y-auto" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="bg-white border-2 border-[#EAE4D9] rounded-[2rem] w-full max-w-lg md:max-w-xl p-6 shadow-2xl space-y-5 animate-scale-in my-auto max-h-[92vh] overflow-y-auto" dir="rtl">
            <div className="flex items-center justify-between border-b border-[#EAE4D9]/60 pb-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-emerald-700 text-white font-mono font-black text-sm shadow-xs">
                  #{editingBooking.bookingMonthlyNo || monthlyBookingNumberMap.get(String(editingBooking.id)) || '—'}
                </span>
                <div>
                  <h3 className="text-base font-black text-[#2A2723]">
                    تعديل حساب الحجز وطرق الدفع (حجز #{editingBooking.bookingMonthlyNo || monthlyBookingNumberMap.get(String(editingBooking.id)) || '—'})
                  </h3>
                  <p className="text-[11px] font-bold text-[#7A7061] mt-0.5">
                    العميل: {editingBooking.name || 'عميل'} ({formatTreasuryUnitName(editingBooking.apartmentId || editingBooking.studio)})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBooking(null)}
                className="text-[#7A7061] hover:text-black font-black text-xl p-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePaymentBreakdown} className="space-y-4">
              <div className="bg-[#FDFBF7] p-3.5 rounded-2xl border border-[#EAE4D9] flex justify-between items-center text-xs">
                <span className="font-bold text-[#7A7061]">إجمالي قيمة الحجز:</span>
                <span className="font-black text-base text-[#2A2723]">{money(Number(editingBooking.totalAmount || 0))}</span>
              </div>

              {/* طرق الدفع والتوزيع بالخزنة */}
              <div className="space-y-3 bg-gradient-to-b from-[#FBF9F5] to-white p-4 rounded-2xl border-2 border-[#D8C7B5]">
                <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-[#D8C7B5]/60">
                  <div>
                    <label className="text-xs font-black text-[#2A2723] flex items-center gap-1.5">
                      <CreditCard size={16} className="text-[#A88B70]" />
                      <span>توزيع طرق الدفع (كاش / فيزا / إنستا باي / فودافون كاش)</span>
                    </label>
                    <p className="text-[10px] font-bold text-[#7A7061] mt-0.5">
                      يمكنك تقسيم المبلغ على أكثر من طريقة دفع لتسجيلها بالخزنة بدقة
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddEditSplit}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-3 py-1.5 rounded-xl transition-all shadow-sm flex items-center gap-1 cursor-pointer"
                  >
                    <Plus size={14} />
                    <span>إضافة طريقة</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {editSplits.map((split, idx) => {
                    const isCustom = !['كاش', 'فيزا', 'إنستا باي / حساب بنكي', 'فودافون كاش'].includes(split.method);
                    return (
                      <div key={idx} className="bg-white p-2.5 rounded-xl border border-[#EAE4D9] shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="flex items-center gap-1.5 flex-1">
                          <span className="text-xs font-black text-[#A88B70] w-4">{idx + 1}.</span>
                          <select
                            value={isCustom ? 'أخرى' : split.method}
                            onChange={(e) => {
                              const val = e.target.value;
                              handleUpdateEditSplit(idx, 'method', val === 'أخرى' ? '' : val);
                            }}
                            className="bg-[#FAF7F2] border border-[#D8C7B5] rounded-xl px-2.5 py-1.5 text-xs font-black text-[#2A2723] outline-none flex-1"
                          >
                            <option value="كاش">💵 كاش (نقدي)</option>
                            <option value="فيزا">💳 فيزا / بطاقة بنكية</option>
                            <option value="إنستا باي / حساب بنكي">⚡ إنستا باي / حساب بنكي</option>
                            <option value="فودافون كاش">📱 فودافون كاش</option>
                            <option value="أخرى">📝 أخرى...</option>
                          </select>
                          {isCustom && (
                            <input
                              type="text"
                              placeholder="اسم الطريقة"
                              value={split.method}
                              onChange={(e) => handleUpdateEditSplit(idx, 'method', e.target.value)}
                              className="bg-white border border-[#D8C7B5] rounded-xl px-2.5 py-1 text-xs font-black text-[#2A2723] outline-none w-28"
                            />
                          )}
                        </div>

                        <div className="flex items-center gap-2 flex-1">
                          <label className="text-[10px] font-black text-[#7A7061] whitespace-nowrap">المبلغ:</label>
                          <div className="relative flex-1">
                            <input
                              type="number"
                              min="0"
                              value={split.amount}
                              onChange={(e) => handleUpdateEditSplit(idx, 'amount', e.target.value)}
                              placeholder="0"
                              className="w-full bg-white border border-[#D8C7B5] rounded-xl px-3 py-1.5 text-xs font-black text-[#2A2723] outline-none"
                            />
                            <span className="absolute left-2.5 top-1.5 text-[10px] font-bold text-[#7A7061]">ج.م</span>
                          </div>
                        </div>

                        {editSplits.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveEditSplit(idx)}
                            className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1.5 rounded-lg font-black"
                            title="حذف"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {(() => {
                  const splitsTotal = editSplits.reduce((sum, s) => sum + (Number(s.amount) || 0), 0);
                  const bookingTotal = Number(editingBooking?.totalAmount || 0);
                  const remaining = Math.max(0, bookingTotal - splitsTotal);
                  return (
                    <div className="bg-white p-2.5 rounded-xl border border-[#D8C7B5] flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-[#7A7061]">
                          الموزع: <strong className="text-emerald-700 font-black">{money(splitsTotal)}</strong>
                        </span>
                        {remaining > 0 ? (
                          <span className="text-rose-600 font-black">
                            المتبقي: {money(remaining)}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-black">
                            خالص ✔️
                          </span>
                        )}
                      </div>

                      {remaining > 0 && (
                        <button
                          type="button"
                          onClick={handleFillRemainingEditSplit}
                          className="text-[10px] font-black text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-1 rounded-lg"
                        >
                          ➕ إضافة المتبقي ({money(remaining)})
                        </button>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="text-xs font-black text-[#2A2723] block mb-1.5">
                  ملاحظات الحساب (اختياري)
                </label>
                <input
                  value={editNotesInput}
                  onChange={(e) => setEditNotesInput(e.target.value)}
                  className="w-full border border-[#EAE4D9] rounded-xl px-4 py-2.5 text-xs font-bold bg-[#FDFBF7] outline-none"
                  placeholder="مثال: دفع عربون 1000 وباقي 2000 عند الدخول"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  className="flex-1 bg-[#2A2723] hover:bg-black text-white font-black py-3 rounded-xl text-xs transition-all disabled:opacity-50 cursor-pointer"
                >
                  {isSavingEdit ? 'جاري الحفظ...' : 'حفظ وتحديث الخزنة 💾'}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBooking(null)}
                  className="px-4 bg-[#FDFBF7] hover:bg-white border border-[#EAE4D9] text-[#7A7061] font-black rounded-xl text-xs transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
