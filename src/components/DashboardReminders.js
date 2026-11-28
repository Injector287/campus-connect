'use client';
/**
 * Reminder hooks and portal UI for upcoming/overdue fee dues and library book returns.
 */
import { useMemo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import useSWR from 'swr';
import { fetcher } from '@/utils/fetcher';
import { resolveDueDate } from '@/utils/dueDateHelper';

function parseDateStr(dateStr) {
  if (!dateStr || dateStr.trim() === '-' || dateStr.trim() === '') return null;
  
  const cleanStr = dateStr.trim().replace(/[\/\s]+/g, '-');
  const parts = cleanStr.split('-');
  if (parts.length < 3) return null;
  
  let dd = parseInt(parts[0], 10);
  let mm = parts[1];
  let yyyy = parseInt(parts[2].length === 2 ? `20${parts[2]}` : parts[2], 10); 
  
  if (isNaN(parseInt(mm, 10))) {
    const months = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };
    mm = months[mm.substring(0,3).toLowerCase()];
  } else {
    mm = parseInt(mm, 10) - 1;
  }
  
  if (isNaN(dd) || mm === undefined || isNaN(yyyy)) return null;
  
  return new Date(yyyy, mm, dd);
}

export function useReminders() {
    const { data: financeData } = useSWR('/api/finance', fetcher, { revalidateOnFocus: false });
    const { data: libraryData } = useSWR('/api/library', fetcher, { revalidateOnFocus: false });
    
    return useMemo(() => {
        const newReminders = [];
        if (!financeData && !libraryData) return newReminders;

        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        
        // 1. Finance Dues
        if (financeData && financeData.due && financeData.due.status === 'has_dues' && Array.isArray(financeData.due.data)) {
            financeData.due.data.forEach((dueItem, idx) => {
                const resolvedDueDate = resolveDueDate(dueItem.category, dueItem.dueDate);
                const dueDate = parseDateStr(resolvedDueDate);
                let isUrgent = false;
                
                if (dueDate) {
                    const diffTime = dueDate.getTime() - today.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    if (diffDays <= 3) isUrgent = true; 
                }
                
                const amount = dueItem.balance || dueItem.dueAmount || '0';
                newReminders.push({
                    id: `finance-${idx}`,
                    type: 'finance',
                    href: '/dashboard/finance',
                    title: `Fee Due: ${dueItem.category}`,
                    subtitle: `Amount: ₹${amount}`,
                    dateText: resolvedDueDate ? `Due by ${resolvedDueDate}` : 'Pending Due',
                    isUrgent: isUrgent || !dueDate,
                    icon: (
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <rect x="2" y="5" width="20" height="14" rx="2"></rect>
                            <line x1="2" y1="10" x2="22" y2="10"></line>
                        </svg>
                    )
                });
            });
        }
        
        // 2. Library Books
        if (libraryData && Array.isArray(libraryData.booksInHand)) {
            libraryData.booksInHand.forEach((book, idx) => {
                const dueDate = parseDateStr(book.dueDate);
                if (dueDate) {
                    const diffTime = dueDate.getTime() - today.getTime();
                    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                    
                    if (diffDays <= 2) {
                        const isOverdue = diffDays < 0;
                        newReminders.push({
                            id: `library-${idx}`,
                            type: 'library',
                            href: '/dashboard/library',
                            title: `Return Book: ${book.title}`,
                            subtitle: '', // Removed accession number as requested
                            dateText: isOverdue ? `Overdue by ${Math.abs(diffDays)} days` : (diffDays === 0 ? 'Due Today' : `Due in ${diffDays} days`),
                            isUrgent: isOverdue || diffDays === 0,
                            icon: (
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"></path>
                                </svg>
                            )
                        });
                    }
                }
            });
        }
        
        return newReminders;
    }, [financeData, libraryData]);
}

