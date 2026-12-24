/* Danger alerts for the owner of the Electrical Engineering Hub (Google Apps Script, runs inside his own Google account).
   Nothing on the web can call it: there is no web app and no key. Every 10 minutes it reads the site's private alert list
   (Firestore, project ee-hub-59690) with the owner's own Google permission, and writes to him ONLY for a break-in attempt:
     - someone who opens the developer's page 3 times or more in a day;
     - a banned account that keeps trying (3 times or more in a day);
     - 5 refused actions or more within 15 minutes from one account.
   Requests, phone checks, captures and everything else stay inside the site. One message per person and kind a day,
   at most 5 messages a day in all.
   Setup (once): paste this file into the script project, run «setup», and accept Google's permission page.
   WhatsApp (optional): Project settings > Script properties: WA_PHONE and WA_KEY (from callmebot.com). */
var PROJECT = 'ee-hub-59690', MAX_DAY = 5;
var RULES = {intrude: {n: 3, min: 1440, t: '🚨 محاولات متكررة لدخول صفحة المطور'}, banned: {n: 3, min: 1440, t: '🚫 حساب محظور يحاول الدخول تكراراً'}, deny: {n: 5, min: 15, t: '⛔ إجراءات ممنوعة متتالية من حساب واحد'}};

function setup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('check').timeBased().everyMinutes(10).create();
  var n = check();
  Logger.log('OK. Alerts read: ' + n + '. The check now runs every 10 minutes.');
}
function stop() { ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); }); }

function check() {
  var P = PropertiesService.getScriptProperties(), now = Date.now(), last = Number(P.getProperty('last') || 0) || now - 3600000;
  var fresh = read_(new Date(last)), log = JSON.parse(P.getProperty('log') || '[]');
  fresh.forEach(function (a) { if (RULES[a.kind]) log.push({k: a.kind, u: a.uid, e: a.email, n: a.name, d: a.detail, p: a.page, t: a.t}); last = Math.max(last, a.t); });
  log = log.filter(function (a) { return now - a.t < 86400000; }).slice(-60).map(function (a) { a.d = String(a.d || '').slice(0, 60); a.n = String(a.n || '').slice(0, 40); return a; });
  var sent = JSON.parse(P.getProperty('sent') || '{}'); Object.keys(sent).forEach(function (k) { if (now - sent[k] > 86400000) delete sent[k]; });
  var groups = {}; log.forEach(function (a) { (groups[a.k + '|' + a.u] = groups[a.k + '|' + a.u] || []).push(a); });
  Object.keys(groups).forEach(function (g) {
    var L = groups[g].sort(function (x, y) { return x.t - y.t; }), r = RULES[L[0].k]; if (sent[g] || Object.keys(sent).length >= MAX_DAY) return;
    var hit = L.some(function (a, i) { return i >= r.n - 1 && a.t - L[i - r.n + 1].t <= r.min * 60000; }); if (!hit) return;
    warn_(r.t, L); sent[g] = now;
  });
  P.setProperties({last: String(last), log: JSON.stringify(log).length < 8500 ? JSON.stringify(log) : JSON.stringify(log.slice(-25)), sent: JSON.stringify(sent)});
  return fresh.length;
}

function read_(since) {
  var r = UrlFetchApp.fetch('https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents:runQuery', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': PROJECT},
    payload: JSON.stringify({structuredQuery: {from: [{collectionId: 'alerts'}], where: {fieldFilter: {field: {fieldPath: 'at'}, op: 'GREATER_THAN', value: {timestampValue: since.toISOString()}}}, orderBy: [{field: {fieldPath: 'at'}}], limit: 200}})});
  if (r.getResponseCode() !== 200) throw new Error('Firestore ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText()).filter(function (x) { return x.document; }).map(function (x) {
    var f = x.document.fields || {}, s = function (k) { return f[k] ? String(f[k].stringValue || '') : ''; };
    return {kind: s('kind'), uid: s('uid'), email: s('email'), name: s('name'), detail: s('detail'), page: s('page'), t: Date.parse((f.at || {}).timestampValue) || Date.now()}; });
}

function warn_(title, L) {
  var a = L[L.length - 1], when = function (t) { return Utilities.formatDate(new Date(t), 'Asia/Baghdad', 'yyyy-MM-dd HH:mm'); };
  var text = [title, 'الشخص: ' + a.n + ' <' + a.e + '>', 'عدد المحاولات: ' + L.length, 'آخر محاولة: ' + when(a.t), 'الصفحة: ' + a.p, a.d ? 'التفاصيل: ' + a.d : '', '', 'سجل التنبيهات: https://mohammedkk.github.io/exam/teacher.html?admin#tab=alerts'].filter(Boolean).join('\n');
  MailApp.sendEmail({to: Session.getEffectiveUser().getEmail(), subject: title + ' | بوابة الهندسة الكهربائية', body: text, name: 'بوابة الهندسة الكهربائية'});
  var P = PropertiesService.getScriptProperties(), phone = P.getProperty('WA_PHONE'), key = P.getProperty('WA_KEY');
  if (phone && key) try { UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(key), {muteHttpExceptions: true}); } catch (x) {}
}

// one test message, to see that email (and WhatsApp, if set) arrive
function testAlert() { warn_('🔔 تجربة تنبيه الاختراق', [{n: 'تجربة', e: 'test', p: '/', d: '', t: Date.now()}]); }
// an old public address of this script answers nothing
function doGet() { return ContentService.createTextOutput('disabled'); }
function doPost() { return ContentService.createTextOutput('disabled'); }
