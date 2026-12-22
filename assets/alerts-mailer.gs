/* Owner alert mailer: a Google Apps Script web app that emails serious dangers only to the script's owner, and
   sends them to WhatsApp too when that is set up. Ordinary events (requests, phone checks...) are ignored here.
   The site (assets/alerts.js) posts {level, kind, subject, fields} here. No address is stored anywhere: the mail goes to the
   Google account that owns this script, and Gmail on the phone shows it as a notification.
   Setup: script.google.com → New project → paste this file → Deploy → New deployment → Web app,
   "Execute as: Me", "Who has access: Anyone" → Deploy → allow → copy the Web app URL into the owner
   dashboard (Alerts → setup → Email). At most 10 alerts in 10 minutes, so a flood cannot fill the inbox.
   WhatsApp (optional, through the free CallMeBot service, personal use): get an API key as explained on
   https://www.callmebot.com/blog/free-api-whatsapp-messages/ then here: Project Settings → Script properties → add
   WA_PHONE (like +9647xxxxxxxxx) and WA_KEY (the key). The key stays in this script, never in the site. The WhatsApp text
   carries the kind of danger, the time and the dashboard link only: no names or emails pass through that service.
   After changing this code: Deploy → Manage deployments → edit → Version: New version → Deploy (the URL stays the same).
   Run testAlert once from the editor to allow the permissions and check both channels. */
function doPost(e) {
  var d = {};
  try { d = JSON.parse(e.postData.contents); } catch (x) {}
  if (d.level !== 'danger' && d.level !== 'test') return out('ignored');
  var cache = CacheService.getScriptCache(), n = Number(cache.get('n') || 0);
  if (n >= 10) return out('busy');
  cache.put('n', String(n + 1), 600);
  var subject = String(d.subject || 'تنبيه من بوابة الهندسة الكهربائية').slice(0, 150);
  var f = d.fields || {}, keys = Object.keys(f).slice(0, 12);
  var text = keys.map(function (k) { return k + ': ' + String(f[k]).slice(0, 500); }).join('\n');
  var html = '<table dir="rtl" style="font-family:Tahoma,Arial;border-collapse:collapse">' + keys.map(function (k) {
    return '<tr><td style="padding:4px 10px;background:#f1f4f6;font-weight:bold">' + esc(k) + '</td><td style="padding:4px 10px">' + esc(String(f[k]).slice(0, 500)) + '</td></tr>';
  }).join('') + '</table>';
  MailApp.sendEmail({to: Session.getEffectiveUser().getEmail(), subject: subject, body: text, htmlBody: html, name: 'بوابة الهندسة الكهربائية'});
  whatsapp(String(d.kind || 'تنبيه خطر').slice(0, 80));
  return out('ok');
}
function whatsapp(kind) {
  var p = PropertiesService.getScriptProperties(), phone = p.getProperty('WA_PHONE'), key = p.getProperty('WA_KEY');
  if (!phone || !key) return;
  var text = 'بوابة الهندسة الكهربائية\n' + kind + '\n' + Utilities.formatDate(new Date(), 'Asia/Baghdad', 'yyyy-MM-dd HH:mm')
    + '\nhttps://mohammedkk.github.io/exam/teacher.html?admin#tab=alerts';
  try { UrlFetchApp.fetch('https://api.callmebot.com/whatsapp.php?phone=' + encodeURIComponent(phone) + '&text=' + encodeURIComponent(text) + '&apikey=' + encodeURIComponent(key), {muteHttpExceptions: true}); } catch (x) {}
}
function testAlert() { doPost({postData: {contents: JSON.stringify({level: 'test', kind: '🔔 تنبيه تجريبي', subject: '🔔 تنبيه تجريبي', fields: {'النوع': 'تجربة'}})}}); }
function doGet() { return out('alerts mailer ready'); }
function out(s) { return ContentService.createTextOutput(s); }
function esc(s) { return s.replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
