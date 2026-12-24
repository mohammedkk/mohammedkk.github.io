/* One sign-in and one confirmed email for the portal and the exam system. The portal is the reference: when the person is signed in
   to it, the exam sign-in with the same email is opened and confirmed in the background (assets/account-link.gs does the check on
   the server). With no address, no internet or no answer, nothing changes and
   the pages use the exam sign-in form as before.
   MHKLink.on() → is the service set up; MHKLink.ensure(force) → true when the exam sign-in is ready and confirmed. */
(() => {
  "use strict";
  if (window.MHKLink || typeof firebase === "undefined") return;
  const XCFG = {apiKey: "AIzaSyC3b99ygVIeJUlly9amj1MCodZhj5eA4iA", authDomain: "exam-test2026.firebaseapp.com", projectId: "exam-test2026", storageBucket: "exam-test2026.firebasestorage.app", messagingSenderId: "150655928165", appId: "1:150655928165:web:cfb84e17d973b42aac038c"};
  const low = s => String(s || "").trim().toLowerCase(), OK = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/;
  const site = () => { try { return firebase.app(); } catch (e) { return null; } };
  const exam = () => { try { return firebase.app("exam"); } catch (e) { try { return firebase.initializeApp(XCFG, "exam"); } catch (x) { return null; } } };
  const first = a => new Promise(res => { const off = a.onAuthStateChanged(u => { setTimeout(() => off()); res(u); }, () => res(null)); });
  const isG = u => (u.providerData || []).some(p => p.providerId === "google.com");
  // confirmed? asks the server again when this device still says no, and renews a token issued before the confirmation
  async function sure(u) {
    if (!u) return false;
    if (!u.emailVerified && !isG(u)) await u.reload().catch(() => {});
    if (!u.emailVerified && !isG(u)) return false;
    try { const c = (await u.getIdTokenResult()).claims; if (!c.email_verified && !(c.firebase && c.firebase.sign_in_provider === "google.com")) await u.getIdToken(true); } catch (e) {}
    return true;
  }
  const waits = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("timeout")), ms))]);
  // the deployed script (assets/account-link.gs). Written here, not read from the database: it costs no reads and works on a day
  // when the free daily quota is used up. To stop the service, empty it
  const URL_ = "https://script.google.com/macros/s/AKfycbyCqEmLPW8qZYrGtyoRDRGGxw7mNs0v3KM1Sx1V6cIOMs5ZH2Ne7VxjzWoLOzrAt0Bvlw/exec";
  const address = async () => OK.test(URL_) ? URL_ : "";
  async function run() {
    const sa = site(), ea = exam(); if (window.MHKV || !sa || !ea) return false;
    const su = await first(sa.auth()); if (!su || !su.email) return false;
    let eu = await first(ea.auth()); if (eu && low(eu.email) !== low(su.email)) eu = null;
    const a = await sure(su), b = await sure(eu);
    if (a && b) return true;
    if (!navigator.onLine || (!a && !b)) return false;
    const to = await address(); if (!to) return b;
    const r = await waits(fetch(to, {method: "POST", body: JSON.stringify({t: await su.getIdToken(), x: eu ? await eu.getIdToken() : ""})}).then(x => x.json()), 20000);
    if (!r || !r.ok) return b;
    if (r.site) await sure(su);
    // the person may have signed out, or in as someone else, while the answer was on its way
    const now = sa.auth().currentUser; if (!now || now.uid !== su.uid) return false;
    if (r.pw) { let keep = false; try { keep = localStorage.getItem("mhk-trusted-device") === "1"; } catch (e) {}
      const P = firebase.auth.Auth.Persistence; await ea.auth().setPersistence(keep ? P.LOCAL : P.SESSION); eu = (await ea.auth().signInWithEmailAndPassword(su.email, r.pw)).user; }
    const ok = await sure(eu); if (ok) dispatchEvent(new CustomEvent("mhk-linked")); return ok;
  }
  let going = null, uid = "";
  window.MHKLink = {
    on: async () => !!(await address()), sure,
    // one attempt per person and page; force asks again
    ensure(force) { const a = site(), u = a && a.auth().currentUser, id = u ? u.uid : "";
      if (!going || force || (id && id !== uid)) { uid = id; going = run().catch(() => false); } return going; }
  };
  const a = site(); if (a) a.auth().onAuthStateChanged(u => { if (u) MHKLink.ensure(); });
  // a page that said "confirm your email" opens by itself once the accounts are joined
  addEventListener("mhk-linked", () => { if (document.querySelector("[data-resend]")) location.reload(); });
})();
