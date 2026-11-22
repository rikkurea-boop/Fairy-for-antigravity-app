#!/usr/bin/env node
/**
 * Fast University Course Schedule Optimizer (0 external dependencies).
 * Supports PTIT QLDT / Edusoft calendar-date ranges, Edusoft week masks,
 * abbreviated practice dates (e.g. "03/05, 10/05, 17/05, 24/05/27"),
 * MRV branch-and-bound pruning, and slot-scarcity register ordering.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const DEFAULT_MAX_PERIOD = 16;

function parseDayNumber(token) {
  const s = String(token || '').trim().toLowerCase();
  if (!s) return 0;
  if (s === 'cn' || s.includes('chủ nhật') || s.includes('chu nhat')) return 8;
  const m = /(\d+)/.exec(s);
  if (!m) return 0;
  const d = Number(m[1]);
  return d >= 2 && d <= 8 ? d : 0;
}

function normalizeYear(rawYear, fallbackYear) {
  if (!rawYear) return fallbackYear || new Date().getFullYear();
  const n = Number(rawYear);
  if (n < 100) return 2000 + n;
  return n;
}

function makeUtcDateMs(day, month, year) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return NaN;
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return NaN;
  }
  return dt.getTime();
}

function dateMsToKey(ms) {
  return Math.floor(ms / 86_400_000);
}

function expandWeeklyRange(startMs, endMs, targetDayNum, outSet) {
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return;
  const ONE_DAY = 86_400_000;
  // JS getUTCDay(): Sun=0, Mon=1..Sat=6. Vietnamese Thu 2..7 => 1..6, CN(8) => 0.
  const wantJsDay = targetDayNum === 8 ? 0 : targetDayNum - 1;
  let cur = startMs;
  const firstDay = new Date(cur).getUTCDay();
  const delta = (wantJsDay - firstDay + 7) % 7;
  cur += delta * ONE_DAY;
  if (cur > endMs) {
    outSet.add(dateMsToKey(startMs));
    return;
  }
  while (cur <= endMs) {
    outSet.add(dateMsToKey(cur));
    cur += 7 * ONE_DAY;
  }
}

function parseDateToken(rawToken, defaultYear) {
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(String(rawToken || '').trim());
  if (!m) return NaN;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  const y = normalizeYear(m[3], defaultYear);
  return makeUtcDateMs(d, mo, y);
}

/**
 * Parse a parenthesis content containing date ranges or discrete practice dates,
 * propagating the trailing explicit year (e.g. "03/05, 10/05, 17/05, 24/05/27").
 */
function parseDatesFromBlock(blockText, targetDayNum) {
  const outSet = new Set();
  const text = String(blockText || '').trim();
  if (!text) return outSet;

  const yearMatches = Array.from(text.matchAll(/\b\d{1,2}\/\d{1,2}\/(\d{2,4})\b/g));
  const fallbackYear = yearMatches.length
    ? normalizeYear(yearMatches[yearMatches.length - 1][1])
    : new Date().getFullYear();

  const segments = text.split(/[&,;]+/).map((s) => s.trim()).filter(Boolean);
  for (const seg of segments) {
    const rangeMatch = /(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*(?:-|–|—|->|đến|to)\s*(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)/i.exec(seg);
    if (rangeMatch) {
      const endMs = parseDateToken(rangeMatch[2], fallbackYear);
      const endYear = !Number.isNaN(endMs) ? new Date(endMs).getUTCFullYear() : fallbackYear;
      const startMs = parseDateToken(rangeMatch[1], endYear);
      expandWeeklyRange(startMs, endMs, targetDayNum, outSet);
      continue;
    }
    for (const hit of seg.matchAll(/\b(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\b/g)) {
      const ms = parseDateToken(hit[1], fallbackYear);
      if (!Number.isNaN(ms)) outSet.add(dateMsToKey(ms));
    }
  }
  return outSet;
}

function buildPeriodMask(pStart, pEnd, explicitList = null) {
  let mask = 0;
  let minP = 99;
  let maxP = 0;
  if (Array.isArray(explicitList) && explicitList.length > 0) {
    for (const p of explicitList) {
      if (p >= 1 && p <= 20) {
        mask |= (1 << (p - 1));
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      }
    }
    return { mask, minP, maxP };
  }
  const s = Math.max(1, Number(pStart) || 1);
  const e = Math.min(20, Math.max(s, Number(pEnd) || s));
  for (let p = s; p <= e; p += 1) {
    mask |= (1 << (p - 1));
  }
  return { mask, minP: s, maxP: e };
}

function parseWeekPatternToMask(rawPattern) {
  const s = String(rawPattern || '').trim();
  let mask = 0n;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch !== '-' && ch !== '_' && ch !== '.' && ch !== ' ') {
      mask |= (1n << BigInt(i));
    }
  }
  return mask;
}

