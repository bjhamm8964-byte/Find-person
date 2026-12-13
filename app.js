const DB_NAME = "find-person-private-v1";
const STORE_NAME = "payload";
function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
}
let TODAY = localDateKey();
const STATUS_ORDER = ["在班", "请假", "宿舍", "医务室", "办公室", "校内活动", "离校", "未知", "待确认"];
const WHERE_STATUS_ORDER = [...STATUS_ORDER.slice(1), STATUS_ORDER[0]];
const IMPRESSION_OPTIONS = ["主动执行","提醒后完成","需反复确认","直接交代有效","宜单独交代","当众提醒易抵触","状态稳定","容易分心","情绪波动","劳动积极","组织能力","同伴影响明显"];
const DISCIPLINE_TYPES = ["课堂","作业","宿舍","卫生","安全","其他"];
const DISCIPLINE_LEVELS = ["轻微","一般","严重"];
const CADRE_ROLES = ["班长","副班长","学习委员","劳动委员","纪律委员","体育委员","生活委员","课代表"];
const placeholderImage = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="40" fill="#dce9df"/><circle cx="100" cy="76" r="38" fill="#6c8c7d"/><path d="M35 185c5-45 31-69 65-69s60 24 65 69" fill="#6c8c7d"/></svg>`);

const state = {
  studentsPack: null, duty: null, dorm: null, seating: null, whereabouts: {}, leaves: {},
  history: {}, autoArchive: true, management: {}, dutyOps: { commissioners: {}, days: {}, debts: {} },
  mode: "find", query: "", genderFilter: "all", findLayout: localStorage.getItem("find-person-layout") === "grid" ? "grid" : "cards", studentSort: localStorage.getItem("find-person-student-sort") || "default", pickMode: false, issueMode: false, seatingEdit: false, seatingPerspective: "teacher", currentPerson: null, pendingPhoto: null,
  impressionDraft: [], personalTagsDraft: [], recordKindDraft: "discipline", disciplineTypeDraft: "课堂", disciplineLevelDraft: "轻微",
  viewerNames: [], viewerIndex: 0, dormEdit: null,
  picked: new Set(JSON.parse(localStorage.getItem("find-person-picked") || "[]")),
};
const $ = (id) => document.getElementById(id);
const ids = [
  "setup","app","studentSetupFile","seatingSetupPrintFile","dataButton","dataDialog","dataStatus","dutyDataStatus","dormDataStatus","seatingDataStatus","managementDataStatus","studentFile","dormFile","seatingFile","managementFile","exportStudents","exportDorm","exportSeating","exportManagement","forgetData",
  "searchPanel","searchInput","clearSearch","searchHint","genderFilters","findView","seatingView","dutyView","dormView","whereView","batchView","studentRail","resultTitle","resultCount","studentSort","pickModeToggle","layoutToggle","browseTip","batchCount","seatingDate","seatingCount","seatingBoard","seatingNotice","seatingEditToggle","seatingExportQuick","seatingPrintFile","seatingPrintButton","seatingPerspectiveToggle","seatingPrintTitle","seatingPrintMeta","seatingPrintInstruction",
  "dateLabel","dutyTitle","dutyWeekNotice","dutyList","dormTitle","dormCount","dormList","whereDate","whereSummary","whereGroups","copyWhereSummary","resetWhere","autoArchive","archiveStatus","saveToday","openHistory","exportTodayDuty","exportHistory","historyDialog","historyDay","historySummary","historyRecords","historyExport",
  "pickedList","batchNote","copyBatch","clearBatch","personDialog","personHero","personName","personPhoto","personPinyin","personRole","personDorm","personPrev","personNext","personPick","togglePersonEditor","personEditor","closePersonEditor","personStatus","personStatusButtons","leaveUntilWrap","leaveUntil","personNote","personPhotoFile","savePerson","personSaveStatus",
  "personManagement","closeManagement","managementTitle","managementSummaryView","impressionSummary","managementNote","leaveCount","contributionCount","disciplineCount","disciplineLevel","advancementLevel","latestDiscipline","toggleCadre","editImpression","addDiscipline","cadreEditor","cadreRoleButtons","cadreRoleInput","removeCadre","cancelCadre","saveCadre","impressionEditor","impressionButtons","managementNoteInput","cancelImpression","saveImpression","disciplineEditor","managementRecordKindButtons","disciplineOnlyFields","disciplineTypeButtons","disciplineSeverityButtons","recordFactLabel","disciplineFact","cancelDiscipline","saveDiscipline","toast"
];
ids.push("personalTagList", "addPersonalTag", "issueModeToggle", "clearBatchNote");
ids.push("saveBatch", "openSavedBatches", "savedBatchesDialog", "savedBatches", "clearSavedBatches", "batchFeedback", "copyHomeworkMissing", "homeworkCopyStatus");
ids.push("checkHomework", "homeworkDialog", "homeworkSummary", "homeworkMissingTitle", "homeworkMissing", "homeworkAwayTitle", "homeworkAway");
ids.push("dutyDetailDialog", "dutyDetailTask", "dutyDetailNote");
const els = Object.fromEntries(ids.map((id) => [id, $(id)]));

function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function dbGet(key) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result ?? null); req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}
async function dbSet(key, value) {
  if (value !== undefined) await dbSetMany([[key, value]]);
}
async function dbSetMany(entries) {
  const db = await openDB();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || new Error("本机保存已中止"));
      const store = tx.objectStore(STORE_NAME);
      try { for (const [key, value] of entries) store.put(value, key); }
      catch (error) { tx.abort(); reject(error); }
    });
  } finally { db.close(); }
}
async function clearDB() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite"); tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
}

function parseDataJS(text) {
  const match = text.match(/^\s*(?:window\.)?(FIND_PERSON_[A-Z_]+)\s*=\s*([\s\S]*?)\s*;?\s*$/);
  if (!match) throw new Error("不是有效的找人数据包");
  return { variable: match[1], payload: JSON.parse(match[2]) };
}
function validateStudents(payload) {
  if (!Array.isArray(payload.students) || !payload.students.length) throw new Error("学生总库缺少 students");
  const names = payload.students.map((s) => s.name);
  if (new Set(names).size !== names.length) throw new Error("学生总库存在重复姓名");
}
function ensureStudentIds(payload) {
  if (!Array.isArray(payload?.students)) return false;
  const classCode = String(payload.className || "class").replace(/班/g, "").replace(/\s+/g, "") || "class";
  let changed = false;
  payload.students.forEach((student, index) => {
    if (student.studentId) return;
    student.studentId = String(student.id || `${classCode}-${String(index + 1).padStart(3,"0")}`);
    changed = true;
  });
  return changed;
}
function validateDuty(payload) { if (!payload?.days || typeof payload.days !== "object") throw new Error("值日数据缺少 days"); }
function validateDorm(payload) { if (!Array.isArray(payload?.rooms)) throw new Error("宿舍数据缺少 rooms"); }
function validateSeating(payload) {
  if (!Array.isArray(payload?.groups) || payload.groups.length !== 4) throw new Error("座位数据应包含四个座位组");
  const names = payload.groups.flatMap((group) => (group.rows || []).flat()).filter(Boolean);
  if (!names.length) throw new Error("座位数据没有学生姓名");
  if (new Set(names).size !== names.length) throw new Error("座位数据存在重复姓名");
}
function validateManagement(payload) { if (!payload?.profiles || typeof payload.profiles !== "object" || Array.isArray(payload.profiles)) throw new Error("管理记录缺少 profiles"); }

function migrateDutyParticipation(profiles) {
  if (!profiles || typeof profiles !== "object" || Array.isArray(profiles)) return false;
  let changed = false;
  Object.values(profiles).forEach((profile) => {
    if (!profile || typeof profile !== "object" || typeof profile.dutyParticipation === "boolean") return;
    profile.dutyParticipation = profile.attendanceStability !== "long_absent";
    changed = true;
  });
  return changed;
}

function normalizeDutyOps(value) {
  return {
    commissioners: value?.commissioners && typeof value.commissioners === "object" ? value.commissioners : {},
    days: value?.days && typeof value.days === "object" ? value.days : {},
    debts: value?.debts && typeof value.debts === "object" ? value.debts : {},
  };
}

async function importDataFile(file, expectedKind = "auto") {
  if (!file) return;
  try {
    const { variable, payload } = parseDataJS(await file.text());
    if (variable === "FIND_PERSON_PRIVATE_DATA") {
      validateStudents(payload);
      state.studentsPack = { version: payload.version, className: payload.className, students: payload.students };
      ensureStudentIds(state.studentsPack);
      state.duty = payload.duty || state.duty; state.dorm = payload.dorm || state.dorm; state.seating = payload.seating || state.seating;
      if (payload.dorm) state.dormEdit = null;
      await Promise.all([dbSet("students", state.studentsPack), dbSet("duty", state.duty), dbSet("dorm", state.dorm), dbSet("seating", state.seating), dbSet("duty-ops-v1",state.dutyOps)]);
    } else if (variable === "FIND_PERSON_STUDENTS_DATA" && ["auto","students"].includes(expectedKind)) {
      validateStudents(payload); ensureStudentIds(payload); state.studentsPack = payload; await dbSet("students", payload);
    } else if (variable === "FIND_PERSON_DUTY_DATA" && ["auto","duty"].includes(expectedKind)) {
      validateDuty(payload); state.duty = payload; await Promise.all([dbSet("duty", payload),dbSet("duty-ops-v1",state.dutyOps)]);
    } else if (variable === "FIND_PERSON_DORM_DATA" && ["auto","dorm"].includes(expectedKind)) {
      validateDorm(payload); state.dorm = payload; state.dormEdit = null; await dbSet("dorm", payload);
    } else if (variable === "FIND_PERSON_SEATING_DATA" && ["auto","seating"].includes(expectedKind)) {
      validateSeating(payload); state.seating = payload; await dbSet("seating", payload);
    } else if (variable === "FIND_PERSON_MANAGEMENT_DATA" && ["auto","management"].includes(expectedKind)) {
      validateManagement(payload);
      const batches = payload.savedBatches && mergeBatches(await dbGet(savedBatchesKey) || [], payload.savedBatches);
      const profiles = payload.profiles;
      migrateDutyParticipation(profiles);
      const ops = payload.dutyOps ? normalizeDutyOps(payload.dutyOps) : state.dutyOps;
      const changes = [["management-v1", profiles], ["duty-ops-v1", ops]];
      if (batches) changes.push([savedBatchesKey, batches]);
      await dbSetMany(changes);
      state.management = profiles;
      state.dutyOps = ops;
      if (batches) updateBatchCount(batches);
    } else throw new Error("数据包类型与导入口不一致");
    state.picked = new Set([...state.picked].filter((name) => studentByName(name)));
    persistPicked(); renderAll();
    if (state.studentsPack && state.autoArchive) await saveDailySnapshot("数据更新");
    els.dataDialog.close(); toast(`已导入 ${file.name}`); return true;
  } catch (error) { toast(error.message || "导入失败"); return false; }
  finally { [els.studentSetupFile,els.seatingSetupPrintFile,els.studentFile,els.dormFile,els.seatingFile,els.seatingPrintFile,els.managementFile].forEach((input) => { input.value = ""; }); }
}

async function exportJS(variable, payload, filename) {
  if (!payload) return toast("当前没有可导出的数据");
  const file = new File([`window.${variable} = ${JSON.stringify(payload, null, 2)};\n`], filename, { type: "text/javascript" });
  return shareOrDownload(file);
}

async function shareOrDownload(file) {
  try {
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: file.name }); toast("已打开分享菜单"); return;
    }
  } catch (error) { if (error.name === "AbortError") return; }
  const url = URL.createObjectURL(file); const link = document.createElement("a");
  link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast("已导出文件");
}

function students() { return state.studentsPack?.students || []; }
function activeStudents() { return students().filter((s) => s.active !== false); }
function studentByName(name) { return students().find((s) => s.name === name); }
function imageFor(student) { return student?.image || placeholderImage; }
function normalize(value) { return String(value || "").toLowerCase().replace(/[\s'·-]/g, ""); }
function isSubsequence(needle, haystack) { let i = 0; for (const ch of haystack) if (ch === needle[i]) i += 1; return i === needle.length; }
function editDistance(a, b) {
  const row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i += 1) { let prev = row[0]; row[0] = i; for (let j = 1; j <= b.length; j += 1) { const old = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = old; } }
  return row[b.length];
}
function searchTerms(query) {
  return [...new Set(query.split(/\s+/).map(normalize).filter(Boolean))];
}
function scoreStudent(student, q) {
  if (!q) return 1;
  const fields = [student.name, student.pinyin, student.initials, student.origin, student.hometown, student.household, ...(student.aliases || [])].map(normalize);
  if (fields.some((f) => f === q)) return 100;
  if (fields.some((f) => f.startsWith(q))) return 80;
  if (fields.some((f) => f.includes(q))) return 65;
  if (q.length > 1 && fields.some((f) => isSubsequence(q, f))) return 45;
  if (q.length >= 3 && fields.some((f) => Math.abs(f.length - q.length) <= 2 && editDistance(q, f) <= 2)) return 25;
  return 0;
}
function filteredStudents() {
  const candidates = activeStudents().filter((student) => state.genderFilter === "all" || (state.genderFilter === "cadre" ? profileFor(student.name).isCadre : student.gender === state.genderFilter));
  const terms = searchTerms(state.query);
  const bestMatches = new Map();
  for (const term of terms.length ? terms : [""]) {
    const matches = candidates.map((student, index) => ({ student, index, score: scoreStudent(student, term) }));
    const minimum = matches.some(({ score }) => score >= 45) ? 45 : 1;
    for (const match of matches) {
      const previous = bestMatches.get(match.student);
      if (match.score >= minimum && (!previous || match.score > previous.score)) {
        bestMatches.set(match.student, match);
      }
    }
  }
  const visible = [...bestMatches.values()].sort((a,b) => b.score - a.score || a.index - b.index);
  if (state.studentSort === "default") return visible.map((item) => item.student);
  const [metric, direction] = state.studentSort.split("-"); const factor = direction === "asc" ? 1 : -1;
  const countFor = (name) => metric === "leave" ? whereaboutsCounts(name).leave : metric === "discipline" ? profileFor(name).discipline.length : profileFor(name).contributions.length;
  return visible.sort((a,b) => factor * (countFor(a.student.name) - countFor(b.student.name)) || b.score - a.score || a.student.name.localeCompare(b.student.name,"zh-CN")).map((item) => item.student);
}

function statusFor(name) {
  const leave = state.leaves[name];
  if (leave) return !leave.until || leave.until >= TODAY ? "请假" : "待确认";
  return state.whereabouts[name]?.status || "在班";
}
function noteFor(name) { return state.leaves[name]?.note || state.whereabouts[name]?.note || ""; }
function statusClass(status) { return `status-${({"在班":"in","请假":"leave","待确认":"check"}[status] || "away")}`; }
function dormFor(name) {
  for (const room of state.dorm?.rooms || []) {
    const member = room.members.find((m) => (typeof m === "string" ? m : m.name) === name);
    if (member) return { room, member: typeof member === "string" ? { name: member } : member };
  }
  return null;
}
function emptyNode(text) { const node = document.createElement("p"); node.className = "empty"; node.textContent = text; return node; }

function currentRecords() {
  return activeStudents().map((student) => ({
    name: student.name,
    status: statusFor(student.name),
    note: noteFor(student.name),
    leaveUntil: state.leaves[student.name]?.until || "",
  }));
}
function countStatuses(records = currentRecords()) {
  return records.reduce((counts, record) => {
    counts[record.status] = (counts[record.status] || 0) + 1;
    return counts;
  }, {});
}
function formatCopyTime(date = new Date()) {
  return `${String(date.getHours()).padStart(2,"0")}:${String(date.getMinutes()).padStart(2,"0")}`;
}
function whereaboutsSummaryText(records = currentRecords(), copiedAt = new Date()) {
  const absent = records.filter((record) => record.status !== "在班");
  const names = absent.length ? absent.map((record) => record.name).join("、") : "无";
  return `日期：${localDateKey(copiedAt)}\n更新时间：${formatCopyTime(copiedAt)}\n本班在册人数${records.length}人，今日实到人数${records.length - absent.length}人，请假${absent.length}人，请假人员：${names}。`;
}
function batchSummaryText(names, note = "") {
  const cleanNote = String(note || "").trim();
  return `人员：${names.join("、")}${cleanNote ? `\n事项：${cleanNote}` : ""}`;
}
function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
}
async function persistCurrentState() {
  await Promise.all([
    dbSet("where:current", state.whereabouts),
    dbSet(`where:${TODAY}`, state.whereabouts),
    dbSet("leaves", state.leaves),
  ]);
}
function dailySnapshot(records, existing, source) {
  return {
    date: TODAY,
    savedAt: new Date().toISOString(),
    source,
    activeCount: records.length,
    counts: countStatuses(records),
    records,
    events: Array.isArray(existing.events) ? existing.events : [],
  };
}
async function saveDailySnapshot(source = "自动留存", announce = false) {
  if (!state.studentsPack) return;
  state.history[TODAY] = dailySnapshot(currentRecords(), state.history[TODAY] || {}, source);
  await dbSet("attendance-history-v1", state.history);
  renderArchiveStatus();
  if (els.historyDialog.open) renderHistoryDialog(TODAY);
  if (announce) toast("今日去向已留存");
}
function renderArchiveStatus() {
  if (!els.archiveStatus) return;
  if (!state.autoArchive) {
    els.archiveStatus.textContent = "自动留存已关闭；去向仍会跨日延续，可手动保存今日。";
    return;
  }
  const entry = state.history[TODAY];
  if (!entry?.savedAt) {
    els.archiveStatus.textContent = "自动留存已开启；首次打开或状态变化时会保存今日快照。";
    return;
  }
  const present = entry.counts?.["在班"] || 0;
  els.archiveStatus.textContent = `今日最近留存 ${formatTime(entry.savedAt)} · 在班 ${present}/${entry.activeCount || 0} · 状态会跨日延续`;
}
function renderHistoryDialog(preferredDay = "") {
  const dates = Object.keys(state.history).sort().reverse();
  const selected = dates.includes(preferredDay) ? preferredDay : (dates.includes(els.historyDay.value) ? els.historyDay.value : dates[0]);
  els.historyDay.replaceChildren(...dates.map((date) => new Option(date, date)));
  els.historyRecords.replaceChildren();
  if (!selected) {
    els.historySummary.textContent = "暂无历史记录。可先点“保存今日”。";
    els.historyRecords.append(emptyNode("还没有可回溯的每日快照"));
    return;
  }
  els.historyDay.value = selected;
  const entry = state.history[selected] || {};
  const counts = entry.counts || countStatuses(entry.records || []);
  const summary = STATUS_ORDER.filter((status) => counts[status]).map((status) => `${status} ${counts[status]}`).join(" · ");
  els.historySummary.textContent = `${summary || "无学生记录"} · ${entry.savedAt ? `保存于 ${new Date(entry.savedAt).toLocaleString("zh-CN")}` : "未标注保存时间"}`;
  STATUS_ORDER.forEach((status) => {
    const records = (entry.records || []).filter((record) => record.status === status);
    if (!records.length) return;
    const section = document.createElement("section"); section.className = "history-record-group";
    const heading = document.createElement("strong"); heading.textContent = `${status} · ${records.length} 人`;
    const names = document.createElement("p"); names.textContent = records.map((record) => record.note ? `${record.name}（${record.note}）` : record.name).join("、");
    section.append(heading, names); els.historyRecords.append(section);
  });
  if (entry.events?.length) {
    const section = document.createElement("section"); section.className = "history-record-group";
    const heading = document.createElement("strong"); heading.textContent = `当日变更 · ${entry.events.length} 条`;
    const events = document.createElement("p"); events.textContent = entry.events.map((event) => `${formatTime(event.at)} ${event.name}：${event.from} → ${event.to}`).join("；");
    section.append(heading, events); els.historyRecords.append(section);
  }
}
function csvCell(value) { return `"${String(value ?? "").replace(/"/g, '""')}"`; }
async function exportAttendanceHistory() {
  const dates = Object.keys(state.history).sort();
  if (!dates.length) return toast("还没有可导出的去向记录");
  const rows = [["记录类型","日期","时间","姓名","状态","原状态","备注","请假至","当日在班","在读总数"]];
  dates.forEach((date) => {
    const entry = state.history[date]; const present = entry.counts?.["在班"] || 0;
    (entry.records || []).forEach((record) => rows.push(["每日快照",date,formatTime(entry.savedAt),record.name,record.status,"",record.note || "",record.leaveUntil || "",present,entry.activeCount || ""]));
    (entry.events || []).forEach((event) => rows.push(["状态变更",date,formatTime(event.at),event.name,event.to,event.from,event.note || "",event.leaveUntil || "",present,entry.activeCount || ""]));
  });
  const csv = `\ufeff${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
  await shareOrDownload(new File([csv], `whereabouts-history-${TODAY}.csv`, { type: "text/csv;charset=utf-8" }));
}
const presenceDialog=document.getElementById("presenceSendDialog");
const presenceFile=document.getElementById("presenceConnection");
const presenceMessage=document.getElementById("presenceMessage");
const presenceSend=document.getElementById("presenceSend");
const presenceKey="find-person-presence-manager-v1";
function teacherConnection(value){
  if(value?.schema!=="duty-cloud-connection-v1"||value.role!=="manager"||!/^[A-Za-z0-9_-]{43,128}$/.test(value.token||""))throw Error("请选择教师管理连接文件");
  const url=new URL(value.url);
  if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||!url.pathname.endsWith("/duty-sync"))throw Error("教师连接地址无效");
  return {schema:value.schema,role:value.role,url:url.href,token:value.token};
}
function presenceConnection(){
  try{return teacherConnection(JSON.parse(localStorage.getItem(presenceKey)));}catch{return null;}
}
async function importTeacherConnection(file){
  if(file.size>10000)throw Error("请选择教师管理连接 JSON");
  const connection=teacherConnection(JSON.parse(await file.text()));
  localStorage.setItem(presenceKey,JSON.stringify(connection));
}
function todayPresence(){
  const records=currentRecords();
  return {date:localDateKey(),total:records.length,absent:records.filter(r=>r.status!=="在班").map(r=>r.name)};
}
function refreshPresence(message){
  const {date,total,absent}=todayPresence();
  document.getElementById("presenceSummary").textContent=date+" · 在册 "+total+" 人 · 非在班 "+absent.length+" 人";
  const connected=!!presenceConnection();
  presenceMessage.textContent=message||(connected?"将发送人数和非在班名单。":"首次使用，请导入值日 App 的教师管理连接文件。");
  presenceSend.disabled=!connected||!total;
}
async function openPresenceSend(){
  await handleDayChange();
  refreshPresence();
  presenceDialog.showModal();
}
document.getElementById("presenceChoose").onclick=()=>presenceFile.click();
presenceFile.onchange=async()=>{
  const file=presenceFile.files[0];if(!file)return;
  try{
    await importTeacherConnection(file);
    refreshPresence("教师连接已就绪");if(presenceReadDialog.open)fetchCloudPresence();
  }catch(e){refreshPresence(e.message);if(presenceReadDialog.open)presenceReadMessage.textContent=e.message;}finally{presenceFile.value="";}
};
async function presenceRequest(connection,data){
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),15000);
  try{
    const res=await fetch(connection.url,{method:"POST",credentials:"omit",redirect:"error",cache:"no-store",referrerPolicy:"no-referrer",headers:{"Content-Type":"text/plain;charset=UTF-8"},signal:control.signal,body:JSON.stringify({...data,token:connection.token})});
    const result=await res.json();if(!res.ok||!result.ok)throw Error(result.error||"云端请求失败");return result;
  }finally{clearTimeout(timer);}
}
const presenceReadDialog=$("presenceReadDialog"),presenceReadMessage=$("presenceReadMessage"),presenceReadApply=$("presenceReadApply");
let presencePreview=null,presenceReadBusy=false;
function validateCloudPresence(value){
  const names=new Set(activeStudents().map(s=>s.name));
  if(!value||!Number.isInteger(value.total)||value.total!==names.size||!Array.isArray(value.absent)||value.absent.length>value.total||new Set(value.absent).size!==value.absent.length||value.absent.some(n=>typeof n!=="string"||!names.has(n)))throw Error("云端人数或名单与本机不符，请先核对学生总库");
  return value;
}
function latestCloudPresence(result){
  if(result.text===null)return null;
  if(typeof result.text!=="string")throw Error("云端去向格式无效");
  const match=result.text.match(/本班在册人数(\d+)人，今日实到人数(\d+)人，请假(\d+)人，请假人员：([^\n]*)。$/u);
  if(!match)throw Error("云端去向格式无效");
  const total=Number(match[1]),present=Number(match[2]),count=Number(match[3]);
  const absent=match[4]==="无"?[]:match[4].split("、");
  if(total-present!==count||absent.length!==count)throw Error("云端去向人数与名单不一致");
  return {date:result.date,total,absent};
}
async function fetchCloudPresence(){
  if(presenceReadBusy)return;
  presencePreview=null;presenceReadApply.disabled=true;$("presenceReadPreview").textContent="";
  await handleDayChange();
  const connection=presenceConnection(),date=TODAY;
  if(!connection){presenceReadMessage.textContent="首次使用，请选择值日 App 的教师管理连接文件。";return;}
  presenceReadBusy=true;$("presenceReadFetch").disabled=true;presenceReadMessage.textContent="正在获取云端最近保存的去向…";
  try{
    const result=await presenceRequest(connection,{action:"presence-latest"});
    if(!presenceReadDialog.open||date!==localDateKey()||JSON.stringify(connection)!==JSON.stringify(presenceConnection()))return;
    const latest=latestCloudPresence(result);
    if(!latest){presenceReadMessage.textContent="云端还没有保存的去向，请先从其他设备发送。";return;}
    const value=validateCloudPresence(latest);
    presencePreview={value,connection,localDate:date,original:JSON.stringify(currentRecords())};
    $("presenceReadPreview").textContent=value.date+" · 在册 "+value.total+" 人 · 在班 "+(value.total-value.absent.length)+" 人\n非在班："+(value.absent.join("、")||"无");
    presenceReadMessage.textContent="已获取云端最近保存的去向，可应用到今日。";presenceReadApply.disabled=false;
  }catch(e){presenceReadMessage.textContent=e.name==="AbortError"?"连接超时，请重试":e.message;}
  finally{presenceReadBusy=false;$("presenceReadFetch").disabled=false;}
}
$("getPresenceCloud").onclick=()=>{presenceReadDialog.showModal();fetchCloudPresence();};
$("presenceReadFetch").onclick=fetchCloudPresence;
$("presenceReadChoose").onclick=()=>presenceFile.click();
presenceReadApply.onclick=async()=>{
  if(!presencePreview||presenceReadBusy)return;
  const preview=presencePreview;
  presenceReadApply.disabled=true;
  try{
    await handleDayChange();
    validateCloudPresence(preview.value);
    if(preview.localDate!==localDateKey()||preview.original!==JSON.stringify(currentRecords())||JSON.stringify(preview.connection)!==JSON.stringify(presenceConnection()))throw Error("本机名单、去向或日期已变化，请重新获取");
    const absent=new Set(preview.value.absent),at=new Date().toISOString();
    const entry=state.history[TODAY]||{date:TODAY,events:[]};entry.events=Array.isArray(entry.events)?entry.events:[];
    for(const record of currentRecords()){
      const status=absent.has(record.name)?(record.status==="在班"?"待确认":record.status):"在班";
      if(status===record.status)continue;
      entry.events.push({at,name:record.name,from:record.status,to:status,note:"获取云端去向",leaveUntil:""});
      delete state.leaves[record.name];
      state.whereabouts[record.name]={status,note:"",updatedAt:at};
    }
    state.history[TODAY]=entry;await persistCurrentState();await saveDailySnapshot("获取云端去向");
    presencePreview=null;presenceReadDialog.close();renderAll();toast("今日云端去向已应用");
  }catch(e){presenceReadMessage.textContent=e.message;}
};
let presenceSending=false;
presenceDialog.addEventListener("cancel",e=>{if(presenceSending)e.preventDefault();});
presenceSend.onclick=async()=>{
  if(presenceSending)return;
  const connection=presenceConnection(),snapshot=todayPresence();
  if(!connection||!snapshot.total)return refreshPresence();
  presenceSending=true;
  const controls=[...presenceDialog.querySelectorAll("button")];
  controls.forEach(b=>b.disabled=true);
  presenceMessage.textContent="正在发送…";
  try{
    const prior=await presenceRequest(connection,{action:"presence-read",date:snapshot.date});
    if(JSON.stringify(snapshot)!==JSON.stringify(todayPresence()))throw Error("名单或日期已变化，请重新核对后发送");
    await presenceRequest(connection,{action:"presence-send",...snapshot,expectedRevision:prior.revision});
    presenceDialog.close();toast(snapshot.date+" 去向已发送");
  }catch(e){presenceMessage.textContent=e.name==="AbortError"?"连接超时，请重试":e.message;}
  finally{presenceSending=false;controls.forEach(b=>b.disabled=false);}
};
function profileFor(name) {
  const profile = state.management[name] || {};
  const attendanceStability = ["normal","unstable","long_absent"].includes(profile.attendanceStability) ? profile.attendanceStability : "normal";
  const dutyParticipation = typeof profile.dutyParticipation === "boolean" ? profile.dutyParticipation : attendanceStability !== "long_absent";
  return {
    impressionTags: Array.isArray(profile.impressionTags) ? profile.impressionTags.filter((tag) => IMPRESSION_OPTIONS.includes(tag)).slice(0,3) : [],
    workNote: String(profile.workNote || ""),
    personalTags: Array.isArray(profile.personalTags) ? profile.personalTags.filter((tag) => typeof tag === "string" && tag.trim()).map((tag) => tag.trim()) : (String(profile.workNote || "").trim() ? [String(profile.workNote).trim()] : []),
    isCadre: profile.isCadre === true,
    cadreRole: String(profile.cadreRole || "").trim().slice(0,20),
    discipline: Array.isArray(profile.discipline) ? profile.discipline : [],
    contributions: Array.isArray(profile.contributions) ? profile.contributions : [],
    advancement: profile.advancement || null,
    attendanceStability,
    dutyParticipation,
    updatedAt: profile.updatedAt || "",
  };
}

function whereaboutsCounts(name) {
  let leave = 0; let away = 0;
  Object.values(state.history).forEach((entry) => {
    (entry?.events || []).forEach((event) => {
      if (event.name !== name || event.from === event.to) return;
      if (event.to === "请假") leave += 1;
      if (event.to === "离校") away += 1;
    });
  });
  if (leave === 0 && statusFor(name) === "请假") leave = 1;
  if (away === 0 && statusFor(name) === "离校") away = 1;
  return { leave, away };
}
function highestDisciplineLevel(records) {
  return records.reduce((highest, record) => DISCIPLINE_LEVELS.indexOf(record.level) > DISCIPLINE_LEVELS.indexOf(highest) ? record.level : highest, "");
}
function setManagementView(view = "summary") {
  els.managementSummaryView.classList.toggle("hidden", view !== "summary");
  els.cadreEditor.classList.toggle("hidden", view !== "cadre");
  els.impressionEditor.classList.toggle("hidden", view !== "impression");
  els.disciplineEditor.classList.toggle("hidden", view !== "discipline");
}
function renderManagementSummary() {
  const name = state.currentPerson; if (!name) return;
  const profile = profileFor(name); const counts = whereaboutsCounts(name); const discipline = profile.discipline; const contributions = profile.contributions;
  els.managementTitle.textContent = `${name} · 管理摘要`;
  els.toggleCadre.textContent = profile.isCadre ? (profile.cadreRole || "编辑班干") : "设为班干";
  els.toggleCadre.classList.toggle("selected", profile.isCadre);
  els.impressionSummary.replaceChildren();
  if (profile.impressionTags.length) profile.impressionTags.forEach((tag) => { const chip = document.createElement("span"); chip.className = "impression-chip"; chip.textContent = tag; els.impressionSummary.append(chip); });
  els.managementNote.replaceChildren();
  profile.personalTags.forEach((tag) => { const chip = document.createElement("span"); chip.className = "personal-tag"; chip.textContent = tag; els.managementNote.append(chip); });
  els.leaveCount.textContent = counts.leave; els.contributionCount.textContent = contributions.length; els.disciplineCount.textContent = discipline.length;
  els.disciplineLevel.textContent = highestDisciplineLevel(discipline) || "无";
  els.advancementLevel.textContent = profile.advancement?.label || "待段考数据";
  const records = [...discipline.map((record) => ({...record, recordKind:"违纪"})), ...contributions.map((record) => ({...record, recordKind:"贡献"}))].sort((a,b) => String(b.at || "").localeCompare(String(a.at || "")));
  els.latestDiscipline.replaceChildren();
  if (!records.length) {
    const empty = document.createElement("p"); empty.className = "management-history-empty"; empty.textContent = "暂无违纪或贡献记录"; els.latestDiscipline.append(empty);
  }
  records.forEach((record) => {
    const item = document.createElement("article"); item.className = "management-history-item";
    const heading = document.createElement("strong"); heading.textContent = [record.recordKind,record.type,record.level].filter(Boolean).join(" · ");
    const time = document.createElement("small"); const date = new Date(record.at);
    time.textContent = record.at && !Number.isNaN(date.getTime()) ? `${localDateKey(date)} ${formatCopyTime(date)}` : "日期未记录";
    const fact = document.createElement("p"); fact.textContent = record.fact || "未填写备注";
    item.append(heading,time,fact); els.latestDiscipline.append(item);
  });
  els.latestDiscipline.scrollTop = 0;
}
function renderCadreRolePicker() {
  const current = els.cadreRoleInput.value.trim();
  els.cadreRoleButtons.replaceChildren();
  CADRE_ROLES.forEach((role) => {
    const button = document.createElement("button"); button.type = "button"; button.className = `quick-option${role === current ? " selected" : ""}`; button.textContent = role;
    button.addEventListener("click", () => { els.cadreRoleInput.value = role; renderCadreRolePicker(); });
    els.cadreRoleButtons.append(button);
  });
}
function openCadreEditor() {
  const profile = profileFor(state.currentPerson); els.cadreRoleInput.value = profile.cadreRole;
  els.removeCadre.classList.toggle("hidden", !profile.isCadre); renderCadreRolePicker(); setManagementView("cadre");
}
async function saveCadre() {
  const name = state.currentPerson; if (!name) return;
  const profile = profileFor(name); profile.isCadre = true; profile.cadreRole = els.cadreRoleInput.value.trim() || "班干"; profile.updatedAt = new Date().toISOString(); state.management[name] = profile;
  await dbSet("management-v1",state.management); renderManagementSummary(); setManagementView("summary"); showViewerRole(name); renderStudents(); renderDataStatus(); toast(`已保存 ${name} · ${profile.cadreRole}`);
}
async function removeCadreRole() {
  const name = state.currentPerson; if (!name) return;
  const profile = profileFor(name); profile.isCadre = false; profile.cadreRole = ""; profile.updatedAt = new Date().toISOString(); state.management[name] = profile;
  await dbSet("management-v1",state.management); renderManagementSummary(); setManagementView("summary"); showViewerRole(name); renderStudents(); renderDataStatus(); toast(`已取消 ${name} 的班干身份`);
}
function renderImpressionPicker() {
  els.impressionButtons.replaceChildren();
  IMPRESSION_OPTIONS.forEach((tag) => {
    const button = document.createElement("button"); button.type = "button"; button.className = `quick-option${state.impressionDraft.includes(tag) ? " selected" : ""}`; button.textContent = tag;
    button.addEventListener("click", () => {
      if (state.impressionDraft.includes(tag)) state.impressionDraft = state.impressionDraft.filter((item) => item !== tag);
      else if (state.impressionDraft.length >= 3) return toast("第一印象最多选择 3 个");
      else state.impressionDraft.push(tag);
      renderImpressionPicker();
    });
    els.impressionButtons.append(button);
  });
}
function renderPersonalTags() {
  els.personalTagList.replaceChildren();
  state.personalTagsDraft.forEach((tag, index) => {
    const chip = document.createElement("button"); chip.type = "button"; chip.className = "personal-tag removable"; chip.textContent = `${tag} ×`; chip.setAttribute("aria-label", `移除标签：${tag}`);
    chip.addEventListener("click", () => { state.personalTagsDraft.splice(index, 1); renderPersonalTags(); }); els.personalTagList.append(chip);
  });
}
function addPersonalTag() {
  const text = els.managementNoteInput.value.trim(); if (!text) return;
  if (!state.personalTagsDraft.includes(text)) state.personalTagsDraft.push(text);
  els.managementNoteInput.value = ""; renderPersonalTags();
}
function renderSinglePicker(container, options, selected, onSelect) {
  container.replaceChildren();
  options.forEach((value) => {
    const button = document.createElement("button"); button.type = "button"; button.dataset.value = value; button.className = `quick-option${value === selected ? " selected" : ""}`; button.textContent = value;
    button.addEventListener("click", () => onSelect(value)); container.append(button);
  });
}
function renderDisciplinePickers() {
  renderSinglePicker(els.managementRecordKindButtons, ["discipline","contribution"], state.recordKindDraft, (value) => { state.recordKindDraft = value; renderDisciplinePickers(); });
  [...els.managementRecordKindButtons.children].forEach((button) => { button.textContent = button.dataset.value === "discipline" ? "违纪" : "贡献"; });
  const contribution = state.recordKindDraft === "contribution";
  els.disciplineOnlyFields.classList.toggle("hidden", contribution);
  els.recordFactLabel.textContent = contribution ? "完成情况（可不填）" : "事实（可不填）";
  els.disciplineFact.placeholder = contribution ? "如：按要求完成临时布置任务" : "只写发生的事实";
  els.saveDiscipline.textContent = contribution ? "保存贡献" : "保存违纪";
  renderSinglePicker(els.disciplineTypeButtons, DISCIPLINE_TYPES, state.disciplineTypeDraft, (value) => { state.disciplineTypeDraft = value; renderDisciplinePickers(); });
  renderSinglePicker(els.disciplineSeverityButtons, DISCIPLINE_LEVELS, state.disciplineLevelDraft, (value) => { state.disciplineLevelDraft = value; renderDisciplinePickers(); });
}
function openManagementSummary() {
  els.personEditor.classList.add("hidden"); renderManagementSummary(); setManagementView("summary"); els.personManagement.classList.remove("hidden");
}
async function saveImpression() {
  const name = state.currentPerson; if (!name) return;
  addPersonalTag();
  const profile = profileFor(name); profile.impressionTags = [...state.impressionDraft]; profile.personalTags = [...state.personalTagsDraft]; profile.workNote = ""; profile.updatedAt = new Date().toISOString(); state.management[name] = profile;
  await dbSet("management-v1", state.management); renderManagementSummary(); setManagementView("summary"); renderDataStatus(); toast("第一印象已保存");
}
async function saveDiscipline() {
  const name = state.currentPerson; if (!name) return;
  const profile = profileFor(name); const record = { id: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`, at: new Date().toISOString(), fact: els.disciplineFact.value.trim() };
  if (state.recordKindDraft === "contribution") profile.contributions.push(record);
  else profile.discipline.push({ ...record, type: state.disciplineTypeDraft, level: state.disciplineLevelDraft });
  profile.updatedAt = new Date().toISOString(); state.management[name] = profile;
  await dbSet("management-v1", state.management); els.disciplineFact.value = ""; renderManagementSummary(); setManagementView("summary"); renderDataStatus(); renderStudents(); toast(state.recordKindDraft === "contribution" ? "贡献记录已保存" : "违纪记录已保存");
}
async function managementExportPayload() { return { version: 6, savedBatches: await dbGet(savedBatchesKey) || [], updatedAt: new Date().toISOString(), profiles: state.management, dutyOps: state.dutyOps }; }

