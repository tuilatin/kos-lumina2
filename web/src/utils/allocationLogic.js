/**
 * Utility functions to process raw Prisma allocation data into monthly capacity snapshots.
 */

const SENIORITY_RANK = {
    'intern': 1,
    'junior': 2,
    'junior 1': 3,
    'junior 2': 4,
    'middle': 5,
    'middle 1': 6,
    'middle 2': 7,
    'senior': 8,
    'senior 1': 9,
    'senior 2': 10,
    'lead': 11,
    'principal': 12,
    'architect': 13,
    'director': 14
};

export const getSeniorityScore = (s) => {
    if (!s) return 0;
    const lower = String(s).toLowerCase().trim();
    return SENIORITY_RANK[lower] || parseInt(s) || 0;
};

/**
 * Returns the number of days in a specific month
 */
const getDaysInMonth = (year, month) => {
    return new Date(year, month + 1, 0).getDate();
};

/**
 * Formats a key for the month, e.g., "Jan 2026"
 */
export const getMonthKey = (year, month) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[month]} ${year}`;
};

/**
 * Normalizes workload into percent.
 *
 * Source-of-truth contract from Google Sheets:
 * - values are stored as percentages (50 => 50%)
 * - decimal fractions are still tolerated for legacy rows (0.5 => 50%)
 */
export const normalizeWorkloadPercent = (value) => {
    if (value == null || value === '') return 0;
    const parsed = typeof value === 'string' ? parseFloat(value) : Number(value);
    if (!Number.isFinite(parsed)) return 0;
    if (Math.abs(parsed) <= 1) return parsed * 100;
    return parsed;
};

export const formatWorkloadPercent = (value) => {
    if (value == null || value === '') return '-';
    const pct = Math.round(normalizeWorkloadPercent(value));
    return `${pct}%`;
};

const isEmployeeActiveInMonth = (employee, year, month) => {
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);
    const employeeStart = employee?.startDate ? new Date(employee.startDate) : null;
    const employeeEnd = employee?.endDate ? new Date(employee.endDate) : null;

    if (employeeStart && employeeStart > monthEnd) return false;
    if (employeeEnd && employeeEnd < monthStart) return false;
    return true;
};

/**
 * Generates an array of sequential month keys between a start and end date
 */
export const generateMonthHeaders = (startDate, endDate) => {
    const months = [];
    let iter = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
    const stop = new Date(endDate.getFullYear(), endDate.getMonth(), 1);
    while (iter <= stop) {
        months.push(getMonthKey(iter.getFullYear(), iter.getMonth()));
        iter.setMonth(iter.getMonth() + 1);
    }
    return months;
};

/**
 * Processes Prisma Allocation records into a monthly snapshot format.
 * 
 * Logic:
 * 1. Accumulate workload based on empirical Date ranges mapping to Monthly buckets.
 * 2. Calculate average monthly workload = Sum(Daily Workload %) / Days in Month
 * 
 * @param {Array} allocations - Raw data from GET /api/allocations
 * @returns {Array} Processed rows grouped by (Employee + Project)
 */
export const processAllocations = (allocations) => {
    if (!allocations || !Array.isArray(allocations)) return [];

    const aggregationMap = {};
    const allMonthKeys = new Set();

    allocations.forEach(alloc => {
        const empId = alloc.employeeId;
        const projId = alloc.projectId;
        if (!empId || !projId || !alloc.startDate || !alloc.endDate) return;

        // Prisma returns Decimal strings or numbers for workload, parse it accurately.
        // Workload is stored as decimal (0.7 = 70%), convert to percentage scale for display
        const workload = normalizeWorkloadPercent(alloc.workload);
        const startDate = new Date(alloc.startDate);
        const endDate = new Date(alloc.endDate);
        const currentSeniority = String(alloc.seniority || alloc.employee?.seniority || '').trim();
        const currentRole = String(alloc.role || '').trim();

        const key = `${empId}_${projId}`;

        if (!aggregationMap[key]) {
            aggregationMap[key] = {
                employeeId: empId,
                projectId: projId,
                employeeInfo: alloc.employee || {},
                projectInfo: alloc.project || {},
                minStart: startDate,
                maxEnd: endDate,
                maxSeniority: currentSeniority,
                role: currentRole,
                _monthlyStats: {}
            };
        } else {
            // Expand date boundaries
            if (startDate < aggregationMap[key].minStart) aggregationMap[key].minStart = startDate;
            if (endDate > aggregationMap[key].maxEnd) {
                aggregationMap[key].maxEnd = endDate;
                aggregationMap[key].role = currentRole;
            }
            // Retain highest seniority record
            if (getSeniorityScore(currentSeniority) > getSeniorityScore(aggregationMap[key].maxSeniority)) {
                aggregationMap[key].maxSeniority = currentSeniority;
            }
        }

        // Iterate through months spanning the allocation
        let currentIter = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
        const endMonth = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

        while (currentIter <= endMonth) {
            const year = currentIter.getFullYear();
            const month = currentIter.getMonth();
            const monthKey = getMonthKey(year, month);
            allMonthKeys.add(monthKey);

            // Calculate overlap days in this specific month bucket
            const monthStart = new Date(year, month, 1);
            const monthEnd = new Date(year, month + 1, 0);

            const activeStart = startDate > monthStart ? startDate : monthStart;
            const activeEnd = endDate < monthEnd ? endDate : monthEnd;

            if (activeStart <= activeEnd) {
                const daysActive = (activeEnd.getDate() - activeStart.getDate()) + 1;

                if (!aggregationMap[key]._monthlyStats[monthKey]) {
                    aggregationMap[key]._monthlyStats[monthKey] = {
                        totalWorkloadMass: 0,
                        daysInMonth: getDaysInMonth(year, month)
                    };
                }

                aggregationMap[key]._monthlyStats[monthKey].totalWorkloadMass += daysActive * workload;
            }

            // Move pointer to next month
            currentIter.setMonth(currentIter.getMonth() + 1);
        }
    });

    // Fixed range: Jan 2026 to Jun 2027
    const boundStart = new Date(2026, 0, 1);  // Jan 2026
    const boundEnd = new Date(2027, 5, 1);    // Jun 2027
    const forcedMonths = generateMonthHeaders(boundStart, boundEnd);

    // Finalize Averages into Flat Output Schema recognized by DataTable
    const result = Object.values(aggregationMap).map(row => {
        const emp = row.employeeInfo;
        const proj = row.projectInfo;

        const finalRow = {
            id: `${row.employeeId}_${row.projectId}`,
            employeeId: row.employeeId,
            employeeName: emp.fullName || row.employeeId,
            employeeEmail: emp.email || '',
            squadName: emp.squad?.name || '-',
            chapterName: emp.chapter?.name || '-',
            projectId: row.projectId,
            projectName: proj.name || row.projectId,
            startDate: row.minStart ? row.minStart.toISOString() : null,
            endDate: row.maxEnd ? row.maxEnd.toISOString() : null,
            role: row.role || '-',
            seniority: row.maxSeniority || emp.seniority || '0',
        };

        // Pad structural fields so Datatable infers keys cleanly
        forcedMonths.forEach(m => {
            finalRow[m] = ''; 
        });

        // Compute normalized percent values
        Object.keys(row._monthlyStats).forEach(monthKey => {
            const stats = row._monthlyStats[monthKey];
            const avg = stats.totalWorkloadMass / stats.daysInMonth;
            finalRow[monthKey] = Math.round(avg);
        });

        return finalRow;
    });

    return { data: result, monthHeaders: forcedMonths };
};

/**
 * Standardizes ISO date strings into DD/MM/YYYY human readable forms
 */
export const formatDate = (dStr) => {
    if (!dStr) return '-';
    const d = new Date(dStr);
    if (isNaN(d.getTime())) return '-';
    return `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}/${d.getFullYear()}`;
};

/**
 * Processes allocations into AVAILABILITY view — one row per employee.
 * 
 * @param {Array} allocations - Raw data from GET /api/allocations
 * @param {string} viewMode - 'total' (Idle: all projects) or 'billable' (Max Available: billable only)
 * @returns {{ data: Array, monthHeaders: string[] }}
 */
export const processAvailability = (employees, viewMode = 'total') => {
    if (!employees || !Array.isArray(employees)) return { data: [], monthHeaders: [] };

    // Dynamic range: Current Month - 1 to Current Month + 6
    const d = new Date();
    const boundStart = new Date(d.getFullYear(), d.getMonth() - 1, 1);
    const boundEnd = new Date(d.getFullYear(), d.getMonth() + 6, 1);
    const forcedMonths = generateMonthHeaders(boundStart, boundEnd);

    const result = employees.map(emp => {
        const row = {
            employeeId: emp.id,
            employeeName: emp.fullName || emp.id,
            employeeEmail: emp.email || '',
            squadName: emp.squad?.name || '-',
            chapterName: emp.chapter?.name || '-',
            seniority: emp.seniority || '0',
            typeName: emp.typeName || '-',
        };

        const _monthlyWorkload = {};
        const _projectBreakdown = {};

        if (emp.allocations && emp.allocations.length > 0) {
            emp.allocations.forEach(alloc => {
                if (!alloc.startDate || !alloc.endDate) return;

                const projType = (alloc.project?.type || alloc.project?.typeName || alloc.project?.status || '').toLowerCase();
                const isBillable = projType.includes('billable') && !projType.includes('non');
                
                if (viewMode === 'billable' && !isBillable) return;

                const workload = normalizeWorkloadPercent(alloc.workload);
                const startDate = new Date(alloc.startDate);
                const endDate = new Date(alloc.endDate);

                let currentIter = new Date(startDate.getFullYear(), startDate.getMonth(), 1);
                const endMonth = new Date(endDate.getFullYear(), endDate.getMonth(), 1);

                while (currentIter <= endMonth) {
                    const year = currentIter.getFullYear();
                    const month = currentIter.getMonth();
                    const monthKey = getMonthKey(year, month);

                    if (forcedMonths.includes(monthKey)) {
                        const monthStart = new Date(year, month, 1);
                        const monthEnd = new Date(year, month + 1, 0);
                        const activeStart = startDate > monthStart ? startDate : monthStart;
                        const activeEnd = endDate < monthEnd ? endDate : monthEnd;

                        if (activeStart <= activeEnd) {
                            const daysActive = (activeEnd.getDate() - activeStart.getDate()) + 1;
                            const daysInMonth = getDaysInMonth(year, month);

                            if (!_monthlyWorkload[monthKey]) {
                                _monthlyWorkload[monthKey] = { totalWorkloadMass: 0, daysInMonth };
                            }
                            _monthlyWorkload[monthKey].totalWorkloadMass += daysActive * workload;

                            if (!_projectBreakdown[monthKey]) {
                                _projectBreakdown[monthKey] = [];
                            }
                            const projName = alloc.project?.name || alloc.projectId || '?';
                            const avgWl = Math.round((daysActive * workload) / daysInMonth);
                            _projectBreakdown[monthKey].push({ projName, workload: avgWl });
                        }
                    }
                    currentIter.setMonth(currentIter.getMonth() + 1);
                }
            });
        }

        // Fill all months
        forcedMonths.forEach(m => {
            const [monthLabel, yearLabel] = m.split(' ');
            const monthIndex = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(monthLabel);
            const year = Number(yearLabel);
            const isActive = monthIndex >= 0 && Number.isFinite(year) ? isEmployeeActiveInMonth(emp, year, monthIndex) : true;

            if (!isActive) {
                row[m] = '';
                row[`_wl_${m}`] = null;
                row[`_bd_${m}`] = [];
                return;
            }

            const stats = _monthlyWorkload[m];
            if (stats) {
                const totalWorkload = Math.round(stats.totalWorkloadMass / stats.daysInMonth);
                row[m] = 100 - totalWorkload; // Availability = 100% - workload
                row[`_wl_${m}`] = totalWorkload; // Store raw workload for tooltip
                row[`_bd_${m}`] = _projectBreakdown[m] || []; // Breakdown
            } else {
                row[m] = 100; // Fully available
                row[`_wl_${m}`] = 0;
                row[`_bd_${m}`] = [];
            }
        });

        return row;
    });

    return { data: result, monthHeaders: forcedMonths };
};