/**
 * Parse Vietnamese TKB string / HTML into normalized session objects.
 * Each session: { day, periodMask, minPeriod, maxPeriod, dates: Set<string>, weekMask: BigInt, isPractice: boolean }
 */
export function parseVietnameseTkb(rawText) {
  const normalized = String(rawText || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u2013|\u2014/g, '-')
    .trim();

  const teachers = new Set();
  for (const m of normalized.matchAll(/(?:GV|Giảng viên)\s*[:.]?\s*([^\n;,()]+)/gi)) {
    const t = String(m[1] || '').trim();
    if (t && !/^\d/.test(t)) teachers.add(t);
  }

  const sessions = [];
  const clauses = normalized
    .split(/(?:\r?\n|;)+/)
    .map((c) => c.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  let currentDay = 0;
  let currentIsPractice = false;

  for (const clause of clauses) {
    if (/^(?:GV|Giảng viên|Phòng|Cơ sở)\b/i.test(clause) && !/tiết|t[2-7]\b|thứ|cn/i.test(clause)) {
      continue;
    }
    if (/thực hành|^\s*TH\b/i.test(clause)) {
      currentIsPractice = true;
    } else if (/lý thuyết|^\s*LT\b/i.test(clause)) {
      currentIsPractice = false;
    }

    // Track explicit day if present inside this clause
    const explicitDayMatch = /\b(Thứ\s*[2-7]|Chủ\s*nhật|T[2-7]|CN)\b/i.exec(clause);
    if (explicitDayMatch) {
      const parsedDay = parseDayNumber(explicitDayMatch[1]);
      if (parsedDay) currentDay = parsedDay;
    }

    // Handle multi-period fragments inside one clause separated by commas before parens/dates
    // Example: "Thứ 2, tiết 1->2 (22/02/27-12/04/27)" or "Thứ 3, tiết 7-9, tuần 12345---" or "T2 (1-3)"
    const clauseDayMatches = Array.from(clause.matchAll(/\b(Thứ\s*[2-7]|Chủ\s*nhật|T[2-7]|CN)\b/gi));
    if (clauseDayMatches.length > 1) {
      // Split along day keywords when multiple days appear on one line without semicolon
      const subParts = clause.split(/(?=\b(?:Thứ\s*[2-7]|Chủ\s*nhật|T[2-7]|CN)\b)/gi);
      for (const sp of subParts) {
        const parsed = parseVietnameseTkb(sp);
        for (const s of parsed.sessions) {
          if (currentIsPractice) s.isPractice = true;
          sessions.push(s);
        }
        for (const t of parsed.teachers) teachers.add(t);
      }
      continue;
    }

    const dayNum = currentDay;
    if (!dayNum) continue;

    // 1. Standard "tiết A->B" or "tiết A-B" or "tiết 1,2,3"
    let pInfo = null;
    const rangePeriod = /tiết\s*(\d{1,2})\s*(?:->|-|–|đến|to)\s*(\d{1,2})/i.exec(clause);
    if (rangePeriod) {
      pInfo = buildPeriodMask(Number(rangePeriod[1]), Number(rangePeriod[2]));
    } else {
      const listPeriod = /tiết\s*((?:\d{1,2}\s*,\s*)+\d{1,2})/i.exec(clause);
      if (listPeriod) {
        const nums = listPeriod[1].split(',').map((x) => Number(x.trim())).filter(Boolean);
        pInfo = buildPeriodMask(0, 0, nums);
      } else {
        const singlePeriod = /tiết\s*(\d{1,2})\b/i.exec(clause);
        if (singlePeriod) {
          const p = Number(singlePeriod[1]);
          pInfo = buildPeriodMask(p, p);
        } else {
          // Short notation: "T2 (1-3)" or "T2 1->3"
          const shortRange = /\(\s*(\d{1,2})\s*(?:->|-)\s*(\d{1,2})\s*\)/.exec(clause);
          if (shortRange) {
            pInfo = buildPeriodMask(Number(shortRange[1]), Number(shortRange[2]));
          }
        }
      }
    }

    if (!pInfo || pInfo.mask === 0) continue;

    const dates = new Set();
    for (const paren of clause.matchAll(/\(([^)]+)\)/g)) {
      const inside = paren[1];
      if (/\d{1,2}\/\d{1,2}/.test(inside)) {
        for (const d of parseDatesFromBlock(inside, dayNum)) {
          dates.add(d);
        }
      }
    }

    let weekMask = 0n;
    const weekHit = /tuần\s*[:.]?\s*([0-9\-_.]{3,})/i.exec(clause);
    if (weekHit) {
      weekMask = parseWeekPatternToMask(weekHit[1]);
    }

    sessions.push({
      day: dayNum,
      periodMask: pInfo.mask,
      minPeriod: pInfo.minP,
      maxPeriod: pInfo.maxP,
      dates,
      weekMask,
      isPractice: currentIsPractice,
    });
  }

  return { sessions, teachers: Array.from(teachers) };
}