function persistPicked() {
  localStorage.setItem("find-person-picked", JSON.stringify([...state.picked]));
}
function togglePick(name) {
  const adding = !state.picked.has(name); adding ? state.picked.add(name) : state.picked.delete(name);
  persistPicked(); renderStudents(); renderPicked(); toast(adding ? `已加入 ${name}` : `已移除 ${name}`);
}

function prepareNextBatchSearch() {
  els.searchInput.focus({preventScroll:true});
  if (state.query) els.searchInput.select();
}

function confirmBatchStudent(student, fromKeyboard = false) {
  if (searchTerms(state.query).length < 2) {
    state.query = "";
    els.searchInput.value = "";
  }
  if (state.picked.has(student.name)) {
    renderStudents();
    toast(`已在名单中：${student.name}`);
  } else {
    togglePick(student.name);
  }
  if (fromKeyboard) prepareNextBatchSearch();
  else els.searchInput.blur();
}

const batchSearchHint = "完整姓名或唯一结果按回车加入，多条结果按 ↓ 勾选";
let batchKeyboardPicks = null;

function exitBatchKeyboardSelection() {
  if (!batchKeyboardPicks) return;
  batchKeyboardPicks = null;
  els.studentRail.classList.remove("batch-keyboard");
  for (const card of els.studentRail.querySelectorAll(".batch-keyboard-checked")) {
    card.classList.remove("batch-keyboard-checked");
    card.setAttribute("aria-pressed", "false");
  }
  els.searchHint.textContent = batchSearchHint;
}

