/* Today's use of the free daily quota in both Firebase projects (Google Apps Script web app, inside the developer's Google account).
   Reads Google's own counters (Cloud Monitoring), so it costs no database reads. Answers only the developer: his page sends his portal
   sign-in token, or the private key kept in the script's properties (for the scheduled check).
   Setup (once): new script project, paste, appsscript.json "oauthScopes": ["https://www.googleapis.com/auth/script.external_request",
   "https://www.googleapis.com/auth/monitoring.read"]; run «setup»; Deploy > Web app: execute as me, access: anyone; address in assets/usage.js. */
var SITE = 'ee-hub-59690', EXAM = 'exam-test2026', KEY = 'AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU', OWNER = 'mhmdhmazahkut@gmail.com';

function setup() {
  var P = PropertiesService.getScriptProperties(); if (!P.getProperty('K')) P.setProperty('K', Utilities.getUuid().replace(/-/g, ''));
  Logger.log(JSON.stringify(report_()));
}
function doGet(e) { var k = PropertiesService.getScriptProperties().getProperty('K'); return out_(k && e && e.parameter && e.parameter.k === k ? get_() : {ok: false}); }
function doPost(e) {
  try { var t = String(JSON.parse(e.postData.contents).t || ''); if (!t || t.length > 5000) return out_({ok: false});
    var r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + KEY, {method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: {Referer: 'https://mohammedkk.github.io/'}, payload: JSON.stringify({idToken: t})});
    var u = r.getResponseCode() === 200 ? (JSON.parse(r.getContentText()).users || [])[0] : null;
    return out_(u && u.emailVerified && String(u.email).toLowerCase() === OWNER ? get_() : {ok: false}); }
  catch (x) { console.error(String(x && x.message || x)); return out_({ok: false, why: 'error'}); }
}
// kept for 10 minutes: Google's counters are a few minutes behind anyway
function get_() { var C = CacheService.getScriptCache(), h = C.get('r'); if (h) return JSON.parse(h); var r = report_(); C.put('r', JSON.stringify(r), 600); return r; }
function report_() {
  var now = new Date(), day = Utilities.formatDate(now, 'America/Los_Angeles', "yyyy-MM-dd'T'00:00:00XXX"), start = new Date(day);   // the quota day starts at midnight Pacific time
  var o = {ok: true, at: now.toISOString(), start: start.toISOString(), limit: {reads: 50000, writes: 20000}};
  o.site = one_(SITE, start, now); o.exam = one_(EXAM, start, now); return o;
}
function one_(p, a, b) {
  var r = hours_(p, 'read', a, b), w = hours_(p, 'write', a, b), sum = function (h) { return Object.keys(h).reduce(function (n, k) { return n + h[k]; }, 0); };
  return {reads: sum(r), writes: sum(w), hours: r};
}
// {hour in Baghdad: count}
function hours_(p, kind, a, b) {
  var names = ['firestore.googleapis.com/document/' + kind + '_ops_count', 'firestore.googleapis.com/document/' + kind + '_count'], h = {};
  for (var i = 0; i < names.length; i++) {
    var q = {filter: 'metric.type="' + names[i] + '"', 'interval.startTime': a.toISOString(), 'interval.endTime': b.toISOString(), 'aggregation.alignmentPeriod': '3600s', 'aggregation.perSeriesAligner': 'ALIGN_SUM', 'aggregation.crossSeriesReducer': 'REDUCE_SUM'};
    var r = UrlFetchApp.fetch('https://monitoring.googleapis.com/v3/projects/' + p + '/timeSeries?' + Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&'),
      {muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': p}});
    if (r.getResponseCode() !== 200) { if (r.getResponseCode() === 404) continue; throw new Error(p + ' ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300)); }
    var s = (JSON.parse(r.getContentText()).timeSeries || [])[0]; if (!s) continue;
    s.points.forEach(function (x) { var k = Utilities.formatDate(new Date(x.interval.startTime), 'Asia/Baghdad', 'HH'); h[k] = (h[k] || 0) + Number(x.value.int64Value || x.value.doubleValue || 0); });
    return h;
  }
  return h;
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