function setsIntersect(a, b) {
  if (!a || !b || a.size === 0 || b.size === 0) return false;
  const [small, large] = a.size <= b.size ? [a, b] : [b, a];
  for (const v of small) {
    if (large.has(v)) return true;
  }
  return false;
}

export function sessionsConflict(a, b) {
  if (a.day !== b.day) return false;
  if ((a.periodMask & b.periodMask) === 0) return false;
  if (a.dates.size > 0 && b.dates.size > 0) {
    return setsIntersect(a.dates, b.dates);
  }
  if (a.weekMask > 0n && b.weekMask > 0n) {
    return (a.weekMask & b.weekMask) !== 0n;
  }
  return true;
}

export function groupsConflict(g1, g2) {
  for (const s1 of g1.sessions) {
    for (const s2 of g2.sessions) {
      if (sessionsConflict(s1, s2)) return true;
    }
  }
  return false;
}

function buildScheduleSignature(group) {
  const parts = group.sessions
    .map((s) => {
      const dKeys = Array.from(s.dates).sort((a, b) => a - b).join(',');
      return `${s.day}:${s.periodMask}:${s.weekMask.toString(16)}:${dKeys}`;
    })
    .sort();
  return parts.join('|');
}

function countBits(mask) {
  let n = mask >>> 0;
  let c = 0;
  while (n) {
    n &= n - 1;
    c += 1;
  }
  return c;
}

function computePeriodGaps(dayPeriodMask) {
  if (!dayPeriodMask) return 0;
  let minP = -1;
  let maxP = -1;
  let bits = 0;
  for (let i = 0; i < DEFAULT_MAX_PERIOD; i += 1) {
    if ((dayPeriodMask & (1 << i)) !== 0) {
      if (minP === -1) minP = i;
      maxP = i;
      bits += 1;
    }
  }
  if (minP === -1) return 0;
  return (maxP - minP + 1) - bits;
}