function studentCard(student) {
  const status = statusFor(student.name); const card = document.createElement("button"); card.type = "button";
  card.className = `student-card${state.picked.has(student.name) ? " picked" : ""}${student.image ? "" : " placeholder"}`;
  card.setAttribute("aria-label", `${student.name}，${status}`);
  if (state.mode === "batch") {
    card.dataset.studentName = student.name;
    card.setAttribute("aria-pressed", String(state.picked.has(student.name)));
  }
  const meta = [student.pinyin, student.origin].filter(Boolean).join(" · ");
  card.innerHTML = `<img alt="${student.name}" src="${imageFor(student)}"><span class="gender-chip">${student.gender || "学生"}</span>${status !== "在班" ? `<span class="status-chip ${statusClass(status)}">${status}</span>` : ""}<span class="pick-mark">✓</span><span class="card-copy"><span class="card-name">${student.name}</span><span class="card-pinyin">${meta}</span></span>`;
  card.addEventListener("click", () => {
    if (state.mode === "batch") return confirmBatchStudent(student);
    if (state.pickMode) return togglePick(student.name);
    openPerson(student.name, filteredStudents().map((item) => item.name));
  }); return card;
}
function renderStudents() {
  if (!state.studentsPack) return; const list = filteredStudents();
  exitBatchKeyboardSelection();
  const batchSearch = state.mode === "batch";
  els.findView.classList.toggle("batch-results", batchSearch);
  els.findView.classList.toggle("hidden", state.mode !== "find" && !(batchSearch && state.query));
  els.studentSort.classList.toggle("hidden", state.mode !== "find");
  els.pickModeToggle.classList.toggle("hidden", state.mode !== "find");
  els.layoutToggle.classList.toggle("hidden", state.mode !== "find");
  els.studentRail.classList.toggle("grid-view", batchSearch || state.findLayout === "grid");
  els.studentRail.classList.toggle("pick-mode", state.mode === "find" && state.pickMode);
  els.studentSort.value = state.studentSort;
  els.layoutToggle.textContent = state.findLayout === "grid" ? "🖼️" : "▦";
  els.layoutToggle.setAttribute("aria-label", state.findLayout === "grid" ? "切换为大图滑动" : "切换为网格一览");
  els.layoutToggle.title = state.findLayout === "grid" ? "大图滑动" : "网格一览";
  els.pickModeToggle.textContent = state.pickMode ? (state.picked.size ? `✅ ${state.picked.size}` : "✅") : "☑️";
  els.pickModeToggle.setAttribute("aria-label", state.pickMode ? `完成点人，已选${state.picked.size}人` : "开启点人模式");
  els.pickModeToggle.title = state.pickMode ? `完成点人${state.picked.size ? `（${state.picked.size}人）` : ""}` : "点人模式";
  els.pickModeToggle.classList.toggle("active", state.pickMode); els.pickModeToggle.setAttribute("aria-pressed", String(state.pickMode));
  els.browseTip.textContent = state.pickMode ? "点人物卡任意位置连续勾选" : state.findLayout === "grid" ? "点照片查看详情" : "左右滑动查看 · 点头像可标记请假、去向或补照片";
  els.browseTip.classList.toggle("hidden", batchSearch);
  const genderLabel = state.genderFilter === "男" ? "男生" : state.genderFilter === "女" ? "女生" : state.genderFilter === "cadre" ? "班干" : "全班同学";
  els.resultTitle.textContent = batchSearch ? "搜索结果" : (state.query ? `搜索“${state.query}”` : genderLabel); els.resultCount.textContent = `${list.length} 人`;
  els.genderFilters.querySelectorAll("[data-gender]").forEach((button) => { const active = button.dataset.gender === state.genderFilter; button.classList.toggle("active", active); button.setAttribute("aria-pressed", String(active)); });
  els.searchHint.textContent = batchSearch && list.length && state.query ? batchSearchHint : "";
  els.studentRail.replaceChildren();
  if (!list.length) { els.studentRail.append(emptyNode("没有找到，试试更短的拼音或首字母")); return; }
  list.forEach((student) => els.studentRail.append(studentCard(student)));
}

