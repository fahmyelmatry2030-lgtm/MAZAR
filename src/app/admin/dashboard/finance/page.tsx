"use client";

import { useState, useEffect, useMemo, useRef } from 'react';
import { getBookings, getSystemUnits } from '@/lib/data-init';
import { SHOW_MAZAR_MARINA } from '@/lib/feature-flags';
import { getDbExpenses, getDbSalaries } from '@/lib/actions/db';
import { Calendar, TrendingUp, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import FinancialSummaryTab from '../reports/FinancialSummaryTab';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

// شركاء مزار (1) + مزار (2) — استوديوهات 1 إلى 24
const PARTNERS_MAZAR12 = [
  { key: 'MO', label: 'MO', percentage: 23.5 },
  { key: 'ME', label: 'ME', percentage: 23.5 },
  { key: 'MH', label: 'MH', percentage: 35 },
  { key: 'MN', label: 'MN', percentage: 18 },
];

// شركاء مزار (3) — الوحدات 25 إلى 30
const PARTNERS_MAZAR3 = [
  { key: 'KOURA', label: 'KOURA', percentage: 50 },
  { key: 'MO',    label: 'MO',    percentage: 25 },
  { key: 'ME',    label: 'ME',    percentage: 25 },
];

// شركاء Mazar Elite — استوديوهات 31 إلى 35 (الثلث لكل شريك)
const PARTNERS_MAZAR_ELITE = [
  { key: 'MO', label: 'MO', percentage: 100 / 3, displayPct: '33.3%' },
  { key: 'ME', label: 'ME', percentage: 100 / 3, displayPct: '33.3%' },
  { key: 'MH', label: 'MH', percentage: 100 / 3, displayPct: '33.3%' },
];

// شركاء Mazar Roof — وحدة رقم 36
const PARTNERS_MAZAR_ROOF = [
  { key: 'KOURA', label: 'KOURA', percentage: 50 },
  { key: 'MO',    label: 'MO',    percentage: 25 },
  { key: 'ME',    label: 'ME',    percentage: 25 },
];

// شركاء Mazar Marina — وحدات 37 إلى 40
const PARTNERS_MAZAR_MARINA = [
  { key: 'Mahmoud', label: 'Mahmoud', percentage: 85 },
  { key: 'MO',      label: 'MO',      percentage: 7.5 },
  { key: 'ME',      label: 'ME',      percentage: 7.5 },
];

// ── بطاقة مقياس ──
function KpiCard({
  label,
  value,
  sub,
  color = 'text-[#2A2723]',
  bg = 'bg-white',
  border = 'border-[#EAE4D9]/50',
  highlighted = false,
}: {
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
  bg?: string;
  border?: string;
  highlighted?: boolean;
}) {
  return (
    <div
      className={`${bg} p-3 sm:p-5 rounded-xl sm:rounded-2xl border ${border} shadow-sm text-center flex flex-col items-center justify-center gap-0.5 sm:gap-1 ${highlighted ? 'ring-2 ring-[#FACC15]' : ''}`}
    >
      <p className="text-[9px] sm:text-[10px] font-black text-[#7A7061] uppercase tracking-wider sm:tracking-widest leading-tight">{label}</p>
      <div className={`text-lg sm:text-2xl font-black ${color} leading-tight`}>
        {value} <small className="text-[10px] sm:text-xs font-bold text-[#7A7061]">ج.م</small>
      </div>
      {sub && <p className="text-[8px] sm:text-[9px] text-[#7A7061] font-bold">{sub}</p>}
    </div>
  );
}

// ── جدول توزيع الأرباح (متجاوب بدون سكرول يمين وشمال على الفون) ──
function ProfitDistribution({
  partners,
  netProfit,
  isLoading,
}: {
  partners: { key: string; label: string; percentage: number; displayPct?: string }[];
  netProfit: number;
  isLoading: boolean;
}) {
  return (
    <div className="mt-3 sm:mt-4 rounded-xl overflow-hidden border border-[#EAE4D9]/60">
      <table className="w-full table-fixed border-collapse text-center">
        <thead>
          <tr className="bg-[#FDFBF7]">
            <th className="hidden sm:table-cell px-4 py-3 text-[10px] font-black text-[#7A7061] border border-[#EAE4D9]/60 w-28">توزيع الأرباح</th>
            {partners.map((p) => (
              <th key={p.key} className="px-1 sm:px-4 py-2 sm:py-3 font-black text-xs sm:text-sm text-[#2A2723] border border-[#EAE4D9]/60">
                <span className="truncate block">{p.label}</span>
                <span className="block text-[9px] sm:text-[10px] font-bold text-[#C1A68D]">{p.displayPct || `%${p.percentage}`}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td className="hidden sm:table-cell px-4 py-5 font-black text-[#7A7061] text-xs border border-[#EAE4D9]/40 bg-[#FDFBF7]/60">
              القيمة
            </td>
            {partners.map((p) => (
              <td key={p.key} className="px-1 sm:px-4 py-2.5 sm:py-5 border border-[#EAE4D9]/40">
                <div className={`text-sm sm:text-xl font-black leading-tight ${netProfit >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                  {isLoading ? '...' : Math.round((netProfit * p.percentage) / 100).toLocaleString()}
                </div>
                <div className="text-[8px] sm:text-[10px] text-[#7A7061] font-bold mt-0.5">ج.م</div>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// Robust date parser: YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, ISO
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

const isMazarEliteBookingMatch = (b: any, units: any[]) => {
  const aptId = String(b?.apartmentId || b?.apartment_id || '').toLowerCase().trim();
  const studio = String(b?.studio || '').toLowerCase().trim();
  if (aptId.startsWith('elite-s')) return true;
  const u = units.find((unit: any) => unit.id === b.apartmentId);
  if (u && (u.branch === 7 || String(u.id || '').startsWith('elite-s'))) return true;
  if (studio.includes('mazar elite') || studio.includes('مزار إيليت') || studio.includes('ايليت')) return true;
  const match = studio.match(/(?:استوديو|studio)\s*(\d+)/i);
  if (match) {
    const num = parseInt(match[1], 10);
    return num >= 31 && num <= 35;
  }
  return false;
};

const isMazarRoofBookingMatch = (b: any, units: any[]) => {
  const aptId = String(b?.apartmentId || b?.apartment_id || '').toLowerCase().trim();
  const studio = String(b?.studio || '').toLowerCase().trim();
  if (aptId.startsWith('roof-s')) return true;
  const u = units.find((unit: any) => unit.id === b.apartmentId);
  if (u && (u.branch === 8 || String(u.id || '').startsWith('roof-s'))) return true;
  if (studio.includes('mazar roof') || studio.includes('مزار روف') || studio.includes('روف')) return true;
  return false;
};

const isMazarMarinaBookingMatch = (b: any, units: any[]) => {
  const aptId = String(b?.apartmentId || b?.apartment_id || '').toLowerCase().trim();
  const studio = String(b?.studio || '').toLowerCase().trim();
  if (aptId.startsWith('marina-s')) return true;
  const u = units.find((unit: any) => unit.id === b.apartmentId);
  if (u && (u.branch === 9 || String(u.id || '').startsWith('marina-s'))) return true;
  if (studio.includes('mazar marina') || studio.includes('مزار مارينا') || studio.includes('مارينا')) return true;
  return false;
};

const isMohsenBookingMatch = (b: any, units: any[]) => {
  const aptId = String(b?.apartmentId || b?.apartment_id || '').toLowerCase().trim();
  const studio = String(b?.studio || '').toLowerCase().trim();
  if (aptId.startsWith('apt-') || aptId.startsWith('ext-') || aptId.startsWith('p-s') || aptId.startsWith('elite-s') || aptId.startsWith('roof-s') || aptId.startsWith('marina-s') || aptId.includes('tworoom')) return false;
  if (studio.includes('شقة') || studio.includes('غرفتين') || studio.includes('شاليه') || studio.includes('مزار 3') || studio.includes('3 غرف') || studio.includes('ثلاث') || studio.includes('زكي رستم') || studio.includes('سيتي ستارز') || studio.includes('عباس') || studio.includes('mazar elite') || studio.includes('mazar roof') || studio.includes('mazar marina')) return false;
  const u = units.find((unit: any) => unit.id === b.apartmentId);
  if (u) {
    const uId = String(u.id || '').toLowerCase();
    return (uId.startsWith('b1-s') || uId.startsWith('b2-s')) && (u.branch === 1 || u.branch === 2);
  }
  const match = studio.match(/(?:استوديو|studio)\s*(\d+)/i);
  if (match) {
    const num = parseInt(match[1], 10);
    return num >= 1 && num <= 24;
  }
  return false;
};

export default function FinancePage() {
  const [bookings, setBookings] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [salaries, setSalaries] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [selectedMonth, setSelectedMonth] = useState(-1);
  const [selectedYear, setSelectedYear] = useState(-1);
  const [isLoading, setIsLoading] = useState(true);
  const [adminRole, setAdminRole] = useState<string>('');
  const [isMoamenOrMedhat, setIsMoamenOrMedhat] = useState<boolean>(false);
  const [pageZoom, setPageZoom] = useState<number>(100);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(100);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStartDistRef.current = Math.hypot(dx, dy);
      pinchStartZoomRef.current = pageZoom;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const currentDist = Math.hypot(dx, dy);
      const scale = currentDist / pinchStartDistRef.current;
      const nextZoom = Math.round(Math.min(150, Math.max(50, pinchStartZoomRef.current * scale)));
      setPageZoom(nextZoom);
    }
  };

  const handleTouchEnd = () => {
    pinchStartDistRef.current = null;
  };



  useEffect(() => {
    try {
      const info = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem('adminInfo') || '{}') : {};
      if (info?.role) setAdminRole(info.role);
      const u = String(info?.username || '').toLowerCase().trim();
      const n = String(info?.name || '').toLowerCase().trim();
      setIsMoamenOrMedhat(
        ['medhat', 'mo2men', 'moamen', 'momen'].includes(u) ||
        ['مدحت', 'مؤمن', 'مأمون'].some(name => n.includes(name))
      );
    } catch {}
    setSelectedMonth(new Date().getMonth());
    setSelectedYear(new Date().getFullYear());
  }, []);

  const isAkoura = adminRole === 'Akoura' || adminRole === 'Aura' || adminRole === 'Partner';
  const isMohsen = adminRole === 'Mohsen';
  const isMahmoud = adminRole === 'Mahmoud';

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [b, expData, salData, unitsData] = await Promise.all([
        getBookings(Date.now().toString()),
        getDbExpenses(true),
        getDbSalaries().catch(() => []),
        getSystemUnits(),
      ]);
      setBookings(b);
      setExpenses(expData || []);
      setSalaries(salData || []);
      setUnits(unitsData || []);
    } catch (err) {
      console.error('Error loading finance data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const getBranchLabel = (branch: any) => {
    const b = parseInt(branch);
    if (b === 1 || b === 2 || b === 12) return 'مزار 1 و 2';
    if (b === 3) return 'مزار 3';
    if (b === 4) return 'شقة فندقية 1';
    if (b === 5) return 'شقة فندقية 2';
    if (b === 6) return 'شقة فندقية 3';
    if (b === 7) return 'Mazar Elite';
    if (b === 8) return 'Mazar Roof';
    if (b === 9) return 'Mazar Marina';
    return 'عام';
  };




  const monthlyRollupData = useMemo(() => {
    const CONFIRMED_STATUSES = ['approved', 'مؤكد', 'مؤكد/دخول', 'مغادر/تنظيف', 'مغادر/تم'];
    const activeYear = selectedYear !== -1 ? selectedYear : new Date().getFullYear();
    const result = [];

    for (let m = 0; m < 12; m++) {
      // Month bookings
      const mBookings = bookings.filter((b: any) => {
        if (b.status === 'deleted') return false;
        if (!CONFIRMED_STATUSES.includes(b.status)) return false;
        const parsed = parseDateYM(b.checkIn);
        if (!parsed || parsed.month !== m || parsed.year !== activeYear) return false;

        const u = units.find((unit: any) => unit.id === b.apartmentId);
        if (isAkoura) {
          return u?.branch === 3 || String(b.apartmentId).startsWith('p-s') || isMazarRoofBookingMatch(b, units);
        }
        if (isMahmoud) return isMazarMarinaBookingMatch(b, units);
        if (isMohsen) return isMohsenBookingMatch(b, units) || isMazarEliteBookingMatch(b, units);
        return true;
      });

      // Month expenses
      // Include all expenses except explicitly rejected — old data may have no status
      const isApprovedExpense = (e: any) => {
        if (!e) return false;
        if (e.status === 'REJECTED' || e.status === 'مرفوض') return false;
        return true;
      };

      const mExpenses = expenses.filter((e: any) => {
        if (!isApprovedExpense(e)) return false;
        if (!e.date) return false;
        const parsed = parseDateYM(e.date);
        if (!parsed || parsed.month !== m || parsed.year !== activeYear) return false;

        if (isAkoura) {
          return e.branch === 3 || e.branch === '3' || String(e.unitId || '').startsWith('p-s') || Number(e.branch) === 8 || String(e.unitId || '').startsWith('roof-s');
        }
        if (isMahmoud) return Number(e.branch) === 9 || String(e.unitId || '').startsWith('marina-s');
        if (isMohsen) return [1, 2, 12, 7].includes(Number(e.branch) || 12);
        return true;
      });

      const rev = mBookings.reduce((acc, b) => acc + (parseFloat(b.totalAmount || 0) - parseFloat(b.commission || 0)), 0);
      const exp = mExpenses.reduce((acc, e) => acc + parseFloat(e.amount || 0), 0);
      const profit = rev - exp;

      result.push({
        monthIndex: m,
        monthName: MONTHS_AR[m],
        bookingsCount: mBookings.length,
        revenue: rev,
        expenses: exp,
        netProfit: profit,
        hasData: rev > 0 || exp > 0 || mBookings.length > 0
      });
    }

    return result;
  }, [bookings, expenses, units, selectedYear, isAkoura, isMohsen]);

  // ── الحجوزات المؤكدة للشهر المختار ──
  const monthlyBookings = useMemo(() => {
    const CONFIRMED_STATUSES = ['approved', 'مؤكد', 'مؤكد/دخول', 'مغادر/تنظيف', 'مغادر/تم'];
    return bookings.filter((b: any) => {
      if (b.status === 'deleted') return false;
      if (!CONFIRMED_STATUSES.includes(b.status)) return false;
      const parsed = parseDateYM(b.checkIn);
      if (!parsed || parsed.month !== selectedMonth || parsed.year !== selectedYear) return false;
      if (isMohsen) return isMohsenBookingMatch(b, units);
      return true;
    });
  }, [bookings, selectedMonth, selectedYear, units, isMohsen]);

  // ── المصروفات الشهرية ──
  const monthlyExpenses = useMemo(() => {
    // Include all expenses except explicitly rejected — old data may have no status
    return expenses.filter((e: any) => {
      if (!e || e.status === 'REJECTED' || e.status === 'مرفوض') return false;
      if (!e.date) return false;
      const parsed = parseDateYM(e.date);
      if (!parsed || parsed.month !== selectedMonth || parsed.year !== selectedYear) return false;
      if (isMahmoud) return Number(e.branch) === 9 || String(e.unitId || '').startsWith('marina-s');
      return !isMohsen || [1, 2, 12, 7].includes(Number(e.branch) || 12);
    });
  }, [expenses, selectedMonth, selectedYear, isMohsen]);

  const monthlySalaries = useMemo(() => {
    return salaries.filter((s: any) =>
      Number(s.month) - 1 === selectedMonth && Number(s.year) === selectedYear
    );
  }, [salaries, selectedMonth, selectedYear]);

  // إجمالي الرواتب (استبعاد الخصومات deduction لأنها ليست مصروفاً، وحصر رواتب المصروفات في مزار 1 و2 لمنع الازدواج)
  const salariesFromExpenses = monthlyExpenses
    .filter(e =>
      (e.branch === 1 || e.branch === 2 || e.branch === '1' || e.branch === '2' || e.branch === 12 || e.branch === '12' || !e.branch) &&
      (e.category === 'رواتب' || e.category === 'مرتبات' || e.category === 'مرتب')
    )
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);
  const salariesTotal = monthlySalaries
    .filter((s: any) => s.entry_type !== 'deduction')
    .reduce((sum, s) => sum + (parseFloat(s.amount) || 0), 0) + salariesFromExpenses;

  // المصروفات التشغيلية لـ مزار 1 ومزار 2 (غير الرواتب)
  const mazar12Expenses = monthlyExpenses
    .filter(e =>
      (e.branch === 1 || e.branch === 2 || e.branch === '1' || e.branch === '2' || e.branch === 12 || e.branch === '12' || !e.branch) &&
      e.category !== 'رواتب' &&
      e.category !== 'مرتبات' &&
      e.category !== 'مرتب'
    )
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  // المصروفات التشغيلية لـ مزار 3 + Mazar Roof (نفس طريقة الحساب)
  const mazar3Expenses = monthlyExpenses
    .filter(e =>
      (e.branch === 3 || e.branch === '3' || Number(e.branch) === 8) &&
      e.category !== 'رواتب' &&
      e.category !== 'مرتبات' &&
      e.category !== 'مرتب'
    )
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  // المصروفات التشغيلية لـ Mazar Elite
  const mazarEliteExpenses = monthlyExpenses
    .filter(e => Number(e.branch) === 7)
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  // المصروفات التشغيلية لـ Mazar Marina
  const mazarMarinaExpenses = monthlyExpenses
    .filter(e => Number(e.branch) === 9)
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  // مصروفات الشقق الفندقية
  const apt1Expenses = monthlyExpenses
    .filter(e => e.branch === 4 || e.branch === '4')
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  const apt2Expenses = monthlyExpenses
    .filter(e => e.branch === 5 || e.branch === '5')
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  const apt3Expenses = monthlyExpenses
    .filter(e => e.branch === 6 || e.branch === '6')
    .reduce((s, e) => s + (parseFloat(e.amount) || 0), 0);

  // ════════════════════════════════════════════════
  //  SECTION 1: مزار(1) + مزار(2) — استوديوهات 1-24
  // ════════════════════════════════════════════════
  const mazar12Bookings = monthlyBookings.filter(b => isMohsenBookingMatch(b, units));

  const mazar12Revenue = mazar12Bookings.reduce((sum, b) => sum + parseFloat(b.totalAmount || 0), 0);
  const mazar12Commissions = mazar12Bookings.reduce((sum, b) => sum + parseFloat(b.commission || 0), 0);
  const mazar12TotalNights = mazar12Bookings.reduce((sum, b) => sum + (Number(b.numberOfDays) || 0), 0);
  const mazar12AvgNight = mazar12TotalNights > 0 ? mazar12Revenue / mazar12TotalNights : 0;
  // صافي الربح = الإيراد - العمولات - المصروفات التشغيلية - الرواتب
  const mazar12NetProfit = mazar12Revenue - mazar12Commissions - mazar12Expenses - salariesTotal;

  // ════════════════════════════════════════════════
  //  SECTION 2: مزار(3) + Mazar Roof — الوحدات من 25 إلى 30 + وحدة 36
  // ════════════════════════════════════════════════
  const mazar3Bookings = monthlyBookings.filter(b => {
    const u = units.find(u => u.id === b.apartmentId);
    return u?.branch === 3 || String(b.apartmentId || '').startsWith('p-s') || isMazarRoofBookingMatch(b, units);
  });

  const mazar3Revenue = mazar3Bookings.reduce((sum, b) => sum + parseFloat(b.totalAmount || 0), 0);
  const mazar3Commissions = mazar3Bookings.reduce((sum, b) => sum + parseFloat(b.commission || 0), 0);
  const mazar3TotalNights = mazar3Bookings.reduce((sum, b) => sum + (Number(b.numberOfDays) || 0), 0);
  const mazar3AvgNight = mazar3TotalNights > 0 ? mazar3Revenue / mazar3TotalNights : 0;
  const mazar3NetProfit = mazar3Revenue - mazar3Commissions - mazar3Expenses;

  // ════════════════════════════════════════════════
  //  SECTION 2.25: Mazar Elite — استوديوهات 31 إلى 35
  // ════════════════════════════════════════════════
  const mazarEliteBookings = monthlyBookings.filter(b => isMazarEliteBookingMatch(b, units));
  const mazarEliteRevenue = mazarEliteBookings.reduce((sum, b) => sum + parseFloat(b.totalAmount || 0), 0);
  const mazarEliteCommissions = mazarEliteBookings.reduce((sum, b) => sum + parseFloat(b.commission || 0), 0);
  const mazarEliteTotalNights = mazarEliteBookings.reduce((sum, b) => sum + (Number(b.numberOfDays) || 0), 0);
  const mazarEliteAvgNight = mazarEliteTotalNights > 0 ? mazarEliteRevenue / mazarEliteTotalNights : 0;
  const mazarEliteNetProfit = mazarEliteRevenue - mazarEliteCommissions - mazarEliteExpenses;

  // ════════════════════════════════════════════════
  //  SECTION 2.75: Mazar Marina — وحدات 37 إلى 40
  // ════════════════════════════════════════════════
  const mazarMarinaBookings = monthlyBookings.filter(b => isMazarMarinaBookingMatch(b, units));
  const mazarMarinaRevenue = mazarMarinaBookings.reduce((sum, b) => sum + parseFloat(b.totalAmount || 0), 0);
  const mazarMarinaCommissions = mazarMarinaBookings.reduce((sum, b) => sum + parseFloat(b.commission || 0), 0);
  const mazarMarinaTotalNights = mazarMarinaBookings.reduce((sum, b) => sum + (Number(b.numberOfDays) || 0), 0);
  const mazarMarinaAvgNight = mazarMarinaTotalNights > 0 ? mazarMarinaRevenue / mazarMarinaTotalNights : 0;
  const mazarMarinaNetProfit = mazarMarinaRevenue - mazarMarinaCommissions - mazarMarinaExpenses;

  // ════════════════════════════════════════════════
  //  SECTION 3: الشقق الفندقية — apt-1 / apt-2 / apt-3
  // ════════════════════════════════════════════════
  const aptBooking = (aptId: string) =>
    monthlyBookings.filter(b => b.apartmentId === aptId);

  const aptRevenue = (aptId: string) =>
    aptBooking(aptId).reduce((sum, b) => sum + parseFloat(b.totalAmount || 0), 0);

  const aptCommission = (aptId: string) =>
    aptBooking(aptId).reduce((sum, b) => sum + parseFloat(b.commission || 0), 0);

  const apt1Net = aptRevenue('apt-1') - aptCommission('apt-1') - apt1Expenses;
  const apt2Net = aptRevenue('apt-2') - aptCommission('apt-2') - apt2Expenses;
  const apt3Net = aptRevenue('apt-3') - aptCommission('apt-3') - apt3Expenses;

  return (
    <div
      className="space-y-10 animate-fade-in"
      dir="rtl"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >

      {/* ══════════ HEADER ══════════ */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <h1 className="text-3xl md:text-4xl font-black text-[#2A2723]">
            {isMahmoud ? 'Mazar Marina' : isAkoura ? 'مزار (3) + Mazar Roof' : isMohsen ? 'مزار 1 و 2 + Mazar Elite' : 'الإدارة'} <span className="text-[#C1A68D]">{(isAkoura || isMahmoud) ? '— كشف الحساب' : 'المالية الشاملة'}</span>
          </h1>
          <p className="text-[#7A7061] font-bold opacity-70 text-sm mt-1">
            كشف حساب شهر{' '}
            <span className="text-[#2A2723] font-black">
              {selectedMonth >= 0 ? MONTHS_AR[selectedMonth] : '...'} {selectedYear > 0 ? selectedYear : ''}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Mobile & Desktop Zoom Controls (50% - 150%) */}
          <div className="flex items-center gap-1 bg-white px-2.5 py-2 rounded-[1.25rem] border border-[#EAE4D9]/70 shadow-sm">
            <button
              type="button"
              onClick={() => setPageZoom(z => Math.max(50, z - 10))}
              className="p-1.5 rounded-lg bg-[#FDFBF7] hover:bg-[#EAE4D9]/60 text-[#2A2723] active:scale-95 transition-all cursor-pointer"
              title="تصغير (Zoom Out)"
            >
              <ZoomOut size={15} />
            </button>
            <span className="text-xs font-black text-[#2A2723] min-w-[40px] text-center">{pageZoom}%</span>
            <button
              type="button"
              onClick={() => setPageZoom(z => Math.min(150, z + 10))}
              className="p-1.5 rounded-lg bg-[#FDFBF7] hover:bg-[#EAE4D9]/60 text-[#2A2723] active:scale-95 transition-all cursor-pointer"
              title="تكبير (Zoom In)"
            >
              <ZoomIn size={15} />
            </button>
            {pageZoom !== 100 && (
              <button
                type="button"
                onClick={() => setPageZoom(100)}
                className="p-1.5 rounded-lg bg-[#C1A68D]/15 text-[#9A7B5B] active:scale-95 transition-all cursor-pointer"
                title="إعادة 100%"
              >
                <RotateCcw size={14} />
              </button>
            )}
          </div>

          <div className="flex gap-2 bg-white p-2 rounded-[1.25rem] border border-[#EAE4D9]/50 shadow-sm">
            <select
              value={selectedMonth}
              onChange={e => setSelectedMonth(Number(e.target.value))}
              className="bg-[#FDFBF7] border-none rounded-xl px-4 py-2 text-xs font-black outline-none"
            >
              {MONTHS_AR.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
            <select
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
              className="bg-[#FDFBF7] border-none rounded-xl px-4 py-2 text-xs font-black outline-none"
            >
              {[2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
      </header>

      <div
        className="space-y-10 transition-all duration-150"
        style={{ zoom: pageZoom !== 100 ? pageZoom / 100 : undefined }}
      >

      {/* ══════════════════════════════════════════════════════════════
          SECTION 1 ★ مزار(1) + مزار(2) — من استوديو 1 إلى 24
      ══════════════════════════════════════════════════════════════ */}
      {!isAkoura && !isMahmoud && <div className="bg-white rounded-[2.5rem] border border-[#EAE4D9]/50 shadow-sm overflow-hidden">
        {/* عنوان القسم */}
        <div className="bg-[#2A2723] px-8 py-4 flex items-center gap-3">
          <span className="text-white font-black text-sm tracking-widest">★ مزار (1) + مزار (2)</span>
          <span className="text-[#C1A68D] text-xs font-bold">— من استوديو 1 إلى استوديو 24</span>
        </div>

        <div className="p-6 space-y-6">
          {/* بطاقات المقاييس */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
            <KpiCard
              label="إجمالي الإيراد"
              value={isLoading ? '...' : mazar12Revenue.toLocaleString()}
              sub={`${mazar12Bookings.length} حجز مؤكد`}
              color="text-green-600"
              border="border-green-200"
            />
            <KpiCard
              label="إجمالي المصروفات"
              value={isLoading ? '...' : (mazar12Expenses + salariesTotal).toLocaleString()}
              sub="مصروفات + رواتب"
              color="text-red-500"
              border="border-red-200"
            />
            <KpiCard
              label="إجمالي العمولات"
              value={isLoading ? '...' : mazar12Commissions.toLocaleString()}
              color="text-orange-500"
              border="border-orange-200"
            />
            <KpiCard
              label="صافي الربح"
              value={isLoading ? '...' : mazar12NetProfit.toLocaleString()}
              color={mazar12NetProfit >= 0 ? 'text-green-700' : 'text-red-600'}
              bg={mazar12NetProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}
              border={mazar12NetProfit >= 0 ? 'border-green-300' : 'border-red-300'}
              highlighted={true}
            />
            <KpiCard
              label="معدل سعر الليلة"
              value={isLoading ? '...' : Math.round(mazar12AvgNight).toLocaleString()}
              sub={`${mazar12TotalNights} ليلة`}
              color="text-[#2A2723]"
            />
          </div>

          {/* توزيع الأرباح */}
          <div>
            <p className="text-xs font-black text-[#7A7061] mb-2 uppercase tracking-widest">توزيع الأرباح</p>
            <ProfitDistribution
              partners={PARTNERS_MAZAR12}
              netProfit={mazar12NetProfit}
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>}

      {/* ══════════════════════════════════════════════════════════════
          SECTION 2 ★ مزار(3) + Mazar Roof — الوحدات 25 إلى 30 + وحدة 36
      ══════════════════════════════════════════════════════════════ */}
      {!isMohsen && !isMahmoud && <div className="bg-white rounded-[2.5rem] border border-[#EAE4D9]/50 shadow-sm overflow-hidden">
        {/* عنوان القسم */}
        <div className="bg-[#2A2723] px-8 py-4 flex items-center gap-3">
          <span className="text-white font-black text-sm tracking-widest">مزار (3) + Mazar Roof</span>
          <span className="text-[#C1A68D] text-xs font-bold">— الوحدات من 25 إلى 30 + وحدة 36 (رووف)</span>
        </div>

        <div className="p-6 space-y-6">
          {/* بطاقات المقاييس */}
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
            <KpiCard
              label="إجمالي الإيراد"
              value={isLoading ? '...' : mazar3Revenue.toLocaleString()}
              sub={`${mazar3Bookings.length} حجز مؤكد`}
              color="text-green-600"
              border="border-green-200"
            />
            <KpiCard
              label="المصروفات"
              value={isLoading ? '...' : mazar3Expenses.toLocaleString()}
              color="text-red-500"
              border="border-red-200"
            />
            <KpiCard
              label="العمولات"
              value={isLoading ? '...' : mazar3Commissions.toLocaleString()}
              color="text-orange-500"
              border="border-orange-200"
            />
            <KpiCard
              label="صافي الربح"
              value={isLoading ? '...' : mazar3NetProfit.toLocaleString()}
              color={mazar3NetProfit >= 0 ? 'text-green-700' : 'text-red-600'}
              bg={mazar3NetProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}
              border={mazar3NetProfit >= 0 ? 'border-green-300' : 'border-red-300'}
              highlighted={true}
            />
            <KpiCard
              label="معدل سعر الليلة"
              value={isLoading ? '...' : Math.round(mazar3AvgNight).toLocaleString()}
              sub={`${mazar3TotalNights} ليلة`}
              color="text-[#2A2723]"
            />
          </div>

          {/* توزيع الأرباح */}
          <div>
            <p className="text-xs font-black text-[#7A7061] mb-2 uppercase tracking-widest">توزيع الأرباح</p>
            <ProfitDistribution
              partners={PARTNERS_MAZAR3}
              netProfit={mazar3NetProfit}
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>}

      {/* ══════════════════════════════════════════════════════════════
          SECTION 2.25 ★ Mazar Elite — من استوديو 31 إلى 35 (مؤمن + مدحت + محسن)
      ══════════════════════════════════════════════════════════════ */}
      {!isAkoura && !isMahmoud && <div className="bg-white rounded-[2.5rem] border border-[#C1A68D]/40 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#2A2723] to-[#3B342B] px-8 py-4 flex items-center gap-3">
          <span className="text-[#FACC15] font-black text-sm tracking-widest">★ Mazar Elite</span>
          <span className="text-[#C1A68D] text-xs font-bold">— من استوديو 31 إلى استوديو 35</span>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
            <KpiCard
              label="إجمالي الإيراد"
              value={isLoading ? '...' : mazarEliteRevenue.toLocaleString()}
              sub={`${mazarEliteBookings.length} حجز مؤكد`}
              color="text-green-600"
              border="border-green-200"
            />
            <KpiCard
              label="المصروفات"
              value={isLoading ? '...' : mazarEliteExpenses.toLocaleString()}
              color="text-red-500"
              border="border-red-200"
            />
            <KpiCard
              label="العمولات"
              value={isLoading ? '...' : mazarEliteCommissions.toLocaleString()}
              color="text-orange-500"
              border="border-orange-200"
            />
            <KpiCard
              label="صافي الربح"
              value={isLoading ? '...' : mazarEliteNetProfit.toLocaleString()}
              color={mazarEliteNetProfit >= 0 ? 'text-green-700' : 'text-red-600'}
              bg={mazarEliteNetProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}
              border={mazarEliteNetProfit >= 0 ? 'border-green-300' : 'border-red-300'}
              highlighted={true}
            />
            <KpiCard
              label="معدل سعر الليلة"
              value={isLoading ? '...' : Math.round(mazarEliteAvgNight).toLocaleString()}
              sub={`${mazarEliteTotalNights} ليلة`}
              color="text-[#2A2723]"
            />
          </div>

          <div>
            <p className="text-xs font-black text-[#7A7061] mb-2 uppercase tracking-widest">توزيع الأرباح (الثلث لكل شريك)</p>
            <ProfitDistribution
              partners={PARTNERS_MAZAR_ELITE}
              netProfit={mazarEliteNetProfit}
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>}

      {/* ══════════════════════════════════════════════════════════════
          SECTION 2.75 ★ Mazar Marina — وحدات 37 إلى 40 (مؤمن + مدحت + محمود)
      ══════════════════════════════════════════════════════════════ */}
      {(SHOW_MAZAR_MARINA || isMahmoud) && !isAkoura && !isMohsen && <div className="bg-white rounded-[2.5rem] border border-blue-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-[#1E3A5F] to-[#2563EB] px-8 py-4 flex items-center gap-3">
          <span className="text-[#BFDBFE] font-black text-sm tracking-widest">★ Mazar Marina</span>
          <span className="text-white/80 text-xs font-bold">— الوحدات من 37 إلى 40</span>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-5 gap-4">
            <KpiCard
              label="إجمالي الإيراد"
              value={isLoading ? '...' : mazarMarinaRevenue.toLocaleString()}
              sub={`${mazarMarinaBookings.length} حجز مؤكد`}
              color="text-green-600"
              border="border-green-200"
            />
            <KpiCard
              label="المصروفات"
              value={isLoading ? '...' : mazarMarinaExpenses.toLocaleString()}
              color="text-red-500"
              border="border-red-200"
            />
            <KpiCard
              label="العمولات"
              value={isLoading ? '...' : mazarMarinaCommissions.toLocaleString()}
              color="text-orange-500"
              border="border-orange-200"
            />
            <KpiCard
              label="صافي الربح"
              value={isLoading ? '...' : mazarMarinaNetProfit.toLocaleString()}
              color={mazarMarinaNetProfit >= 0 ? 'text-green-700' : 'text-red-600'}
              bg={mazarMarinaNetProfit >= 0 ? 'bg-green-50' : 'bg-red-50'}
              border={mazarMarinaNetProfit >= 0 ? 'border-green-300' : 'border-red-300'}
              highlighted={true}
            />
            <KpiCard
              label="معدل سعر الليلة"
              value={isLoading ? '...' : Math.round(mazarMarinaAvgNight).toLocaleString()}
              sub={`${mazarMarinaTotalNights} ليلة`}
              color="text-[#2A2723]"
            />
          </div>

          <div>
            <p className="text-xs font-black text-[#7A7061] mb-2 uppercase tracking-widest">توزيع الأرباح</p>
            <ProfitDistribution
              partners={PARTNERS_MAZAR_MARINA}
              netProfit={mazarMarinaNetProfit}
              isLoading={isLoading}
            />
          </div>
        </div>
      </div>}

      {/* ══════════════════════════════════════════════════════════════
          SECTION 3 ★ الشقق الفندقية — شقة(1) + شقة(2) + شقة(3)
      ══════════════════════════════════════════════════════════════ */}
      {!isAkoura && !isMohsen && !isMahmoud && (
      <div className="bg-white rounded-[2.5rem] border border-[#EAE4D9]/50 shadow-sm overflow-hidden">
        {/* عنوان القسم */}
        <div className="bg-[#2A2723] px-8 py-4 flex items-center gap-3">
          <span className="text-white font-black text-sm tracking-widest">الشقق الفندقية</span>
          <span className="text-[#C1A68D] text-xs font-bold">— شقة (1) زكي رستم + شقة (2) سيتي ستارز + شقة (3) عباس الرئيسي</span>
        </div>

        <div className="p-3 sm:p-5">
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {/* شقة (1) */}
            <div className={`p-2.5 sm:p-5 rounded-xl sm:rounded-2xl border text-center ${apt1Net >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <p className="text-[9px] sm:text-[11px] font-black text-[#7A7061] mb-1.5 sm:mb-2 leading-tight">شقة 1 (زكي رستم)</p>
              <div className={`text-base sm:text-2xl md:text-3xl font-black leading-tight ${apt1Net >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                {isLoading ? '...' : apt1Net.toLocaleString()}
                <small className="text-[9px] sm:text-xs font-bold text-[#7A7061] mr-0.5">ج.م</small>
              </div>
              <div className="mt-2 text-[8px] sm:text-[10px] text-[#7A7061] font-bold space-y-0.5 leading-tight">
                <div>إيراد: {isLoading ? '...' : aptRevenue('apt-1').toLocaleString()}</div>
                <div>عمولات: {isLoading ? '...' : aptCommission('apt-1').toLocaleString()}</div>
                <div>مصروفات: {isLoading ? '...' : apt1Expenses.toLocaleString()}</div>
              </div>
            </div>

            {/* شقة (2) */}
            <div className={`p-2.5 sm:p-5 rounded-xl sm:rounded-2xl border text-center ${apt2Net >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <p className="text-[9px] sm:text-[11px] font-black text-[#7A7061] mb-1.5 sm:mb-2 leading-tight">شقة 2 (سيتي ستارز)</p>
              <div className={`text-base sm:text-2xl md:text-3xl font-black leading-tight ${apt2Net >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                {isLoading ? '...' : apt2Net.toLocaleString()}
                <small className="text-[9px] sm:text-xs font-bold text-[#7A7061] mr-0.5">ج.م</small>
              </div>
              <div className="mt-2 text-[8px] sm:text-[10px] text-[#7A7061] font-bold space-y-0.5 leading-tight">
                <div>إيراد: {isLoading ? '...' : aptRevenue('apt-2').toLocaleString()}</div>
                <div>عمولات: {isLoading ? '...' : aptCommission('apt-2').toLocaleString()}</div>
                <div>مصروفات: {isLoading ? '...' : apt2Expenses.toLocaleString()}</div>
              </div>
            </div>

            {/* شقة (3) */}
            <div className={`p-2.5 sm:p-5 rounded-xl sm:rounded-2xl border text-center ${apt3Net >= 0 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
              <p className="text-[9px] sm:text-[11px] font-black text-[#7A7061] mb-1.5 sm:mb-2 leading-tight">شقة 3 (عباس الرئيسي)</p>
              <div className={`text-base sm:text-2xl md:text-3xl font-black leading-tight ${apt3Net >= 0 ? 'text-green-700' : 'text-red-600'}`}>
                {isLoading ? '...' : apt3Net.toLocaleString()}
                <small className="text-[9px] sm:text-xs font-bold text-[#7A7061] mr-0.5">ج.م</small>
              </div>
              <div className="mt-2 text-[8px] sm:text-[10px] text-[#7A7061] font-bold space-y-0.5 leading-tight">
                <div>إيراد: {isLoading ? '...' : aptRevenue('apt-3').toLocaleString()}</div>
                <div>عمولات: {isLoading ? '...' : aptCommission('apt-3').toLocaleString()}</div>
                <div>مصروفات: {isLoading ? '...' : apt3Expenses.toLocaleString()}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}
      {/* ══════════════════════════════════════════════════════════════
          جدول النسب النهائية — بعد حساب الشهر مباشرة (يظهر لمؤمن ومدحت فقط)
      ══════════════════════════════════════════════════════════════ */}
      {isMoamenOrMedhat && (() => {
        const partnerCols: Array<{ key: 'MO' | 'ME' | 'MH' | 'MN' | 'KOURA' | 'Mahmoud'; label: string }> = [
          { key: 'MO', label: 'MO' },
          { key: 'ME', label: 'ME' },
          { key: 'MH', label: 'MH' },
          { key: 'MN', label: 'MN' },
          { key: 'KOURA', label: 'KOURA' },
          ...(SHOW_MAZAR_MARINA ? [{ key: 'Mahmoud' as const, label: 'Mahmoud' }] : []),
        ];

        const summaryRows: Array<{
          label: string;
          netProfit: number;
          shares: Partial<Record<'MO' | 'ME' | 'MH' | 'MN' | 'KOURA' | 'Mahmoud', { pct: number; displayPct: string }>>;
        }> = [
          {
            label: 'مزار 1 و 2',
            netProfit: mazar12NetProfit,
            shares: {
              MO: { pct: 23.5, displayPct: '23.5%' },
              ME: { pct: 23.5, displayPct: '23.5%' },
              MH: { pct: 35, displayPct: '35%' },
              MN: { pct: 18, displayPct: '18%' },
            },
          },
          {
            label: 'مزار 3 + رووف',
            netProfit: mazar3NetProfit,
            shares: {
              MO: { pct: 25, displayPct: '25%' },
              ME: { pct: 25, displayPct: '25%' },
              KOURA: { pct: 50, displayPct: '50%' },
            },
          },
          {
            label: 'مزار إيليت',
            netProfit: mazarEliteNetProfit,
            shares: {
              MO: { pct: 100 / 3, displayPct: '33.3%' },
              ME: { pct: 100 / 3, displayPct: '33.3%' },
              MH: { pct: 100 / 3, displayPct: '33.3%' },
            },
          },
          ...(SHOW_MAZAR_MARINA
            ? [
                {
                  label: 'مزار مارينا',
                  netProfit: mazarMarinaNetProfit,
                  shares: {
                    MO: { pct: 7.5, displayPct: '7.5%' },
                    ME: { pct: 7.5, displayPct: '7.5%' },
                    Mahmoud: { pct: 85, displayPct: '85%' },
                  },
                },
              ]
            : []),
          {
            label: 'شقة زكي رستم',
            netProfit: apt1Net,
            shares: {
              MO: { pct: 100, displayPct: '100%' },
            },
          },
          {
            label: 'شقة سيتي ستارز',
            netProfit: apt2Net,
            shares: {
              MO: { pct: 50, displayPct: '50%' },
              ME: { pct: 50, displayPct: '50%' },
            },
          },
          {
            label: 'شقة كشري التحرير',
            netProfit: apt3Net,
            shares: {
              MO: { pct: 50, displayPct: '50%' },
              ME: { pct: 50, displayPct: '50%' },
            },
          },
        ];

        const partnerTotals: Record<string, number> = {};
        for (const col of partnerCols) {
          partnerTotals[col.key] = summaryRows.reduce((sum, row) => {
            const share = row.shares[col.key];
            if (!share) return sum;
            return sum + Math.round((row.netProfit * share.pct) / 100);
          }, 0);
        }

        return (
          <div className="bg-white rounded-3xl sm:rounded-[2.5rem] border border-[#EAE4D9] shadow-lg overflow-hidden">
            <div className="bg-[#FAF7F0] px-4 sm:px-8 py-4 sm:py-5 border-b border-[#EAE4D9] flex items-center justify-center gap-3 sm:gap-4">
              <div className="h-[2px] flex-1 bg-gradient-to-l from-[#333A22]/40 to-transparent" />
              <h2 className="text-lg sm:text-2xl md:text-3xl font-black text-[#2A2723] tracking-tight">النسب النهائية</h2>
              <div className="h-[2px] flex-1 bg-gradient-to-r from-[#333A22]/40 to-transparent" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full table-fixed sm:table-auto border-collapse text-center">
                <thead>
                  <tr className="bg-[#333A22] text-white">
                    <th className="px-1.5 sm:px-6 py-2.5 sm:py-4 text-[9px] sm:text-sm font-black border border-white/15 text-right w-[22%] sm:w-auto sm:min-w-[160px]">البند</th>
                    {partnerCols.map((col) => (
                      <th key={col.key} className="px-0.5 sm:px-4 py-2.5 sm:py-4 text-[9px] sm:text-sm font-black border border-white/15 sm:min-w-[100px] truncate">
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D9]">
                  {summaryRows.map((row) => (
                    <tr key={row.label} className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-1.5 sm:px-6 py-2.5 sm:py-4 text-right font-black text-[9px] sm:text-sm text-[#2A2723] bg-[#FAF7F0]/60 border-l border-[#EAE4D9] leading-tight">
                        {row.label}
                      </td>
                      {partnerCols.map((col) => {
                        const share = row.shares[col.key];
                        if (!share) {
                          return (
                            <td key={col.key} className="px-0.5 sm:px-4 py-2.5 sm:py-4 text-[#C1A68D]/60 font-black text-[10px] sm:text-sm border-l border-[#EAE4D9]/60">
                              —
                            </td>
                          );
                        }
                        const amount = Math.round((row.netProfit * share.pct) / 100);
                        return (
                          <td key={col.key} className="px-0.5 sm:px-4 py-2 sm:py-3 border-l border-[#EAE4D9]/60">
                            <div className="text-[8px] sm:text-[11px] font-black text-[#C1A68D] leading-tight">
                              {share.displayPct}
                            </div>
                            <div className={`text-[10px] sm:text-base md:text-lg font-black mt-0.5 leading-tight ${amount >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                              {isLoading ? '...' : amount.toLocaleString()}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-[#333A22] text-white">
                    <td className="px-1.5 sm:px-6 py-3 sm:py-5 text-right font-black text-[10px] sm:text-base border border-white/15">المجموع</td>
                    {partnerCols.map((col) => {
                      const total = partnerTotals[col.key] || 0;
                      return (
                        <td key={col.key} className="px-0.5 sm:px-4 py-3 sm:py-5 border border-white/15">
                          <div className={`text-[10px] sm:text-lg md:text-xl font-black leading-tight ${total >= 0 ? 'text-[#A7F3D0]' : 'text-rose-300'}`}>
                            {isLoading ? '...' : total.toLocaleString()}
                          </div>
                          <div className="text-[8px] sm:text-[10px] text-white/70 font-bold">ج.م</div>
                        </td>
                      );
                    })}
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        );
      })()}

      {/* ════════════════ المصروفات وكشف الحساب والمقارنة بين الشهور (تحت خالص) ════════════════ */}
      {!isMohsen && !isMahmoud && <div className="border-t border-[#EAE4D9] pt-8">
        <FinancialSummaryTab
          bookings={bookings}
          units={units}
          selectedMonth={selectedMonth}
          selectedYear={selectedYear}
          setSelectedMonth={setSelectedMonth}
          setSelectedYear={setSelectedYear}
        />
      </div>}

      </div>
    </div>
  );
}