function scorePlan(chosenGroups, opts) {
  const dayMaskUsed = new Map();
  let earlySessions = 0;
  let eveningSessions = 0;
  let morningPeriods = 0;
  let afternoonPeriods = 0;
  let totalConlai = 0;
  let minConlai = Infinity;
  let teacherMatchBonus = 0;
  let preferDayBonus = 0;

  for (const g of chosenGroups) {
    const cl = Math.max(0, Number(g.conlai) || 0);
    totalConlai += cl;
    if (cl < minConlai) minConlai = cl;

    if (opts.preferTeachers.length > 0) {
      const hay = `${g.tkbText || ''} ${g.teachers.join(' ')}`.toLowerCase();
      if (opts.preferTeachers.some((t) => hay.includes(t))) {
        teacherMatchBonus += 35;
      }
    }

    for (const s of g.sessions) {
      dayMaskUsed.set(s.day, (dayMaskUsed.get(s.day) || 0) | s.periodMask);
      if (s.minPeriod <= 2) earlySessions += 1;
      if (s.maxPeriod >= 13) eveningSessions += 1;
      for (let p = 1; p <= 5; p += 1) {
        if (s.periodMask & (1 << (p - 1))) morningPeriods += 1;
      }
      for (let p = 6; p <= 11; p += 1) {
        if (s.periodMask & (1 << (p - 1))) afternoonPeriods += 1;
      }
      if (opts.preferDays.has(s.day)) {
        preferDayBonus += 12;
      }
    }
  }

  const days = Array.from(dayMaskUsed.keys()).sort((a, b) => a - b);
  const numDays = days.length;
  let spanDays = numDays > 0 ? days[days.length - 1] - days[0] + 1 : 0;
  let totalGaps = 0;
  let overloadedDays = 0;

  for (const pMask of dayMaskUsed.values()) {
    totalGaps += computePeriodGaps(pMask);
    const dailyCount = countBits(pMask);
    if (dailyCount > 10) overloadedDays += dailyCount - 10;
  }

  let score = 1000;
  if (opts.objective === 'balanced') {
    score -= overloadedDays * 140;
    score -= totalGaps * 5;
    score -= numDays * 40;
  } else if (opts.objective === 'morning-only') {
    score -= numDays * 80;
    score += morningPeriods * 18 - afternoonPeriods * 12;
  } else if (opts.objective === 'afternoon-only') {
    score -= numDays * 80;
    score += afternoonPeriods * 18 - morningPeriods * 12;
  } else {
    // compact-days (default)
    score -= numDays * 180;
    score -= spanDays * 35;
    score -= totalGaps * 4;
    score -= overloadedDays * 25;
  }

  score -= eveningSessions * 95;
  score -= earlySessions * 10;
  score += preferDayBonus;
  score += teacherMatchBonus;
  score += Math.min(80, Math.round(totalConlai / Math.max(1, chosenGroups.length)));
  if (minConlai !== Infinity && minConlai < 5) {
    score -= (5 - minConlai) * 6;
  }

  return {
    score,
    days,
    numDays,
    spanDays,
    totalGaps,
    eveningSessions,
    earlySessions,
    minConlai: minConlai === Infinity ? 0 : minConlai,
  };
}

function normalizeInputRows(rawInput) {
  if (Array.isArray(rawInput)) return rawInput;
  if (rawInput && Array.isArray(rawInput.rows)) return rawInput.rows;
  throw new Error('Dữ liệu đầu vào phải là mảng nhóm học phần hoặc object chứa thuộc tính rows[].');
}

