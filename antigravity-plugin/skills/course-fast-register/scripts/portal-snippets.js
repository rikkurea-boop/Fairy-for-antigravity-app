/**
 * Self-contained browser snippets for Chrome DevTools MCP (`evaluate_script`)
 * targeting PTIT QLDT (`#/dangkymonhoc`), Edusoft Angular portals, and standard
 * Vietnamese university course registration tables.
 *
 * Notice each exported function is self-contained inside its body so calling
 * `evaluate_script` with `fn.toString()` works without external globals.
 */

export function extractPortalCourses() {
  const txt = (el) => ((el && (el.innerText ?? el.textContent)) || '').replace(/\s+/g, ' ').trim();
  const url = location.href;
  const bodyText = txt(document.body).slice(0, 600);

  if (/\/login|dang-nhap|sso\//i.test(url) && document.querySelector('input[type="password"]')) {
    return { ok: false, lockedReason: 'not_logged_in', url, rows: [], registered: [] };
  }

  const comboboxes = Array.from(document.querySelectorAll('ng-select, p-dropdown, select, [role="combobox"]')).map((el) => ({
    tag: el.tagName,
    text: txt(el),
    inputVal: el.querySelector('input') ? el.querySelector('input').value : null,
    disabled:
      el.hasAttribute('disabled') ||
      el.classList.contains('p-disabled') ||
      el.classList.contains('ng-select-disabled'),
  }));

  const tables = Array.from(document.querySelectorAll('table'));
  const checkboxes = Array.from(document.querySelectorAll('input[type="checkbox"]'));
  const enabledCount = checkboxes.filter((c) => !c.disabled).length;
  const disabledCount = checkboxes.filter((c) => c.disabled).length;
  const checkedCount = checkboxes.filter((c) => c.checked).length;

  // Detect column mapping via <thead> header names if available; default to PTIT table[0] indices
  const sourceTable = checkboxes[0]?.closest('table') || tables[0] || null;
  const colIdx = { cb: 0, ma: 1, ten: 2, nhom: 3, to: 4, tc: 5, lop: 6, sl: 7, conlai: 8, tkb: 9 };
  if (sourceTable) {
    const ths = Array.from(sourceTable.querySelectorAll('thead th, thead td')).map((h) => txt(h).toLowerCase());
    ths.forEach((h, idx) => {
      if (/mã\s*(?:mh|hp|học phần|môn)/.test(h)) colIdx.ma = idx;
      else if (/tên\s*(?:mh|hp|học phần|môn)/.test(h)) colIdx.ten = idx;
      else if (/^nhóm/.test(h) && !/tổ/.test(h)) colIdx.nhom = idx;
      else if (/^tổ/.test(h)) colIdx.to = idx;
      else if (/số\s*tc|^tc$/.test(h)) colIdx.tc = idx;
      else if (/^lớp/.test(h)) colIdx.lop = idx;
      else if (/^sl$|sĩ\s*số/.test(h)) colIdx.sl = idx;
      else if (/còn\s*lại|^cl$/.test(h)) colIdx.conlai = idx;
      else if (/thời\s*khóa\s*biểu|^tkb$|lịch\s*học/.test(h)) colIdx.tkb = idx;
    });
  }

  const rows = [];
  if (sourceTable) {
    const trList = Array.from(sourceTable.querySelectorAll('tbody tr'));
    const iterRows = trList.length ? trList : Array.from(sourceTable.querySelectorAll('tr')).slice(1);
    for (const tr of iterRows) {
      const tds = Array.from(tr.querySelectorAll('td'));
      if (tds.length < 6) continue;
      const cells = tds.map((td) => txt(td));
      const ma = String(cells[colIdx.ma] || '').trim().toUpperCase();
      if (!ma) continue;
      const cb = tr.querySelector('input[type="checkbox"]');
      const tkbTd = tds[colIdx.tkb];
      const tkbMultiline = tkbTd
        ? String(tkbTd.innerText || tkbTd.textContent || '')
            .replace(/\r/g, '')
            .replace(/[ \t]+/g, ' ')
            .trim()
        : String(cells[colIdx.tkb] || '');
      rows.push({
        ma,
        ten: String(cells[colIdx.ten] || '').trim(),
        nhom: String(cells[colIdx.nhom] || '').trim(),
        to: String(cells[colIdx.to] || '').trim(),
        tc: Number(String(cells[colIdx.tc] || '').replace(/[^\d.]/g, '')) || 0,
        lop: String(cells[colIdx.lop] || '').trim(),
        sl: Number(String(cells[colIdx.sl] || '').replace(/[^\d]/g, '')) || 0,
        conlai: Number(String(cells[colIdx.conlai] || '').replace(/[^\d]/g, '')) || 0,
        tkbText: tkbMultiline,
        disabled: cb ? Boolean(cb.disabled) : true,
        checked: cb ? Boolean(cb.checked) : false,
      });
    }
  }

  const regTable = tables.find((t) => t !== sourceTable && /mã\s*mh|trạng\s*thái|ngày\s*đăng\s*ký/i.test(txt(t))) || tables[1] || null;
  const registered = [];
  if (regTable) {
    for (const tr of regTable.querySelectorAll('tbody tr')) {
      const cells = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
      if (cells.length >= 5 && cells[1] && !/không\s*ti.?m\s*th.?y/i.test(cells[0])) {
        registered.push({
          ma: cells[1],
          ten: cells[2],
          nhom_to: cells[3],
          tc: cells[4],
          lop: cells[5] || '',
          ngay_dk: cells[6] || '',
          trang_thai: cells[7] || '',
        });
      }
    }
  }

  const headerNote = Array.from(document.querySelectorAll('*'))
    .map((e) => txt(e))
    .find((s) => s.startsWith('Danh sách môn học đã đăng ký:')) || '';

  const lockedReason = rows.length === 0
    ? 'no_course_rows'
    : enabledCount === 0 && disabledCount > 0
      ? 'all_checkboxes_disabled'
      : '';

  return {
    ok: rows.length > 0,
    url,
    lockedReason,
    comboboxes,
    totalRows: rows.length,
    enabledCount,
    disabledCount,
    checkedCount,
    headerNote,
    bodySnippet: bodyText,
    rows,
    registered,
  };
}