export default function DashboardReminders({ isOpen, onClose }) {
    const reminders = useReminders();

    if (!isOpen || typeof document === 'undefined') return null;

    return createPortal(
        <div
            onClick={onClose}
            style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.72)',
                backdropFilter: 'blur(6px)',
                zIndex: 9999,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '1rem',
                animation: 'modalFadeIn 0.18s ease-out'
            }}
        >
            <style>{`
                @keyframes modalFadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes modalPopIn {
                    from { opacity: 0; transform: scale(0.94) translateY(8px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }
            `}</style>
            <div
                onClick={(e) => e.stopPropagation()}
                style={{
                    width: '100%',
                    maxWidth: '400px',
                    maxHeight: '75vh',
                    background: 'linear-gradient(160deg, rgba(30, 41, 59, 0.98), rgba(15, 23, 42, 0.98))',
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    borderRadius: '20px',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    animation: 'modalPopIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
                }}
            >
                <div style={{
                    padding: '1rem 1.25rem',
                    borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700', color: 'white' }}>
                            Pending Reminders
                        </h3>
                        <span style={{
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            padding: '0.15rem 0.5rem',
                            borderRadius: '999px',
                            background: 'rgba(255, 255, 255, 0.1)',
                            color: 'rgba(255, 255, 255, 0.85)'
                        }}>
                            {reminders.length}
                        </span>
                    </div>
                    <button
                        onClick={onClose}
                        aria-label="Close reminders"
                        style={{
                            background: 'rgba(255, 255, 255, 0.08)',
                            border: 'none',
                            color: 'rgba(255, 255, 255, 0.7)',
                            width: '30px',
                            height: '30px',
                            borderRadius: '50%',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '1.1rem',
                            lineHeight: 1
                        }}
                    >
                        ×
                    </button>
                </div>

                <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
                    {reminders.length === 0 ? (
                        <div style={{ padding: '2rem 1.25rem', textAlign: 'center', color: 'rgba(255, 255, 255, 0.6)', fontSize: '0.9rem' }}>
                            <div style={{ color: '#4ade80', fontWeight: '700', fontSize: '1rem', marginBottom: '0.35rem' }}>All Clear!</div>
                            No pending fee or library reminders.
                        </div>
                    ) : (
                        reminders.map((r, i) => (
                            <Link
                                key={r.id}
                                href={r.href || (r.type === 'finance' ? '/dashboard/finance' : '/dashboard/library')}
                                onClick={onClose}
                                style={{
                                    textDecoration: 'none',
                                    padding: '1rem 1.25rem',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '0.85rem',
                                    borderBottom: i < reminders.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                                    background: r.isUrgent ? 'rgba(239, 68, 68, 0.06)' : 'transparent',
                                    transition: 'background 0.15s ease'
                                }}
                            >
                                <div style={{
                                    width: '38px', height: '38px', flexShrink: 0,
                                    background: r.type === 'finance' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                                    color: r.type === 'finance' ? '#f59e0b' : '#ef4444',
                                    borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}>
                                    {r.icon}
                                </div>

                                <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.2rem', flexWrap: 'wrap' }}>
                                        <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: '600', color: 'rgba(255,255,255,0.95)' }}>{r.title}</h4>
                                        {r.isUrgent && (
                                            <span style={{
                                                background: '#ef4444', color: 'white', fontSize: '0.6rem',
                                                padding: '1px 5px', borderRadius: '4px', fontWeight: 'bold', textTransform: 'uppercase'
                                            }}>
                                                Urgent
                                            </span>
                                        )}
                                    </div>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', fontSize: '0.78rem' }}>
                                        {r.subtitle && <span style={{ color: 'rgba(255,255,255,0.55)' }}>{r.subtitle}</span>}
                                        <span style={{ color: r.type === 'finance' ? '#fbbf24' : '#fca5a5', fontWeight: '600' }}>{r.dateText}</span>
                                    </div>
                                </div>

                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="2" style={{ flexShrink: 0 }}>
                                    <path d="M9 18l6-6-6-6"/>
                                </svg>
                            </Link>
                        ))
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
}