export function solveSchedules(rawInput, rawOpts = {}) {
  const t0 = Date.now();
  const rows = normalizeInputRows(rawInput);

  const opts = {
    objective: rawOpts.objective || 'compact-days',
    maxDays: Number(rawOpts.maxDays) > 0 ? Number(rawOpts.maxDays) : 6,
    noEvening: Boolean(rawOpts.noEvening),
    noEarly: Boolean(rawOpts.noEarly),
    avoidDays: new Set((rawOpts.avoidDays || []).map(Number).filter(Boolean)),
    preferDays: new Set((rawOpts.preferDays || []).map(Number).filter(Boolean)),
    include: new Set((rawOpts.include || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean)),
    exclude: new Set((rawOpts.exclude || []).map((s) => String(s).trim().toUpperCase()).filter(Boolean)),
    locks: new Map(),
    preferTeachers: (rawOpts.preferTeachers || []).map((s) => String(s).trim().toLowerCase()).filter(Boolean),
    avoidTeachers: (rawOpts.avoidTeachers || []).map((s) => String(s).trim().toLowerCase()).filter(Boolean),
    minSlots: rawOpts.minSlots !== undefined ? Number(rawOpts.minSlots) : 1,
    includeDisabled: Boolean(rawOpts.includeDisabled),
    top: Math.max(1, Math.min(20, Number(rawOpts.top) || 5)),
  };

  for (const lockItem of rawOpts.locks || []) {
    const parts = String(lockItem || '').split(':').map((s) => s.trim());
    const ma = (parts[0] || '').toUpperCase();
    if (!ma) continue;
    opts.locks.set(ma, { nhom: parts[1] || '', to: parts[2] || '' });
  }

  const byCourse = new Map();
  let filteredOutReasons = { excluded: 0, disabled: 0, slots: 0, evening: 0, early: 0, avoidDay: 0, avoidTeacher: 0, lockMismatch: 0, noTkb: 0 };

  for (const r of rows) {
    const ma = String(r.ma || '').trim().toUpperCase();
    if (!ma) continue;
    if (opts.include.size > 0 && !opts.include.has(ma)) {
      filteredOutReasons.excluded += 1;
      continue;
    }
    if (opts.exclude.has(ma)) {
      filteredOutReasons.excluded += 1;
      continue;
    }
    if (r.disabled && !opts.includeDisabled) {
      filteredOutReasons.disabled += 1;
      continue;
    }
    const conlai = Number.isFinite(Number(r.conlai)) ? Number(r.conlai) : Number(r.sl) || 99;
    if (conlai < opts.minSlots) {
      filteredOutReasons.slots += 1;
      continue;
    }

    const lockSpec = opts.locks.get(ma);
    const nhom = String(r.nhom ?? '').trim();
    const to = String(r.to ?? '').trim();
    if (lockSpec) {
      if (lockSpec.nhom && nhom !== lockSpec.nhom) {
        filteredOutReasons.lockMismatch += 1;
        continue;
      }
      if (lockSpec.to !== '' && to !== lockSpec.to) {
        filteredOutReasons.lockMismatch += 1;
        continue;
      }
    }

    const tkbRaw = String(r.tkbText || r.tkb || r.tkbHtml || '').trim();
    const parsedTkb = parseVietnameseTkb(tkbRaw);
    if (!parsedTkb.sessions.length) {
      filteredOutReasons.noTkb += 1;
      continue;
    }

    if (opts.noEvening && parsedTkb.sessions.some((s) => s.maxPeriod >= 13)) {
      filteredOutReasons.evening += 1;
      continue;
    }
    if (opts.noEarly && parsedTkb.sessions.some((s) => s.minPeriod <= 2)) {
      filteredOutReasons.early += 1;
      continue;
    }
    if (opts.avoidDays.size > 0 && parsedTkb.sessions.some((s) => opts.avoidDays.has(s.day))) {
      filteredOutReasons.avoidDay += 1;
      continue;
    }
    if (opts.avoidTeachers.length > 0) {
      const hay = `${tkbRaw} ${parsedTkb.teachers.join(' ')}`.toLowerCase();
      if (opts.avoidTeachers.some((t) => hay.includes(t))) {
        filteredOutReasons.avoidTeacher += 1;
        continue;
      }
    }

    const groupObj = {
      ma,
      ten: String(r.ten || '').trim(),
      nhom,
      to,
      tc: Number(r.tc) || 0,
      lop: String(r.lop || '').trim(),
      sl: Number(r.sl) || 0,
      conlai,
      tkbText: tkbRaw,
      disabled: Boolean(r.disabled),
      checked: Boolean(r.checked),
      sessions: parsedTkb.sessions,
      teachers: parsedTkb.teachers,
      daysMask: parsedTkb.sessions.reduce((acc, s) => acc | (1 << s.day), 0),
    };
    groupObj.signature = buildScheduleSignature(groupObj);

    if (!byCourse.has(ma)) byCourse.set(ma, []);
    byCourse.get(ma).push(groupObj);
  }

  const courseEntries = [];
  for (const [ma, candidates] of byCourse.entries()) {
    // Deduplicate identical schedule signatures per course, keeping top 2 by preferred teacher / conlai
    const sigBuckets = new Map();
    for (const c of candidates) {
      if (!sigBuckets.has(c.signature)) sigBuckets.set(c.signature, []);
      sigBuckets.get(c.signature).push(c);
    }
    const reduced = [];
    for (const bucket of sigBuckets.values()) {
      bucket.sort((a, b) => {
        const aPref = opts.preferTeachers.some((t) => `${a.tkbText} ${a.teachers.join(' ')}`.toLowerCase().includes(t)) ? 1 : 0;
        const bPref = opts.preferTeachers.some((t) => `${b.tkbText} ${b.teachers.join(' ')}`.toLowerCase().includes(t)) ? 1 : 0;
        if (bPref !== aPref) return bPref - aPref;
        return b.conlai - a.conlai;
      });
      reduced.push(...bucket.slice(0, 2));
    }
    reduced.sort((a, b) => countBits(a.daysMask) - countBits(b.daysMask) || b.conlai - a.conlai);
    courseEntries.push({ ma, candidates: reduced });
  }

  if (courseEntries.length === 0) {
    return {
      ok: false,
      error: 'Không có môn học hợp lệ sau khi lọc ràng buộc.',
      elapsedMs: Date.now() - t0,
      filteredOutReasons,
      topPlans: [],
    };
  }

  // Keep up to top 2 candidates per distinct schedule signature, capped cleanly to bound DFS branching
  courseEntries.forEach((entry) => {
    // Also attach integer index for bit-fast pair conflict matrix caching
    entry.candidates.forEach((cand) => {
      cand._id = -1;
    });
  });

  // Sort courses by MRV (Minimum Remaining Values = fewest candidates first)
  courseEntries.sort((a, b) => a.candidates.length - b.candidates.length);

  // Assign flat IDs and precompute pair conflict bitset (or Uint8Array lookup) for O(1) DFS inner loop
  const flatCandidates = [];
  for (const ce of courseEntries) {
    for (const c of ce.candidates) {
      c._id = flatCandidates.length;
      flatCandidates.push(c);
    }
  }
  const N = flatCandidates.length;
  const conflictMatrix = new Uint8Array(N * N);
  for (let i = 0; i < N; i += 1) {
    const a = flatCandidates[i];
    for (let j = i + 1; j < N; j += 1) {
      if (groupsConflict(a, flatCandidates[j])) {
        conflictMatrix[i * N + j] = 1;
        conflictMatrix[j * N + i] = 1;
      }
    }
  }

  // Forward-looking bitmask of remaining courses' minimum day overhead is unneeded when we pre-track min remaining days;
  // also compute upper bound score for branch-and-bound + cap node budget so solve always stays sub-250ms.
  const bestPlans = [];
  const seenPlanSigs = new Set();
  let nodesVisited = 0;
  const MAX_NODES = 65_000;
  const chosen = [];
  let minNumDaysFound = opts.maxDays;

  function insertPlan(plan) {
    const sig = plan.courses.map((c) => `${c.ma}:${c.signature}`).sort().join('||');
    if (seenPlanSigs.has(sig)) return;
    seenPlanSigs.add(sig);
    bestPlans.push(plan);
    bestPlans.sort((a, b) => b.score - a.score);
    if (bestPlans.length > opts.top * 4) bestPlans.pop();
    if (opts.objective === 'compact-days' && bestPlans.length >= opts.top * 2) {
      const topWorstDays = bestPlans[bestPlans.length - 1].numDays;
      if (topWorstDays < minNumDaysFound) minNumDaysFound = topWorstDays;
    }
  }

  function dfs(idx, curDaysMask) {
    if (nodesVisited >= MAX_NODES) return;
    if (idx === courseEntries.length) {
      const metrics = scorePlan(chosen, opts);
      const courses = chosen.map((c) => ({
        ma: c.ma,
        ten: c.ten,
        nhom: c.nhom,
        to: c.to,
        tc: c.tc,
        lop: c.lop,
        conlai: c.conlai,
        sl: c.sl,
        tkbText: c.tkbText,
        signature: c.signature,
      }));
      const registerOrder = [...courses]
        .sort((a, b) => a.conlai - b.conlai || a.ma.localeCompare(b.ma))
        .map((c) => ({
          ma: c.ma,
          ten: c.ten,
          nhom: c.nhom,
          to: c.to,
          conlai: c.conlai,
        }));
      insertPlan({
        score: metrics.score,
        days: metrics.days,
        numDays: metrics.numDays,
        spanDays: metrics.spanDays,
        totalGaps: metrics.totalGaps,
        eveningSessions: metrics.eveningSessions,
        earlySessions: metrics.earlySessions,
        totalCourses: courses.length,
        totalCredits: courses.reduce((s, x) => s + x.tc, 0),
        courses: courses.sort((a, b) => a.ma.localeCompare(b.ma)),
        registerOrder,
      });
      return;
    }

    const { candidates } = courseEntries[idx];
    const dayCeiling = opts.objective === 'compact-days' ? Math.min(opts.maxDays, minNumDaysFound + 1) : opts.maxDays;
    for (let k = 0; k < candidates.length; k += 1) {
      const cand = candidates[k];
      nodesVisited += 1;
      if (nodesVisited >= MAX_NODES) return;

      const nextDaysMask = curDaysMask | cand.daysMask;
      if (countBits(nextDaysMask) > dayCeiling) continue;

      const rowOff = cand._id * N;
      let conflict = false;
      for (let i = 0; i < chosen.length; i += 1) {
        if (conflictMatrix[rowOff + chosen[i]._id]) {
          conflict = true;
          break;
        }
      }
      if (conflict) continue;

      chosen.push(cand);
      dfs(idx + 1, nextDaysMask);
      chosen.pop();
    }
  }

  dfs(0, 0);

  const topPlans = bestPlans.slice(0, opts.top).map((p, idx) => ({
    rank: idx + 1,
    ...p,
  }));

  return {
    ok: topPlans.length > 0,
    courseCount: courseEntries.length,
    totalInputRows: rows.length,
    nodesVisited,
    elapsedMs: Date.now() - t0,
    filteredOutReasons,
    topPlans,
  };
}