function seatingNames() {
  return (state.seating?.groups || []).flatMap((group) => (group.rows || []).flat()).filter(Boolean);
}
const seatingGroupsByPerspective = {};
let seatingPageY = 0;
function rememberSeatingGroup() {
  const rail = els.seatingBoard.querySelector(".seating-groups");
  if (!rail?.clientWidth || rail.scrollWidth <= rail.clientWidth || !rail.firstElementChild) return;
  const left = rail.firstElementChild.offsetLeft + rail.scrollLeft;
  const group = [...rail.children].reduce((closest, candidate) =>
    Math.abs(candidate.offsetLeft - left) < Math.abs(closest.offsetLeft - left) ? candidate : closest
  );
  seatingGroupsByPerspective[rail.dataset.perspective] = group.dataset.group;
}

function renderSeating() {
  rememberSeatingGroup();
  els.seatingBoard.replaceChildren();
  if (!state.seating) {
    els.seatingDate.textContent = "尚未导入"; els.seatingCount.textContent = "";
    els.seatingNotice.textContent = "请在数据管理中导入 seating-data.js";
    els.seatingBoard.append(emptyNode("暂无座位表")); return;
  }
  const studentView = state.seatingPerspective === "student";
  const allNames = seatingNames(); const matchedNames = allNames.filter((name) => studentByName(name));
  const unmatched = state.studentsPack ? allNames.filter((name) => !studentByName(name)) : [];
  els.seatingDate.textContent = state.seating.dateLabel || state.seating.date || "已导入座位表";
  els.seatingCount.textContent = `${allNames.length} 个座位`;
  els.seatingPrintTitle.textContent = studentView ? `${state.seating.className || state.studentsPack?.className || "班级"}课堂纪律记录` : `${state.seating.className || state.studentsPack?.className || "班级"}临时座位表`;
  els.seatingPrintMeta.textContent = studentView ? "日期：____年____月____日　第____节　记录人：________" : `调整日期：${state.seating.dateLabel || state.seating.date || "未注明"}　座位方向：讲台在下方`;
  els.seatingPrintInstruction.textContent = studentView ? "请在吵闹区域画圈；只圈位置，不写原因。" : "";
  els.seatingPerspectiveToggle.textContent = studentView ? "教师视角" : "学生视角";
  els.seatingPerspectiveToggle.classList.toggle("active", studentView);
  els.seatingPerspectiveToggle.setAttribute("aria-pressed", String(studentView));
  els.seatingEditToggle.textContent = state.seatingEdit ? "完成调整" : "调整座位";
  els.seatingEditToggle.classList.toggle("active", state.seatingEdit);
  els.seatingEditToggle.disabled = studentView || state.issueMode;
  els.seatingBoard.classList.toggle("editing", state.seatingEdit);
  els.seatingBoard.classList.toggle("student-perspective", studentView);
  els.seatingNotice.textContent = studentView ? "左右滑动切换1～4组 · 学生视角：打印后交给纪律委员圈出吵闹区域" : unmatched.length ? `${unmatched.length} 个姓名未匹配名册，请核对座位表` : state.seatingEdit ? "左右滑动切换大组 · 按住姓名拖到另一座位即可互换，修改自动保存在本机" : state.studentsPack ? "左右滑动切换1～4组 · 点击姓名查看详情 · 红框表示当前不在班" : "座位表已就绪，可直接打印或另存为 PDF";
  const back = document.createElement("div"); back.className = `seating-stage${studentView ? " student-stage-front" : ""}`; back.textContent = studentView ? "讲台（教室前方）" : "教室后方"; els.seatingBoard.append(back);
  const groups = document.createElement("div"); groups.className = "seating-groups"; groups.dataset.perspective = state.seatingPerspective;
  const displayGroups = state.seating.groups.map((group, groupIndex) => ({ group, groupIndex }));
  if (studentView) displayGroups.reverse();
  displayGroups.forEach(({ group, groupIndex }) => {
    const card = document.createElement("section"); card.className = "seating-group"; card.dataset.group = groupIndex; card.setAttribute("aria-label", `第${groupIndex + 1}大组`);
    const title = document.createElement("h3"); title.textContent = `第${groupIndex + 1}大组`; card.append(title);
    const pair = document.createElement("div"); pair.className = "seating-pair";
    const displayRows = (group.rows || []).map((row, rowIndex) => ({ row, rowIndex }));
    if (studentView) displayRows.reverse();
    displayRows.forEach(({ row, rowIndex }) => {
      const displaySeats = [
        { name: row?.[0] || "", columnIndex: 0 },
        { name: row?.[1] || "", columnIndex: 1 },
      ];
      if (studentView) displaySeats.reverse();
      displaySeats.forEach(({ name, columnIndex }) => pair.append(seatNode(name, groupIndex, rowIndex, columnIndex, matchedNames)));
    });
    card.append(pair); groups.append(card);
  });
  const front = document.createElement("div"); front.className = `seating-front${studentView ? " seating-rear" : ""}`; front.innerHTML = `<span>${studentView ? "教室后方" : "讲台"}</span>`;
  els.seatingBoard.append(groups, front);
  const remembered = seatingGroupsByPerspective[state.seatingPerspective];
  const group = [...groups.children].find((item) => item.dataset.group === remembered);
  if (group && groups.clientWidth) groups.scrollLeft = group.offsetLeft - groups.firstElementChild.offsetLeft;
}

function seatNode(name, groupIndex, rowIndex, columnIndex, matchedNames) {
  const student = studentByName(name); const status = name ? statusFor(name) : ""; const button = document.createElement("button"); button.type = "button";
  button.className = name ? `seat-person gender-${student?.gender === "女" ? "female" : student?.gender === "男" ? "male" : "unknown"}${status !== "在班" ? " seat-away" : ""}` : "seat-empty";
  button.dataset.group = groupIndex; button.dataset.row = rowIndex; button.dataset.column = columnIndex;
  if (!name) { button.setAttribute("aria-label", "空座位"); button.innerHTML = "<span>空位</span>"; return button; }
  button.setAttribute("aria-label", `${name}，${status}`);
  button.innerHTML = `<strong>${name}</strong>${status !== "在班" ? `<span>${status}</span>` : ""}`;
  bindIssueCard(button, "seating", name, () => { if (!state.seatingEdit && state.seatingPerspective !== "student") openPerson(name, matchedNames); });
  button.addEventListener("pointerdown", startSeatDrag);
  return button;
}

function seatPosition(node) { return [Number(node.dataset.group), Number(node.dataset.row), Number(node.dataset.column)]; }
function seatValue([groupIndex,rowIndex,columnIndex]) { return state.seating.groups[groupIndex].rows[rowIndex][columnIndex] || ""; }
function setSeatValue([groupIndex,rowIndex,columnIndex], value) { state.seating.groups[groupIndex].rows[rowIndex][columnIndex] = value; }
function startSeatDrag(event) {
  if (state.issueMode || state.seatingPerspective === "student" || !state.seatingEdit || !event.currentTarget.classList.contains("seat-person")) return;
  event.preventDefault(); const source = event.currentTarget; const startX = event.clientX; const startY = event.clientY; let target = null;
  source.classList.add("dragging");
  const targetAt = (clientX,clientY) => { source.style.pointerEvents = "none"; const found = document.elementFromPoint(clientX,clientY)?.closest("[data-group][data-row][data-column]"); source.style.pointerEvents = ""; return found; };
  const move = (moveEvent) => {
    source.style.transform = `translate(${moveEvent.clientX-startX}px,${moveEvent.clientY-startY}px) scale(1.04)`;
    const next = targetAt(moveEvent.clientX,moveEvent.clientY);
    if (target !== next) { target?.classList.remove("drop-target"); target = next; target?.classList.add("drop-target"); }
  };
  const finish = async (endEvent) => {
    document.removeEventListener("pointermove",move); document.removeEventListener("pointerup",finish); document.removeEventListener("pointercancel",finish); source.classList.remove("dragging"); source.style.transform = "";
    target = target || targetAt(endEvent.clientX,endEvent.clientY); target?.classList.remove("drop-target");
    if (!target || target === source) return;
    const from = seatPosition(source); const to = seatPosition(target); const sourceName = seatValue(from); setSeatValue(from,seatValue(to)); setSeatValue(to,sourceName);
    state.seating.updatedAt = new Date().toISOString(); await dbSet("seating",state.seating); renderSeating(); renderDataStatus(); toast("座位已互换，可导出新版 JS");
  };
  document.addEventListener("pointermove",move); document.addEventListener("pointerup",finish); document.addEventListener("pointercancel",finish);
}

function smallPerson(student, name, status = "在班") {
  const person = document.createElement("button"); person.type = "button"; person.className = "duty-person";
  const photo = document.createElement("span");
  photo.className = "mini-photo";
  const image = document.createElement("img");
  image.alt = "";
  image.src = imageFor(student);
  image.draggable = false;
  photo.append(image);
  if (status !== "在班") {
    const badge = document.createElement("b");
    badge.className = `mini-status ${statusClass(status)}`;
    badge.textContent = status;
    photo.append(badge);
  }
  const label = document.createElement("span");
  label.textContent = name;
  person.append(photo, label);
  return person;
}

let dutyDismissPress = false;
els.dutyDetailDialog.addEventListener("pointerdown", (event) => {
  dutyDismissPress = !event.target.closest(".duty-detail-field");
});
els.dutyDetailDialog.addEventListener("click", (event) => {
  // The press that opened the dialog must not also dismiss it.
  if (dutyDismissPress && !event.target.closest(".duty-detail-field")) els.dutyDetailDialog.close();
  dutyDismissPress = false;
});
els.dutyDetailDialog.addEventListener("contextmenu", (event) => event.preventDefault());

function openDutyDetail(row, index) {
  if (els.dutyDetailDialog.open) return;
  els.dutyDetailTask.textContent = row.roles?.[index] || row.task || "—";
  els.dutyDetailNote.textContent = row.notes?.[index] || "无备注";
  dutyDismissPress = false;
  els.dutyDetailDialog.showModal();
}

const dutyHoldMs = 500;

