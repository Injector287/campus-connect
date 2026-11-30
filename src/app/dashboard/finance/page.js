'use client'

/**
 * Finance & Fees Page (`/dashboard/finance`).
 * Displays pending fee dues (with resolved calendar due dates), paid fee history,
 * and online payment acknowledgements with printable receipt support.
 */
import { useState, useEffect } from 'react'
import useSWR from 'swr'
import { useRouter } from 'next/navigation'
import { fetcher } from '@/utils/fetcher'
import { useTabState } from '@/hooks/useTabState'
import SkeletonPage from '@/components/SkeletonPage';
import { resolveDueDate } from '@/utils/dueDateHelper';

export default function FinancePage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useTabState('tab', 'due')
  const [slideDirection, setSlideDirection] = useState('')
  const [isMobile, setIsMobile] = useState(false)
  const [downloadingReceipt, setDownloadingReceipt] = useState(null)
  
  const handleDownloadReceipt = async (e, ackUrl, receiptNo) => {
    e.preventDefault();
    setDownloadingReceipt(receiptNo);
    
    try {
        const iframe = document.createElement('iframe');
        iframe.style.display = 'none';
        iframe.src = `/api/finance/receipt?url=${encodeURIComponent(ackUrl)}`;
        document.body.appendChild(iframe);
        
        // Wait a bit for the iframe to load and trigger its own onload print event
        setTimeout(() => {
            setDownloadingReceipt(null);
            // We leave the iframe in the DOM so the print dialog stays functional,
            // or remove it after a longer delay (e.g., 10 minutes).
            setTimeout(() => {
                if (document.body.contains(iframe)) {
                    document.body.removeChild(iframe);
                }
            }, 600000); 
        }, 3000);
    } catch (err) {
        console.error(err);
        alert(`Error opening receipt: ${err.message}`);
        setDownloadingReceipt(null);
    }
  }

  useEffect(() => {
      const handleResize = () => setIsMobile(window.innerWidth <= 768)
      handleResize()
      window.addEventListener('resize', handleResize)
      return () => window.removeEventListener('resize', handleResize)
  }, [])

  const { data: json, error, isLoading } = useSWR('/api/finance', fetcher)

  useEffect(() => {
    if (error && error.status === 401) {
      router.push('/')
    }
  }, [error, router])

  if (error) {
    if (error.status === 401) {
      return null
    }
    return (
      <main className="main-container">
        <div className="glass-panel" style={{ textAlign: 'center' }}>
           <h2 className="text-gradient">Oops!</h2>
           <p style={{ marginTop: '1rem' }}>{error.message || 'A network error occurred.'}</p>
           <button onClick={() => window.location.reload()} className="btn-secondary" style={{ marginTop: '2rem' }}>Retry</button>
        </div>
      </main>
    )
  }

  if (isLoading && !json) {
    return <SkeletonPage />;
  }

  if (!json) return null

  const { due = {}, history = [], transactions = [] } = json || {}

  const renderDue = () => {
    if (due.status === 'no_dues' || !due.data || due.data.length === 0) {
      return (
        <div className="glass-panel" style={{ padding: '3rem 1.5rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(74, 222, 128, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.5rem' }}>
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12"></polyline>
                </svg>
            </div>
            <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'white', marginBottom: '0.5rem' }}>All Clear!</h2>
            <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '0.95rem', maxWidth: '300px' }}>You have no pending fees to pay. Great job staying on top of your finances!</p>
        </div>
      )
    }

    return (
      <>
      <style>{`
        .mobile-view { display: none; }
        .desktop-view { display: block; }
        @media (max-width: 768px) {
            .mobile-view { display: block; }
            .desktop-view { display: none; }
        }
      `}</style>

      {/* Desktop View */}
      <div className="desktop-view glass-panel" style={{ padding: '0', overflow: 'hidden', marginBottom: '2rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <th style={{ width: '30%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fee Type</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Semester</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Due Date</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>Due Amount</th>
                      <th style={{ width: '10%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>Balance</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Action</th>
                  </tr>
              </thead>
              <tbody>
                  {due.data.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: idx === due.data.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s' }}
                          onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                          onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                          <td style={{ padding: '1.25rem' }}>
                              <span style={{ fontWeight: '700', color: 'white', fontSize: '0.95rem' }}>{item.category}</span>
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                              {item.academicYear}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                              {resolveDueDate(item.category, item.dueDate)}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'right', fontWeight: '800', color: '#ef4444' }}>
                              ₹{item.dueAmount}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'right', fontWeight: '800', color: '#facc15' }}>
                              {item.balance ? `₹${item.balance}` : '-'}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center' }}>
                              <button 
                                onClick={() => window.open('/api/finance/pay', '_blank')}
                                className="btn-primary" 
                                style={{ padding: '0.5rem 1rem', borderRadius: '6px', fontSize: '0.85rem' }}
                              >
                                Pay Now
                              </button>
                          </td>
                      </tr>
                  ))}
              </tbody>
          </table>
      </div>

      {/* Mobile View */}
      <div className="mobile-view" style={{ width: '100%', flexDirection: 'column' }}>
      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden', width: '100%' }}>
        {due.data.map((item, idx) => {
          const resolvedDue = resolveDueDate(item.category, item.dueDate);
          return (
            <div key={idx} style={{
              padding: '1.25rem',
              borderBottom: idx === due.data.length - 1 ? 'none' : '1px solid var(--glass-border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', minWidth: 0 }}>
                  <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'white', margin: 0 }}>{item.category}</h3>
                  <span style={{ fontSize: '0.68rem', fontWeight: '600', color: 'var(--primary)', background: 'rgba(59, 130, 246, 0.14)', padding: '0.12rem 0.45rem', borderRadius: '6px' }}>
                    Sem {item.academicYear}
                  </span>
                </div>
                <div style={{ fontSize: '1.2rem', fontWeight: '800', color: '#ef4444', flexShrink: 0 }}>₹{item.dueAmount}</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Due Date</div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'rgba(255,255,255,0.9)', marginTop: '0.1rem' }}>{resolvedDue || '-'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Balance</div>
                    <div style={{ fontSize: '0.82rem', fontWeight: '600', color: '#facc15', marginTop: '0.1rem' }}>{item.balance ? `₹${item.balance}` : '-'}</div>
                  </div>
                </div>
                <button
                  onClick={() => window.open('/api/finance/pay', '_blank')}
                  className="btn-primary"
                  style={{ padding: '0.45rem 1rem', borderRadius: '8px', fontSize: '0.8rem', flexShrink: 0 }}
                >
                  Pay Now
                </button>
              </div>
            </div>
          );
        })}
      </div>
      </div>
      </>
    )
  }

  const renderHistory = () => {
    if (!history || history.length === 0) {
       return <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>No payment history found.</div>
    }

    const sortedHistory = [...history]
        .filter(item => item.receiptNo || item.receiptAmount || item.receiptDate)
        .sort((a, b) => {
        const parseDate = (dStr) => {
            if (!dStr) return 0;
            const parts = dStr.split(/[-./]/);
            if (parts.length === 3 && parts[2].length === 4) {
               return new Date(parts[2], parts[1]-1, parts[0]).getTime();
            }
            return new Date(dStr).getTime() || 0;
        };
        return parseDate(b.receiptDate) - parseDate(a.receiptDate);
    });

    return (
      <>
      <style>{`
        .mobile-view { display: none; }
        .desktop-view { display: block; }
        @media (max-width: 768px) {
            .mobile-view { display: block; }
            .desktop-view { display: none; }
        }
      `}</style>

      {/* Desktop View */}
      <div className="desktop-view glass-panel" style={{ padding: '0', overflow: 'hidden', marginBottom: '2rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <th style={{ width: '35%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fee Type</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Semester</th>
                      <th style={{ width: '20%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Receipt No</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Date</th>
                      <th style={{ width: '15%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>Amount</th>
                  </tr>
              </thead>
              <tbody>
                  {sortedHistory.map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: idx === sortedHistory.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s' }}
                          onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                          onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                      >
                          <td style={{ padding: '1.25rem' }}>
                              <span style={{ fontWeight: '700', color: 'white', fontSize: '0.95rem' }}>{item.category}</span>
                              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', marginTop: '0.25rem' }}>{item.paymentMode}</div>
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                              {item.academicYear}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                              {item.receiptNo}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                              {item.receiptDate}
                          </td>
                          <td style={{ padding: '1.25rem', textAlign: 'right', fontWeight: '800', color: '#4ade80' }}>
                              ₹{item.receiptAmount}
                          </td>
                      </tr>
                  ))}
              </tbody>
          </table>
      </div>

      {/* Mobile View */}
      <div className="mobile-view" style={{ width: '100%', flexDirection: 'column' }}>
      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden', width: '100%' }}>
        {sortedHistory.map((item, idx) => (
          <div key={idx} style={{
            padding: '1.35rem 1.35rem',
            borderBottom: idx === sortedHistory.length - 1 ? 'none' : '1px solid var(--glass-border)',
            display: 'flex',
            flexDirection: 'column',
            gap: '1rem'
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', minWidth: 0 }}>
                <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'white', margin: 0 }}>{item.category}</h3>
                <span style={{ fontSize: '0.68rem', fontWeight: '600', color: 'rgba(255,255,255,0.6)', background: 'rgba(255,255,255,0.08)', padding: '0.12rem 0.45rem', borderRadius: '6px' }}>
                  {item.academicYear}
                </span>
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: '800', color: '#4ade80', flexShrink: 0 }}>
                ₹{item.receiptAmount}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
              <div>
                <div style={{ fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Date</div>
                <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'rgba(255,255,255,0.9)', marginTop: '0.22rem', whiteSpace: 'nowrap' }}>{item.receiptDate || '-'}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Mode</div>
                <div style={{ fontSize: '0.82rem', fontWeight: '600', color: 'rgba(255,255,255,0.9)', marginTop: '0.22rem', whiteSpace: 'nowrap' }}>{item.paymentMode || '-'}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.64rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Receipt No</div>
                <div style={{ fontSize: '0.8rem', fontWeight: '600', color: 'rgba(255,255,255,0.9)', marginTop: '0.22rem', whiteSpace: 'nowrap' }}>{item.receiptNo || '-'}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
      </div>
      </>
    )
  }

  const renderTransactions = () => {
    if (!transactions || transactions.length === 0) {
       return <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>No online transactions found.</div>
    }

    return (
      <>
      {/* Desktop Table View (matches Paid tab) */}
      <div className="desktop-view glass-panel" style={{ padding: '0', overflow: 'hidden', marginBottom: '2rem' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <th style={{ width: '24%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Fee Type</th>
                      <th style={{ width: '12%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Date</th>
                      <th style={{ width: '16%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Mode</th>
                      <th style={{ width: '16%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Receipt No</th>
                      <th style={{ width: '18%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Status</th>
                      <th style={{ width: '14%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'right' }}>Amount</th>
                  </tr>
              </thead>
              <tbody>
                  {transactions.map((tx, idx) => {
                      const isApproved = tx.status && tx.status.toLowerCase().includes('approved');
                      const statusColor = isApproved ? '#4ade80' : '#ef4444';
                      const bgLight = isApproved ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)';
                      return (
                          <tr key={idx} style={{ borderBottom: idx === transactions.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s' }}
                              onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                              onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                          >
                              <td style={{ padding: '1.25rem' }}>
                                  <span style={{ fontWeight: '700', color: 'white', fontSize: '0.95rem' }}>{tx.feeType}</span>
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)', whiteSpace: 'nowrap' }}>
                                  {tx.receiptDate || '-'}
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                                  {tx.paymentMode || '-'}
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '500', color: 'rgba(255,255,255,0.8)' }}>
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.35rem' }}>
                                      <span>{tx.receiptNo || '-'}</span>
                                      {tx.ackUrl && (
                                          <a
                                              href="#"
                                              onClick={(e) => handleDownloadReceipt(e, tx.ackUrl, tx.receiptNo)}
                                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.6rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '6px', textDecoration: 'none', cursor: downloadingReceipt === tx.receiptNo ? 'wait' : 'pointer' }}
                                          >
                                              {downloadingReceipt === tx.receiptNo ? 'Generating...' : 'Receipt'}
                                          </a>
                                      )}
                                  </div>
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'center' }}>
                                  <span style={{
                                      display: 'inline-block',
                                      fontSize: '0.68rem', fontWeight: '700', textTransform: 'uppercase',
                                      color: statusColor, background: bgLight, padding: '0.25rem 0.55rem', borderRadius: '6px'
                                  }}>
                                      {tx.status || '-'}
                                  </span>
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'right', fontWeight: '800', color: 'white', whiteSpace: 'nowrap' }}>
                                  ₹{tx.amount}
                              </td>
                          </tr>
                      );
                  })}
              </tbody>
          </table>
      </div>

      {/* Mobile View (unchanged) */}
      <div className="mobile-view" style={{ width: '100%', flexDirection: 'column' }}>
      <div className="glass-panel" style={{ padding: '0', overflow: 'hidden', width: '100%' }}>
        {transactions.map((tx, idx) => {
          const isApproved = tx.status && tx.status.toLowerCase().includes('approved');
          const statusColor = isApproved ? '#4ade80' : '#ef4444';
          const bgLight = isApproved ? 'rgba(74, 222, 128, 0.1)' : 'rgba(239, 68, 68, 0.1)';

          return (
            <div key={idx} style={{ 
              display: 'flex', flexDirection: 'column', 
              padding: '1.25rem', 
              borderBottom: idx === transactions.length - 1 ? 'none' : '1px solid var(--glass-border)' 
            }}>
              <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', justifyContent: 'space-between', alignItems: isMobile ? 'flex-start' : 'center', gap: isMobile ? '1rem' : '0' }}>
                <div style={{ flex: 1, paddingRight: isMobile ? '0' : '1rem', width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem', flexWrap: 'wrap' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'white', margin: 0 }}>{tx.feeType}</h3>
                        <span style={{ 
                            fontSize: '0.65rem', fontWeight: '700', textTransform: 'uppercase', 
                            color: statusColor, background: bgLight, padding: '0.15rem 0.4rem', borderRadius: '4px' 
                        }}>
                            {tx.status}
                        </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: isMobile ? 'space-between' : 'flex-start', alignItems: 'flex-start', gap: isMobile ? '0.75rem' : '1.5rem', marginTop: '0.45rem' }}>
                        <div>
                            <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Date</div>
                            <div style={{ fontSize: '0.78rem', fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: '0.1rem', whiteSpace: 'nowrap' }}>{tx.receiptDate || '-'}</div>
                        </div>
                        <div>
                            <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Mode</div>
                            <div style={{ fontSize: '0.78rem', fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: '0.1rem', whiteSpace: 'nowrap' }}>{tx.paymentMode || '-'}</div>
                        </div>
                        <div style={{ textAlign: isMobile ? 'right' : 'left' }}>
                            <div style={{ fontSize: '0.62rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(255,255,255,0.45)' }}>Ref No</div>
                            <div style={{ fontSize: '0.76rem', fontWeight: '600', color: 'rgba(255,255,255,0.85)', marginTop: '0.1rem', whiteSpace: 'nowrap' }}>{tx.receiptNo || '-'}</div>
                        </div>
                    </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: isMobile ? 'space-between' : 'flex-end', width: isMobile ? '100%' : 'auto', gap: '1rem' }}>
                    {tx.ackUrl && (
                      <a 
                        href="#"
                        onClick={(e) => handleDownloadReceipt(e, tx.ackUrl, tx.receiptNo)}
                        style={{ width: 'fit-content', fontSize: '0.75rem', padding: '0.4rem 0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(255,255,255,0.05)', color: 'white', border: '1px solid var(--glass-border)', borderRadius: '6px', textDecoration: 'none', transition: 'background 0.2s', cursor: downloadingReceipt === tx.receiptNo ? 'wait' : 'pointer' }}
                        onMouseEnter={(e) => { if (downloadingReceipt !== tx.receiptNo) e.currentTarget.style.background = 'rgba(255,255,255,0.1)' }}
                        onMouseLeave={(e) => { if (downloadingReceipt !== tx.receiptNo) e.currentTarget.style.background = 'rgba(255,255,255,0.05)' }}
                      >
                        {downloadingReceipt === tx.receiptNo ? (
                            <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px', borderTopColor: 'rgba(255,255,255,0.5)' }}></div>
                        ) : (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                              <polyline points="14 2 14 8 20 8"></polyline>
                              <line x1="16" y1="13" x2="8" y2="13"></line>
                              <line x1="16" y1="17" x2="8" y2="17"></line>
                              <polyline points="10 9 9 9 8 9"></polyline>
                            </svg>
                        )}
                        {downloadingReceipt === tx.receiptNo ? 'Generating...' : 'Receipt'}
                      </a>
                    )}
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'white', textAlign: 'right', width: isMobile ? 'auto' : '110px', flexShrink: 0 }}>
                        ₹{tx.amount}
                    </div>
                </div>
              </div>
            </div>
          )
        })}
      </div>
      </div>
      </>
    )
  }

  return (
    <main className="main-container animate-slide-up" style={{ justifyContent: 'flex-start', minHeight: '101vh' }}>
      
      {/* Desktop Header & Tabs */}
      <div className="desktop-view" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1 className="text-gradient" style={{ fontSize: '2rem', margin: 0 }}>Finance</h1>
        <div style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', background: 'rgba(0,0,0,0.2)', padding: '0.35rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.05)', width: 'fit-content' }}>
            <div style={{
                position: 'absolute', top: '0.35rem', bottom: '0.35rem',
                left: '0.35rem',
                transform: activeTab === 'due' ? 'translateX(0)' : activeTab === 'history' ? 'translateX(100%)' : 'translateX(200%)',
                width: 'calc((100% - 0.7rem) / 3)',
                background: 'var(--primary)', borderRadius: '10px',
                transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                willChange: 'transform'
            }} />
            <button 
                onClick={() => { setSlideDirection('left'); setActiveTab('due'); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 1rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'due' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
            >
                Due
            </button>
            <button 
                onClick={() => { setSlideDirection(activeTab === 'due' ? 'right' : 'left'); setActiveTab('history'); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 1rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'history' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
            >
                Paid
            </button>
            <button 
                onClick={() => { setSlideDirection('right'); setActiveTab('transactions'); }}
                style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 1rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'transactions' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
            >
                Transactions
            </button>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="mobile-view" style={{ marginBottom: '1.5rem' }}>
        <h1 className="text-gradient" style={{ fontSize: '2rem', margin: 0 }}>Finance</h1>
      </div>
      
      {/* Mobile Tabs */}
      <div className="mobile-view" style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', background: 'rgba(0,0,0,0.2)', padding: '0.35rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '1.5rem', width: '100%' }}>
          <div style={{
              position: 'absolute', top: '0.35rem', bottom: '0.35rem',
              left: '0.35rem',
              transform: activeTab === 'due' ? 'translateX(0)' : activeTab === 'history' ? 'translateX(100%)' : 'translateX(200%)',
              width: 'calc((100% - 0.7rem) / 3)',
              background: 'var(--primary)', borderRadius: '10px',
              transition: 'transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              willChange: 'transform'
          }} />
          <button 
              onClick={() => { setSlideDirection('left'); setActiveTab('due'); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 0', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'due' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
          >
              Due
          </button>
          <button 
              onClick={() => { setSlideDirection(activeTab === 'due' ? 'right' : 'left'); setActiveTab('history'); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 0', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'history' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
          >
              Paid
          </button>
          <button 
              onClick={() => { setSlideDirection('right'); setActiveTab('transactions'); }}
              style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 1, padding: '0.5rem 0', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'transactions' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem', outline: 'none', WebkitTapHighlightColor: 'transparent', userSelect: 'none' }}
          >
              Transactions
          </button>
      </div>

      <div key={activeTab} className={slideDirection ? (slideDirection === 'left' ? 'animate-slide-left' : 'animate-slide-right') : ''}>
          {activeTab === 'due' && renderDue()}
          {activeTab === 'history' && renderHistory()}
          {activeTab === 'transactions' && renderTransactions()}
      </div>
      
    </main>
  )
}
