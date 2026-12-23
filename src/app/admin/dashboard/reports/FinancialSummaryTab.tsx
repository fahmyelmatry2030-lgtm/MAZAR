"use client";

import { useState, useEffect, useMemo } from 'react';
import { getDbExpenses } from '@/lib/actions/db';
import { SHOW_MAZAR_MARINA } from '@/lib/feature-flags';
import { Calendar, TrendingUp, DollarSign, ChevronDown, ChevronUp, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

interface FinancialSummaryTabProps {
  bookings: any[];
  units: any[];
  selectedMonth: number;
  selectedYear: number;
  setSelectedMonth: (month: number) => void;
  setSelectedYear: (year: number) => void;
}

export default function FinancialSummaryTab({
  bookings,
  units,
  selectedMonth,
  selectedYear,
  setSelectedMonth,
  setSelectedYear
}: FinancialSummaryTabProps) {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminRole, setAdminRole] = useState<string>('');
  const [showMultiMonthRollup, setShowMultiMonthRollup] = useState(true);
  const [summaryZoom, setSummaryZoom] = useState<number>(100);

  useEffect(() => {
    try {
      const info = typeof window !== 'undefined' ? JSON.parse(sessionStorage.getItem('adminInfo') || '{}') : {};
      if (info?.role) setAdminRole(info.role);
    } catch {}
  }, []);

  const isAkoura = adminRole === 'Akoura' || adminRole === 'Aura' || adminRole === 'Partner';
  const isMohsen = adminRole === 'Mohsen';
  const CONFIRMED_STATUSES = ['approved', 'مؤكد', 'مؤكد/دخول', 'مغادر/تنظيف', 'مغادر/تم'];
  const isApprovedExpenseRecord = (e: any) => {
    if (!e) return false;
    const st = String(e.status || '').trim();
    if (st === 'REJECTED' || st === 'مرفوض' || st.includes('مرفوض') || st.includes('ملغ')) return false;
    if (st.includes('تم الموافقة') || st === 'APPROVED') return true;
    if (e.approved_by && String(e.approved_by).trim() !== '') return true;
    return false;
  };

  // Robust Date Parser supporting YYYY-MM-DD, DD-MM-YYYY, DD/MM/YYYY, ISO strings
  const parseDateYearMonth = (dateStr: any): { year: number; month: number } | null => {
    if (!dateStr) return null;
    const str = String(dateStr).trim();
    
    // Format: YYYY-MM-DD or YYYY/MM/DD or ISO 2026-08-15T...
    const ymdMatch = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    if (ymdMatch) {
      return {
        year: parseInt(ymdMatch[1], 10),
        month: parseInt(ymdMatch[2], 10) - 1, // 0-indexed
      };
    }

    // Format: DD-MM-YYYY or DD/MM/YYYY
    const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (dmyMatch) {
      return {
        year: parseInt(dmyMatch[3], 10),
        month: parseInt(dmyMatch[2], 10) - 1, // 0-indexed
      };
    }

    // Fallback with Date object
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return {
        year: d.getFullYear(),
        month: d.getMonth(),
      };
    }

    return null;
  };

  useEffect(() => {
    const loadExpenses = async () => {
      try {
        const data = await getDbExpenses(true);
        setExpenses(data || []);
      } catch (error) {
        console.error('Error loading expenses in summary:', error);
      } finally {
        setLoading(false);
      }
    };
    loadExpenses();
  }, []);

  // Multi-Month Rollup Calculation (Months 1 to 12 for selectedYear)
  const monthlyRollupData = useMemo(() => {
    const activeYear = selectedYear !== -1 ? selectedYear : new Date().getFullYear();
    const result = [];

    for (let m = 0; m < 12; m++) {
      // Month bookings
      const mBookings = bookings.filter((b: any) => {
        if (b.status === 'deleted') return false;
        if (!CONFIRMED_STATUSES.includes(b.status)) return false;
        const parsed = parseDateYearMonth(b.checkIn);
        if (!parsed) return false;
        if (parsed.month !== m || parsed.year !== activeYear) return false;

        const u = units.find((unit: any) => unit.id === b.apartmentId);
        if (isAkoura) {
          return u?.branch === 3 || String(b.apartmentId).startsWith('p-s') || u?.branch === 8 || String(b.apartmentId).startsWith('roof-s');
        }
        if (isMohsen) {
          return ((u?.branch === 1 || u?.branch === 2 || !u?.branch) && (String(b.apartmentId).startsWith('b1-s') || String(b.apartmentId).startsWith('b2-s'))) || u?.branch === 7 || String(b.apartmentId).startsWith('elite-s');
        }
        return true;
      });

      // Month expenses
      const mExpenses = expenses.filter((e: any) => {
        if (!e.date) return false;
        const parsed = parseDateYearMonth(e.date);
        if (!parsed) return false;
        if (parsed.month !== m || parsed.year !== activeYear) return false;

        if (isAkoura) {
          return Number(e.branch) === 3 || String(e.unitId || '').startsWith('p-s') || Number(e.branch) === 8 || String(e.unitId || '').startsWith('roof-s');
        }
        if (isMohsen) {
          const b = parseInt(e.branch) || 12;
          return b === 1 || b === 2 || b === 12 || b === 7;
        }
        return true;
      });

      const rev = mBookings.reduce((acc, b) => acc + (Number(b.totalAmount) || 0) - (Number(b.commission) || 0), 0);
      const exp = mExpenses.reduce((acc, e) => isApprovedExpenseRecord(e) ? acc + (Number(e.amount) || 0) : acc, 0);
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

  // Filter bookings: only confirmed, matching month/year
  const filteredBookings = useMemo(() => {
    const activeYear = selectedYear !== -1 ? selectedYear : new Date().getFullYear();
    return bookings.filter((b: any) => {
      if (b.status === 'deleted') return false;
      if (!CONFIRMED_STATUSES.includes(b.status)) return false;

      const parsed = parseDateYearMonth(b.checkIn);
      if (!parsed) return false;
      if (parsed.year !== activeYear) return false;
      if (selectedMonth !== -1 && parsed.month !== selectedMonth) return false;

      const u = units.find((unit: any) => unit.id === b.apartmentId);
      if (isAkoura) {
        return u?.branch === 3 || String(b.apartmentId).startsWith('p-s');
      }
      if (isMohsen) {
        return (u?.branch === 1 || u?.branch === 2 || !u?.branch) && (String(b.apartmentId).startsWith('b1-s') || String(b.apartmentId).startsWith('b2-s'));
      }
      return true;
    });
  }, [bookings, units, selectedMonth, selectedYear, isAkoura, isMohsen]);

  // Filter expenses by selected month/year
  const filteredExpenses = useMemo(() => {
    const activeYear = selectedYear !== -1 ? selectedYear : new Date().getFullYear();
    return expenses.filter((e: any) => {
      if (!e.date) return false;
      const parsed = parseDateYearMonth(e.date);
      if (!parsed) return false;
      if (parsed.year !== activeYear) return false;
      if (selectedMonth !== -1 && parsed.month !== selectedMonth) return false;

      if (isAkoura) {
        return Number(e.branch) === 3 || String(e.unitId || '').startsWith('p-s');
      }
      if (isMohsen) {
        const b = parseInt(e.branch) || 12;
        return b === 1 || b === 2 || b === 12;
      }
      return true;
    });
  }, [expenses, selectedMonth, selectedYear, isAkoura, isMohsen]);

  // ── Calculation Helper (Mazar Roof 36 merged into Mazar 3) ──
  const calculateEntityData = (entityKey: 'mazar12' | 'mazar3' | 'mazar-elite' | 'mazar-marina' | 'apt-1' | 'apt-2' | 'apt-3') => {
    const entityBookings = filteredBookings.filter((b: any) => {
      const u = units.find((unit: any) => unit.id === b.apartmentId);
      if (entityKey === 'mazar-elite') {
        return u?.branch === 7 || String(b.apartmentId || '').startsWith('elite-s');
      }
      if (entityKey === 'mazar-marina') {
        return u?.branch === 9 || String(b.apartmentId || '').startsWith('marina-s');
      }
      if (entityKey === 'mazar12') {
        const isStudioId = String(b.apartmentId || '').startsWith('b1-s') || String(b.apartmentId || '').startsWith('b2-s');
        return isStudioId || (u?.type === 'studio' && (u?.branch === 1 || u?.branch === 2 || u?.branch === 12 || !u?.branch));
      }
      if (entityKey === 'mazar3') {
        return u?.branch === 3 || String(b.apartmentId).startsWith('p-s') || u?.branch === 8 || String(b.apartmentId || '').startsWith('roof-s');
      }
      return b.apartmentId === entityKey;
    });

    const entityExpensesList = filteredExpenses.filter((e: any) => {
      const b = parseInt(e.branch) || 12;
      const isM3 = b === 3 || String(e.unitId || '').startsWith('p-s') || b === 8 || String(e.unitId || '').startsWith('roof-s');
      const isElite = b === 7 || String(e.unitId || '').startsWith('elite-s');
      const isMarina = b === 9 || String(e.unitId || '').startsWith('marina-s');
      if (entityKey === 'mazar-elite') return isElite;
      if (entityKey === 'mazar-marina') return isMarina;
      if (entityKey === 'mazar3') return isM3;
      if (entityKey === 'mazar12') {
        return !isM3 && !isElite && !isMarina && (b === 1 || b === 2 || b === 12 || !e.branch);
      }
      if (entityKey === 'apt-1') return b === 4;
      if (entityKey === 'apt-2') return b === 5;
      if (entityKey === 'apt-3') return b === 6;
      return false;
    });

    const revenue = entityBookings.reduce(
      (acc, b) => acc + ((Number(b.totalAmount) || 0) - (Number(b.commission) || 0)),
      0
    );

    const expensesAmount = entityExpensesList.reduce((acc, e) => {
      return isApprovedExpenseRecord(e) ? acc + (Number(e.amount) || 0) : acc;
    }, 0);

    return {
      revenue,
      expenses: expensesAmount,
      netProfit: revenue - expensesAmount
    };
  };

  const mazar12Data = useMemo(() => calculateEntityData('mazar12'), [filteredBookings, filteredExpenses, units]);
  const mazar3Data = useMemo(() => calculateEntityData('mazar3'), [filteredBookings, filteredExpenses, units]);
  const mazarEliteData = useMemo(() => calculateEntityData('mazar-elite'), [filteredBookings, filteredExpenses, units]);
  const mazarMarinaData = useMemo(() => calculateEntityData('mazar-marina'), [filteredBookings, filteredExpenses, units]);
  const apt1Data = useMemo(() => calculateEntityData('apt-1'), [filteredBookings, filteredExpenses, units]);
  const apt2Data = useMemo(() => calculateEntityData('apt-2'), [filteredBookings, filteredExpenses, units]);
  const apt3Data = useMemo(() => calculateEntityData('apt-3'), [filteredBookings, filteredExpenses, units]);

  // Grand Totals
  const totalRevenue = useMemo(() => {
    if (isAkoura) return mazar3Data.revenue;
    if (isMohsen) return mazar12Data.revenue + mazarEliteData.revenue;
    return mazar12Data.revenue + mazar3Data.revenue + mazarEliteData.revenue + (SHOW_MAZAR_MARINA ? mazarMarinaData.revenue : 0) + apt1Data.revenue + apt2Data.revenue + apt3Data.revenue;
  }, [isAkoura, isMohsen, mazar12Data, mazar3Data, mazarEliteData, mazarMarinaData, apt1Data, apt2Data, apt3Data]);

  const totalExpenses = useMemo(() => {
    if (isAkoura) return mazar3Data.expenses;
    if (isMohsen) return mazar12Data.expenses + mazarEliteData.expenses;
    return mazar12Data.expenses + mazar3Data.expenses + mazarEliteData.expenses + (SHOW_MAZAR_MARINA ? mazarMarinaData.expenses : 0) + apt1Data.expenses + apt2Data.expenses + apt3Data.expenses;
  }, [isAkoura, isMohsen, mazar12Data, mazar3Data, mazarEliteData, mazarMarinaData, apt1Data, apt2Data, apt3Data]);

  const netProfit = totalRevenue - totalExpenses;

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="space-y-6 animate-fade-in" dir="rtl">
      {/* Compact Header, Zoom Controls & Selectors */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-black text-[#2A2723] tracking-tight">
            كشف المصروفات والأداء التفصيلي
          </h2>
          <div className="flex items-center gap-2 mt-1">
             <span className="w-2 h-2 rounded-full bg-[#C1A68D] animate-pulse"></span>
             <p className="text-gray-500 font-bold text-[11px]">
               ملخص التحصيل والمصاريف لشهر {selectedMonth !== -1 ? MONTHS_AR[selectedMonth] : MONTHS_AR[new Date().getMonth()]} {selectedYear !== -1 ? selectedYear : new Date().getFullYear()}
             </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Zoom Controls */}
          <div className="flex items-center gap-1 bg-white px-2 py-1.5 rounded-xl border border-[#EAE4D9] shadow-xs">
            <button
              type="button"
              onClick={() => setSummaryZoom(z => Math.max(70, z - 10))}
              className="p-1.5 rounded-lg hover:bg-[#FDFBF7] text-[#2A2723] transition-colors cursor-pointer"
              title="تصغير (Zoom Out)"
            >
              <ZoomOut size={14} />
            </button>
            <span className="text-[11px] font-black text-[#7A7061] min-w-[38px] text-center">{summaryZoom}%</span>
            <button
              type="button"
              onClick={() => setSummaryZoom(z => Math.min(130, z + 10))}
              className="p-1.5 rounded-lg hover:bg-[#FDFBF7] text-[#2A2723] transition-colors cursor-pointer"
              title="تكبير (Zoom In)"
            >
              <ZoomIn size={14} />
            </button>
            {summaryZoom !== 100 && (
              <button
                type="button"
                onClick={() => setSummaryZoom(100)}
                className="p-1.5 rounded-lg hover:bg-[#FDFBF7] text-[#C1A68D] transition-colors cursor-pointer"
                title="إعادة الحجم الطبيعي"
              >
                <RotateCcw size={13} />
              </button>
            )}
          </div>

          <div className="flex gap-2 bg-white p-1.5 rounded-xl border border-[#EAE4D9]/50 shadow-xs">
            <select value={selectedMonth} onChange={e => setSelectedMonth(Number(e.target.value))}
              className="bg-[#FDFBF7] border border-[#EAE4D9] rounded-lg px-3 py-1.5 text-xs font-black outline-none cursor-pointer">
              {MONTHS_AR.map((m, i) => <option key={i} value={i}>{m}</option>)}
            </select>
            <select value={selectedYear} onChange={e => setSelectedYear(Number(e.target.value))}
              className="bg-[#FDFBF7] border border-[#EAE4D9] rounded-lg px-3 py-1.5 text-xs font-black outline-none cursor-pointer">
              {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Zoomable Expenses & Breakdown Container */}
      <div
        className="space-y-5 transition-all duration-200"
        style={{ zoom: summaryZoom !== 100 ? summaryZoom / 100 : undefined }}
      >
        {/* Compact KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-green-100 shadow-sm relative overflow-hidden">
            <p className="text-[11px] font-black text-green-600 uppercase tracking-wider mb-1.5">صافي إيرادات الحجوزات (بعد العمولات)</p>
            <div className="text-2xl font-black text-[#2A2723]">{totalRevenue.toLocaleString()} <small className="text-xs">ج.م</small></div>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-red-100 shadow-sm relative overflow-hidden">
            <p className="text-[11px] font-black text-red-600 uppercase tracking-wider mb-1.5">إجمالي المصروفات التشغيلية</p>
            <div className="text-2xl font-black text-[#2A2723]">{totalExpenses.toLocaleString()} <small className="text-xs">ج.م</small></div>
          </div>

          <div className="bg-[#2A2723] p-5 rounded-2xl shadow-md relative overflow-hidden border border-white/5">
            <p className="text-[11px] font-black text-[#C1A68D] uppercase tracking-wider mb-1.5">صافي الربح النهائي (الخزينة)</p>
            <div className="text-2xl font-black text-white">{netProfit.toLocaleString()} <small className="text-xs">ج.م</small></div>
          </div>
        </div>

        {/* Compact Breakdown Table */}
        <div className="bg-white rounded-3xl border border-[#EAE4D9]/60 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EAE4D9]/50 bg-[#FDFBF7]/50">
            <h3 className="text-sm md:text-base font-black text-[#2A2723] flex items-center gap-2">
              <span>📊</span> كشف الحساب التفصيلي للتحصيل والمصاريف لشهر {MONTHS_AR[selectedMonth !== -1 ? selectedMonth : new Date().getMonth()]}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="bg-[#2A2723] text-white text-[11px] font-black uppercase tracking-wider">
                  <th className="px-5 py-3.5 border-l border-white/10 text-center">القسم / الفرع</th>
                  <th className="px-5 py-3.5 border-l border-white/10 text-center">صافي الإيرادات (ج.م)</th>
                  <th className="px-5 py-3.5 border-l border-white/10 text-center">المصروفات التشغيلية (ج.م)</th>
                  <th className="px-5 py-3.5 text-center">صافي الربح (ج.م)</th>
                </tr>
              </thead>
              <tbody className="text-xs md:text-sm font-bold divide-y divide-[#EAE4D9]/30 text-center">
                {isMohsen ? (
                  <>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">مزار 1 و 2</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazar12Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazar12Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazar12Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazar12Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">★ Mazar Elite (31 - 35)</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazarEliteData.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazarEliteData.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazarEliteData.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazarEliteData.netProfit.toLocaleString()}
                      </td>
                    </tr>
                  </>
                ) : !isAkoura ? (
                  <>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">مزار 1 و 2</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazar12Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazar12Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazar12Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazar12Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">مزار 3 + رووف (أكورا)</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazar3Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazar3Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazar3Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazar3Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">★ Mazar Elite (31 - 35)</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazarEliteData.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazarEliteData.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazarEliteData.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazarEliteData.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    {SHOW_MAZAR_MARINA && (
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">★ Mazar Marina (37 - 40)</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{mazarMarinaData.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{mazarMarinaData.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${mazarMarinaData.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {mazarMarinaData.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    )}
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">شقة فندقية 1</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{apt1Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{apt1Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${apt1Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {apt1Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">شقة فندقية 2</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{apt2Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{apt2Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${apt2Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {apt2Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                    <tr className="hover:bg-[#FDFBF7] transition-colors">
                      <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">شقة فندقية 3</td>
                      <td className="px-5 py-3.5 text-green-600 font-black">{apt3Data.revenue.toLocaleString()}</td>
                      <td className="px-5 py-3.5 text-red-600 font-black">-{apt3Data.expenses.toLocaleString()}</td>
                      <td className={`px-5 py-3.5 font-black ${apt3Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                        {apt3Data.netProfit.toLocaleString()}
                      </td>
                    </tr>
                  </>
                ) : (
                  <tr className="hover:bg-[#FDFBF7] transition-colors">
                    <td className="px-5 py-3.5 bg-[#FDFBF7]/40 font-black text-right">مزار 3 + رووف (أكورا)</td>
                    <td className="px-5 py-3.5 text-green-600 font-black">{mazar3Data.revenue.toLocaleString()}</td>
                    <td className="px-5 py-3.5 text-red-600 font-black">-{mazar3Data.expenses.toLocaleString()}</td>
                    <td className={`px-5 py-3.5 font-black ${mazar3Data.netProfit >= 0 ? 'text-green-700' : 'text-red-500'}`}>
                      {mazar3Data.netProfit.toLocaleString()}
                    </td>
                  </tr>
                )}
                <tr className="bg-yellow-50/60">
                  <td className="px-5 py-4 text-sm md:text-base font-black border-t-2 border-[#2A2723] text-right">الإجمالي الشامل (Grand Total)</td>
                  <td className="px-5 py-4 text-sm md:text-base font-black text-green-700 border-t-2 border-[#2A2723]">{totalRevenue.toLocaleString()}</td>
                  <td className="px-5 py-4 text-sm md:text-base font-black text-red-600 border-t-2 border-[#2A2723]">-{totalExpenses.toLocaleString()}</td>
                  <td className="px-5 py-4 text-base md:text-lg font-black text-[#2A2723] border-t-2 border-[#2A2723]">{netProfit.toLocaleString()} ج.م</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MULTI-MONTH SUMMARY ROLLUP (المقارنة بين الشهور — آخر حاجة خالص) */}
      <div className="bg-[#1F1C18] p-6 rounded-3xl border border-white/10 shadow-xl space-y-5 text-white">
        <div className="flex items-center justify-between flex-wrap gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#C1A68D]/20 border border-[#C1A68D]/30 flex items-center justify-center text-[#C1A68D]">
              <TrendingUp size={18} />
            </div>
            <div>
              <h3 className="text-base md:text-lg font-black text-white">المقارنة بين الشهور لعام {selectedYear !== -1 ? selectedYear : currentYear}</h3>
              <p className="text-[11px] text-gray-400 font-bold">عرض ومقارنة الأداء المالي للشهور بالتسلسل</p>
            </div>
          </div>

          <button
            onClick={() => setShowMultiMonthRollup(!showMultiMonthRollup)}
            className="flex items-center gap-2 bg-white/10 hover:bg-white/20 text-white text-xs font-black px-3.5 py-2 rounded-xl transition-all"
          >
            <span>{showMultiMonthRollup ? 'إخفاء المقارنة' : 'إظهار المقارنة'}</span>
            {showMultiMonthRollup ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          </button>
        </div>

        {showMultiMonthRollup && (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 animate-fade-in">
            {monthlyRollupData.map((m) => {
              const isCurrent = m.monthIndex === selectedMonth;
              return (
                <div
                  key={m.monthIndex}
                  onClick={() => setSelectedMonth(m.monthIndex)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${
                    isCurrent
                      ? 'bg-[#C1A68D] border-white text-white shadow-lg ring-2 ring-white/40'
                      : m.hasData
                      ? 'bg-[#2A2723] border-white/10 hover:border-[#C1A68D]'
                      : 'bg-black/30 border-white/5 opacity-50 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-black text-xs">{m.monthName} ({m.monthIndex + 1})</span>
                    {isCurrent && <span className="bg-white/20 text-white text-[9px] font-black px-2 py-0.5 rounded-full">المحدد</span>}
                  </div>

                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between items-center text-emerald-300">
                      <span className="opacity-70 text-[10px]">الإيرادات:</span>
                      <span className="font-black">{m.revenue.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center text-rose-300">
                      <span className="opacity-70 text-[10px]">المصروفات:</span>
                      <span className="font-black">-{m.expenses.toLocaleString()}</span>
                    </div>
                    <div className="border-t border-white/10 pt-1 flex justify-between items-center font-black">
                      <span className="opacity-70 text-[10px]">الصافي:</span>
                      <span className={m.netProfit >= 0 ? 'text-green-300' : 'text-rose-400'}>
                        {m.netProfit.toLocaleString()} ج.م
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