function bindDutyDetail(person, open) {
  let press = null;
  let suppressClick = false;
  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
  }
  function show() {
    cancelPress();
    suppressClick = true;
    if (person.isConnected) open();
  }
  person.classList.add("duty-person-detail");
  person.title = "长按或右键查看值日详情";
  person.setAttribute("aria-keyshortcuts", "Shift+F10");
  person.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    cancelPress();
    suppressClick = false;
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, touch: event.pointerType === "touch", timer: setTimeout(show, dutyHoldMs) };
  });
  person.addEventListener("pointermove", (event) => {
    if (press?.id === event.pointerId && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress();
  });
  for (const type of ["pointerup", "pointercancel", "pointerleave"]) {
    person.addEventListener(type, (event) => { if (press?.id === event.pointerId) cancelPress(); });
  }
  person.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    if (!press?.touch && event.pointerType !== "touch") show();
  });
  person.addEventListener("keydown", (event) => {
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    cancelPress();
    open();
  });
  person.addEventListener("click", (event) => {
    if (!suppressClick) return;
    suppressClick = false;
    if (event.detail > 0) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

function renderDuty() {
  const view=window.FindDuty||{},today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()),date=view.date||today;
  const current=view.date===date,plan=current?view.plan:null;
  const offset = (Date.parse(date) - Date.parse(today)) / 86400000;
  const prefix = ({ "-1": "昨日", 0: "今日", 1: "明日" })[offset] || "";
  els.dateLabel.textContent = date;
  els.dutyTitle.textContent = prefix + "值日 · 只读";
  els.dutyList.replaceChildren();
  const synced=current&&view.lastSync?new Date(view.lastSync).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'';
  els.dutyWeekNotice.textContent=!view.connected?'请先连接：导入教室白板只读连接文件。':view.error?view.error+(synced?' · 显示缓存，最后获取 '+synced:' · 暂无当天缓存'):'最后获取 '+(synced||'尚未获取')+' · 仅显示值日App已发布安排';
  if(!plan){els.dutyList.append(emptyNode(!view.connected?'连接后查看所选日期安排':view.error?'暂时无法获取所选日期安排':'该日期尚未发布'));return;}
  if (plan.assignments.length) els.dutyWeekNotice.textContent += " · 长按头像查看详情";
  for(const row of plan.assignments){
    const section=document.createElement('section');section.className='duty-group';const heading=document.createElement('h3');heading.textContent=row.area+' · '+row.task;section.append(heading);
    const strip=document.createElement('div');strip.className='avatar-strip';
    row.names.forEach((name, index) => {
      const person = smallPerson(studentByName(name), name);
      const detail = [row.roles?.[index], row.notes?.[index]].filter(Boolean).join(" · ");
      if (detail) {
        const small = document.createElement("small");
        small.textContent = detail;
        person.append(small);
      }
      bindDutyDetail(person, () => openDutyDetail(row, index));
      bindIssueCard(person, "duty", name, () => {
        if (studentByName(name)) openPerson(name, row.names);
        else toast("该学生未在本机学生库中");
      });
      strip.append(person);
    });
    section.append(strip);els.dutyList.append(section);
  }
}

const dormSides = ["左", "右"];

function dormLayout(room) {
  const rows = { 左: 0, 右: 0 };
  for (const side of dormSides) {
    const count = room.bedRows?.[side];
    if (Number.isInteger(count) && count > 0 && count <= 99) rows[side] = count;
  }
  const beds = new Map();
  const members = room.members.map((raw) => typeof raw === "string" ? { name: raw } : { ...raw });
  for (const member of members) {
    const bed = String(member.bed || "").normalize("NFKC").trim().match(/^([左右])\s*(\d{1,2})\s*([上下])铺?$/u);
    const row = Number(bed?.[2]);
    const slot = row ? `${bed[1]}${row}${bed[3]}` : "";
    if (!slot || beds.has(slot)) {
      member.bed = "";
      continue;
    }
    rows[bed[1]] = Math.max(rows[bed[1]], row);
    member.bed = slot;
    beds.set(slot, member);
  }
  return { rows, beds, members };
}

function moveDormMember(edit, member, target) {
  const other = edit.beds.get(target);
  const previous = member.bed;
  if (previous) {
    if (other) edit.beds.set(previous, other);
    else edit.beds.delete(previous);
  }
  if (other) other.bed = previous;
  member.bed = target;
  edit.beds.set(target, member);
  edit.selected = null;
  renderDorm();
}

async function saveDormLayout(edit) {
  if (edit.saving) return;
  edit.saving = true;
  const data = state.dorm;
  const rooms = data.rooms.map((room) => room === edit.room ? { ...room, bedRows: edit.rows, members: edit.members } : room);
  const updated = { ...data, rooms, updatedAt: new Date().toISOString() };
  renderDorm();
  try {
    await dbSet("dorm", updated);
    if (state.dorm === data) {
      state.dorm = updated;
      state.dormEdit = null;
      renderDorm();
      toast("已保存床位");
    }
  } catch {
    edit.saving = false;
    renderDorm();
    toast("床位保存失败，请重试");
  }
}

function dormButton(text, className, label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.className = className;
  button.setAttribute("aria-label", label);
  button.addEventListener("click", action);
  return button;
}

function renderDormControls(section, edit) {
  const controls = document.createElement("div");
  controls.className = "dorm-edit-controls";
  for (const side of dormSides) {
    const pair = document.createElement("div");
    pair.className = "dorm-bed-controls";
    const change = (direction) => {
      const row = edit.rows[side];
      if (direction < 0 && ["上", "下"].some((level) => edit.beds.has(`${side}${row}${level}`))) {
        toast("请先移走这一排的学生");
        return;
      }
      edit.rows[side] += direction;
      renderDorm();
    };
    const remove = dormButton("−", "dorm-control", `减少${side}侧一排床位`, () => change(-1));
    const add = dormButton("+", "dorm-control", `增加${side}侧一排床位`, () => change(1));
    remove.disabled = !edit.rows[side];
    add.disabled = edit.rows[side] >= 99;
    const label = document.createElement("span");
    label.textContent = `${side}侧`;
    pair.append(label, remove, add);
    controls.append(pair);
  }
  section.append(controls);
}

function dormBedCard(member, slot, roomNames, edit) {
  const cell = document.createElement("div");
  cell.className = "dorm-bed-cell";
  const person = member ? smallPerson(studentByName(member.name), member.name, statusFor(member.name)) : null;
  const label = member?.name || "空床";
  if (slot) cell.dataset.bed = slot;
  if (edit) {
    const select = () => {
      if (slot && edit.selected && edit.selected !== member) {
        moveDormMember(edit, edit.selected, slot);
        return;
      }
      edit.selected = edit.selected === member ? null : member;
      renderDorm();
    };
    const button = person || dormButton(label, "dorm-empty-bed", slot + label, select);
    if (person) {
      button.setAttribute("aria-label", slot ? `${member.name}，${slot}` : member.name);
      button.setAttribute("aria-pressed", String(edit.selected === member));
      button.addEventListener("click", select);
      button.draggable = true;
      button.addEventListener("dragstart", (event) => {
        edit.dragged = member;
        event.dataTransfer.setData("text/plain", "dorm-bed");
        event.dataTransfer.effectAllowed = "move";
      });
      button.addEventListener("dragend", () => { edit.dragged = null; });
    }
    if (slot) {
      cell.addEventListener("dragover", (event) => {
        if (edit.dragged && edit.dragged !== member) event.preventDefault();
      });
      cell.addEventListener("drop", (event) => {
        if (!edit.dragged || edit.dragged === member) return;
        event.preventDefault();
        moveDormMember(edit, edit.dragged, slot);
        edit.dragged = null;
      });
    }
    cell.append(button);
  } else if (person) {
    if (slot) person.setAttribute("aria-description", slot);
    bindIssueCard(person, "dorm", member.name, () => openPerson(member.name, roomNames));
    cell.append(person);
  } else {
    const empty = document.createElement("span");
    empty.className = "dorm-empty-bed";
    empty.textContent = label;
    cell.append(empty);
  }
  return cell;
}

function renderDorm() {
  els.dormList.replaceChildren();
  const rooms = state.dorm?.rooms || [];
  let currentTotal = 0;
  els.dormCount.textContent = "";
  if (!rooms.length) { els.dormList.append(emptyNode("请在数据管理中导入 dorm-data.js")); return; }
  for (const room of rooms) {
    const edit = !state.issueMode && state.dormEdit?.room === room ? state.dormEdit : null;
    const { rows, beds, members } = edit || dormLayout(room);
    const roomNames = members.map((member) => member.name);
    const current = roomNames.filter((name) => statusFor(name) === "在班").length;
    currentTotal += current;
    const section = document.createElement("section");
    section.className = "dorm-room";
    section.innerHTML = '<div class="dorm-room-head"><div class="dorm-room-label"><h3></h3></div><p class="dorm-room-count"></p><p class="dorm-room-leader"></p></div>';
    section.querySelector("h3").textContent = room.room;
    const action = edit ? "保存" : "编辑";
    const pencil = dormButton("✏️", "dorm-control dorm-edit-toggle", `${action} ${room.room} 床位`, () => {
      if (edit) return saveDormLayout(edit);
      if (state.dormEdit) {
        toast("请先点 ✏️ 保存正在编辑的宿舍");
        return;
      }
      state.dormEdit = { ...dormLayout(room), room, selected: null, dragged: null };
      renderDorm();
    });
    pencil.title = action + "床位";
    pencil.setAttribute("aria-pressed", String(Boolean(edit)));
    pencil.disabled = state.issueMode;
    section.querySelector(".dorm-room-label").append(pencil);
    section.querySelector(".dorm-room-count").textContent = `当前 ${current} 人`;
    section.querySelector(".dorm-room-leader").textContent = `舍长 ${room.leader || "未设置"}`;
    if (edit) renderDormControls(section, edit);
    const layout = document.createElement("div");
    layout.className = "dorm-bed-layout";
    for (const side of dormSides) {
      const sideGrid = document.createElement("div");
      sideGrid.className = "dorm-bed-side";
      sideGrid.setAttribute("aria-label", `${side}侧床位`);
      const levels = side === "左" ? ["上", "下"] : ["下", "上"];
      if (rows[side]) {
        const heading = document.createElement("div");
        heading.className = "dorm-bed-head";
        for (const level of levels) {
          const label = document.createElement("span");
          label.textContent = `${level}铺`;
          heading.append(label);
        }
        sideGrid.append(heading);
      }
      for (let row = 1; row <= rows[side]; row++) {
        const pair = document.createElement("div");
        pair.className = "dorm-bed-pair";
        for (const level of levels) {
          const bed = `${side}${row}${level}`;
          pair.append(dormBedCard(beds.get(bed), bed, roomNames, edit));
        }
        sideGrid.append(pair);
      }
      layout.append(sideGrid);
    }
    if (rows.左 || rows.右) section.append(layout);
    const unassigned = members.filter((member) => !member.bed);
    if (unassigned.length) {
      const heading = document.createElement("h4");
      heading.className = "dorm-unassigned-title";
      heading.textContent = "未分床位";
      const list = document.createElement("div");
      list.className = "dorm-unassigned";
      for (const member of unassigned) list.append(dormBedCard(member, "", roomNames, edit));
      section.append(heading, list);
    }
    if (edit?.saving) {
      for (const button of section.querySelectorAll("button")) {
        button.disabled = true;
        button.draggable = false;
      }
    }
    els.dormList.append(section);
  }
  els.dormCount.textContent = `${rooms.length} 间 · 当前 ${currentTotal} 人`;
}

function renderWhere() {
  const groups = Object.fromEntries(STATUS_ORDER.map((s) => [s, []])); activeStudents().forEach((student) => groups[statusFor(student.name)].push(student));
  els.whereDate.textContent = `${new Date().getMonth()+1}月${new Date().getDate()}日`; els.whereSummary.replaceChildren(); els.whereGroups.replaceChildren();
  WHERE_STATUS_ORDER.filter((status) => groups[status].length).forEach((status) => {
    const card = document.createElement("button"); card.type = "button"; card.className = `where-card ${statusClass(status)}`; card.innerHTML = `<strong>${groups[status].length}</strong><span>${status}</span>`;
    card.addEventListener("click", () => document.getElementById(`where-${status}`)?.scrollIntoView({behavior:"smooth"})); els.whereSummary.append(card);
    const section = document.createElement("section"); section.className = "where-group"; section.id = `where-${status}`;
    section.innerHTML = `<div class="duty-group-head"><h3>${status}</h3><span>${groups[status].length} 人</span></div><div class="avatar-strip"></div>`;
    const groupNames = groups[status].map((student) => student.name);
    groups[status].forEach((student) => { const person = smallPerson(student, student.name, status); person.addEventListener("click", () => openPerson(student.name, groupNames)); section.querySelector(".avatar-strip").append(person); }); els.whereGroups.append(section);
  });
}

function homeworkCheck(records, picked) {
  const present = records.filter((record) => record.status === "在班");
  return {
    total: records.length,
    present: present.length,
    submitted: present.filter((record) => picked.has(record.name)).length,
    missing: present.filter((record) => !picked.has(record.name)),
    away: records.filter((record) => record.status !== "在班"),
  };
}
async function openHomeworkCheck() {
  await handleDayChange();
  const result = homeworkCheck(currentRecords(), state.picked);
  if (!result.total) return toast("请先导入学生总库");
  els.homeworkSummary.textContent = `${localDateKey()} · 在册 ${result.total} 人 · 在班 ${result.present} 人 · 在班已交 ${result.submitted} 人`;
  els.homeworkMissingTitle.textContent = `未交作业 ${result.missing.length} 人`;
  els.homeworkAwayTitle.textContent = `不在班 ${result.away.length} 人（未计入未交）`;
  const renderNames = (container, records, showStatus) => {
    container.replaceChildren();
    if (!records.length) { const empty = document.createElement("p"); empty.textContent = "无"; container.append(empty); return; }
    records.forEach((record) => { const chip = document.createElement("span"); chip.className = "homework-name"; chip.textContent = showStatus ? `${record.name} · ${record.status}` : record.name; container.append(chip); });
  };
  renderNames(els.homeworkMissing,result.missing,false); renderNames(els.homeworkAway,result.away,true);
  const missing = result.missing.map((record) => record.name);
  els.homeworkCopyStatus.textContent = "";
  els.copyHomeworkMissing.disabled = !missing.length;
  els.copyHomeworkMissing.onclick = async () => {
    const text = missing.join("、");
    try { await navigator.clipboard.writeText(text); els.homeworkCopyStatus.textContent = "已复制未交名单"; }
    catch { window.prompt("长按复制未交名单", text); }
  };
  els.homeworkDialog.showModal();
}
function renderPicked() {
  els.pickedList.replaceChildren(); if (!state.picked.size) { els.pickedList.append(emptyNode("先在上方搜索，再轻点照片加入")); return; }
  [...state.picked].forEach((name) => { const student = studentByName(name); const row = document.createElement("div"); row.className = "picked-person"; row.innerHTML = `<img alt="${name}" src="${imageFor(student)}"><div><strong>${name}</strong><small>${statusFor(name)}</small></div><button type="button" aria-label="移除${name}">×</button>`; row.querySelector("button").addEventListener("click", () => togglePick(name)); els.pickedList.append(row); });
}

const savedBatchesKey = "saved-point-batches-v1";
const issueTitles = { seating: "课堂问题", duty: "值日扣分", dorm: "宿舍纪律扣分" };
const issueUploadDialog = $("issueUploadDialog");
const issueUploadMessage = $("issueUploadMessage");
const issueUploadSubmit = $("issueUploadSubmit");
const issueUploadFile = $("issueUploadFile");
let pendingIssueUpload = null;
let issueUploading = false;

function mergeBatches(current, incoming) {
  const merged = new Map(current.map(row => [row.id, row]));
  if (!Array.isArray(incoming)) throw Error("待办格式错误");
  for (const row of incoming) {
    if (!row || typeof row.id !== "string" || !row.id || !Number.isFinite(Date.parse(row.savedAt)) ||
        !Array.isArray(row.names) || row.names.some(n => typeof n !== "string" || !n.trim()) ||
        (row.note != null && typeof row.note !== "string") ||
        (row.issueKind && (!Object.hasOwn(issueTitles, row.issueKind) || !/^\d{4}-\d\d-\d\d$/.test(row.issueDate) ||
          row.id !== issueGroupId(row.issueKind,row.issueDate))) ||
        (row.repeats != null && (!Array.isArray(row.repeats) || row.repeats.some(r =>
          !row.names.includes(r?.name) || !/^[0-9a-f]{32}$/.test(r.repeat))))) throw Error("待办记录损坏，未导入");
    const old = merged.get(row.id);
    if (!old) merged.set(row.id, row);
    else if (row.issueKind) {
      const repeats = new Map([...(old.repeats || []), ...(row.repeats || [])].map(r => [r.repeat, r]));
      const names = [...new Set([...old.names, ...row.names])];
      const next = {...old, names, repeats:[...repeats.values()]};
      if (names.length > old.names.length || repeats.size > (old.repeats?.length || 0)) delete next.completedAt;
      merged.set(row.id, next);
    }
  }
  return [...merged.values()].sort((a,b) => Date.parse(b.savedAt)-Date.parse(a.savedAt));
}

function openIssueUpload(entry) {
  pendingIssueUpload = {
    kind: entry.issueKind, date: entry.issueDate,
    records: [...new Set(entry.names)].map(name => ({name})).concat(entry.repeats || []),
  };
  $("issueUploadSummary").textContent = issueTitles[entry.issueKind] + " · " + entry.issueDate + " · " + pendingIssueUpload.records.length + " 条。只追加新登记，已上传的记录不会重复计入。";
  issueUploadMessage.textContent = presenceConnection() ? "" : "首次使用，请导入值日 App 的教师管理连接文件。";
  issueUploadSubmit.disabled = !presenceConnection();
  issueUploadDialog.showModal();
}

$("issueUploadChoose").onclick = () => issueUploadFile.click();
issueUploadFile.onchange = async () => {
  const file = issueUploadFile.files[0];
  if (!file) return;
  try {
    await importTeacherConnection(file);
    issueUploadMessage.textContent = "教师连接已就绪";
    issueUploadSubmit.disabled = !pendingIssueUpload;
  } catch (error) {
    issueUploadMessage.textContent = error.message;
  } finally { issueUploadFile.value = ""; }
};
issueUploadDialog.addEventListener("cancel", (event) => { if (issueUploading) event.preventDefault(); });
issueUploadSubmit.onclick = async () => {
  const connection = presenceConnection();
  const snapshot = pendingIssueUpload;
  if (issueUploading || !connection || !snapshot) return;
  issueUploading = true;
  const close = $("issueUploadClose");
  const choose = $("issueUploadChoose");
  close.disabled = choose.disabled = issueUploadSubmit.disabled = true;
  issueUploadMessage.textContent = "正在上传…";
  try {
    const result = await presenceRequest(connection, {action:"issues-add", ...snapshot});
    if (result.protocol !== 2) throw Error("云端版本不匹配，请刷新后重试");
    pendingIssueUpload = null;
    issueUploadMessage.textContent = "新增 " + result.changed + " 条。可在值日 App 获取问题登记人员。";
  } catch (error) {
    issueUploadMessage.textContent = error.name === "AbortError" ? "连接超时，请重试" : error.message;
  } finally {
    issueUploading = false;
    close.disabled = choose.disabled = false;
    issueUploadSubmit.disabled = !pendingIssueUpload;
  }
};
let savedIssueGroups = [];

function issueGroupId(kind, date) {
  return `issue:${date}:${kind}`;
}

function updateIssueCard(card, date = localDateKey()) {
  const { issueKind, issueName } = card.dataset;
  const group = savedIssueGroups.find((entry) => entry.id === issueGroupId(issueKind, date));
  const registered = !!group?.names.includes(issueName);
  card.classList.toggle("issue-registered", registered);
  if (state.issueMode) card.setAttribute("aria-pressed", String(registered));
  else card.removeAttribute("aria-pressed");
}

function refreshIssueCards() {
  const date = localDateKey();
  document.querySelectorAll("[data-issue-kind]").forEach((card) => updateIssueCard(card, date));
}

function bindIssueCard(card, kind, name, open) {
  card.dataset.issueKind = kind;
  card.dataset.issueName = name;
  updateIssueCard(card);
  card.addEventListener("click", () => {
    if (state.issueMode) void registerIssue(kind, name);
    else open();
  });
}

async function registerIssue(kind, name) {
  const date = localDateKey();
  const id = issueGroupId(kind, date);
  const savedAt = new Date().toISOString();
  const repeat = savedIssueGroups.some(group => group.id === id && group.names.includes(name));
  if (repeat && !confirm(name + " 今天已登记过该类问题。确认另记一次？再次上传原记录无需另记。")) return;
  let added = false;
  try {
    const entries = await updateSavedBatches((items) => {
      const previous = items.find((item) => item.id === id);
      if (previous?.names.includes(name) && !repeat) return items;
      added = true;
      const entry = { id, savedAt, issueKind: kind, issueDate: date, names: [...new Set([...(previous?.names || []), name])], note: previous?.note || "", repeats: [...(previous?.repeats || [])] };
      if (previous?.names.includes(name)) entry.repeats.push({name,repeat:crypto.randomUUID().replaceAll("-","")});
      return [entry, ...items.filter((item) => item.id !== id)];
    });
    if (els.savedBatchesDialog.open) renderSavedBatches(entries);
    else updateBatchCount(entries);
    toast(added ? `已记入今日${issueTitles[kind]}` : `已在今日${issueTitles[kind]}待办中`);
  } catch {
    toast("登记失败，请检查本机存储后重试");
  }
}

function updateBatchNote() {
  localStorage.setItem("find-person-note", els.batchNote.value);
  els.clearBatchNote.hidden = !els.batchNote.value;
}

async function updateSavedBatches(change) {
  const db = await openDB();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const request = store.get(savedBatchesKey);
      let entries;
      request.onsuccess = () => {
        entries = change(request.result || []);
        store.put(entries, savedBatchesKey);
      };
      tx.oncomplete = () => resolve(entries);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

function updateBatchCount(entries) {
  savedIssueGroups = entries.filter((entry) => Object.hasOwn(issueTitles, entry.issueKind));
  refreshIssueCards();
  const count = entries.filter((entry) => !entry.completedAt).length;
  els.clearSavedBatches.disabled = entries.length === 0;
  els.batchCount.textContent = count ? String(count) : "";
  els.batchCount.parentElement.setAttribute("aria-label", count ? `点人，${count} 条待办` : "点人");
  if (count) els.openSavedBatches.dataset.count = String(count);
  else delete els.openSavedBatches.dataset.count;
  els.openSavedBatches.setAttribute("aria-label", `待办名单（${count} 条）`);
}

function renderSavedBatches(entries) {
  updateBatchCount(entries);
  els.savedBatches.replaceChildren();
  if (!entries.length) { els.savedBatches.append(emptyNode("暂无已保存名单")); return; }
  for (const entry of entries) {
    const issueTitle = Object.hasOwn(issueTitles, entry.issueKind) ? issueTitles[entry.issueKind] : "";
    const row = document.createElement("div");
    row.className = "saved-batch-row";
    const front = document.createElement("div");
    front.className = "saved-batch-front";
    const card = document.createElement("details");
    card.className = "saved-batch";
    const header = document.createElement("summary");
    const label = document.createElement("strong");
    let statusHost = header;
    if (issueTitle) {
      const copy = document.createElement("span");
      copy.className = "issue-summary-copy";
      const meta = document.createElement("small");
      meta.textContent = entry.issueDate + " · " + entry.names.length + " 人 · " + (entry.names.length + (entry.repeats?.length || 0)) + " 条";
      label.textContent = issueTitle;
      copy.append(label, meta);
      header.append(copy);
      statusHost = meta;
    } else {
      const date = new Date(entry.savedAt);
      header.textContent = localDateKey(date) + " " + formatCopyTime(date) + ` · ${entry.names.length} 人`;
      const preview = entry.note || entry.names.join("、");
      label.textContent = " · " + (preview.length > 26 ? preview.slice(0, 26) + "…" : preview);
      header.append(label);
    }
    if (entry.completedAt) {
      const status = document.createElement("small");
      status.className = "saved-batch-status";
      status.textContent = "已完成";
      statusHost.append(status);
    }
    const names = document.createElement("p");
    names.textContent = entry.names.join("、");
    card.append(header, names);
    if (entry.note) {
      const note = document.createElement("p");
      note.textContent = entry.note;
      card.append(note);
    }

    const use = document.createElement("button");
    use.type = "button";
    use.className = "secondary-button saved-batch-use";
    use.textContent = "用此名单";
    use.onclick = () => {
      state.picked = new Set(entry.names.filter((name) => studentByName(name)));
      els.batchNote.value = entry.note || "";
      updateBatchNote();
      persistPicked();
      state.query = ""; els.searchInput.value = "";
      renderPicked(); renderStudents();
      els.savedBatchesDialog.close();
      els.batchFeedback.textContent = "已载入名单和备注";
    };
    card.append(use);

    const tools = document.createElement("div");
    tools.className = "saved-batch-tools";
    const more = document.createElement("button");
    more.type = "button";
    more.className = "saved-batch-more";
    more.textContent = "⋯";
    more.setAttribute("aria-label", "待办操作");
    more.setAttribute("aria-expanded", "false");
    more.onclick = () => row.scrollTo({ left: row.scrollLeft > 4 ? 0 : row.scrollWidth, behavior: "smooth" });
    row.addEventListener("scroll", () => more.setAttribute("aria-expanded", String(row.scrollLeft > 4)), { passive: true });
    tools.append(more);

    const actions = document.createElement("div");
    actions.className = "saved-batch-actions";
    const complete = document.createElement("button");
    complete.type = "button";
    complete.className = "saved-batch-complete";
    complete.textContent = entry.completedAt ? "↶ 恢复" : "✓ 完成";
    complete.onclick = async () => {
      try {
        const now = new Date().toISOString();
        renderSavedBatches(await updateSavedBatches((items) => items.map((item) => item.id === entry.id
          ? { ...item, completedAt: item.completedAt ? null : now } : item)));
      } catch { window.alert("更新待办失败，请重试"); }
    };
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "saved-batch-remove";
    remove.textContent = "删除";
    remove.onclick = async () => {
      if (!window.confirm("删除这条待办名单？")) return;
      try {
        renderSavedBatches(await updateSavedBatches((items) => items.filter((item) => item.id !== entry.id)));
      } catch { window.alert("删除失败，请重试"); }
    };
    actions.append(complete, remove);
    if (issueTitle) {
      const upload = document.createElement("button");
      upload.type = "button";
      upload.className = "saved-batch-upload";
      upload.textContent = "上传";
      upload.title = "上传问题登记名单";
      upload.onclick = () => openIssueUpload(entry);
      actions.append(upload);
    }
    front.append(card, tools);
    row.append(front, actions);
    els.savedBatches.append(row);
  }
}

function showViewerPerson(index) {
  if (personSaving || !state.viewerNames.length) return;
  state.viewerIndex = Math.max(0, Math.min(index, state.viewerNames.length - 1));
  const name = state.viewerNames[state.viewerIndex]; const student = studentByName(name); if (!student) return;
  state.currentPerson = name; state.pendingPhoto = null;
  els.personManagement.classList.add("hidden"); setManagementView("summary");
  const dorm = dormFor(name); const status = statusFor(name); els.personName.textContent = name; els.personPhoto.src = imageFor(student); els.personPhoto.alt = name; els.personPinyin.textContent = student.pinyin || ""; showViewerRole(name); els.personDorm.textContent = `${status}${student.origin ? ` · ${student.origin}` : ""}${dorm ? ` · ${dorm.room.room}${dorm.member.bed ? ` · ${dorm.member.bed}` : ""}` : " · 未登记宿舍"}`;
  els.personSaveStatus.textContent = "";
  els.personStatus.value = status; els.leaveUntil.value = state.leaves[name]?.until || ""; els.personNote.value = noteFor(name); renderStatusPicker(); toggleLeaveField();
  els.personPrev.disabled = state.viewerIndex === 0; els.personNext.disabled = state.viewerIndex === state.viewerNames.length - 1;
  els.personPick.textContent = state.picked.has(name) ? "已加入点人" : "加入点人"; els.personPick.classList.toggle("picked", state.picked.has(name));
}
function showViewerRole(name) {
  const profile = profileFor(name); const label = profile.isCadre ? (profile.cadreRole || "班干") : "";
  els.personRole.textContent = label; els.personRole.classList.toggle("hidden", !label);
}
function openPerson(name, contextNames = null) {
  const student = studentByName(name); if (!student) return toast(`名册中没有 ${name}`);
  const names = [...new Set((contextNames?.length ? contextNames : activeStudents().map((item) => item.name)).filter((item) => studentByName(item)))];
  if (!names.includes(name)) names.unshift(name); state.viewerNames = names; els.personEditor.classList.add("hidden"); els.personManagement.classList.add("hidden"); showViewerPerson(names.indexOf(name)); els.personDialog.showModal();
}
function toggleLeaveField() { els.leaveUntilWrap.classList.toggle("hidden", els.personStatus.value !== "请假"); }
function renderStatusPicker() {
  els.personStatusButtons.replaceChildren();
  STATUS_ORDER.filter((status) => status !== "待确认").forEach((status) => {
    const button = document.createElement("button"); button.type = "button"; button.className = `status-option${els.personStatus.value === status ? " selected" : ""}`; button.textContent = status;
    button.addEventListener("click", async () => {
      els.personStatus.value = status; renderStatusPicker(); toggleLeaveField();
      await persistPerson(false, true);
    });
    els.personStatusButtons.append(button);
  });
}
function compressPhoto(file) {
  return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onerror = reject; reader.onload = () => { const img = new Image(); img.onerror = reject; img.onload = () => { const scale = Math.min(1, 720 / Math.max(img.width,img.height)); const canvas = document.createElement("canvas"); canvas.width = Math.round(img.width*scale); canvas.height = Math.round(img.height*scale); canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height); resolve(canvas.toDataURL("image/jpeg",.76)); }; img.src = reader.result; }; reader.readAsDataURL(file); });
}
let personSaving = false;
async function persistPerson(closeAfter = true, quiet = false) {
  const name = state.currentPerson;
  if (!name || personSaving) return;
  personSaving = true;
  const fields = els.personEditor.querySelector(".editor-fields");
  fields.inert = true;
  els.savePerson.disabled = true;
  els.savePerson.textContent = "保存中…";
  els.personSaveStatus.textContent = "";
  try {
    await handleDayChange();
    const selectedStatus = els.personStatus.value;
    const note = els.personNote.value.trim();
    const oldStatus = statusFor(name), oldNote = noteFor(name);
    const oldUntil = state.leaves[name]?.until || "";
    const leaveUntil = selectedStatus === "请假" ? els.leaveUntil.value : selectedStatus === "待确认" ? oldUntil : "";
    const status = selectedStatus === "请假" && leaveUntil && leaveUntil < TODAY ? "待确认" : selectedStatus;
    const whereabouts = { ...state.whereabouts }, leaves = { ...state.leaves };
    if (selectedStatus === "请假" || (selectedStatus === "待确认" && leaves[name])) {
      leaves[name] = { until: leaveUntil, note };
      delete whereabouts[name];
    } else {
      delete leaves[name];
      if (status === "在班" && !note) delete whereabouts[name];
      else whereabouts[name] = { status, note };
    }

    const entries = [["where:current", whereabouts], [`where:${TODAY}`, whereabouts], ["leaves", leaves]];
    const changed = oldStatus !== status || oldNote !== note || oldUntil !== leaveUntil;
    const history = { ...state.history };
    if (changed || state.autoArchive) {
      const existing = history[TODAY] || { date: TODAY };
      const events = [...(Array.isArray(existing.events) ? existing.events : [])];
      if (changed) events.push({ at: new Date().toISOString(), name, from: oldStatus, to: status, note, leaveUntil });
      const entry = { ...existing, events };
      const records = currentRecords().map((record) => record.name === name ? { name, status, note, leaveUntil } : record);
      history[TODAY] = state.autoArchive ? dailySnapshot(records, entry, "状态变化") : entry;
      entries.push(["attendance-history-v1", history]);
    }

    let studentsPack = state.studentsPack;
    if (state.pendingPhoto) {
      studentsPack = { ...studentsPack, students: students().map((student) =>
        student.name === name ? { ...student, image: state.pendingPhoto } : student
      ) };
      entries.push(["students", studentsPack]);
    }
    await dbSetMany(entries);
    Object.assign(state, { whereabouts, leaves, history, studentsPack, pendingPhoto: null });
  } catch (error) {
    console.error("保存学生状态失败", error);
    els.personSaveStatus.textContent = "保存失败，内容仍在，请重试。";
    return;
  } finally {
    personSaving = false;
    fields.inert = false;
    els.savePerson.disabled = false;
    els.savePerson.textContent = "保存";
  }

  if (closeAfter) els.personDialog.close();
  renderAll();
  if (!closeAfter) {
    const dorm = dormFor(name), student = studentByName(name);
    els.personDorm.textContent = `${statusFor(name)}${student?.origin ? ` · ${student.origin}` : ""}${dorm ? ` · ${dorm.room.room}${dorm.member.bed ? ` · ${dorm.member.bed}` : ""}` : " · 未登记宿舍"}`;
  }
  if (!quiet) toast(`已更新 ${name}`);
}
async function savePerson() { await persistPerson(true, false); }

