import React, { useEffect, useState } from 'react';
import { invoke } from '@forge/bridge';
import './App.css';

const WEATHER_META = {
    Sunny: { icon: '☀️', accent: '#38bdf8', label: 'Sunny' },
    Cloudy: { icon: '⛅', accent: '#94a3b8', label: 'Cloudy' },
    Rainy: { icon: '🌧️', accent: '#60a5fa', label: 'Rainy' },
    Stormy: { icon: '⛈️', accent: '#f97316', label: 'Stormy' },
};

const DEFAULT_TIMELINE = [
    { name: 'Research Phase', start: 6, width: 22, tone: 'slate' },
    { name: 'Design Prototype', start: 6, width: 32, tone: 'amber' },
    { name: 'Development', start: 22, width: 42, tone: 'emerald' },
    { name: 'Testing & QA', start: 40, width: 44, tone: 'cyan' },
    { name: 'Final Review', start: 52, width: 24, tone: 'flame' },
];

const DEFAULT_ALLOCATION = [
    { label: 'Dev', pct: 40, color: '#38bdf8', secondary: '#f97316' },
    { label: 'Design', pct: 30, color: '#fbbf24', secondary: '#cbd5e1' },
    { label: 'QA', pct: 20, color: '#f97316', secondary: '#475569' },
];

const DEFAULT_TEAM = [
    { name: 'No Contributors Yet', activity: 'Assign issues in Jira to see contributors', initials: '--', color: '#64748b' },
];
 


function buildDashboardModel(raw) {
    const score = Math.max(0, Math.min(100, Number(raw.score ?? 72)));
    const totalTasks = Number(raw.totalTasks ?? raw.total ?? 75);
    const openIssues = Number(raw.total ?? Math.max(0, totalTasks - Math.round((score / 100) * totalTasks)));
    const completed = Number(
        raw.completed ?? Math.max(0, totalTasks - openIssues)
    );
    const completionPct =
        raw.completionPct ??
        (totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : score);

    const overdue = Number(raw.overdue ?? 0);
    const dueSoon = Number(raw.dueSoon ?? (overdue > 0 ? overdue : 3));
    const highPriority = Number(raw.highPriority ?? 0);

    // Priority distribution (uses live breakdown if provided, else derives from open/highPriority)
    const highPct = raw.taskProgress?.high ?? (openIssues > 0 ? Math.min(85, Math.max(12, Math.round((highPriority / openIssues) * 100))) : 12);
    const medPct = raw.taskProgress?.medium ?? Math.max(10, Math.round((100 - highPct) * 0.55));
    const lowPct = raw.taskProgress?.low ?? Math.max(0, 100 - highPct - medPct);

    const fallbackRisks = [
        {
            title: 'Prototype Development',
            level: 'High Risk',
            delayDays: Math.max(4, overdue * 2 + 4),
            trend: [12, 18, 15, 28, 22, 42, 36, 58, 62, 70],
        },
        {
            title: 'Backend Integration',
            level: 'High Risk',
            delayDays: Math.max(3, highPriority + 3),
            trend: [10, 14, 22, 26, 44, 52, 68, 60, 52, 50],
        },
        {
            title: 'Testing Phase',
            level: 'High Risk',
            delayDays: Math.max(5, overdue * 3 + 4),
            trend: [8, 16, 20, 28, 34, 48, 72, 64, 56, 54],
        },
    ];

    return {
        projectKey: raw.projectKey || 'ATLASSIAN',
        weather: raw.weather || 'Cloudy',
        score,
        completionPct,
        completed,
        totalTasks,
        openIssues,
        overdue,
        dueSoon,
        highPriority,
        onlineCount: raw.onlineCount ?? (raw.teamActivity?.length || 12),
        miniBars: raw.miniBars || [
            { pct: Math.min(100, highPct + 35), tone: 'cyan' },
            { pct: medPct, tone: 'amber' },
            { pct: Math.max(10, lowPct - 25), tone: 'flame' },
        ],
        timeline: raw.timeline?.length ? raw.timeline : DEFAULT_TIMELINE,
        todayOffset: raw.todayOffset ?? 68,
        taskProgress: [
            { label: 'High', pct: highPct, tone: 'gold' },
            { label: 'Medium', pct: medPct, tone: 'flame' },
            { label: 'Low', pct: lowPct, tone: 'silver' },
        ],
        allocation: raw.allocation?.length ? raw.allocation : DEFAULT_ALLOCATION,
        risks: raw.risks?.length ? raw.risks : fallbackRisks,
        teamActivity: raw.teamActivity?.length ? raw.teamActivity : DEFAULT_TEAM,
    };
}

