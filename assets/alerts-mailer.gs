/* Owner-only mailer. Do not deploy for public access. Retire old public deployments; never place relay secrets in browser code. The owner may test from the editor. */
function doPost(e) { return out('disabled'); }
function sendOwnerAlert_(e) {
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
function testAlert() { sendOwnerAlert_({postData: {contents: JSON.stringify({level: 'test', kind: '🔔 تنبيه تجريبي', subject: '🔔 تنبيه تجريبي', fields: {'النوع': 'تجربة'}})}}); }
function doGet() { return out('disabled'); }
function out(s) { return ContentService.createTextOutput(s); }
function esc(s) { return s.replace(/[&<>"]/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]; }); }