function setMode(mode) {
  const changed = mode !== state.mode;
  if (changed) exitBatchKeyboardSelection();
  if (changed && state.mode === "seating") {
    seatingPageY = window.scrollY;
    rememberSeatingGroup();
  }
  if (mode === "batch" && changed) { state.query = ""; els.searchInput.value = ""; }
  if (mode !== "find") state.pickMode = false;
  state.mode = mode;
  document.querySelectorAll(".mode").forEach((button) => {
    const active = button.dataset.mode === mode;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
  els.searchInput.enterKeyHint = mode === "batch" ? "done" : "search";
  els.findView.classList.toggle("hidden", mode !== "find"); els.seatingView.classList.toggle("hidden", mode !== "seating"); els.dutyView.classList.toggle("hidden", mode !== "duty"); els.dormView.classList.toggle("hidden", mode !== "dorm"); els.whereView.classList.toggle("hidden", mode !== "where"); els.batchView.classList.toggle("hidden", mode !== "batch"); els.searchPanel.classList.toggle("hidden", !["find","batch"].includes(mode));
  if (mode === "seating") renderSeating();
  if (mode === "duty") { renderDuty(); window.refreshFindDuty?.(); }
  if (mode === "dorm") renderDorm();
  if (mode === "where") renderWhere();
  if (mode === "find" || mode === "batch") renderStudents();
  if (mode === "batch") renderPicked();
  if (changed) window.scrollTo(0, mode === "seating" ? seatingPageY : 0);
}
function renderDataStatus() {
  els.dataStatus.textContent = `当前名册 · ${activeStudents().length} 名在读学生 · 照片 ${students().filter((s)=>s.image).length}/${students().length}`;
  els.dutyDataStatus.textContent = "当天值日通过只读云连接获取";
  els.dormDataStatus.textContent = state.dorm ? `${state.dorm.rooms.length} 间宿舍 · ${state.dorm.rooms.reduce((n,r)=>n+r.members.length,0)} 人` : "尚未导入";
  els.seatingDataStatus.textContent = state.seating ? `${state.seating.dateLabel || state.seating.date || "已导入"} · ${seatingNames().length} 个座位` : "尚未导入";
  const managed = Object.values(state.management).filter((profile) => profile?.isCadre || profile?.impressionTags?.length || profile?.workNote || profile?.personalTags?.length || profile?.discipline?.length || profile?.contributions?.length).length;
  const incidents = Object.values(state.management).reduce((count, profile) => count + (Array.isArray(profile?.discipline) ? profile.discipline.length : 0), 0);
  const contributions = Object.values(state.management).reduce((count, profile) => count + (Array.isArray(profile?.contributions) ? profile.contributions.length : 0), 0);
  els.managementDataStatus.textContent = `${managed} 人有管理记录 · 违纪 ${incidents} 条 · 贡献 ${contributions} 条 · 仅存本机`;
}
function renderAll() {
  const ready = Boolean(state.studentsPack || state.seating); els.setup.classList.toggle("hidden",ready); els.app.classList.toggle("hidden",!ready); els.dataButton.classList.toggle("hidden",!ready); if (!ready) return;
  if (!state.studentsPack && state.seating) state.mode = "seating";
  persistPicked(); renderDataStatus(); renderStudents(); renderSeating(); renderDuty(); renderDorm(); renderWhere(); renderPicked(); renderArchiveStatus(); setMode(state.mode);
}
let toastTimer; function toast(message) { els.toast.textContent = message; els.toast.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => els.toast.classList.remove("show"),2200); }

document.querySelectorAll(".mode").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.mode)));
els.searchInput.addEventListener("input", (e) => { state.query = e.target.value.trim(); renderStudents(); }); els.clearSearch.addEventListener("click", () => { state.query=""; els.searchInput.value=""; renderStudents(); els.searchInput.focus(); });
els.searchInput.addEventListener("keydown", (event) => {
  if (state.mode !== "batch" || !["Enter", "ArrowDown"].includes(event.key) || event.isComposing || event.keyCode === 229 || !state.query) return;
  const candidates = filteredStudents();
  if (event.key === "ArrowDown" && candidates.length < 2) return;
  event.preventDefault();
  if (event.repeat) return;
  if (event.key === "ArrowDown") {
    batchKeyboardPicks = new Set();
    els.studentRail.classList.add("batch-keyboard");
    els.searchHint.textContent = "方向键移动，空格勾选，回车确认，Esc 取消";
    els.studentRail.querySelector(".student-card")?.focus();
    return;
  }
  const terms = searchTerms(state.query);
  const exactName = terms.length === 1 && candidates.find((student) => normalize(student.name) === terms[0]);
  if (exactName) confirmBatchStudent(exactName, true);
  else if (candidates.length === 1) confirmBatchStudent(candidates[0], true);
  else if (candidates.length > 1) els.searchHint.textContent = "找到多名学生，按 ↓ 勾选，也可点照片确认";
});
els.studentRail.addEventListener("keydown", (event) => {
  const card = event.target.closest(".student-card");
  if (!batchKeyboardPicks || !card || event.isComposing || event.keyCode === 229) return;
  const key = event.key;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "Enter", "Escape"].includes(key)) return;
  event.preventDefault();
  if (key.startsWith("Arrow")) {
    const cards = [...els.studentRail.querySelectorAll(".student-card")];
    const columns = getComputedStyle(els.studentRail).gridTemplateColumns.split(" ").length;
    const index = cards.indexOf(card);
    const column = index % columns;
    const offsets = {ArrowLeft: column > 0 ? -1 : 0, ArrowRight: column < columns - 1 ? 1 : 0, ArrowUp: -columns, ArrowDown: columns};
    cards[index + offsets[key]]?.focus();
    return;
  }
  if (event.repeat) return;
  if (key === "Escape") {
    exitBatchKeyboardSelection();
    prepareNextBatchSearch();
    return;
  }
  if (key === " ") {
    const name = card.dataset.studentName;
    if (state.picked.has(name)) return toast(`已在名单中：${name}`);
    const checked = !batchKeyboardPicks.delete(name);
    if (checked) batchKeyboardPicks.add(name);
    card.classList.toggle("batch-keyboard-checked", checked);
    card.setAttribute("aria-pressed", String(checked));
    return;
  }
  if (!batchKeyboardPicks.size) return toast("先按空格勾选要加入的学生");
  const count = batchKeyboardPicks.size;
  for (const name of batchKeyboardPicks) state.picked.add(name);
  if (searchTerms(state.query).length < 2) {
    state.query = "";
    els.searchInput.value = "";
  }
  persistPicked(); renderStudents(); renderPicked();
  prepareNextBatchSearch();
  toast(`已加入 ${count} 人`);
});
els.studentRail.addEventListener("focusout", (event) => {
  if (!els.studentRail.contains(event.relatedTarget)) exitBatchKeyboardSelection();
});
els.genderFilters.addEventListener("click", (event) => { const button = event.target.closest("[data-gender]"); if (!button) return; state.genderFilter = button.dataset.gender; renderStudents(); });
els.layoutToggle.addEventListener("click", () => { state.findLayout = state.findLayout === "grid" ? "cards" : "grid"; localStorage.setItem("find-person-layout",state.findLayout); renderStudents(); });
els.pickModeToggle.addEventListener("click", () => { if (state.pickMode) { state.pickMode = false; setMode("batch"); return; } state.pickMode = true; renderStudents(); toast("点人物卡任意位置连续选人"); });
els.studentSort.addEventListener("change", () => { state.studentSort = els.studentSort.value; localStorage.setItem("find-person-student-sort",state.studentSort); renderStudents(); });
els.seatingEditToggle.addEventListener("click", () => { if (!state.seating) return toast("请先导入座位表 JS"); state.seatingEdit = !state.seatingEdit; renderSeating(); });
els.seatingPerspectiveToggle.addEventListener("click", () => { if (!state.seating) return toast("请先导入座位表 JS"); state.seatingEdit = false; state.seatingPerspective = state.seatingPerspective === "student" ? "teacher" : "student"; renderSeating(); });
els.seatingExportQuick.addEventListener("click", () => exportJS("FIND_PERSON_SEATING_DATA",state.seating,`seating-data-${state.seating?.date || TODAY}.js`));
els.seatingPrintButton.addEventListener("click", () => { if (!state.seating) return toast("请先导入座位表 JS"); window.print(); });
els.seatingPrintFile.addEventListener("change", async (event) => {
  const imported = await importDataFile(event.target.files[0],"seating");
  if (!imported) return;
  setMode("seating");
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
});
els.seatingSetupPrintFile.addEventListener("change", async (event) => {
  const imported = await importDataFile(event.target.files[0],"seating");
  if (!imported) return;
  setMode("seating");
  requestAnimationFrame(() => requestAnimationFrame(() => window.print()));
});
els.studentSetupFile.addEventListener("change", (e) => importDataFile(e.target.files[0],"students")); els.studentFile.addEventListener("change", (e) => importDataFile(e.target.files[0],"students")); els.dormFile.addEventListener("change", (e) => importDataFile(e.target.files[0],"dorm")); els.seatingFile.addEventListener("change", (e) => importDataFile(e.target.files[0],"seating")); els.managementFile.addEventListener("change", (e) => importDataFile(e.target.files[0],"management"));
els.issueModeToggle.addEventListener("click", () => {
  state.issueMode = !state.issueMode;
  document.body.classList.toggle("issue-mode", state.issueMode);
  els.issueModeToggle.setAttribute("aria-pressed", String(state.issueMode));
  if (state.issueMode) state.seatingEdit = false;
  if (state.mode === "seating") renderSeating();
  if (state.mode === "dorm") renderDorm();
  refreshIssueCards();
  toast(state.issueMode ? "问题登记已开启 · 点座位、值日或宿舍姓名" : "问题登记已关闭");
});
els.dataButton.addEventListener("click", () => { renderDataStatus(); els.dataDialog.showModal(); }); els.exportStudents.addEventListener("click", () => exportJS("FIND_PERSON_STUDENTS_DATA",state.studentsPack,`students-data-${TODAY}.js`)); els.exportDorm.addEventListener("click", () => exportJS("FIND_PERSON_DORM_DATA",state.dorm,`dorm-data-${TODAY}.js`)); els.exportSeating.addEventListener("click", () => exportJS("FIND_PERSON_SEATING_DATA",state.seating,`seating-data-${state.seating?.date || TODAY}.js`));
els.exportManagement.addEventListener("click", async () => exportJS("FIND_PERSON_MANAGEMENT_DATA",await managementExportPayload(),`management-data-${TODAY}.js`));
els.forgetData.addEventListener("click", async () => { if (!window.confirm("确定清除这台设备上的学生、值日、宿舍、座位、历史留存、管理记录和待办名单吗？请先导出需要的备份。")) return; await clearDB(); state.studentsPack=state.duty=state.dorm=state.seating=state.dormEdit=null; state.whereabouts={}; state.leaves={}; state.history={}; state.management={}; state.dutyOps=normalizeDutyOps(null); state.autoArchive=true; els.autoArchive.checked=true; state.picked.clear(); persistPicked(); updateBatchCount([]); els.dataDialog.close(); renderAll(); toast("已清除本机全部数据"); });
els.batchNote.value = localStorage.getItem("find-person-note") || "";
els.clearBatchNote.hidden = !els.batchNote.value;
els.batchNote.addEventListener("input", updateBatchNote);
els.clearBatchNote.addEventListener("click", () => {
  els.batchNote.value = "";
  updateBatchNote();
  els.batchNote.focus();
}); els.clearBatch.addEventListener("click", () => { state.picked.clear(); persistPicked(); renderPicked(); renderStudents(); toast("已清空点名组"); });
els.checkHomework.addEventListener("click", openHomeworkCheck);
els.saveBatch.addEventListener("click", async () => {
  if (!state.picked.size) { els.batchFeedback.textContent = "请先选择学生"; return; }
  const entry = {
    id: globalThis.crypto?.randomUUID?.() || Date.now() + "-" + Math.random().toString(36).slice(2),
    savedAt: new Date().toISOString(),
    names: [...state.picked],
    note: els.batchNote.value.trim(),
  };
  els.saveBatch.disabled = true;
  try {
    const entries = await updateSavedBatches((items) => [entry, ...items]);
    updateBatchCount(entries);
    els.batchFeedback.textContent = "已保存到待办";
  } catch { els.batchFeedback.textContent = "保存失败，请检查本机存储后重试"; }
  finally { els.saveBatch.disabled = false; }
});
els.openSavedBatches.addEventListener("click", async () => {
  try {
    renderSavedBatches(await dbGet(savedBatchesKey) || []);
    els.savedBatchesDialog.showModal();
  } catch { els.batchFeedback.textContent = "无法读取本机待办"; }
});
els.clearSavedBatches.addEventListener("click", async () => {
  if (!window.confirm("清空所有已保存的待办名单？")) return;
  els.clearSavedBatches.disabled = true;
  try {
    renderSavedBatches(await updateSavedBatches(() => []));
    if (els.savedBatchesDialog.open) els.savedBatchesDialog.querySelector('button[value="cancel"]').focus();
  } catch {
    els.clearSavedBatches.disabled = false;
    window.alert("清空失败，请重试");
  }
});
els.copyBatch.addEventListener("click", async () => { if (!state.picked.size) return toast("还没有选择学生"); const text=batchSummaryText([...state.picked],els.batchNote.value); try { await navigator.clipboard.writeText(text); toast("名单与备注已复制"); } catch { window.prompt("长按复制",text); } });
els.copyWhereSummary.addEventListener("click", async () => { const text = whereaboutsSummaryText(); try { await navigator.clipboard.writeText(text); toast("今日去向信息已复制"); } catch { window.prompt("长按复制", text); } });
els.personPhotoFile.addEventListener("change", async (e) => { if (!e.target.files[0]) return; try { state.pendingPhoto=await compressPhoto(e.target.files[0]); els.personPhoto.src=state.pendingPhoto; toast("照片已处理，点保存生效"); } catch { toast("照片处理失败"); } }); els.savePerson.addEventListener("click",savePerson);
els.personPrev.addEventListener("click", () => { els.personEditor.classList.add("hidden"); els.personManagement.classList.add("hidden"); showViewerPerson(state.viewerIndex - 1); });
els.personNext.addEventListener("click", () => { els.personEditor.classList.add("hidden"); els.personManagement.classList.add("hidden"); showViewerPerson(state.viewerIndex + 1); });
els.personPick.addEventListener("click", () => { const index = state.viewerIndex; togglePick(state.currentPerson); showViewerPerson(index); });
els.togglePersonEditor.addEventListener("click", () => { els.personManagement.classList.add("hidden"); els.personEditor.classList.remove("hidden"); }); els.closePersonEditor.addEventListener("click", () => els.personEditor.classList.add("hidden"));
els.closeManagement.addEventListener("click", () => els.personManagement.classList.add("hidden"));
els.toggleCadre.addEventListener("click", openCadreEditor);
els.cadreRoleInput.addEventListener("input", renderCadreRolePicker); els.cancelCadre.addEventListener("click", () => setManagementView("summary")); els.saveCadre.addEventListener("click", saveCadre); els.removeCadre.addEventListener("click", removeCadreRole);
els.editImpression.addEventListener("click", () => { const profile = profileFor(state.currentPerson); state.impressionDraft = [...profile.impressionTags]; state.personalTagsDraft = [...profile.personalTags]; els.managementNoteInput.value = ""; renderImpressionPicker(); renderPersonalTags(); setManagementView("impression"); });
els.addPersonalTag.addEventListener("click", addPersonalTag);
els.cancelImpression.addEventListener("click", () => setManagementView("summary")); els.saveImpression.addEventListener("click", saveImpression);
els.addDiscipline.addEventListener("click", () => { state.recordKindDraft = "discipline"; state.disciplineTypeDraft = "课堂"; state.disciplineLevelDraft = "轻微"; els.disciplineFact.value = ""; renderDisciplinePickers(); setManagementView("discipline"); });
els.cancelDiscipline.addEventListener("click", () => setManagementView("summary")); els.saveDiscipline.addEventListener("click", saveDiscipline);
let viewerTouchX = null; let viewerLastSwipe = 0;
els.personHero.addEventListener("touchstart", (event) => { viewerTouchX = event.touches.length === 1 ? event.touches[0].clientX : null; }, { passive: true });
els.personHero.addEventListener("touchend", (event) => { if (viewerTouchX === null || event.changedTouches.length !== 1) return; const delta = event.changedTouches[0].clientX - viewerTouchX; viewerTouchX = null; if (Math.abs(delta) < 55) return; viewerLastSwipe = Date.now(); els.personEditor.classList.add("hidden"); els.personManagement.classList.add("hidden"); showViewerPerson(state.viewerIndex + (delta < 0 ? 1 : -1)); }, { passive: true });
els.personHero.addEventListener("click", (event) => { if (Date.now() - viewerLastSwipe < 350 || event.target.closest("button")) return; if (event.target !== els.personPhoto && event.target !== els.personHero) return; els.personManagement.classList.contains("hidden") ? openManagementSummary() : els.personManagement.classList.add("hidden"); });
els.personDialog.addEventListener("cancel", (event) => { if (personSaving) event.preventDefault(); });
els.personDialog.querySelector("form").addEventListener("submit", (event) => { if (personSaving) event.preventDefault(); });
els.personDialog.addEventListener("keydown", (event) => { if (event.key === "ArrowLeft") showViewerPerson(state.viewerIndex - 1); if (event.key === "ArrowRight") showViewerPerson(state.viewerIndex + 1); });
els.resetWhere.addEventListener("click", async () => {
  if (!window.confirm("将所有非请假的去向恢复为“在班”？请假标记会保留。")) return;
  const changed = Object.entries(state.whereabouts).filter(([,value]) => value?.status && value.status !== "在班");
  const entry = state.history[TODAY] || { date: TODAY, events: [] }; entry.events = Array.isArray(entry.events) ? entry.events : [];
  changed.forEach(([name,value]) => entry.events.push({ at: new Date().toISOString(), name, from: value.status, to: "在班", note: "批量重置", leaveUntil: "" }));
  state.history[TODAY] = entry; state.whereabouts = {};
  await persistCurrentState();
  if (state.autoArchive) await saveDailySnapshot("批量重置"); else await dbSet("attendance-history-v1", state.history);
  renderAll(); toast("非请假去向已恢复为在班");
});
els.saveToday.addEventListener("click", () => saveDailySnapshot("手动保存", true));
els.openHistory.addEventListener("click", () => { renderHistoryDialog(TODAY); els.historyDialog.showModal(); });
els.historyDay.addEventListener("change", () => renderHistoryDialog(els.historyDay.value));
els.exportTodayDuty.addEventListener("click", openPresenceSend);
els.exportHistory.addEventListener("click", exportAttendanceHistory); els.historyExport.addEventListener("click", exportAttendanceHistory);
els.autoArchive.addEventListener("change", async () => {
  state.autoArchive = els.autoArchive.checked; await dbSet("attendance-auto", state.autoArchive);
  if (state.autoArchive) await saveDailySnapshot("开启自动留存", true); else { renderArchiveStatus(); toast("自动留存已关闭"); }
});