function RingProgress({ pct, size = 54, stroke = 5, color = '#fbbf24', track = 'rgba(255,255,255,0.1)', label }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const offset = c - (Math.max(0, Math.min(100, pct)) / 100) * c;
    return (
        <svg width={size} height={size} className="ring-svg">
            <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
            <circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={color}
                strokeWidth={stroke}
                strokeLinecap="round"
                strokeDasharray={c}
                strokeDashoffset={offset}
                fill="none"
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
            <text x="50%" y="54%" textAnchor="middle" className="ring-text">
                {label ?? `${pct}%`}
            </text>
        </svg>
    );
}

function AllocationDonut({ label, pct, color, secondary }) {
    const size = 94;
    const stroke = 14;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const primaryLen = (pct / 100) * c;
    const secondaryLen = (22 / 100) * c;

    return (
        <div className="donut-card">
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="rgba(15,23,42,0.7)"
                    stroke="rgba(148,163,184,0.15)"
                    strokeWidth={stroke}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={secondary}
                    strokeWidth={stroke}
                    strokeDasharray={`${secondaryLen} ${c}`}
                    strokeDashoffset={-primaryLen}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={color}
                    strokeWidth={stroke}
                    strokeDasharray={`${primaryLen} ${c}`}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
                <text x="50%" y="46%" textAnchor="middle" className="donut-label">
                    {label}
                </text>
                <text x="50%" y="63%" textAnchor="middle" className="donut-pct">
                    {pct}%
                </text>
            </svg>
        </div>
    );
}

function RiskSparkline({ points = [] }) {
    const w = 220;
    const h = 42;
    const max = Math.max(...points, 1);
    const min = Math.min(...points, 0);
    const coords = points.map((v, i) => {
        const x = (i / Math.max(1, points.length - 1)) * (w - 16) + 8;
        const y = h - 8 - ((v - min) / Math.max(1, max - min)) * (h - 16);
        return { x, y };
    });
    const polyline = coords.map((p) => `${p.x},${p.y}`).join(' ');

    return (
        <svg viewBox={`0 0 ${w} ${h}`} className="risk-sparkline" preserveAspectRatio="none">
            <defs>
                <filter id="riskGlow" x="-20%" y="-40%" width="140%" height="180%">
                    <feGaussianBlur stdDeviation="2.2" result="blur" />
                    <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                    </feMerge>
                </filter>
            </defs>
            <polyline
                fill="none"
                stroke="#ff4d2d"
                strokeWidth="2"
                filter="url(#riskGlow)"
                points={polyline}
            />
            {coords.map((p, idx) => (
                <rect
                    key={idx}
                    x={p.x - 2.3}
                    y={p.y - 2.3}
                    width="4.6"
                    height="4.6"
                    fill="#ff7849"
                    rx="1"
                />
            ))}
        </svg>
    );
}

function WarningTriangle() {
    return (
        <svg width="26" height="26" viewBox="0 0 24 24" className="warn-icon">
            <path
                d="M12 3L2 20h20L12 3z"
                fill="rgba(239, 68, 68, 0.18)"
                stroke="#ff4d2d"
                strokeWidth="1.8"
                strokeLinejoin="round"
            />
            <path d="M12 9v5" stroke="#ff6b4a" strokeWidth="2" strokeLinecap="round" />
            <circle cx="12" cy="17" r="1.1" fill="#ff6b4a" />
        </svg>
    );
}