function dayLabel(d) {
  return d === 8 ? 'CN' : `Thứ ${d}`;
}

function formatMarkdownReport(result) {
  if (!result.ok) {
    return `❌ Không tìm thấy phương án hợp lệ (${result.error || 'ràng buộc quá chặt'}).\nThống kê lọc: ${JSON.stringify(result.filteredOutReasons)}`;
  }
  const lines = [];
  lines.push(`Tìm thấy **${result.topPlans.length}** phương án tối ưu (${result.courseCount} môn, duyệt ${result.nodesVisited} nhánh trong ${result.elapsedMs}ms):`);
  for (const p of result.topPlans) {
    const dayStr = p.days.map(dayLabel).join(', ');
    lines.push(`\n### Phương án ${p.rank} — ${p.numDays} ngày (${dayStr}) | ${p.totalCourses} môn (${p.totalCredits} TC) | Điểm: ${p.score}`);
    lines.push(`- Lỗ trống giữa ca: **${p.totalGaps}** tiết | Buổi tối: **${p.eveningSessions}** | Buổi sáng sớm (t1-2): **${p.earlySessions}**`);
    lines.push(`- Thứ tự bấm ưu tiên chống cháy slot: ${p.registerOrder.map((x) => `${x.ma} (N${x.nhom}${x.to ? '-T' + x.to : ''}, còn ${x.conlai})`).join(' → ')}`);
    for (const c of p.courses) {
      lines.push(`  - \`${c.ma}\` **${c.ten}** — Nhóm \`${c.nhom}${c.to ? ' / Tổ ' + c.to : ''}\` (${c.tc} TC, còn **${c.conlai}**): ${c.tkbText}`);
    }
  }
  return lines.join('\n');
}

function parseCliArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--input') out.input = argv[++i];
    else if (a === '--json-out') out.jsonOut = argv[++i];
    else if (a === '--objective') out.objective = argv[++i];
    else if (a === '--max-days') out.maxDays = Number(argv[++i]);
    else if (a === '--min-slots') out.minSlots = Number(argv[++i]);
    else if (a === '--top') out.top = Number(argv[++i]);
    else if (a === '--no-evening') out.noEvening = true;
    else if (a === '--no-early') out.noEarly = true;
    else if (a === '--include-disabled') out.includeDisabled = true;
    else if (a === '--avoid-days') out.avoidDays = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--prefer-days') out.preferDays = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--include') out.include = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--exclude') out.exclude = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--lock') out.locks = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--prefer-teachers') out.preferTeachers = String(argv[++i] || '').split(',').filter(Boolean);
    else if (a === '--avoid-teachers') out.avoidTeachers = String(argv[++i] || '').split(',').filter(Boolean);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.input) {
    console.error('Usage: node optimize-schedule.mjs --input <courses.json> [--objective compact-days|balanced|morning-only|afternoon-only] [--max-days 4] [--no-evening] [--no-early] [--min-slots 1] [--include-disabled] [--exclude MA1,MA2] [--lock MA:NHOM:TO] [--top 3] [--json-out plan.json]');
    process.exit(1);
  }
  const raw = JSON.parse(readFileSync(args.input, 'utf-8'));
  const result = solveSchedules(raw, args);
  if (args.jsonOut) {
    writeFileSync(args.jsonOut, JSON.stringify(result, null, 2), 'utf-8');
  }
  console.log(formatMarkdownReport(result));
  if (!result.ok) process.exit(2);
}