async function handleDayChange() {
  const current = localDateKey(); if (current === TODAY) return;
  if (state.autoArchive && state.studentsPack) await saveDailySnapshot("跨日自动留存");
  TODAY = current;
  await dbSet(`where:${TODAY}`, state.whereabouts);
  renderAll();
  if (state.autoArchive && state.studentsPack) await saveDailySnapshot("新日自动留存");
}
function scheduleDayRollover() {
  const now = new Date(); const next = new Date(now); next.setDate(next.getDate() + 1); next.setHours(0,0,2,0);
  setTimeout(async () => { await handleDayChange(); scheduleDayRollover(); }, Math.min(next - now, 2147483647));
}
document.addEventListener("visibilitychange", async () => {
  if (document.visibilityState === "visible") await handleDayChange();
  else if (!personSaving && state.autoArchive && state.studentsPack) await saveDailySnapshot("离开应用自动留存");
});

window.findPersonReady=(async () => {
  try {
    const [studentsData,duty,dorm,seating,legacy,whereToday,whereCurrent,leaves,history,autoArchive,management,dutyOps] = await Promise.all([dbGet("students"),dbGet("duty"),dbGet("dorm"),dbGet("seating"),dbGet("active"),dbGet(`where:${TODAY}`),dbGet("where:current"),dbGet("leaves"),dbGet("attendance-history-v1"),dbGet("attendance-auto"),dbGet("management-v1"),dbGet("duty-ops-v1")]);
    state.studentsPack=studentsData; state.duty=duty; state.dorm=dorm; state.seating=seating; state.whereabouts=whereCurrent||whereToday||{}; state.leaves=leaves||{}; state.history=history||{}; state.management=management||{}; state.dutyOps=normalizeDutyOps(dutyOps); state.autoArchive=autoArchive !== false; els.autoArchive.checked=state.autoArchive;
    const managementMigrated = migrateDutyParticipation(state.management);
    if (ensureStudentIds(state.studentsPack)) await dbSet("students", state.studentsPack);
    if (state.duty?.commissioners) await dbSet("duty-ops-v1",state.dutyOps);
    if (managementMigrated) await dbSet("management-v1", state.management);
    if (!whereCurrent && whereToday) await dbSet("where:current", state.whereabouts);
    if (!state.studentsPack && legacy?.students) { state.studentsPack={version:legacy.version,className:legacy.className,students:legacy.students}; ensureStudentIds(state.studentsPack); state.duty=state.duty||legacy.duty||null; state.dorm=state.dorm||legacy.dorm||null; state.seating=state.seating||legacy.seating||null; await Promise.all([dbSet("students",state.studentsPack),dbSet("duty",state.duty),dbSet("dorm",state.dorm),dbSet("seating",state.seating),dbSet("duty-ops-v1",state.dutyOps)]); }
  } catch { toast("无法读取本机数据"); }
  renderAll();
  dbGet(savedBatchesKey).then((entries) => updateBatchCount(entries || [])).catch(() => {});
  if (state.studentsPack && state.autoArchive) await saveDailySnapshot("打开应用");
  scheduleDayRollover();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{});
})();