function App() {
    const [raw, setRaw] = useState(null);
    const [error, setError] = useState(null);

    useEffect(() => {
        invoke('getHealth')
            .then(setRaw)
            .catch((e) => setError(e?.message || 'Unable to load Jira project health'));
    }, []);

    if (error) {
        return (
            <div className="dash-shell dash-state">
                <div className="glass-card state-box error">
                    <h3>Unable to load Project Health</h3>
                    <p>{error}</p>
                </div>
            </div>
        );
    }

    if (!raw) {
        return (
            <div className="dash-shell dash-state">
                <div className="glass-card state-box">
                    <div className="pulse-dot" />
                    <span>Analyzing Atlassian project telemetry...</span>
                </div>
            </div>
        );
    }

    const d = buildDashboardModel(raw);
    const w = WEATHER_META[d.weather] || WEATHER_META.Cloudy;

    return (
        <div className="dash-shell">
            {/* TOP KPI STRIP */}
            <header className="kpi-strip">
                <div className="glass-card kpi-card kpi-completion">
                    <div className="kpi-head">
                        <span className="weather-chip" style={{ borderColor: w.accent }}>
                            {w.icon} {w.label} · {d.score}/100
                        </span>
                        <span className="kpi-title">Project Completion</span>
                    </div>
                    <div className="cyan-bar-track">
                        <div className="cyan-bar-fill" style={{ width: `${d.completionPct}%` }} />
                    </div>
                </div>

                <div className="glass-card kpi-card kpi-inline">
                    <RingProgress pct={d.completionPct} color="#f59e0b" />
                    <div>
                        <div className="kpi-label">Tasks Completed</div>
                        <div className="kpi-big">
                            {d.completed} <span className="kpi-muted">/ {d.totalTasks}</span>
                        </div>
                    </div>
                </div>

                <div className="glass-card kpi-card kpi-inline">
                    <div className="deadline-ring">{d.dueSoon}</div>
                    <div>
                        <div className="kpi-label">Upcoming Deadlines</div>
                        <div className="kpi-big-sub">
                            Due Soon {d.overdue > 0 ? `(${d.overdue} overdue)` : ''}
                        </div>
                    </div>
                </div>

                <div className="glass-card kpi-card kpi-inline">
                    <div className="online-ring">
                        <span className="online-dot" />
                    </div>
                    <div>
                        <div className="kpi-label">Team Activity</div>
                        <div className="kpi-big">
                            {d.onlineCount} <span className="kpi-muted">Active</span>
                        </div>
                    </div>
                </div>

                <div className="glass-card kpi-card kpi-mini-bars">
                    {d.miniBars.map((bar, i) => (
                        <div className="mini-row" key={i}>
                            <div className="mini-track">
                                <div className={`mini-fill tone-${bar.tone}`} style={{ width: `${bar.pct}%` }} />
                            </div>
                            <span className="mini-val">{bar.pct}%</span>
                        </div>
                    ))}
                </div>
            </header>

            {/* MIDDLE 3-PANEL ROW */}
            <section className="mid-grid">
                {/* Project Timeline */}
                <div className="glass-card panel-card">
                    <div className="panel-header">
                        <h3>Project Timeline</h3>
                        <span className="project-tag">{d.projectKey}</span>
                    </div>
                    <div className="timeline-wrap">
                        <div className="today-line" style={{ left: `${d.todayOffset}%` }}>
                            <span className="today-badge">Today</span>
                        </div>
                        {d.timeline.map((item, idx) => (
                            <div className="timeline-row" key={idx}>
                                <span className="timeline-label" title={item.name}>
                                    {item.name}
                                </span>
                                <div className="timeline-track">
                                    <div
                                        className={`timeline-bar tone-${item.tone}`}
                                        style={{ left: `${item.start}%`, width: `${item.width}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Task Progress */}
                <div className="glass-card panel-card glow-amber">
                    <div className="panel-header">
                        <h3>Task Progress</h3>
                        <span className="sub-note">{d.openIssues} open</span>
                    </div>
                    <div className="progress-stack">
                        {d.taskProgress.map((row) => (
                            <div className="progress-row" key={row.label}>
                                <div className="progress-label">{row.label}</div>
                                <div className="progress-bar-wrap">
                                    <div className="progress-track">
                                        <div
                                            className={`progress-fill tone-${row.tone}`}
                                            style={{ width: `${Math.max(8, row.pct)}%` }}
                                        />
                                    </div>
                                    <span className="progress-pct">{row.pct}%</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Resource Allocation */}
                <div className="glass-card panel-card glow-cyan">
                    <div className="panel-header">
                        <h3>Resource Allocation</h3>
                    </div>
                    <div className="donut-grid">
                        {d.allocation.slice(0, 3).map((item) => (
                            <AllocationDonut key={item.label} {...item} />
                        ))}
                    </div>
                </div>
            </section>

            {/* BOTTOM 2-PANEL ROW */}
            <section className="bottom-grid">
                {/* AI Risk Analysis */}
                <div className="glass-card risk-panel">
                    <div className="risk-header">
                        <WarningTriangle />
                        <h2>AI Risk Analysis</h2>
                    </div>
                    <div className="risk-list">
                        {d.risks.slice(0, 3).map((risk, idx) => (
                            <div className="risk-row" key={idx}>
                                <div className="risk-left">
                                    <WarningTriangle />
                                    <div>
                                        <div className="risk-title">
                                            {risk.title} <span className="risk-sep">–</span>{' '}
                                            <span className="risk-level">{risk.level}</span>
                                        </div>
                                        <div className="risk-sub">
                                            Potential Delay: <strong>+{risk.delayDays} Days</strong>
                                        </div>
                                    </div>
                                </div>
                                <div className="risk-chart-cell">
                                    <RiskSparkline points={risk.trend} />
                                </div>
                                <div className="risk-badge">HIGH RISK</div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Team Activity */}
                <div className="glass-card panel-card team-panel">
                    <div className="panel-header">
                        <h3>Team Activity</h3>
                    </div>
                    <div className="team-list">
                        {d.teamActivity.slice(0, 5).map((member, idx) => (
                            <div className="team-row" key={idx}>
                                <div
                                    className="avatar-circle"
                                    style={{ background: member.color || '#f838d5' }}
                                >
                                    {member.initials || member.name?.slice(0, 2).toUpperCase()}
                                </div>
                                <div className="team-meta">
                                    <span className="team-name">{member.name}:</span>{' '}
                                    <span className="team-action">{member.activity}</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}

export default App;