export async function fastRegisterBatch(targets = [], options = {}) {
  const dryRun = Boolean(options?.dryRun);
  const waitMs = Math.max(1500, Number(options?.waitMs) || 6000);
  const stepDelayMs = Math.max(80, Number(options?.stepDelayMs) || 200);
  const txt = (el) => ((el && (el.innerText ?? el.textContent)) || '').replace(/\s+/g, ' ').trim();

  const detectSecurityOrSessionBlock = () => {
    const captchaEl = document.querySelector(
      'iframe[src*="recaptcha"], iframe[src*="turnstile"], iframe[src*="hcaptcha"], .g-recaptcha, .h-captcha, .cf-turnstile'
    );
    if (captchaEl) return 'captcha_widget_detected';
    if (/\/login|dang-nhap/i.test(location.href) && document.querySelector('input[type="password"]')) {
      return 'session_logged_out';
    }
    const visModals = Array.from(document.querySelectorAll('.modal.show, ngb-modal-window, .p-dialog, .swal2-popup'));
    for (const m of visModals) {
      const mText = txt(m).toLowerCase();
      if (/captcha|mã xác nhận|nhập mã|otp|phiên đăng nhập hết hạn|đăng nhập lại/.test(mText)) {
        return `modal_security_prompt:${mText.slice(0, 80)}`;
      }
    }
    return '';
  };

  const getVisibleModal = () => {
    for (const m of document.querySelectorAll('.modal.show, ngb-modal-window, .p-dialog, .swal2-popup')) {
      if (m.offsetParent !== null || getComputedStyle(m).display !== 'none') return m;
    }
    return null;
  };

  const findRow = (ma, nhom, to) => {
    const wantMa = String(ma || '').trim().toUpperCase();
    const wantNhom = String(nhom ?? '').trim();
    const wantTo = String(to ?? '').trim();
    for (const cb of document.querySelectorAll('input[type="checkbox"]')) {
      const tr = cb.closest('tr');
      if (!tr) continue;
      const cells = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
      if (String(cells[1] || '').toUpperCase() === wantMa && cells[3] === wantNhom && ((cells[4] || '') === wantTo)) {
        return { cb, tr, cells };
      }
    }
    return null;
  };

  const results = [];
  let aborted = '';

  for (const t of targets) {
    const blockReason = detectSecurityOrSessionBlock();
    if (blockReason) {
      aborted = 'manual_intervention_required';
      results.push({ ...t, status: 'aborted', reason: blockReason });
      break;
    }

    const found = findRow(t.ma, t.nhom, t.to);
    if (!found) {
      results.push({ ...t, status: 'not_found' });
      continue;
    }
    if (found.cb.disabled) {
      results.push({ ...t, status: 'disabled', conlai: found.cells[8] || '' });
      continue;
    }
    if (found.cb.checked) {
      results.push({ ...t, status: 'already_checked', conlai: found.cells[8] || '' });
      continue;
    }
    if (dryRun) {
      results.push({ ...t, status: 'ready_dry_run', conlai: found.cells[8] || '' });
      continue;
    }

    found.tr.scrollIntoView({ block: 'center' });
    const label = found.tr.querySelector('label.custom-control-label');
    (label || found.cb).click();

    let settled = false;
    const pollTicks = Math.ceil(waitMs / 100);
    for (let i = 0; i < pollTicks; i += 1) {
      await new Promise((r) => setTimeout(r, 100));
      const secBlock = detectSecurityOrSessionBlock();
      if (secBlock) {
        aborted = 'manual_intervention_required';
        results.push({ ...t, status: 'aborted', reason: secBlock });
        settled = true;
        break;
      }
      const modal = getVisibleModal();
      if (modal) {
        const mText = txt(modal);
        results.push({ ...t, status: 'modal_error', modalText: mText });
        const closeBtn = modal.querySelector('button.btn-close, button');
        if (closeBtn) closeBtn.click();
        await new Promise((r) => setTimeout(r, 250));
        settled = true;
        break;
      }
      const tables = document.querySelectorAll('table');
      const regText = tables[1] ? txt(tables[1]) : '';
      if (regText.includes(String(t.ma).toUpperCase()) && found.cb.checked) {
        results.push({ ...t, status: 'registered', conlaiBefore: found.cells[8] || '' });
        settled = true;
        break;
      }
    }
    if (aborted) break;
    if (!settled) {
      results.push({ ...t, status: 'timeout', checked: Boolean(found.cb.checked) });
    }
    await new Promise((r) => setTimeout(r, stepDelayMs));
  }

  const tables = document.querySelectorAll('table');
  const regRows = tables[1] ? Array.from(tables[1].querySelectorAll('tbody tr')).map((r) => txt(r)) : [];
  const headerNote = Array.from(document.querySelectorAll('*'))
    .map((e) => txt(e))
    .find((s) => s.startsWith('Danh sách môn học đã đăng ký:')) || '';

  return { ok: !aborted, aborted, dryRun, results, headerNote, regRows };
}

