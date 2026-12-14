// 소모품 현황판 (탭: 개요 / 재고 / 발주 요청 / 기록 / 재고 올리기) — n8n 현황 API를 읽어서 그려요.
//   GET {API_URL} → { updatedAt, counts{low,soon,ok,used7}, stock[], recent[], order{requestedAt, items[], approvedAmount} }
const CFG = window.BOARD_CONFIG || {};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const won = (n) => Number(n || 0).toLocaleString('ko-KR');
const KEY = { 부족: 'low', '곧 소진': 'soon', 정상: 'ok' };
const OKEY = { 대기: 'wait', 승인: 'done', 보류: 'hold' };
const TITLES = { overview: '개요', stock: '재고', orders: '발주 요청', logs: '기록', upload: '재고 올리기' };
const hm = (v) => { const m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/); return m ? `${+m[2]}월 ${+m[3]}일 ${m[4].padStart(2, '0')}:${m[5]}` : ''; };
let data = null, filter = 'all', query = '', oFilter = 'auto', oSort = { k: 'no', d: 1 }, lFrom = '', lTo = '', lPreset = 'all',
  sSort = { k: '', d: 1 };
const sf = { cat: '', maker: '', ord: '', days: '' };          // 재고 필터

/* 탭 */
function route() {
  const raw = (location.hash || '#overview').slice(1);
  const tab = raw === 'ordersheet' ? 'orders' : raw;
  const t = TITLES[tab] ? tab : 'overview';
  Object.keys(TITLES).forEach((k) => { $('v-' + k).hidden = k !== t; });
  document.querySelectorAll('.nav a[data-tab]').forEach((a) => a.classList.toggle('on', a.dataset.tab === t));
  $('pageTitle').textContent = TITLES[t];
  window.scrollTo(0, 0);
  if (t === 'logs') fitLogs();
  if (raw === 'ordersheet') { const s = $('sheet'); s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash'); }
}

/* 데이터 */
async function load() {
  $('refresh').disabled = true;
  try {
    const res = await fetch(CFG.API_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    data = await res.json();
    renderAll();
  } catch (e) {
    $('updated').innerHTML = '<span class="err">현황을 불러오지 못했어요. config.js의 API 주소와 n8n 게시 상태를 확인해 주세요.</span>';
  }
  $('refresh').disabled = false;
}

function renderAll() {
  const c = data.counts || {};
  const waits = (data.order?.items || []).filter((i) => i.status === '대기').length;
  $('updated').textContent = hm(data.updatedAt) + ' 기준 · 1분마다 새로고침';
  $('nLow').textContent = c.low || '';
  $('nWait').textContent = waits || '';
  renderOverview(); renderStock(); renderOrders(); renderLogs();
}

/* 공통 조각 */
const status = (s) => `<span class="st ${KEY[s] || 'ok'}">${esc(s)}</span>`;
const kindTag = (k) => (k === '입고' ? '<span class="kind in">채움</span>' : k === '조정' ? '<span class="kind adj">실사 조정</span>' : '<span class="kind out">사용</span>');
const place = (l) => (l.place && l.place !== '미기재' ? l.place : '');


/* 개요 */
function renderOverview() {
  const c = data.counts || {}, total = (c.low || 0) + (c.soon || 0) + (c.ok || 0);
  $('kpis').innerHTML = [
    [c.low ? 'low' : '', '부족', c.low, `/ ${total}종`, '#stock', '부족'], ['', '곧 소진', c.soon, '종', '#stock', '곧 소진'],
    ['', '정상', c.ok, '종', '#stock', '정상'], ['', '최근 7일 사용', c.used7, '건', '#logs', ''],
  ].map(([cls, k, n, u, href, f]) => `<a class="kpi ${cls}" href="${href}" data-f="${f}"><span>${k}</span><b>${n || 0}<small>${u}</small></b></a>`).join('');

  const att = (data.stock || []).filter((s) => s.status !== '정상').slice(0, 8);
  $('attention').innerHTML = att.length ? att.map((s) => {
    const d = s.days === null || s.days === undefined ? '사용 없음' : s.days <= 0 ? '오늘 소진' : `${s.days}일 뒤`;
    return `<li><div class="nm"><b>${esc(s.name)}</b><small>남은 ${esc(s.stock)}${esc(s.unit)} · 안전 ${esc(s.safe)}${esc(s.unit)} · ${d}</small></div>${status(s.status)}</li>`;
  }).join('') : '<li class="empty">지금 부족한 품목이 없어요.</li>';

  const items = data.order?.items || [];
  if (!items.length) { $('orderMini').innerHTML = '<p class="empty">아직 발주 요청이 없어요.</p>'; }
  else {
    const n = (s) => items.filter((i) => i.status === s).length, T = items.length;
    $('orderMini').innerHTML = `
      <div class="prog"><span style="width:${n('승인') / T * 100}%;background:var(--ok)"></span><span style="width:${n('보류') / T * 100}%;background:var(--line-2)"></span></div>
      <div class="mini"><span class="st done">승인 ${n('승인')}</span><span class="st hold">보류 ${n('보류')}</span><span class="st wait">대기 ${n('대기')}</span></div>
      <p class="note">${hm(data.order.requestedAt)} 점검 · 총 ${T}건${data.order.approvedAmount ? ` · 승인 금액 ${won(data.order.approvedAmount)}원` : ''}</p>`;
  }
  const recent = (data.recent || []).slice(0, 6);
  $('feedMini').innerHTML = recent.length ? recent.map((l) => `<li><time>${esc(l.at)}</time><div><b>${esc(l.name)}</b> ${esc(l.qty)}${esc(l.unit)}${kindTag(l.kind)}<small>${esc([l.who, place(l)].filter(Boolean).join(' · '))}</small></div></li>`).join('')
    : '<li class="empty">기록이 아직 없어요.</li>';
}

/* 재고 */
const STOCK_ST = ['부족', '곧 소진', '정상'];
const num = (n) => +Number(n || 0).toFixed(2);
const SSORT = {
  name: (a, b) => String(a.name).localeCompare(String(b.name), 'ko'),
  stock: (a, b) => a.stock - b.stock,
  safe: (a, b) => a.safe - b.safe,
  gap: (a, b) => (a.stock - a.safe) - (b.stock - b.safe),
  used30: (a, b) => (a.used30 || 0) - (b.used30 || 0),
  days: (a, b) => (a.days ?? 1e9) - (b.days ?? 1e9),
  status: (a, b) => rank(STOCK_ST, a.status) - rank(STOCK_ST, b.status),
};
// 상태 | 품목 | 단위 | 현재고 | 안전재고 | 과부족 | 30일 사용 | 소진 예상 | 발주
const SCOLS = [['status', '상태', 'c-st'], ['name', '품목 / 규격', 'c-name'], ['', '단위', 'c-unit'], ['stock', '현재고', 'c-stock r'], ['safe', '안전재고', 'c-safe r'],
  ['gap', '과부족', 'c-gap r'], ['used30', '30일 사용', 'c-used r'], ['days', '소진 예상', 'c-days r'], ['', '발주', 'c-ord']];
function stockTable(rows) {
  const ord = new Map((data.order?.items || []).map((i) => [i.name, i.status]));
  const head = SCOLS.map(([k, t, cls]) => `<th class="${cls}">${k ? `<button type="button" data-s="${k}" class="${sSort.k === k ? `on${sSort.d < 0 ? ' desc' : ''}` : ''}">${t}</button>` : t}</th>`).join('');
  const body = rows.map((s) => {
    const gap = num(s.stock - s.safe), o = ord.get(s.name);
    const days = s.days === null || s.days === undefined ? '-' : s.days <= 0 ? '오늘' : `${s.days}일 뒤`;
    const sub = [s.spec, s.maker].filter(Boolean).join(' · ');
    return `<tr class="r-${KEY[s.status] || 'ok'}">
      <td class="c-st">${status(s.status)}</td>
      <td class="c-name" title="${esc(s.name)}${sub ? ' — ' + esc(sub) : ''}"><b>${esc(s.name)}</b><small>${esc(sub)}</small></td>
      <td class="c-unit">${esc(s.unit)}</td>
      <td class="c-stock r">${esc(s.stock)}<small>${esc(s.unit)}</small></td>
      <td class="c-safe r">${esc(s.safe)}</td>
      <td class="c-gap r ${gap < 0 ? 'neg' : gap > 0 ? 'pos' : 'zero'}">${gap < 0 ? '−' + -gap : gap > 0 ? '+' + gap : '0'}</td>
      <td class="c-used r">${s.used30 ? esc(s.used30) : '-'}</td>
      <td class="c-days r">${days}</td>
      <td class="c-ord ${OKEY[o] || ''}" title="${o ? `오늘 발주 요청: ${esc(o)}` : '오늘 발주 요청 없음'}">${o ? esc(o) : '-'}</td>
    </tr>`;
  }).join('');
  return `<table class="stable"><thead class="sorth"><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
// 고를 수 있는 값이 바뀔 때만 목록을 다시 채워요 (열어 둔 선택 상자가 새로고침 때 닫히지 않게)
function fillSelect(el, values, cur) {
  const key = values.join('\u0001');
  if (el.dataset.k !== key) { el.dataset.k = key; el.innerHTML = '<option value="">전체</option>' + values.map((v) => `<option>${esc(v)}</option>`).join(''); }
  el.value = values.includes(cur) ? cur : '';
  return el.value;
}
const uniq = (list) => [...new Set(list.filter(Boolean).map(String))].sort((a, b) => a.localeCompare(b, 'ko'));
function renderStock() {
  const all = data.stock || [], q = query.toLowerCase();
  const ord = new Map((data.order?.items || []).map((i) => [i.name, i.status]));
  const cats = uniq(all.map((s) => s.category));          // 품목에 category(분류)가 오면 분류 필터가 생겨요
  $('fCat').parentElement.hidden = !cats.length;
  sf.cat = fillSelect($('fCat'), cats, sf.cat);
  sf.maker = fillSelect($('fMaker'), uniq(all.map((s) => s.maker)), sf.maker);
  $('fOrd').value = sf.ord; $('fDays').value = sf.days; $('fStatus').value = filter;
  document.querySelectorAll('#filters select').forEach((el) => el.classList.toggle('on', !!el.value && el.value !== 'all'));
  const pass = (s) => (!q || [s.name, s.spec, s.maker, s.category].some((v) => String(v || '').toLowerCase().includes(q)))
    && (!sf.cat || s.category === sf.cat) && (!sf.maker || s.maker === sf.maker)
    && (!sf.ord || (sf.ord === 'any' ? ord.has(s.name) : sf.ord === 'none' ? !ord.has(s.name) : ord.get(s.name) === sf.ord))
    && (!sf.days || (sf.days === 'none' ? s.days === null || s.days === undefined : s.days !== null && s.days !== undefined && s.days <= +sf.days));
  const found = all.filter(pass);
  document.querySelectorAll('#seg .st').forEach((b) => {          // 상태별 건수는 보여 주기만 해요 (고르는 건 상태 선택 상자)
    b.querySelector('b').textContent = found.filter((s) => b.dataset.f === 'all' || s.status === b.dataset.f).length;
  });
  const rows = found.filter((s) => filter === 'all' || s.status === filter);
  if (sSort.k) rows.sort((a, b) => SSORT[sSort.k](a, b) * sSort.d || SSORT.name(a, b));   // 기본은 n8n이 준 순서(급한 것부터)
  const filtered = rows.length < all.length || !!q || filter !== 'all' || Object.values(sf).some(Boolean);
  $('fReset').hidden = !filtered;
  $('stockTable').innerHTML = rows.length ? stockTable(rows) : '<p class="empty">조건에 맞는 품목이 없어요.</p>';
  $('stockNote').textContent = '과부족 = 현재고 − 안전재고 · 발주 = 오늘 발주 요청의 처리 상태 · 머리글을 누르면 정렬돼요.';
}
function resetStockFilters() { filter = 'all'; query = ''; $('q').value = ''; Object.keys(sf).forEach((k) => { sf[k] = ''; }); }

/* 발주 요청 */
function approved() { return (data?.order?.items || []).filter((i) => i.status === '승인'); }
function renderSheet() {
  const list = approved(), o = data.order || {};
  const total = list.reduce((s, i) => s + (i.amount || 0), 0);
  $('sheetHint').textContent = list.length ? `${hm(o.requestedAt)} 점검에서 승인된 ${list.length}개 품목이에요.` : '아직 승인된 품목이 없어요. 텔레그램에서 승인하면 여기에 모여요.';
  $('printMeta').textContent = `${hm(o.requestedAt)} 점검 · ${list.length}개 품목 · 합계 ${won(total)}원`;
  $('csv').disabled = $('print').disabled = $('erp').disabled = !list.length;
  if (!list.length) { $('sheetTable').innerHTML = ''; return; }
  $('sheetTable').innerHTML = `<thead><tr><th>No</th><th>품목 / 규격</th><th class="r">수량</th><th class="r">단가</th><th class="r">금액</th><th>구매 사유</th></tr></thead>
    <tbody>${list.map((i, k) => `<tr><td>${k + 1}</td><td><b>${esc(i.name)}</b><small>${esc([i.spec, i.erp?.업체].filter(Boolean).join(' · '))}</small></td>
      <td class="r">${esc(i.qty)} ${esc(i.unit)}</td><td class="r">${i.price ? won(i.price) : '-'}</td><td class="r">${i.amount ? won(i.amount) : '-'}</td>
      <td class="why">${esc(i.basis || i.reason)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td></td><td>합계</td><td></td><td></td><td class="r">${won(total)}원</td><td></td></tr></tfoot>`;
}
function downloadCSV() {
  const list = approved(); if (!list.length) return;
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['No', '품목', '규격', '수량', '단위', '단가(VAT포함)', '금액', '구매 사유', 'AI 추천 이유', '승인일시']]
    .concat(list.map((i, k) => [k + 1, i.name, i.spec, i.qty, i.unit, i.price || '', i.amount || '', i.basis, i.reason, i.processedAt]));
  rows.push(['', '합계', '', '', '', '', list.reduce((s, i) => s + (i.amount || 0), 0), '', '', '']);
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const d = String(data.order.requestedAt || '').slice(0, 10) || 'order';
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `주문서_${d}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// 통합정보시스템 소모품 신청 양식(ERP에서 내려받는 엑셀)과 같은 칸 순서로 내려받기
const ERP_HEAD = ['번호', '신청학과', '품목명', '규격/모델', '단위', '필요', '현보유', '신청', '추정단가\n(VAT 포함)', '추정금액\n(자동계산)',
  '수량산출근거', '기능/용도', '실험실습센터', '사용구분', '사용공간', '반복신청여부', '신청구분', '신청사유', '제조회사명', '비고'];
function downloadERP() {
  const list = approved(); if (!list.length) return;
  const rows = list.map((i, k) => {
    const e = i.erp || {}, now = Number(i.stockNow) || 0, q = Number(i.qty) || 0;
    return [k + 1, CFG.DEPT || '', e.품목명 || i.name, e.규격 || i.spec || '', e.단위 || i.unit || '', now + q, now, q,
      i.price || '', i.amount || (i.price || 0) * q, '기타', e.기능용도 || '', e.센터 || '', e.사용구분 || '', e.사용공간 || '',
      'N', '추가신청', e.신청사유 || '', e.업체 || '', i.basis || i.reason || ''];
  });
  const total = rows.reduce((s, r) => s + (Number(r[9]) || 0), 0);
  const d = String(data.order.requestedAt || '').slice(0, 10) || today();
  const name = `소모품_신청양식_${CFG.DEPT || ''}_${d}`;
  if (window.XLSX) {
    const ws = XLSX.utils.aoa_to_sheet([ERP_HEAD].concat(rows, [['', '', '', '', '', '', '', '', '', total]]));
    ws['!cols'] = [4, 14, 30, 30, 6, 6, 6, 6, 12, 12, 10, 30, 18, 8, 26, 8, 9, 22, 14, 50].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, '소모품'); XLSX.writeFile(wb, name + '.xlsx');
  } else {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob(['\ufeff' + [ERP_HEAD].concat(rows).map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.csv'; a.click();
  }
}

const ORDER_ST = ['대기', '승인', '보류'];
const rank = (list, v) => { const k = list.indexOf(v); return k < 0 ? list.length : k; };
const OSORT = {
  no: (a, b) => (a.no || 0) - (b.no || 0),
  name: (a, b) => String(a.name).localeCompare(String(b.name), 'ko'),
  amount: (a, b) => (a.amount || 0) - (b.amount || 0),
  status: (a, b) => rank(ORDER_ST, a.status) - rank(ORDER_ST, b.status),
};
const dayLabel = (v) => { const m = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})\s+(\d{1,2}):(\d{2})/); if (!m) return ['날짜 없음', ''];
  return [`${+m[2]}월 ${+m[3]}일 (${'일월화수목금토'[new Date(+m[1], +m[2] - 1, +m[3]).getDay()]})`, `${m[4].padStart(2, '0')}:${m[5]} 점검`]; };
function renderOrders() {
  renderSheet();
  // n8n이 지난 점검까지 orders[]로 주면 날짜별로 쌓고, 아니면 가장 최근 점검(order) 한 장만 보여요
  const checks = (Array.isArray(data.orders) && data.orders.length ? data.orders : [data.order]).filter((o) => o && (o.items || []).length);
  $('otools').hidden = !checks.length;
  if (!checks.length) { $('orderCards').innerHTML = '<div class="card"><p class="empty">아직 발주 요청이 없어요.</p></div>'; return; }
  // 주문서(승인된 품목)가 기본이에요. 아직 승인된 게 없으면 전체를 먼저 보여 줘요
  const latest = checks[0].items, cnt = (s) => latest.filter((i) => i.status === s).length;
  const f = oFilter === 'auto' ? (cnt('승인') ? '승인' : 'all') : oFilter;
  $('oseg').innerHTML = [['승인', '주문서'], ['대기', '승인 대기'], ['보류', '보류'], ['all', '전체']]
    .map(([k, t]) => `<button type="button" data-f="${k}" class="${f === k ? 'on' : ''}">${t}<b>${k === 'all' ? latest.length : cnt(k)}</b></button>`).join('');
  const keep = {};          // 카드 안에서 내려 본 위치는 새로고침돼도 그대로
  document.querySelectorAll('#orderCards .ocard').forEach((el) => { keep[el.dataset.k] = el.querySelector('.oscroll').scrollTop; });
  const head = [['no', 'No'], ['name', '품목 / 규격'], ['', '구매 사유'], ['', '수량'], ['', '단가'], ['amount', '금액'], ['status', '상태']]
    .map(([k, t]) => (k ? `<button type="button" data-s="${k}" class="${oSort.k === k ? `on${oSort.d < 0 ? ' desc' : ''}` : ''}">${t}</button>` : `<span>${t}</span>`)).join('');
  const label = { 승인: '주문서 합계', 대기: '승인 대기 합계', 보류: '보류 합계', all: '전체 합계' }[f];
  const none = { 승인: '아직 승인된 품목이 없어요. 텔레그램에서 승인하면 주문서에 들어와요.', 대기: '승인을 기다리는 품목이 없어요.', 보류: '보류한 품목이 없어요.', all: '품목이 없어요.' }[f];
  $('orderCards').innerHTML = checks.map((o) => {
    const items = o.items || [], key = String(o.requestedAt), n = (s) => items.filter((i) => i.status === s).length;
    const [day, time] = dayLabel(o.requestedAt);
    const rows = items.filter((i) => f === 'all' || i.status === f).sort((a, b) => OSORT[oSort.k](a, b) * oSort.d || OSORT.no(a, b));
    const sum = rows.reduce((a, i) => a + (i.amount || 0), 0);
    return `<section class="card flush ocard" data-k="${esc(key)}">
      <header class="ohead"><div class="od"><b>${day} ${f === '승인' ? '주문서' : '발주 요청'}</b><span>${time} · 요청 ${items.length}건</span></div>
        <div class="mini"><span class="st done">승인 ${n('승인')}</span><span class="st wait">대기 ${n('대기')}</span><span class="st hold">보류 ${n('보류')}</span></div></header>
      <div class="oscroll"><div class="othead sorth">${head}</div>
      <ul class="rows olist">${rows.length ? rows.map((i, k) => {
        const why = i.basis || i.reason || '', sub = [i.spec, i.erp?.업체].filter(Boolean).join(' · ');
        const meta = [`${i.qty}${i.unit || ''}`, i.amount ? `${won(i.amount)}원` : ''].filter(Boolean).join(' · ');
        return `<li>
          <span class="no">${f === '승인' ? k + 1 : esc(i.no)}</span>
          <div class="nm"><b>${esc(i.name)}${i.level === '긴급' ? '<em>긴급</em>' : ''}</b><small class="s">${esc(sub)}</small><small class="m">${esc(meta)}</small></div>
          <span class="rsn" title="${esc([i.basis, i.reason].filter(Boolean).join('\n'))}">${esc(why)}</span>
          <span class="qty">${esc(i.qty)} ${esc(i.unit)}</span>
          <span class="sub">${i.price ? won(i.price) : '-'}</span>
          <span class="sub">${i.amount ? `<b>${won(i.amount)}</b>원` : '-'}</span>
          <span class="st ${OKEY[i.status] || 'wait'}">${esc(i.status)}</span>
        </li>`; }).join('') : `<li class="empty">${none}</li>`}</ul></div>
      <footer class="ofoot"><span>${label} · ${rows.length}개 품목</span><b>${won(sum)}원</b></footer>
    </section>`;
  }).join('');
  document.querySelectorAll('#orderCards .ocard').forEach((el) => { el.querySelector('.oscroll').scrollTop = keep[el.dataset.k] || 0; });
}

/* 기록 */
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => { const m = String(data?.updatedAt || '').match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : ymd(new Date()); };
// 기록 시각은 "MM/DD HH:mm"이라 연도가 없어요. 오늘보다 뒤 날짜면 작년 기록으로 봐요.
function logDate(at) {
  const m = String(at).match(/^(\d{1,2})\/(\d{1,2})/); if (!m) return '';
  const t = today(), md = `${pad(m[1])}-${pad(m[2])}`;
  return `${+t.slice(0, 4) - (md > t.slice(5) ? 1 : 0)}-${md}`;
}
function logRows(list) {
  let last = '';
  return list.map((l) => {
    const at = String(l.at), day = l.date || at.slice(0, 5);
    const wd = l.date ? ` (${'일월화수목금토'[new Date(l.date + 'T00:00:00').getDay()]})` : '';
    const head = day !== last ? `<li class="day">${+at.slice(0, 2)}월 ${+at.slice(3, 5)}일${wd}</li>` : '';
    last = day;
    return `${head}<li><time>${esc(at.slice(6))}</time><b class="ln">${esc(l.name)}</b>${kindTag(l.kind)}<span class="lq">${esc(l.qty)} <small>${esc(l.unit)}</small></span><span class="lp">${esc(place(l)) || '<i>-</i>'}</span><span class="lw">${esc(l.who)}</span></li>`;
  }).join('');
}
function renderLogs() {
  const all = data.recent || [], feed = $('feedAll'), keep = feed.scrollTop;
  if (lPreset !== 'all' && lPreset !== '') {          // 오늘 / 7일 / 30일: 새로고침될 때마다 오늘 기준으로 다시 잡아요
    const t = today().split('-').map(Number);
    lTo = today(); lFrom = ymd(new Date(t[0], t[1] - 1, t[2] - (+lPreset - 1)));
  }
  const first = all.map((l) => l.date || logDate(l.at)).filter(Boolean).sort()[0] || '';
  $('dFrom').value = lFrom; $('dTo').value = lTo;
  $('dFrom').min = $('dTo').min = first; $('dFrom').max = $('dTo').max = today();
  document.querySelectorAll('#lseg button').forEach((b) => b.classList.toggle('on', b.dataset.d === lPreset));
  const rows = all.filter((l) => { const d = l.date || logDate(l.at); return (!lFrom || d >= lFrom) && (!lTo || d <= lTo); });
  $('lcount').textContent = lFrom || lTo ? `${rows.length}건 · 전체 ${all.length}건` : `전체 ${all.length}건`;
  feed.innerHTML = rows.length ? logRows(rows) : `<li class="empty">${all.length ? '이 기간에는 기록이 없어요.' : '기록이 아직 없어요.'}</li>`;
  fitLogs(); feed.scrollTop = keep;
}
// 기록이 LOG_ROWS건을 넘으면 그만큼만 보이고 나머지는 목록 안에서 스크롤해요
function fitLogs() {
  const feed = $('feedAll'), N = CFG.LOG_ROWS || 10;
  if (!data || $('v-logs').hidden) return;
  const lis = feed.querySelectorAll('li:not(.day):not(.empty)');
  feed.style.maxHeight = '';
  if (lis.length <= N) return;
  const h = lis[N].offsetTop, phone = window.innerWidth <= 860;   // 휴대폰은 화면 높이의 72%까지만
  feed.style.maxHeight = (phone ? Math.min(h, Math.round(window.innerHeight * 0.72)) : h) + 'px';
}

/* 재고 올리기 — 파일은 화면에서 읽고, 확인과 시트 반영은 n8n(흐름 F)이 해요 */
let upRows = [], upBusy = false;
const UP_HEAD = ['품목', '관리단위', '지금 남은 수량(참고)', '구분 (입고/실사)', '수량', '메모'];
function downloadTemplate() {
  const stock = (data?.stock || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
  const rows = [UP_HEAD].concat(stock.map((s) => [s.name, s.unit, s.stock, '', '', '']));
  const guide = [['재고 올리기 양식 사용법'], [''], ['1. 바뀐 품목 줄에만 구분과 수량을 적어요. 비워 둔 줄은 반영하지 않아요.'],
    ['2. 구분 — 입고: 들어온 만큼 더해요 / 실사: 직접 센 개수로 바꿔요.'], ['3. 수량은 관리단위 기준이에요. (예: A4 용지는 박스, 0.2박스 = 1권)'],
    ['4. 표에 없는 품목은 시트에 먼저 등록해야 해요.']];
  const name = `재고_올리기_양식_${today()}`;
  if (window.XLSX) {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 18 }, { wch: 16 }, { wch: 8 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, ws, '재고 올리기');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(guide), '사용법');
    XLSX.writeFile(wb, name + '.xlsx');
  } else {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + '.csv'; a.click();
  }
}
async function readFile(file) {
  if (!window.XLSX) throw new Error('엑셀을 읽는 도구를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });
  const hi = aoa.findIndex((r) => r.some((c) => String(c).trim() === '품목'));
  if (hi < 0) throw new Error("첫 줄에 '품목' 칸이 있는 양식이 아니에요. [양식 내려받기]로 받은 파일을 써 주세요.");
  const head = aoa[hi].map((c) => String(c).replace(/\s+/g, ''));
  const col = (re) => head.findIndex((c) => re.test(c));
  const ci = { name: col(/^품목/), kind: col(/^구분/), qty: col(/^수량/), memo: col(/^메모|비고/) };
  if (ci.qty < 0) throw new Error("'수량' 칸을 찾지 못했어요. 양식의 칸 이름을 바꾸지 말아 주세요.");
  return aoa.slice(hi + 1).map((r, k) => ({ line: hi + k + 2, name: String(r[ci.name] ?? '').trim(), kind: ci.kind < 0 ? '' : String(r[ci.kind] ?? '').trim(),
    qty: String(r[ci.qty] ?? '').trim(), memo: ci.memo < 0 ? '' : String(r[ci.memo] ?? '').trim() }))
    .filter((r) => r.qty !== '' || r.kind !== '');          // 구분과 수량을 다 비운 줄은 반영 대상이 아니에요
}
async function sendUpload(mode) {
  const res = await fetch(CFG.UPLOAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ mode, payload: JSON.stringify(upRows) }).toString() });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
function renderUpload(r, fileName) {
  const rows = r.rows || [], bad = r.badCount || 0, ok = r.okCount || 0;
  const sum = bad ? `<p><span class="bad">${bad}줄을 고쳐야 해요.</span> 빨간 줄을 엑셀에서 고친 뒤 다시 올려 주세요.</p>`
    : `<p><span class="good">${ok}줄 모두 반영할 수 있어요.</span> 아래 내용을 확인하고 반영하세요.</p>`;
  const chg = (x) => x.ok ? `<span class="chg">${x.before} → <b>${x.after}</b>${x.diff ? `<em class="${x.diff > 0 ? 'up' : 'down'}">${x.diff > 0 ? '+' : ''}${x.diff}</em>` : ''} ${esc(x.unit)}</span>` : '';
  $('upResult').innerHTML = `
    <div class="upsum">${sum}<div class="acts">
      <button class="btn" type="button" id="upAgain">다른 파일 올리기</button>
      <button class="btn primary" type="button" id="upApply" ${bad || !ok ? 'disabled' : ''}>시트에 반영하기</button></div></div>
    <p class="hint">${esc(fileName)} · ${rows.length}줄</p>
    <div class="tw"><table class="otable utable"><thead><tr><th>줄</th><th>품목</th><th>구분</th><th class="r">수량</th><th>남은 수량 변화</th><th>확인</th></tr></thead>
    <tbody>${rows.map((x) => `<tr class="${x.ok ? '' : 'no'}"><td>${x.line}</td><td><b>${esc(x.name)}</b>${x.memo ? `<small>${esc(x.memo)}</small>` : ''}</td>
      <td>${esc(x.kind)}</td><td class="r">${esc(x.qty)}</td><td>${chg(x)}</td><td class="${x.ok ? '' : 'err-cell'}">${x.ok ? '반영 가능' : esc(x.error)}</td></tr>`).join('')}</tbody></table></div>`;
  $('upAgain').onclick = () => $('file').click();
  $('upApply').onclick = applyUpload;
}
async function checkUpload(file) {
  if (!file || upBusy) return;
  upBusy = true; $('dropText').textContent = `${file.name} 확인하는 중…`; $('upResult').innerHTML = '';
  try {
    upRows = await readFile(file);
    if (!upRows.length) throw new Error('구분이나 수량이 적힌 줄이 없어요. 바뀐 품목 줄에 수량을 적어 주세요.');
    renderUpload(await sendUpload('check'), file.name);
  } catch (e) {
    $('upResult').innerHTML = `<p class="err" style="margin-top:14px">${esc(e.message.startsWith('HTTP') ? '서버에서 확인하지 못했어요. config.js의 UPLOAD_URL과 n8n 게시 상태를 확인해 주세요.' : e.message)}</p>`;
  }
  $('dropText').textContent = '파일을 여기로 끌어다 놓거나 눌러서 고르세요'; $('file').value = ''; upBusy = false;
}
async function applyUpload() {
  const b = $('upApply'); if (upBusy || b.disabled) return;
  upBusy = true; b.disabled = true; b.textContent = '반영하는 중…';
  try {
    const r = await sendUpload('apply');
    if (!r.applied) { renderUpload(r, '다시 확인한 결과'); throw new Error('그사이 바뀐 내용이 있어 반영하지 않았어요. 표를 확인해 주세요.'); }
    $('upResult').insertAdjacentHTML('afterbegin', `<div class="done-box">${r.changed}개 품목의 남은 수량을 바꾸고 기록 ${r.okCount}줄을 남겼어요. (${esc(String(r.at).slice(5, 16))})</div>`);
    $('upApply').textContent = '반영 완료'; upRows = [];
    const p = document.querySelector('#upResult .upsum p'); if (p) p.innerHTML = '<span class="good">아래 내용을 시트에 반영했어요.</span> 재고와 기록 탭에도 바로 보여요.';
    load();
  } catch (e) {
    b.disabled = false; b.textContent = '시트에 반영하기';
    $('upResult').insertAdjacentHTML('afterbegin', `<p class="err" style="margin-top:14px">${esc(e.message.startsWith('HTTP') ? '반영하지 못했어요. 잠시 뒤 다시 눌러 주세요.' : e.message)}</p>`);
  }
  upBusy = false;
}

/* 텔레그램 — 텔레그램 웹은 다른 페이지 안에 넣을 수 없게 막혀 있어요(X-Frame-Options: deny).
   PC에서는 새 탭으로 열어서 크롬 '분할 화면'으로 현황판 오른쪽에 나란히 두고, 휴대폰에서는 앱으로 열어요 */
const tgName = (String(CFG.BOT_URL || '').match(/t\.me\/([A-Za-z0-9_]+)/) || [])[1] || '';
const tgLink = () => (tgName && window.innerWidth > 860 ? 'https://web.telegram.org/k/#@' + tgName : CFG.BOT_URL || '#');

/* 시작 */
$('place').textContent = CFG.TITLE || '소모품 관리';          // 왼쪽 위 이름
$('desc').textContent = CFG.DESC || '';                         // 이름 아래 한 줄 설명
document.title = [CFG.TITLE || '소모품 관리', CFG.DESC].filter(Boolean).join(' · ');
$('bot').href = tgLink();
$('refresh').onclick = load;
$('csv').onclick = downloadCSV;
$('erp').onclick = downloadERP;
$('print').onclick = () => window.print();
$('kpis').addEventListener('click', (e) => {          // 개요의 부족·곧 소진·정상을 누르면 재고 탭에서 그 상태만
  const a = e.target.closest('a[data-f]'); if (!a || !a.dataset.f) return;
  resetStockFilters(); filter = a.dataset.f; if (data) renderStock();
});
$('stockTable').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-s]'); if (!b) return;
  const k = b.dataset.s;
  sSort = sSort.k === k ? { k, d: -sSort.d } : { k, d: k === 'used30' ? -1 : 1 };
  if (data) renderStock();
});
$('filters').addEventListener('change', () => {
  filter = $('fStatus').value; sf.cat = $('fCat').value; sf.maker = $('fMaker').value; sf.ord = $('fOrd').value; sf.days = $('fDays').value;
  if (data) renderStock();
});
$('fReset').onclick = () => { resetStockFilters(); if (data) renderStock(); };
$('q').addEventListener('input', (e) => { query = e.target.value.trim(); if (data) renderStock(); });
$('oseg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  oFilter = b.dataset.f; if (data) renderOrders();
});
$('orderCards').addEventListener('click', (e) => {
  const b = e.target.closest('.othead button'); if (!b) return;
  const k = b.dataset.s;
  oSort = oSort.k === k ? { k, d: -oSort.d } : { k, d: k === 'amount' ? -1 : 1 };
  if (data) renderOrders();
});
$('lseg').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  lPreset = b.dataset.d; if (lPreset === 'all') lFrom = lTo = '';
  $('feedAll').scrollTop = 0; if (data) renderLogs();
});
['dFrom', 'dTo'].forEach((id) => $(id).addEventListener('change', () => {
  lFrom = $('dFrom').value; lTo = $('dTo').value;
  if (lFrom && lTo && lFrom > lTo) { if (id === 'dFrom') lTo = lFrom; else lFrom = lTo; }   // 앞뒤가 뒤집히면 같은 날로 맞춰요
  lPreset = lFrom || lTo ? '' : 'all';
  $('feedAll').scrollTop = 0; if (data) renderLogs();
}));
window.addEventListener('resize', () => { fitLogs(); $('bot').href = tgLink(); });
$('tpl').onclick = downloadTemplate;
$('file').addEventListener('change', (e) => checkUpload(e.target.files[0]));
['dragenter', 'dragover'].forEach((t) => $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => $('drop').addEventListener(t, (e) => { e.preventDefault(); $('drop').classList.remove('over'); }));
$('drop').addEventListener('drop', (e) => checkUpload(e.dataTransfer.files[0]));
window.addEventListener('hashchange', route);
route(); load();
setInterval(load, (CFG.REFRESH_SEC || 60) * 1000);
