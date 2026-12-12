import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';

const resolver = new Resolver();

const AVATAR_COLORS = ['#11719a', '#f59e0b', '#10b981', '#a855f7', '#fb7185'];

resolver.define('getHealth', async ({ context }) => {
    const projectKey = context?.extension?.project?.key;
    const jql = projectKey
        ? `project = "${projectKey}" ORDER BY updated DESC`
        : 'ORDER BY updated DESC';

    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({
            jql,
            maxResults: 100,
            fields: [
                'summary',
                'status',
                'priority',
                'assignee',
                'reporter',
                'duedate',
                'components',
                'issuetype',
            ],
        }),
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`Jira API error (${res.status}): ${errText}`);
    }

    const { issues = [] } = await res.json();
    const now = new Date();
    const inSevenDays = new Date(now.getTime() + 7 * 86400000);

    let completed = 0;
    let open = 0;
    let overdue = 0;
    let dueSoon = 0;
    let highCount = 0;
    let medCount = 0;
    let lowCount = 0;

    const componentMap = {};
    const contributors = {};
    const riskItems = [];

    for (const issue of issues) {
        const f = issue.fields || {};
        const cat = f.status?.statusCategory?.key;
        const isDone = cat === 'done';

        if (isDone) {
            completed++;
        } else {
            open++;
            const pName = (f.priority?.name || 'Medium').toLowerCase();
            const isHigh =
                pName.includes('high') ||
                pName.includes('critical') ||
                pName.includes('blocker');

            if (isHigh) highCount++;
            else if (pName.includes('low')) lowCount++;
            else medCount++;

            const owner = f.assignee?.displayName || f.reporter?.displayName || 'Unassigned';

            if (f.duedate) {
                const due = new Date(f.duedate);
                if (due < now) {
                    overdue++;
                    const daysLate = Math.max(1, Math.ceil((now - due) / 86400000));
                    riskItems.push({
                        title: `${issue.key}: ${f.summary}`.slice(0, 44),
                        level: `High Risk (${owner})`,
                        delayDays: daysLate,
                        trend: [10, 18, 24, 30, 38, 48, 56, 65, 62, 70],
                    });
                } else if (due <= inSevenDays) {
                    dueSoon++;
                }
            } else if (isHigh) {
                riskItems.push({
                    title: `${issue.key}: ${f.summary}`.slice(0, 44),
                    level: `High Risk (${owner})`,
                    delayDays: 5,
                    trend: [12, 16, 20, 28, 34, 42, 52, 48, 54, 58],
                });
            }
        }

        // Collect real Jira contributors (assignee first, fallback to reporter)
        const person = f.assignee || f.reporter;
        if (person) {
            const id = person.accountId || person.displayName;
            const fullName = person.displayName || 'Unknown';
            if (!contributors[id]) {
                const idx = Object.keys(contributors).length;
                contributors[id] = {
                    name: fullName,
                    initials: fullName
                        .split(/\s+/)
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase(),
                    activity: `${f.status?.name || 'Active'} on ${issue.key}`,
                    count: 1,
                    color: AVATAR_COLORS[idx % AVATAR_COLORS.length],
                };
            } else {
                contributors[id].count += 1;
            }
        }

        const comp = f.components?.[0]?.name || f.issuetype?.name || 'Core';
        componentMap[comp] = (componentMap[comp] || 0) + 1;
    }

    const teamActivity = Object.values(contributors)
        .sort((a, b) => b.count - a.count)
        .slice(0, 6)
        .map((c) => ({
            ...c,
            activity: `${c.activity} · ${c.count} ${c.count === 1 ? 'task' : 'tasks'}`,
        }));

    const totalTasks = issues.length;
    const score = Math.max(0, Math.min(100, 100 - overdue * 8 - highCount * 3));
    const weather =
        score >= 80 ? 'Sunny' : score >= 60 ? 'Cloudy' : score >= 40 ? 'Rainy' : 'Stormy';

    const openTotal = Math.max(1, highCount + medCount + lowCount);
    const colors = [
        { color: '#38bdf8', secondary: '#f97316' },
        { color: '#fbbf24', secondary: '#cbd5e1' },
        { color: '#f97316', secondary: '#475569' },
    ];
    const allocation = Object.entries(componentMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([label, count], i) => ({
            label: label.slice(0, 8),
            pct: Math.round((count / Math.max(1, totalTasks)) * 100),
            ...colors[i % colors.length],
        }));

    return {
        projectKey: projectKey || issues[0]?.key?.split('-')[0] || 'JIRA',
        weather,
        score,
        total: open,
        totalTasks,
        completed,
        overdue,
        dueSoon,
        highPriority: highCount,
        onlineCount: Object.keys(contributors).length,
        taskProgress: {
            high: Math.round((highCount / openTotal) * 100),
            medium: Math.round((medCount / openTotal) * 100),
            low: Math.round((lowCount / openTotal) * 100),
        },
        allocation,
        risks: riskItems.slice(0, 3),
        teamActivity,
    };
});

export const handler = resolver.getDefinitions();