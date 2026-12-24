/* One account for the portal and the exam system (Google Apps Script web app, runs inside the developer's own Google account).
   The two are separate Firebase projects, so each used to send its own confirmation email and ask for its own sign-in.
   Now the portal decides: the page sends the person's portal sign-in token; this script asks Google whether that token is genuine
   and its email confirmed, and only then marks the exam account with the SAME email as confirmed (making it when missing).
   It never takes an email address on trust, gives no role, and reads or writes no marks, exams or profiles.
   Setup (once): new script project, paste this file, Project settings > show appsscript.json, with
     "oauthScopes": ["https://www.googleapis.com/auth/script.external_request", "https://www.googleapis.com/auth/identitytoolkit"]
   run «setup», then Deploy > Web app: execute as me, access: anyone. Put the /exec address in config/link.url (portal project).
   stop: delete config/link, or archive the deployment; the site goes back to asking for the exam sign-in. */
var SITE = {id: 'ee-hub-59690', key: 'AIzaSyDAB8jvnaWjUvURoD-__YdEizhzx_jVDSU'}, EXAM = {id: 'exam-test2026', key: 'AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA'};
var OWNER = 'mhmdhmazahkut@gmail.com', API = 'https://identitytoolkit.googleapis.com/v1/', HOME = 'https://mohammedkk.github.io/';

function setup() {
  var P = PropertiesService.getScriptProperties();
  if (!P.getProperty('SECRET')) P.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid());
  admin_(SITE, 'accounts:lookup', {email: [OWNER]}); admin_(EXAM, 'accounts:lookup', {email: [OWNER]});
  Logger.log('OK. Both projects answer.');
}
function doGet() { return out_({ok: false, why: 'post'}); }
function doPost(e) {
  try { var b = JSON.parse(e.postData.contents); return out_(link_(String(b.t || ''), String(b.x || ''))); }
  catch (x) { console.error(String(x && x.message || x)); return out_({ok: false, why: 'error'}); }
}

// t: the portal sign-in token. x: the exam sign-in token of the same browser, when there is one
function link_(t, x) {
  if (!t || t.length > 5000 || x.length > 5000) return {ok: false, why: 'token'};
  var su = whose_(SITE, t); if (!su || !su.email || su.disabled) return {ok: false, why: 'token'};
  var em = su.email.toLowerCase(), xu = x ? whose_(EXAM, x) : null;
  if (xu && (xu.disabled || String(xu.email || '').toLowerCase() !== em)) xu = null;
  var site = false;
  if (!sure_(su)) {
    // confirmed in the exam system before this script existed: both sign-ins are in the same hands, so it counts here too
    if (!xu || !sure_(xu)) return {ok: false, why: 'mail'};
    admin_(SITE, 'accounts:update', {localId: su.localId, emailVerified: true}); site = true;
  }
  if (xu) { if (!sure_(xu)) admin_(EXAM, 'accounts:update', {localId: xu.localId, emailVerified: true}); return {ok: true, site: site}; }
  if (em === OWNER) return {ok: false, why: 'owner'};   // the developer signs in to the exam project himself
  // no exam sign-in in this browser: open that account with a password only this script can work out
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var pw = pass_(em), old = (admin_(EXAM, 'accounts:lookup', {email: [em]}).users || [])[0];
    if (!old) admin_(EXAM, 'accounts', {email: em, password: pw, emailVerified: true, displayName: String(su.displayName || '').slice(0, 60)});
    else if (old.disabled) return {ok: false, why: 'off'};
    else if (!opens_(em, pw)) admin_(EXAM, 'accounts:update', {localId: old.localId, password: pw, emailVerified: true});
    else if (!old.emailVerified) admin_(EXAM, 'accounts:update', {localId: old.localId, emailVerified: true});
    return {ok: true, site: site, pw: pw};
  } finally { lock.releaseLock(); }
}
function sure_(u) { return u.emailVerified === true; }
function pass_(em) {
  var k = PropertiesService.getScriptProperties().getProperty('SECRET'); if (!k) throw new Error('run setup first');
  return 'L1-' + Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(em, k)).replace(/=+$/, '');
}
// Google itself checks the token's signature, project and expiry
function whose_(p, token) {
  var r = UrlFetchApp.fetch(API + 'accounts:lookup?key=' + p.key, {method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: {Referer: HOME}, payload: JSON.stringify({idToken: token})});
  var c = r.getResponseCode(); if (c === 200) return (JSON.parse(r.getContentText()).users || [])[0] || null;
  if (c === 400) return null; throw new Error('lookup ' + p.id + ' ' + c + ': ' + r.getContentText().slice(0, 200));
}
function opens_(em, pw) {
  return UrlFetchApp.fetch(API + 'accounts:signInWithPassword?key=' + EXAM.key, {method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: {Referer: HOME}, payload: JSON.stringify({email: em, password: pw, returnSecureToken: false})}).getResponseCode() === 200;
}
function admin_(p, path, body) {
  var r = UrlFetchApp.fetch(API + 'projects/' + p.id + '/' + path, {method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Goog-User-Project': p.id}, payload: JSON.stringify(body)});
  if (r.getResponseCode() !== 200) throw new Error(path + ' ' + p.id + ' ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 200));
  return JSON.parse(r.getContentText());
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
