/* Owner alert mailer: a Google Apps Script web app that emails every alert to the script's owner.
   The site (assets/alerts.js) posts {subject, fields} here. No address is stored anywhere: the mail goes to the
   Google account that owns this script, and Gmail on the phone shows it as a notification.
   Setup: script.google.com → New project → paste this file → Deploy → New deployment → Web app,
   "Execute as: Me", "Who has access: Anyone" → Deploy → allow → copy the Web app URL into the owner
   dashboard (Alerts → setup → Email). At most 60 emails in 10 minutes, so a flood cannot fill the inbox. */
function doPost(e) {
  var d = {};
  try { d = JSON.parse(e.postData.contents); } catch (x) {}
  var cache = CacheService.getScriptCache(), n = Number(cache.get('n') || 0);
  if (n >= 60) return out('busy');
  cache.put('n', String(n + 1), 600);
  var subject = String(d.subject || 'تنبيه من بوابة الهندسة الكهربائية').slice(0, 150);
  var f = d.fields || {}, keys = Object.keys(f).slice(0, 12);
  var text = keys.map(function (k) { return k + ': ' + String(f[k]).slice(0, 500); }).join('\n');
  var html = '<table dir="rtl" style="font-family:Tahoma,Arial;border-collapse:collapse">' + keys.map(function (k) {
    return '<tr><td style="padding:4px 10px;background:#f1f4f6;font-weight:bold">' + esc(k) + '</td><td style="padding:4px 10px">' + esc(String(f[k]).slice(0, 500)) + '</td></tr>';
  }).join('') + '</table>';
  MailApp.sendEmail({to: Session.getEffectiveUser().getEmail(), subject: subject, body: text, htmlBody: html, name: 'بوابة الهندسة الكهربائية'});
  return out('ok');
}
function doGet() { return out('alerts mailer ready'); }
function out(s) { return ContentService.createTextOutput(s); }
function esc(s) { return s.replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