export function verifyRegisteredSchedule() {
  const txt = (el) => ((el && (el.innerText ?? el.textContent)) || '').replace(/\s+/g, ' ').trim();
  const tables = document.querySelectorAll('table');
  const regTable = tables[1] || null;
  const registered = [];
  let totalCredits = 0;
  if (regTable) {
    for (const tr of regTable.querySelectorAll('tbody tr')) {
      const cells = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
      if (cells.length >= 6 && cells[1] && !/không\s*ti.?m\s*th.?y/i.test(cells[0])) {
        const tc = Number(String(cells[4] || '').replace(/[^\d.]/g, '')) || 0;
        totalCredits += tc;
        registered.push({
          ma: cells[1],
          ten: cells[2],
          nhom_to: cells[3],
          tc,
          lop: cells[5] || '',
          ngay_dk: cells[6] || '',
          trang_thai: cells[7] || '',
        });
      }
    }
  }
  const checkedRows = [];
  for (const cb of document.querySelectorAll('input[type="checkbox"]')) {
    if (!cb.checked) continue;
    const tr = cb.closest('tr');
    const cells = tr ? Array.from(tr.querySelectorAll('td')).map((td) => txt(td)) : [];
    checkedRows.push({
      ma: cells[1] || '',
      ten: cells[2] || '',
      nhom: cells[3] || '',
      to: cells[4] || '',
      tc: cells[5] || '',
      conlai: cells[8] || '',
      tkbText: cells[9] || '',
    });
  }
  const headerNote = Array.from(document.querySelectorAll('*'))
    .map((e) => txt(e))
    .find((s) => s.startsWith('Danh sách môn học đã đăng ký:')) || '';

  return {
    ok: true,
    url: location.href,
    headerNote,
    totalCourses: registered.length,
    totalCredits,
    registered,
    checkedCount: checkedRows.length,
    checkedRows,
  };
}
