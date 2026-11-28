'use client'

/**
 * Attendance Page (`/dashboard/attendance`).
 * Features three URL-synced tabs: Hour-Wise daily grid, Subject-Wise breakdown,
 * and an interactive Attendance Tracker / "What-If" projection calculator.
 */
import { useState, useEffect } from 'react';
import useSWR from 'swr';
import { useTabState } from '@/hooks/useTabState';
import { useRouter } from 'next/navigation';
import { fetcher } from '@/utils/fetcher';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';
import SkeletonPage from '@/components/SkeletonPage';
import { getSemesterAttendanceWindow, computeOverallProjection } from '@/utils/attendanceTracker';

const formatSubjectName = (name) => {
    if (!name) return '';
    const romanNumerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
    return name.toLowerCase().split(' ').map(word => {
        const upperWord = word.toUpperCase();
        // Keep roman numerals uppercase, otherwise capitalize first letter
        if (romanNumerals.includes(upperWord)) return upperWord;
        return word.charAt(0).toUpperCase() + word.slice(1);
    }).join(' ');
};

export default function DashboardPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useTabState('tab', 'hourWise') // 'hourWise', 'subjectWise', 'tracker'
  const [slideDirection, setSlideDirection] = useState('');

  // Attendance Tracker state
  const [targetPct, setTargetPct] = useState(80);
  const [simUnit, setSimUnit] = useState('days'); // 'days' | 'hours'
  const [simMissHours, setSimMissHours] = useState(0);
  const [simAttendHours, setSimAttendHours] = useState(0);
  const [watchedSubjects, setWatchedSubjects] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('erp_watched_subjects');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [showAddWatch, setShowAddWatch] = useState(false);
  const [watchCode, setWatchCode] = useState('');
  const [watchTarget, setWatchTarget] = useState(80);
  
  // Detect if the page was hard reloaded (e.g. native pull-to-refresh or F5)
  const isReload = typeof window !== 'undefined' && 
                   window.performance && 
                   window.performance.getEntriesByType("navigation").length > 0 && 
                   window.performance.getEntriesByType("navigation")[0].type === 'reload';
                   
  const apiUrl = isReload ? '/api/dashboard?force=true' : '/api/dashboard';
  const { data: json, error, isLoading } = useSWR(apiUrl, fetcher)
  const { data: announcements } = useSWR('/api/announcements', fetcher)

  const [liveMins, setLiveMins] = useState(null);
  const [liveCooldown, setLiveCooldown] = useState(null);

  useEffect(() => {
    if (json) {
      setTimeout(() => {
          setLiveMins(json.lastSyncMinutesAgo);
          setLiveCooldown(json.cooldownRemaining);
      }, 0);
      
      const interval = setInterval(() => {
        setLiveMins(prev => (prev !== undefined && prev !== null) ? prev + 1 : prev);
        setLiveCooldown(prev => (prev && prev > 0) ? Math.max(0, prev - 1) : prev);
      }, 60000); // tick every minute

      return () => clearInterval(interval);
    }
  }, [json]);

  useEffect(() => {
    if (error && error.status === 401) {
      router.push('/?error=401')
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

  const data = json
  if (!data) return null



  const { stats = {}, allDays = [], subjectWise = [], outreachData = null, hasODColumn = false } = data || {};
  
  const getStatusColor = (status) => {
    if (status === 'P') return '#4db8ff'; // vibrant blue
    if (status === 'A') return '#f59f00'; // vibrant orange
    if (status === 'ML' || status === 'OD') return '#4caf50'; // green
    if (status === 'CL') return '#c0ca33';
    if (status === 'DA' || status === 'LA') return '#e11d48'; 
    return 'transparent'; // empty or other
  }

  // Data for PieChart mapping to the ERP colors
  const pieData = [
    { name: 'Present', value: stats.hrsPresent, fill: '#4ab4c4' },
    { name: 'Absent', value: stats.hrsAbsent, fill: '#f2a632' },
    { name: 'CL', value: stats.hrsCL, fill: '#c0ca33' },
    { name: 'ML', value: stats.hrsML, fill: '#5e9973' },
    { name: 'OD', value: stats.hrsOD, fill: '#8a9b5f' },
    { name: 'DA', value: stats.hrsDA, fill: '#8f9218' },
    { name: 'LA', value: stats.hrsLA, fill: '#8f2e62' }
  ].filter(item => item.value > 0);

  // Group by month
  const groupedDays = allDays.reduce((acc, day) => {
      // day.date format is like "15-Jul-2026"
      const parts = day.date.split('-');
      if (parts.length === 3) {
          const monthYear = `${parts[1]} ${parts[2]}`;
          if (!acc[monthYear]) acc[monthYear] = [];
          acc[monthYear].push(day);
      } else {
          if (!acc['Other']) acc['Other'] = [];
          acc['Other'].push(day);
      }
      return acc;
  }, {});

  // Custom label for Pie chart slices to match the ERP reference exactly
  const renderCustomizedLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }) => {
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * Math.PI / 180);
    const y = cy + radius * Math.sin(-midAngle * Math.PI / 180);
  
    return (
      <text x={x} y={y} fill="white" textAnchor="middle" dominantBaseline="central" fontSize={14} fontWeight={600} opacity={0.9}>
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    );
  };

  const renderHourWise = () => {
    const totalConducted = [stats.hrsPresent, stats.hrsAbsent, stats.hrsCL, stats.hrsML, stats.hrsOD, stats.hrsDA, stats.hrsLA].reduce((a, b) => a + (b || 0), 0);
    const currentPresent = (stats.hrsPresent || 0) + (stats.hrsML || 0) + (stats.hrsOD || 0);
    const currentPercentage = totalConducted > 0 ? (currentPresent / totalConducted) * 100 : 0;

    return (
    <div className="responsive-split">
      {/* Pie Chart Card */}
      <div className="glass-panel left-panel-sticky" style={{ padding: '1rem', textAlign: 'center', marginBottom: '2rem' }}>
         <h2 style={{ fontSize: '1.25rem', marginBottom: '0.5rem', color: 'rgba(255,255,255,0.9)' }}>Attendance Breakdown</h2>
         <div style={{ width: '100%', height: 280 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie 
                  data={pieData} 
                  dataKey="value" 
                  nameKey="name" 
                  cx="50%" 
                  cy="50%" 
                  outerRadius={100} 
                  labelLine={false}
                  label={renderCustomizedLabel}
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.fill} />
                  ))}
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.95)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }} 
                  itemStyle={{ color: '#fff', fontWeight: '500' }} 
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '0.875rem' }} />
              </PieChart>
            </ResponsiveContainer>
         </div>
         <div style={{ marginTop: '0.5rem' }}>
            <h2 style={{ fontSize: '2.5rem', fontWeight: '700' }}>{currentPercentage.toFixed(1)}%</h2>
            <p style={{ color: 'rgba(255,255,255,0.5)', fontSize: '0.875rem' }}>Effective Attendance</p>
         </div>

         <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center', marginTop: '1.5rem' }}>
             <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '12px', padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: '70px' }}>
                 <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#4ab4c4' }}>{stats.hrsPresent || 0}</span>
                 <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginTop: '0.25rem', letterSpacing: '0.05em' }}>Present</span>
             </div>
             <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '12px', padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: '70px' }}>
                 <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#f2a632' }}>{stats.hrsAbsent || 0}</span>
                 <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginTop: '0.25rem', letterSpacing: '0.05em' }}>Absent</span>
             </div>
             <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '12px', padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: '70px' }}>
                 <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#8a9b5f' }}>{stats.hrsOD || 0}</span>
                 <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginTop: '0.25rem', letterSpacing: '0.05em' }}>OD</span>
             </div>
             <div style={{ background: 'rgba(255,255,255,0.05)', borderRadius: '12px', padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, minWidth: '70px' }}>
                 <span style={{ fontSize: '1.25rem', fontWeight: 'bold', color: '#5e9973' }}>{stats.hrsML || 0}</span>
                 <span style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginTop: '0.25rem', letterSpacing: '0.05em' }}>ML</span>
             </div>
         </div>

         {/* 80% Attendance Goal Box */}
         {(() => {
             const reqClasses = Math.ceil((0.8 * totalConducted - currentPresent) / 0.2);
             const safeToMiss = Math.floor((currentPresent - 0.8 * totalConducted) / 0.8);
             
             const isDanger = currentPercentage < 80;
             const cardBg = isDanger ? 'linear-gradient(135deg, rgba(239, 68, 68, 0.1), rgba(220, 38, 38, 0.02))' : 'linear-gradient(135deg, rgba(74, 222, 128, 0.1), rgba(34, 197, 94, 0.02))';
             const borderColor = isDanger ? 'rgba(239, 68, 68, 0.2)' : 'rgba(74, 222, 128, 0.2)';
             const iconColor = isDanger ? '#ef4444' : '#4ade80';
             
             return (
                 <div style={{ 
                     marginTop: '2rem', 
                     padding: '1.25rem', 
                     background: cardBg, 
                     borderRadius: '16px', 
                     border: `1px solid ${borderColor}`,
                     textAlign: 'left',
                     boxShadow: `0 4px 20px ${isDanger ? 'rgba(239, 68, 68, 0.05)' : 'rgba(74, 222, 128, 0.05)'}`,
                     display: 'flex',
                     flexDirection: 'column',
                     gap: '1rem'
                 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{ 
                            width: '32px', height: '32px', 
                            borderRadius: '8px', 
                            background: isDanger ? 'rgba(239, 68, 68, 0.15)' : 'rgba(74, 222, 128, 0.15)',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            color: iconColor
                        }}>
                            {isDanger ? (
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
                            ) : (
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
                            )}
                        </div>
                        <h3 style={{ fontSize: '0.85rem', color: isDanger ? '#fca5a5' : '#86efac', textTransform: 'uppercase', margin: 0, letterSpacing: '0.05em', fontWeight: '700' }}>80% Attendance Goal</h3>
                    </div>
                    
                    <div>
                        {isDanger ? (
                            <p style={{ fontSize: '0.95rem', fontWeight: '500', color: 'rgba(255,255,255,0.9)', lineHeight: '1.5', margin: 0 }}>
                                You need to attend <span style={{ fontWeight: '800', color: '#ef4444', fontSize: '1.1rem' }}>{reqClasses > 0 ? reqClasses : 1}</span> more consecutive periods to reach the 80% minimum.
                            </p>
                        ) : (
                            <p style={{ fontSize: '0.95rem', fontWeight: '500', color: 'rgba(255,255,255,0.9)', lineHeight: '1.5', margin: 0 }}>
                                You are above 80%! You can afford to miss <span style={{ fontWeight: '800', color: '#4ade80', fontSize: '1.1rem' }}>{safeToMiss > 0 ? safeToMiss : 0}</span> periods.
                            </p>
                        )}
                    </div>
                    
                    {/* Progress Bar visualization towards 80% */}
                    <div style={{ width: '100%', height: '6px', background: 'rgba(0,0,0,0.3)', borderRadius: '3px', overflow: 'hidden', position: 'relative' }}>
                        <div style={{ width: `${Math.min(currentPercentage, 100)}%`, height: '100%', background: iconColor, borderRadius: '3px', transition: 'width 1s ease-out' }}></div>
                        {/* The 80% Marker line */}
                        <div style={{ position: 'absolute', left: '80%', top: 0, bottom: 0, width: '2px', background: 'rgba(255,255,255,0.5)', zIndex: 2 }}></div>
                    </div>
                 </div>
             );
         })()}

         {/* Outreach Progress Widget (if applicable) */}
         {outreachData && (
             <div style={{
                 marginTop: '2rem',
                 padding: '1.25rem',
                 background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.1), rgba(168, 85, 247, 0.02))',
                 borderRadius: '16px',
                 border: '1px solid rgba(168, 85, 247, 0.2)',
                 textAlign: 'left',
                 boxShadow: '0 4px 20px rgba(168, 85, 247, 0.05)',
                 display: 'flex',
                 flexDirection: 'column',
                 gap: '1rem'
             }}>
                 <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                     <div style={{
                         width: '32px', height: '32px',
                         borderRadius: '8px',
                         background: 'rgba(168, 85, 247, 0.15)',
                         display: 'flex', alignItems: 'center', justifyContent: 'center',
                         color: '#c084fc'
                     }}>
                         <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>
                     </div>
                     <div>
                         <h3 style={{ fontSize: '0.85rem', color: '#d8b4fe', textTransform: 'uppercase', margin: 0, letterSpacing: '0.05em', fontWeight: '700' }}>Outreach Progress</h3>
                         <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.6)' }}>{outreachData.team}</span>
                     </div>
                 </div>

                 <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '0.5rem' }}>
                     <div style={{ display: 'flex', flexDirection: 'column' }}>
                         <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.6)', letterSpacing: '0.05em', marginBottom: '0.25rem' }}>Hours Completed</span>
                         <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.25rem' }}>
                             <span style={{ fontSize: '2.5rem', fontWeight: '800', color: '#c084fc', lineHeight: 1 }}>{outreachData.present * 3}</span>
                             <span style={{ fontSize: '1.25rem', fontWeight: '600', color: 'rgba(255,255,255,0.4)' }}>/ 90</span>
                         </div>
                     </div>
                 </div>

                 <div style={{ width: '100%', height: '8px', background: 'rgba(0,0,0,0.3)', borderRadius: '4px', overflow: 'hidden' }}>
                     <div style={{ width: `${Math.min(((outreachData.present * 3) / 90) * 100, 100)}%`, height: '100%', background: 'linear-gradient(90deg, #c084fc, #a855f7)', borderRadius: '4px', transition: 'width 1s ease-out' }}></div>
                 </div>
             </div>
         )}
      </div>

      {/* Complete Attendance List Grouped by Month */}
      <div>
          
          {Object.entries(groupedDays).map(([month, days]) => (
            <div key={month} style={{ marginBottom: '2rem' }}>
               <h4 style={{ fontSize: '1.1rem', fontWeight: '600', color: 'var(--primary)', marginBottom: '0.75rem', paddingLeft: '0.5rem' }}>
                   {month}
               </h4>
               <div className="glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
                 {days.map((day, idx) => (
                   <div key={idx} style={{ 
                     display: 'flex', justifyContent: 'space-between', alignItems: 'center', 
                     padding: '1rem', 
                     borderBottom: idx === days.length - 1 ? 'none' : '1px solid var(--glass-border)' 
                   }}>
                     <div style={{ display: 'flex', flexDirection: 'column' }}>
                         <p style={{ fontSize: '1.25rem', fontWeight: '700', color: 'white' }}>{day.date.split('-')[0]}</p>
                         <p style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' }}>{day.date.split('-')[1]}</p>
                     </div>
                     <div style={{ display: 'flex', gap: '0.25rem' }}>
                       {day.hours.map((status, i) => (
                         <div key={i} style={{
                           width: '28px', height: '28px', 
                           borderRadius: '6px', 
                           background: getStatusColor(status), 
                           display: 'flex', alignItems: 'center', justifyContent: 'center',
                           fontSize: '0.75rem', fontWeight: '700', 
                           color: status === '-' ? 'rgba(255,255,255,0.2)' : '#fff',
                           border: status === '-' ? '1px solid rgba(255,255,255,0.1)' : 'none'
                         }}>
                           {status}
                         </div>
                       ))}
                     </div>
                   </div>
                 ))}
               </div>
            </div>
          ))}
      </div>
    </div>
    )
  }

  const renderSubjectWise = () => {
    if (!subjectWise || subjectWise.length === 0) {
        return <div style={{ padding: '2rem', textAlign: 'center', color: 'rgba(255,255,255,0.5)' }}>No subject wise data found.</div>
    }

    return (
      <>
      {/* Desktop Data Grid View */}
      <div className="desktop-view glass-panel" style={{ padding: '0', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
              <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                      <th style={{ width: '35%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Subject</th>
                      <th style={{ width: '10%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Total Hrs</th>
                      <th style={{ width: '10%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Present</th>
                      <th style={{ width: '8%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>Absent</th>
                      <th style={{ width: '8%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>ML</th>
                      {hasODColumn && <th style={{ width: '8%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em', textAlign: 'center' }}>OD</th>}
                      <th style={{ width: '25%', padding: '1.25rem', color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Progress</th>
                  </tr>
              </thead>
              <tbody>
                  {subjectWise.map((subj, idx) => {
                      const pct = parseFloat(subj.percentage);
                      const isDanger = pct < 75;
                      const pctColor = isDanger ? '#ef4444' : '#4ade80';

                      return (
                          <tr key={idx} style={{ borderBottom: idx === subjectWise.length - 1 ? 'none' : '1px solid rgba(255,255,255,0.05)', transition: 'background 0.2s', cursor: 'default' }}
                              onMouseOver={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.03)'}
                              onMouseOut={(e) => e.currentTarget.style.background = 'transparent'}
                          >
                              <td style={{ padding: '1.25rem' }}>
                                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                                      <span style={{ fontWeight: '700', color: 'white', fontSize: '0.95rem', marginBottom: '0.2rem' }}>{formatSubjectName(subj.desc)}</span>
                                      <span style={{ fontSize: '0.7rem', color: 'rgba(255,255,255,0.5)' }}>{subj.code}</span>
                                  </div>
                              </td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '600', color: 'rgba(255,255,255,0.9)' }}>{subj.total}</td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '600', color: '#4ade80' }}>{subj.present}</td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '600', color: '#ef4444' }}>{subj.absent}</td>
                              <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '600', color: '#facc15' }}>{subj.ml}</td>
                              {hasODColumn && <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '600', color: '#60a5fa' }}>{subj.od || 0}</td>}
                              <td style={{ padding: '1.25rem' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                      <div style={{ flex: 1, height: '6px', background: 'rgba(255,255,255,0.1)', borderRadius: '3px', overflow: 'hidden' }}>
                                          <div style={{ width: `${pct}%`, height: '100%', background: pctColor, borderRadius: '3px', transition: 'width 0.5s ease' }}></div>
                                      </div>
                                      <span style={{ fontWeight: '800', color: pctColor, fontSize: '1rem', minWidth: '60px', textAlign: 'right' }}>{subj.percentage}%</span>
                                  </div>
                              </td>
                          </tr>
                      );
                  })}
                  {/* Total Row */}
                  <tr style={{ background: 'rgba(255,255,255,0.05)', borderTop: '2px solid rgba(255,255,255,0.1)' }}>
                      <td style={{ padding: '1.25rem', fontWeight: '800', color: 'white', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total</td>
                      <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '800', color: 'white' }}>{subjectWise.reduce((sum, s) => sum + s.total, 0)}</td>
                      <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '800', color: '#4ade80' }}>{subjectWise.reduce((sum, s) => sum + s.present, 0)}</td>
                      <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '800', color: '#ef4444' }}>{subjectWise.reduce((sum, s) => sum + s.absent, 0)}</td>
                      <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '800', color: '#facc15' }}>{subjectWise.reduce((sum, s) => sum + s.ml, 0)}</td>
                      {hasODColumn && <td style={{ padding: '1.25rem', textAlign: 'center', fontWeight: '800', color: '#60a5fa' }}>{subjectWise.reduce((sum, s) => sum + (s.od || 0), 0)}</td>}
                      <td style={{ padding: '1.25rem' }}>
                          <div style={{ fontSize: '1.1rem', fontWeight: '800', color: 'white', textAlign: 'right' }}>
                              {(() => {
                                  const totalPresent = subjectWise.reduce((sum, s) => sum + s.present + s.ml + (s.od || 0), 0);
                                  const totalScheduled = subjectWise.reduce((sum, s) => sum + s.total, 0);
                                  return totalScheduled > 0 ? ((totalPresent / totalScheduled) * 100).toFixed(2) + '%' : '0.00%';
                              })()}
                          </div>
                      </td>
                  </tr>
              </tbody>
          </table>
      </div>

      {/* Mobile Cards View */}
      <div className="responsive-grid mobile-view">
        {subjectWise.map((subj, idx) => {
          const pct = parseFloat(subj.percentage);
          const isDanger = pct < 75;
          const pctColor = isDanger ? '#ef4444' : '#4ade80';

          return (
            <div key={idx} className="glass-panel" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem' }}>
                    <div style={{ flex: 1, paddingRight: '1rem' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: '700', color: 'white', lineHeight: '1.4', marginBottom: '0.25rem' }}>{formatSubjectName(subj.desc)}</h3>
                        <span style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>{subj.code}</span>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '1.5rem', fontWeight: '800', color: pctColor }}>
                            {subj.percentage}%
                        </div>
                    </div>
                </div>

                {/* Progress Bar */}
                <div style={{ width: '100%', height: '8px', background: 'rgba(255,255,255,0.1)', borderRadius: '4px', marginBottom: '1rem', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: pctColor, borderRadius: '4px', transition: 'width 0.5s ease' }}></div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(0,0,0,0.2)', padding: '0.75rem', borderRadius: '8px' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Total Hrs</div>
                        <div style={{ fontSize: '1rem', fontWeight: '600' }}>{subj.total}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Present</div>
                        <div style={{ fontSize: '1rem', fontWeight: '600', color: '#4ade80' }}>{subj.present}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Absent</div>
                        <div style={{ fontSize: '1rem', fontWeight: '600', color: '#ef4444' }}>{subj.absent}</div>
                    </div>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>ML</div>
                        <div style={{ fontSize: '1rem', fontWeight: '600', color: '#facc15' }}>{subj.ml}</div>
                    </div>
                    {hasODColumn && (
                        <div style={{ textAlign: 'center' }}>
                            <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>OD</div>
                            <div style={{ fontSize: '1rem', fontWeight: '600', color: '#60a5fa' }}>{subj.od || 0}</div>
                        </div>
                    )}
                </div>
            </div>
          )
        })}
        
        {/* Mobile Total Card */}
        <div className="glass-panel" style={{ padding: '1.25rem', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'white', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '1rem', textAlign: 'center' }}>Overall Total</h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', background: 'rgba(0,0,0,0.3)', padding: '1rem', borderRadius: '8px' }}>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Total</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: 'white' }}>{subjectWise.reduce((sum, s) => sum + s.total, 0)}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Present</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#4ade80' }}>{subjectWise.reduce((sum, s) => sum + s.present, 0)}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Absent</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#ef4444' }}>{subjectWise.reduce((sum, s) => sum + s.absent, 0)}</div>
                </div>
                <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>ML</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#facc15' }}>{subjectWise.reduce((sum, s) => sum + s.ml, 0)}</div>
                </div>
                {hasODColumn && (
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '0.65rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>OD</div>
                        <div style={{ fontSize: '1.25rem', fontWeight: '800', color: '#60a5fa' }}>{subjectWise.reduce((sum, s) => sum + (s.od || 0), 0)}</div>
                    </div>
                )}
            </div>
            <div style={{ textAlign: 'center', marginTop: '1rem', fontSize: '2rem', fontWeight: '800', color: 'white' }}>
                {(() => {
                    const totalPresent = subjectWise.reduce((sum, s) => sum + s.present + s.ml + (s.od || 0), 0);
                    const totalScheduled = subjectWise.reduce((sum, s) => sum + s.total, 0);
                    return totalScheduled > 0 ? ((totalPresent / totalScheduled) * 100).toFixed(2) + '%' : '0.00%';
                })()}
            </div>
        </div>
      </div>
      </>
    )
  }

  const renderTracker = () => {
    const totalConducted = [stats.hrsPresent, stats.hrsAbsent, stats.hrsCL, stats.hrsML, stats.hrsOD, stats.hrsDA, stats.hrsLA].reduce((a, b) => a + (b || 0), 0);
    const currentPresent = (stats.hrsPresent || 0) + (stats.hrsML || 0) + (stats.hrsOD || 0);
    const semWindow = getSemesterAttendanceWindow();

    const stepSize = simUnit === 'days' ? 5 : 1;

    const proj = computeOverallProjection({
      currentPresent,
      currentTotal: totalConducted,
      remainingWorkingDays: semWindow.remainingWorkingDays,
      targetPct,
      simMissHours,
      simAttendHours
    });

    const saveWatched = (next) => {
      setWatchedSubjects(next);
      try {
        localStorage.setItem('erp_watched_subjects', JSON.stringify(next));
      } catch {}
    };

    const handleAddWatched = (e) => {
      e.preventDefault();
      const subj = subjectWise.find(s => s.code === watchCode);
      if (!subj) return;
      const pct = Math.min(99, Math.max(1, Number(watchTarget) || 75));
      const next = [...watchedSubjects.filter(w => w.code !== subj.code), { code: subj.code, desc: subj.desc, targetPct: pct }];
      saveWatched(next);
      setShowAddWatch(false);
      setWatchCode('');
    };

    const handleRemoveWatched = (code) => {
      saveWatched(watchedSubjects.filter(w => w.code !== code));
    };

    const eodMissDays = Math.floor(proj.eodMissableHours / 5);
    const eodMissRemHrs = proj.eodMissableHours % 5;
    const completedWorkingDays = Math.max(0, semWindow.totalWorkingDays - semWindow.remainingWorkingDays);
    const semProgressPct = semWindow.totalWorkingDays > 0 ? Math.min(100, (completedWorkingDays / semWindow.totalWorkingDays) * 100) : 0;

    const getZoneMeta = (pct) => {
      if (pct >= 80) return { color: '#4ade80', label: 'Safe (No Fine)' };
      if (pct >= 65) return { color: '#facc15', label: 'Fine Zone (< 80%)' };
      return { color: '#ef4444', label: 'Exam Barred (< 65%)' };
    };

    const currentZone = getZoneMeta(proj.currentPct);
    const immZone = getZoneMeta(proj.immPct);
    const eodZone = getZoneMeta(proj.eodPct);

    const milestones = [
      { pct: 65, tag: 'Exam Min' },
      { pct: 80, tag: 'No Fine' },
      { pct: 85, tag: 'Safe' }
    ].map(({ pct, tag }) => {
      const m = computeOverallProjection({
        currentPresent,
        currentTotal: totalConducted,
        remainingWorkingDays: semWindow.remainingWorkingDays,
        targetPct: pct
      });
      return {
        pct,
        tag,
        reachable: m.isTargetReachable,
        days: Math.floor(m.eodMissableHours / 5),
        remHrs: m.eodMissableHours % 5,
        hrs: m.eodMissableHours,
        maxPct: m.maxPossiblePct
      };
    });

    return (
      <div className="tracker-grid">
        <style>{`
          .tracker-grid {
            display: grid;
            grid-template-columns: 1fr;
            gap: 1.25rem;
            width: 100%;
          }
          .tracker-left, .tracker-right-col {
            display: flex;
            flex-direction: column;
            gap: 1.25rem;
            min-width: 0;
          }
          @media (max-width: 768px) {
            .tracker-current-stat {
              width: 100%;
              text-align: center !important;
            }
          }
          @media (min-width: 900px) {
            .tracker-grid {
              grid-template-columns: 1.35fr 1fr;
              align-items: start;
            }
          }
        `}</style>
        <div className="tracker-left">
        {/* Target Selector & Semester Window Info */}
        <div className="glass-panel" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.5)' }}>
                {semWindow.label}
              </div>
              <div style={{ fontSize: '1.05rem', color: 'white', fontWeight: '700', marginTop: '0.15rem' }}>
                {semWindow.remainingWorkingDays} working days left
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: 'rgba(0,0,0,0.25)', padding: '0.25rem', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.06)' }}>
              {[65, 80, 85].map(pct => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setTargetPct(pct)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '8px',
                    border: 'none',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    background: targetPct === pct ? 'var(--primary)' : 'transparent',
                    color: targetPct === pct ? 'white' : 'rgba(255,255,255,0.6)'
                  }}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          {/* Semester Progress Bar */}
          {semWindow.totalWorkingDays > 0 && (
            <div style={{ marginBottom: '1.1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', marginBottom: '0.35rem' }}>
                <span>Semester Progress</span>
                <span>{completedWorkingDays} / {semWindow.totalWorkingDays} working days ({semProgressPct.toFixed(0)}%)</span>
              </div>
              <div style={{ width: '100%', height: '6px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', overflow: 'hidden' }}>
                <div style={{ width: `${semProgressPct}%`, height: '100%', background: 'linear-gradient(90deg, #3b82f6, #60a5fa)', borderRadius: '999px', transition: 'width 0.4s ease' }} />
              </div>
            </div>
          )}

          {/* One-line Verdict */}
          <div style={{
            padding: '1.1rem 1.25rem',
            borderRadius: '14px',
            background: proj.isTargetReachable
              ? 'linear-gradient(135deg, rgba(74, 222, 128, 0.12), rgba(34, 197, 94, 0.03))'
              : 'linear-gradient(135deg, rgba(239, 68, 68, 0.14), rgba(220, 38, 38, 0.03))',
            border: `1px solid ${proj.isTargetReachable ? 'rgba(74, 222, 128, 0.25)' : 'rgba(239, 68, 68, 0.3)'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ flex: '1 1 220px' }}>
              {proj.isTargetReachable ? (
                <div style={{ fontSize: '1.05rem', fontWeight: '600', color: 'white', lineHeight: 1.4 }}>
                  You can miss{' '}
                  <span style={{ color: '#4ade80', fontWeight: '800' }}>
                    {eodMissDays} {eodMissDays === 1 ? 'day' : 'days'}{eodMissRemHrs > 0 ? ` ${eodMissRemHrs}h` : ''}
                  </span>{' '}
                  ({proj.eodMissableHours} hrs) and finish ≥ {targetPct}%.
                </div>
              ) : (
                <div style={{ fontSize: '1.05rem', fontWeight: '600', color: 'white', lineHeight: 1.4 }}>
                  <span style={{ color: '#ef4444', fontWeight: '800' }}>{targetPct}% is out of reach</span> this semester — max possible is{' '}
                  <span style={{ color: '#facc15', fontWeight: '800' }}>{proj.maxPossiblePct.toFixed(1)}%</span>.
                </div>
              )}
              <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)', marginTop: '0.35rem' }}>
                {proj.currentPct >= targetPct
                  ? `Right now: ${proj.safeToMissNow} hrs buffer (${proj.currentPct.toFixed(1)}%)`
                  : `Right now: attend next ${proj.needToAttendNow} hrs to hit ${targetPct}% (${proj.currentPct.toFixed(1)}%)`}
              </div>
            </div>
            <div className="tracker-current-stat" style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontSize: '0.68rem', textTransform: 'uppercase', letterSpacing: '0.06em', color: 'rgba(255,255,255,0.5)' }}>Current</div>
              <div style={{ fontSize: '1.75rem', fontWeight: '800', color: currentZone.color, lineHeight: 1.1 }}>
                {proj.currentPct.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Simple +/- Simulator */}
        <div className="glass-panel" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: 'white' }}>What-If Simulator</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {(simMissHours > 0 || simAttendHours > 0) && (
                <button
                  type="button"
                  onClick={() => { setSimMissHours(0); setSimAttendHours(0); }}
                  style={{ background: 'rgba(255,255,255,0.08)', border: 'none', color: 'rgba(255,255,255,0.8)', padding: '0.3rem 0.65rem', borderRadius: '8px', fontSize: '0.75rem', fontWeight: '600', cursor: 'pointer' }}
                >
                  Reset
                </button>
              )}
              <div style={{ display: 'flex', background: 'rgba(0,0,0,0.25)', padding: '0.2rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                {['days', 'hours'].map(u => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setSimUnit(u)}
                    style={{
                      padding: '0.25rem 0.6rem',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.75rem',
                      fontWeight: '600',
                      textTransform: 'capitalize',
                      cursor: 'pointer',
                      background: simUnit === u ? 'rgba(255,255,255,0.14)' : 'transparent',
                      color: simUnit === u ? 'white' : 'rgba(255,255,255,0.5)'
                    }}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
            {/* Miss stepper */}
            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '0.85rem 1rem', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', fontWeight: '600' }}>If I Miss</div>
                <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)' }}>
                  {simUnit === 'days' ? `${simMissHours} hrs` : `${(simMissHours / 5).toFixed(1)} days`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <button type="button" onClick={() => setSimMissHours(v => Math.max(0, v - stepSize))} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.05)', color: 'white', fontSize: '1.1rem', cursor: 'pointer' }}>−</button>
                <span style={{ minWidth: '28px', textAlign: 'center', fontWeight: '800', fontSize: '1.05rem', color: '#ef4444' }}>
                  {simUnit === 'days' ? (simMissHours % 5 === 0 ? simMissHours / 5 : (simMissHours / 5).toFixed(1)) : simMissHours}
                </span>
                <button type="button" onClick={() => setSimMissHours(v => v + stepSize)} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.05)', color: 'white', fontSize: '1.1rem', cursor: 'pointer' }}>+</button>
              </div>
            </div>

            {/* Attend stepper */}
            <div style={{ background: 'rgba(0,0,0,0.2)', padding: '0.85rem 1rem', borderRadius: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', fontWeight: '600' }}>If I Attend</div>
                <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.4)' }}>
                  {simUnit === 'days' ? `${simAttendHours} hrs` : `${(simAttendHours / 5).toFixed(1)} days`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <button type="button" onClick={() => setSimAttendHours(v => Math.max(0, v - stepSize))} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.05)', color: 'white', fontSize: '1.1rem', cursor: 'pointer' }}>−</button>
                <span style={{ minWidth: '28px', textAlign: 'center', fontWeight: '800', fontSize: '1.05rem', color: '#4ade80' }}>
                  {simUnit === 'days' ? (simAttendHours % 5 === 0 ? simAttendHours / 5 : (simAttendHours / 5).toFixed(1)) : simAttendHours}
                </span>
                <button type="button" onClick={() => setSimAttendHours(v => v + stepSize)} style={{ width: '32px', height: '32px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: 'rgba(255,255,255,0.05)', color: 'white', fontSize: '1.1rem', cursor: 'pointer' }}>+</button>
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '0.95rem', borderRadius: '12px', textAlign: 'center' }}>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>Right Now</div>
              <div style={{ fontSize: '1.65rem', fontWeight: '800', color: immZone.color }}>
                {proj.immPct.toFixed(1)}%
              </div>
              <div style={{ position: 'relative', width: '100%', height: '5px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', margin: '0.5rem 0 0.4rem', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, proj.immPct)}%`, height: '100%', background: immZone.color, borderRadius: '999px', transition: 'width 0.3s ease' }} />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)' }}>{proj.immPresent} / {proj.immTotal} hrs</div>
            </div>
            <div style={{ background: 'rgba(255,255,255,0.04)', padding: '0.95rem', borderRadius: '12px', textAlign: 'center' }}>
              <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'rgba(255,255,255,0.5)', marginBottom: '0.25rem' }}>End of Sem</div>
              <div style={{ fontSize: '1.65rem', fontWeight: '800', color: eodZone.color }}>
                {proj.eodPct.toFixed(1)}%
              </div>
              <div style={{ fontSize: '0.7rem', fontWeight: '700', color: eodZone.color, marginTop: '0.1rem' }}>{eodZone.label}</div>
              <div style={{ position: 'relative', width: '100%', height: '5px', background: 'rgba(255,255,255,0.08)', borderRadius: '999px', margin: '0.5rem 0 0.4rem', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, proj.eodPct)}%`, height: '100%', background: eodZone.color, borderRadius: '999px', transition: 'width 0.3s ease' }} />
              </div>
              <div style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.45)' }}>if you attend the rest</div>
            </div>
          </div>
        </div>
        </div>

        {/* Right Column: Target Milestones + Watched Subjects */}
        <div className="tracker-right-col">
          {/* Leave Budget by Target */}
          <div className="glass-panel" style={{ padding: '1.35rem' }}>
            <div style={{ marginBottom: '0.85rem' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: 'white' }}>Leave Budget by Goal</h3>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>How many days you can miss for each target</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.6rem' }}>
              {milestones.map(m => {
                const isSelected = targetPct === m.pct;
                return (
                  <button
                    key={m.pct}
                    type="button"
                    onClick={() => setTargetPct(m.pct)}
                    style={{
                      padding: '0.8rem 0.5rem',
                      borderRadius: '12px',
                      border: isSelected ? '1px solid rgba(59, 130, 246, 0.7)' : '1px solid rgba(255,255,255,0.07)',
                      background: isSelected ? 'rgba(59, 130, 246, 0.14)' : 'rgba(0,0,0,0.2)',
                      cursor: 'pointer',
                      textAlign: 'center',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', fontWeight: '700', color: isSelected ? '#93c5fd' : 'rgba(255,255,255,0.55)' }}>
                      {m.pct}% • {m.tag}
                    </div>
                    <div style={{ fontSize: '1.15rem', fontWeight: '800', color: m.reachable ? '#4ade80' : '#ef4444', marginTop: '0.25rem' }}>
                      {m.reachable ? `${m.days}d${m.remHrs > 0 ? ` ${m.remHrs}h` : ''}` : 'N/A'}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: 'rgba(255,255,255,0.45)', marginTop: '0.15rem' }}>
                      {m.reachable ? `${m.hrs} hrs` : `Max ${m.maxPct.toFixed(0)}%`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Watched Subjects */}
          <div className="glass-panel" style={{ padding: '1.35rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: '700', color: 'white' }}>Watched Subjects</h3>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>Optional — only for subjects with strict rules</div>
            </div>
            {subjectWise.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAddWatch(v => !v)}
                style={{ background: 'rgba(59, 130, 246, 0.2)', border: '1px solid rgba(59, 130, 246, 0.4)', color: '#93c5fd', padding: '0.4rem 0.75rem', borderRadius: '8px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}
              >
                {showAddWatch ? 'Cancel' : '+ Track Subject'}
              </button>
            )}
          </div>

          {!showAddWatch && watchedSubjects.length === 0 && (
            <div style={{ padding: '1.25rem 1rem', borderRadius: '12px', background: 'rgba(0,0,0,0.18)', border: '1px dashed rgba(255,255,255,0.1)', textAlign: 'center', fontSize: '0.8rem', color: 'rgba(255,255,255,0.45)' }}>
              No subjects tracked yet. Add one if a professor or course enforces its own minimum %.
            </div>
          )}

          {showAddWatch && (
            <form onSubmit={handleAddWatched} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem', background: 'rgba(0,0,0,0.2)', padding: '0.75rem', borderRadius: '10px' }}>
              <select
                value={watchCode}
                onChange={(e) => setWatchCode(e.target.value)}
                required
                style={{ flex: '1 1 180px', padding: '0.5rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: '#111827', color: 'white', fontSize: '0.85rem' }}
              >
                <option value="">Select subject...</option>
                {subjectWise.map(s => (
                  <option key={s.code} value={s.code}>{formatSubjectName(s.desc)}</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                max="99"
                value={watchTarget}
                onChange={(e) => setWatchTarget(e.target.value)}
                placeholder="Min %"
                style={{ width: '80px', padding: '0.5rem', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.15)', background: '#111827', color: 'white', fontSize: '0.85rem', textAlign: 'center' }}
              />
              <button type="submit" style={{ padding: '0.5rem 0.9rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', fontWeight: '700', fontSize: '0.85rem', cursor: 'pointer' }}>
                Add
              </button>
            </form>
          )}

          {watchedSubjects.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {watchedSubjects.map(w => {
                const live = subjectWise.find(s => s.code === w.code);
                if (!live) return null;
                const attended = (live.present || 0) + (live.ml || 0) + (live.od || 0);
                const total = live.total || 0;
                const pct = total > 0 ? (attended / total) * 100 : 100;
                const t = w.targetPct / 100;
                const canMiss = pct >= w.targetPct && t > 0 ? Math.max(0, Math.floor((attended - t * total) / t)) : 0;
                const needHrs = pct < w.targetPct && t < 1 ? Math.max(0, Math.ceil((t * total - attended) / (1 - t))) : 0;
                const ok = pct >= w.targetPct;

                return (
                  <div key={w.code} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 0.9rem', background: 'rgba(0,0,0,0.2)', borderRadius: '10px', border: `1px solid ${ok ? 'rgba(74, 222, 128, 0.2)' : 'rgba(239, 68, 68, 0.25)'}` }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: '600', color: 'white', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{formatSubjectName(live.desc)}</div>
                      <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.5)' }}>
                        Current: <strong style={{ color: ok ? '#4ade80' : '#ef4444' }}>{pct.toFixed(1)}%</strong> • Target: {w.targetPct}%
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
                      <span style={{
                        fontSize: '0.75rem',
                        fontWeight: '700',
                        padding: '0.25rem 0.55rem',
                        borderRadius: '999px',
                        background: ok ? 'rgba(74, 222, 128, 0.15)' : 'rgba(239, 68, 68, 0.18)',
                        color: ok ? '#4ade80' : '#ef4444'
                      }}>
                        {ok ? `Can miss ${canMiss}h` : `Need ${needHrs}h`}
                      </span>
                      <button type="button" onClick={() => handleRemoveWatched(w.code)} aria-label="Remove" style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.4)', fontSize: '1.1rem', cursor: 'pointer', padding: '0 4px' }}>×</button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <main className="main-container animate-slide-up" style={{ justifyContent: 'flex-start' }}>

      {/* Header */}
      <div className="desktop-view sticky-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h1 className="text-gradient" style={{ fontSize: '2rem', margin: 0 }}>Attendance</h1>
        <div style={{ position: 'relative', display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '0.35rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.05)', width: '400px' }}>
            <div style={{
                position: 'absolute', top: '0.35rem', bottom: '0.35rem',
                left: '0.35rem',
                width: 'calc(33.333% - 0.23rem)',
                background: 'var(--primary)',
                borderRadius: '10px',
                transform: activeTab === 'hourWise' ? 'translateX(0)' : (activeTab === 'subjectWise' ? 'translateX(100%)' : 'translateX(200%)'),
                willChange: 'transform',
                transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.5s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.5s cubic-bezier(0.22, 1, 0.36, 1)'
            }} />
            <button 
                onClick={() => { setSlideDirection('left'); setActiveTab('hourWise'); }}
                style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.75rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'hourWise' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem' }}
            >
                Hour Wise
            </button>
            <button 
                onClick={() => { setSlideDirection(activeTab === 'hourWise' ? 'right' : 'left'); setActiveTab('subjectWise'); }}
                style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.75rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'subjectWise' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem' }}
            >
                Subject Wise
            </button>
            <button 
                onClick={() => { setSlideDirection('right'); setActiveTab('tracker'); }}
                style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.75rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'tracker' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.9rem' }}
            >
                Tracker
            </button>
        </div>
      </div>

      <div className="mobile-view" style={{ marginBottom: '1.5rem' }}>
        <h1 className="text-gradient" style={{ fontSize: '2rem', margin: 0 }}>Attendance</h1>
      </div>

      <style>{`
        .mobile-view { display: none; }
        .desktop-view { display: block; }
        @media (min-width: 769px) {
            .sticky-header {
                position: sticky;
                top: 2rem;
                z-index: 50;
                background: rgba(15, 23, 42, 0.85);
                backdrop-filter: blur(16px);
                -webkit-backdrop-filter: blur(16px);
                border: 1px solid rgba(255, 255, 255, 0.05);
                border-radius: 16px;
                padding: 1rem 1.5rem;
                margin-top: -1rem;
                margin-left: -1rem;
                margin-right: -1rem;
                margin-bottom: 2rem !important;
                box-shadow: 0 4px 30px rgba(0, 0, 0, 0.2);
            }
            .left-panel-sticky {
                position: sticky;
                top: 8.5rem; /* offset below the sticky header */
                max-height: calc(100vh - 9.5rem);
                overflow-y: auto;
                scrollbar-width: none;
                -ms-overflow-style: none;
            }
            .left-panel-sticky::-webkit-scrollbar {
                display: none;
            }
        }
        @media (max-width: 768px) {
            .mobile-view { display: block; }
            .desktop-view { display: none; }
        }
      `}</style>

      {/* Announcements */}
      {announcements && announcements.length > 0 && (
        <div style={{ marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {announcements.map((ann) => (
             <div key={ann.id} style={{ padding: '1rem 1.25rem', background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.1), rgba(37, 99, 235, 0.05))', borderRadius: '12px', borderLeft: '4px solid #3b82f6', display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
                <div style={{ color: '#60a5fa', marginTop: '2px' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 17H2a3 3 0 0 0 3-3V9a7 7 0 0 1 14 0v5a3 3 0 0 0 3 3zm-8.27 4a2 2 0 0 1-3.46 0"></path>
                    </svg>
                </div>
                <div>
                   <h4 style={{ color: '#eff6ff', fontSize: '0.95rem', fontWeight: '600', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                     {ann.title}
                     {ann.roleTarget && ann.roleTarget !== 'ALL' && (
                       <span style={{ fontSize: '0.65rem', background: 'rgba(59, 130, 246, 0.2)', padding: '0.15rem 0.4rem', borderRadius: '4px', color: '#93c5fd' }}>
                         {ann.roleTarget}
                       </span>
                     )}
                   </h4>
                   <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem', lineHeight: '1.4', margin: 0, whiteSpace: 'pre-wrap' }}>{ann.content}</p>
                </div>
             </div>
          ))}
        </div>
      )}

      {/* Current Time and Period */}


      {/* Mobile Tabs */}
      <div className="mobile-view" style={{ position: 'relative', display: 'flex', background: 'rgba(0,0,0,0.2)', padding: '0.35rem', borderRadius: '14px', border: '1px solid rgba(255,255,255,0.05)', marginBottom: '1.5rem' }}>
          <div style={{
              position: 'absolute', top: '0.35rem', bottom: '0.35rem',
              left: '0.35rem',
              width: 'calc(33.333% - 0.23rem)',
              background: 'var(--primary)',
              borderRadius: '10px',
              transform: activeTab === 'hourWise' ? 'translateX(0)' : (activeTab === 'subjectWise' ? 'translateX(100%)' : 'translateX(200%)'),
              willChange: 'transform',
              transition: 'transform 0.3s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.5s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.5s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.5s cubic-bezier(0.22, 1, 0.36, 1)'
          }} />
          <button 
              onClick={() => { setSlideDirection('left'); setActiveTab('hourWise'); }}
              style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.5rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'hourWise' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem' }}
          >
              Hour Wise
          </button>
          <button 
              onClick={() => { setSlideDirection(activeTab === 'hourWise' ? 'right' : 'left'); setActiveTab('subjectWise'); }}
              style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.5rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'subjectWise' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem' }}
          >
              Subject Wise
          </button>
          <button 
              onClick={() => { setSlideDirection('right'); setActiveTab('tracker'); }}
              style={{ textAlign: 'center', width: '100%', position: 'relative', zIndex: 1, padding: '0.5rem 0.5rem', borderRadius: '10px', border: 'none', background: 'transparent', color: activeTab === 'tracker' ? 'white' : 'rgba(255,255,255,0.6)', fontWeight: '600', cursor: 'pointer', transition: 'color 0.3s', fontSize: '0.85rem' }}
          >
              Tracker
          </button>
      </div>

      <div key={activeTab} className={slideDirection ? (slideDirection === 'left' ? 'animate-slide-left' : 'animate-slide-right') : ''}>
        {activeTab === 'hourWise' ? renderHourWise() : (activeTab === 'subjectWise' ? renderSubjectWise() : renderTracker())}
      </div>
      
    </main>
  )
}
