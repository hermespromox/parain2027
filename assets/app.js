// Parain2027 — POC : routeur, vues et dialogues. 100 % statique (aucun serveur, aucune donnée envoyée).
import { CANDIDATS, SEUIL, PARRAINAGES_REQUIS } from "./candidats.js";
import {
  state, esc, norm, fmtInt, fmtDate, loadMeta, loadIndex, getCommune,
  searchIndex, addSignature, simulateSignature, countsFor
} from "./core.js";

const app = document.getElementById("app");
const modalRoot = document.getElementById("modal-root");
let aliveSeq = 0;

const setTitle = (t) => { document.title = t ? `${t} — Parain2027` : "Parain2027 — Demandez à votre maire de parrainer"; };
const spinner = (label = "Chargement…") => `<div class="loading"><span class="spinner"></span>${esc(label)}</div>`;
const crumbs = () => `<div class="crumbs"><a href="#/">← Accueil</a></div>`;

function parseHash() {
  const h = location.hash.replace(/^#\/?/, "");
  const p = h.split("/").filter(Boolean);
  if (!p.length) return { view: "home" };
  if (p[0] === "c" && p[1]) return { view: "commune", code: decodeURIComponent(p[1]) };
  if (p[0] === "candidat" && p[1]) return { view: "candidat", id: decodeURIComponent(p[1]) };
  if (p[0] === "comprendre") return { view: "comprendre" };
  return { view: "home" };
}

async function route(keepScroll = false) {
  const seq = ++aliveSeq;
  const r = parseHash();
  if (!keepScroll) window.scrollTo(0, 0);
  try {
    if (r.view === "commune") await renderCommune(r.code, seq);
    else if (r.view === "candidat") await renderCandidat(r.id, seq);
    else if (r.view === "comprendre") await renderComprendre(seq);
    else await renderHome(seq);
  } catch (err) {
    console.error(err);
    if (seq === aliveSeq) app.innerHTML = `<div class="empty" style="margin-top:30px">Impossible de charger les données. Rechargez la page.</div>`;
  }
}
async function refreshKeepScroll() {
  const y = window.scrollY;
  await route(true);
  window.scrollTo(0, y);
}

/* ------------------------------- Accueil ------------------------------- */
function candCard(c) {
  const pct = Math.min(100, (c.parrainages / PARRAINAGES_REQUIS) * 100);
  const done = c.parrainages >= PARRAINAGES_REQUIS;
  return `<article class="cand">
    <div class="cand-top"><span class="cand-dot" style="background:${c.couleur}"></span>
      <h3><a href="#/candidat/${esc(c.id)}">${esc(c.nom)}</a></h3>
      ${done ? '<span class="badge ok">500 atteints</span>' : '<span class="badge">Démo</span>'}
    </div>
    <div class="bar"><i style="width:${pct}%;background:${c.couleur}"></i></div>
    <div class="cand-meta"><span><b>${fmtInt(c.parrainages)}</b> / 500 parrainages</span><span>${done ? "objectif atteint" : "manque " + fmtInt(500 - c.parrainages)}</span></div>
    <a class="more" href="#/candidat/${esc(c.id)}">Voir la fiche →</a>
  </article>`;
}

const CHIPS = [
  ["75056", "Paris"], ["13055", "Marseille"], ["69123", "Lyon"], ["31555", "Toulouse"], ["01014", "Arbent"]
];

async function renderHome(seq) {
  const meta = await loadMeta();
  if (seq !== aliveSeq) return;
  setTitle("");
  const t = meta.totals;
  const pctEmail = ((t.with_email / t.communes) * 100).toFixed(1).replace(".", ",");
  const steps = [
    ["01", "Cherchez votre commune", "Nom, code postal ou code INSEE. Les 34 969 communes ont leur page, même celles où personne n'a encore rien demandé."],
    ["02", "Choisissez un candidat", "Chaque fiche montre les parrainages (démo) et les règles : 500 présentations, 30 départements, 50 par département."],
    ["03", "Demandez à votre maire", "Votre demande est nominative (e-mail) et locale. Le parrainage reste un acte personnel : votre maire peut refuser."],
    ["04", `À ${SEUIL} signatures, une lettre part`, "Une seule lettre récapitulative est adressée à la mairie. La réponse du maire — ou son absence — est publiée sur la page de la commune."]
  ].map(([n, ti, d]) => `<div class="step"><span class="num">${n}</span><h3>${ti}</h3><p>${d}</p></div>`).join("");

  app.innerHTML = `
  <section class="hero">
    <p class="eyebrow">Élection présidentielle · parrainages citoyens</p>
    <h1>Demandez à votre maire de <em>parrainer</em> un candidat.</h1>
    <p class="lede">${fmtInt(t.communes)} communes, une page pour chacune. Cherchez la vôtre, découvrez votre maire, demandez-lui de parrainer le candidat de votre choix. Il reste libre : sa réponse est publiée.</p>
    <div class="search-wrap">
      <form class="searchbox" id="search-form" role="search" autocomplete="off">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="q" type="search" name="q" placeholder="Nom de commune, code postal ou code INSEE" aria-label="Rechercher votre commune" enterkeyhint="search">
        <button class="go" type="submit">Chercher</button>
      </form>
      <ul class="suggest" id="suggest" hidden></ul>
    </div>
    <div class="chips">${CHIPS.map(([c, n]) => `<a class="chip" href="#/c/${c}"><b>${esc(n)}</b></a>`).join("")}</div>
    <div class="stats">
      <div class="stat"><b>${fmtInt(t.communes)}</b><span>communes couvertes</span></div>
      <div class="stat"><b>${fmtInt(t.mayors)}</b><span>maires identifiés (RNE, nov. 2026)</span></div>
      <div class="stat"><b>${pctEmail} %</b><span>des mairies avec un e-mail publié</span></div>
      <div class="stat"><b>500</b><span>parrainages requis pour un candidat</span></div>
    </div>
    <p class="demo-note"><b>POC — démonstration.</b> Candidats, compteurs et signatures sont fictifs. Aucun e-mail n'est envoyé ; rien ne quitte votre navigateur. Les communes, maires et contacts proviennent des données ouvertes officielles.</p>
  </section>

  <section class="section">
    <div class="section-head"><p class="kicker">Le principe</p><h2>Votre commune, votre maire, une demande</h2>
      <p>Le parrainage est une présentation d'un candidat par un élu (le plus souvent un maire) au Conseil constitutionnel. Ici, les habitants demandent ; le maire décide.</p></div>
    <div class="steps">${steps}</div>
  </section>

  <section class="section">
    <div class="section-head"><p class="kicker">Démonstration</p><h2>Les candidats (fictifs)</h2>
      <p>Compteurs inventés pour le POC. La version réelle reprendra la liste officielle et les parrainages publiés par le Conseil constitutionnel, triés par compteur.</p></div>
    <div class="cands">${CANDIDATS.map(candCard).join("")}</div>
  </section>`;
  bindHome();
}

function bindHome() {
  const form = document.getElementById("search-form");
  const input = document.getElementById("q");
  const list = document.getElementById("suggest");
  if (!form || !input || !list) return;
  let seq = 0;
  const hide = () => { list.hidden = true; list.innerHTML = ""; };
  const choose = (code) => { hide(); location.hash = "#/c/" + encodeURIComponent(code); };
  const renderList = (q) => {
    if (!q.trim()) { hide(); return; }
    if (!state.index) {
      list.hidden = false;
      list.innerHTML = `<li class="hint"><span class="spinner"></span>Chargement des communes…</li>`;
      return;
    }
    const res = searchIndex(q, 8);
    if (!res.length) {
      list.hidden = false;
      list.innerHTML = `<li class="hint">Aucune commune trouvée pour « ${esc(q)} ».</li>`;
      return;
    }
    list.hidden = false;
    list.innerHTML = res.map((x) => {
      const dep = state.meta && state.meta.departements[x.d] ? state.meta.departements[x.d][0] : x.d;
      return `<li><button type="button" data-code="${esc(x.c)}"><span class="s-main">${esc(x.n)}</span><span class="s-sub">${esc(dep)} · ${fmtInt(x.p)} hab.</span></button></li>`;
    }).join("");
  };
  const update = () => {
    const my = ++seq;
    const q = input.value;
    if (!q.trim()) { hide(); return; }
    if (!state.index) {
      renderList(q);
      loadIndex().then(() => { if (my === seq) renderList(input.value); })
        .catch(() => { if (my === seq) { list.hidden = false; list.innerHTML = '<li class="hint">Données indisponibles.</li>'; } });
    } else renderList(q);
  };
  input.addEventListener("input", update);
  input.addEventListener("focus", () => { if (input.value.trim()) update(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const first = list.querySelector("button[data-code]");
    if (first) { choose(first.dataset.code); return; }
    const q = norm(input.value).replace(/\s/g, "");
    if (!state.index) {
      loadIndex().then(() => { if (/^\d{5}$/.test(q)) choose(q); else update(); });
      return;
    }
    if (/^\d{5}$/.test(q)) choose(q);
    else renderList(input.value);
  });
  list.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-code]");
    if (b) choose(b.dataset.code);
  });
}

/* ------------------------------- Commune ------------------------------- */
async function renderCommune(code, seq) {
  app.innerHTML = spinner("Chargement de la commune…");
  let rec = null;
  try { rec = await getCommune(code); } catch (e) { rec = null; }
  const meta = await loadMeta();
  if (seq !== aliveSeq) return;
  if (!rec) {
    setTitle("Commune introuvable");
    app.innerHTML = `${crumbs()}<div class="empty" style="margin-top:24px"><h2 style="margin-bottom:8px">Commune introuvable</h2><p>Le code <b>${esc(code)}</b> n'existe pas dans l'annuaire.</p><p><a href="#/">Retour à l'accueil</a></p></div>`;
    return;
  }
  setTitle(rec.n);
  const dep = meta.departements[rec.d] || [rec.d, ""];
  const region = meta.regions[dep[1]] || "";
  const civ = rec.s === "F" ? "Mme" : rec.s === "M" ? "M." : "";
  const mayorName = rec.m ? (civ ? `${civ} ${rec.m}` : rec.m) : "";
  const mayorShort = rec.m ? (civ ? `${civ} ${rec.m}` : rec.m) : "votre maire";
  const initials = rec.m ? rec.m.split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join("").toUpperCase() : "?";
  const since = rec.ds ? `Maire depuis le ${fmtDate(rec.ds)}` : "Maire de la commune";
  const email = rec.e || "";
  const subject = encodeURIComponent("Demande de parrainage citoyenne — " + rec.n);

  let btns = "";
  if (email) btns += `<a class="btn btn-primary btn-block" href="mailto:${esc(email)}?subject=${subject}">Écrire à la mairie</a>`;
  if (rec.f) btns += `<a class="btn btn-block" href="${esc(rec.f)}" target="_blank" rel="noopener">Formulaire de contact</a>`;
  if (rec.w) btns += `<a class="btn btn-block" href="${esc(rec.w)}" target="_blank" rel="noopener">Site de la mairie</a>`;
  let extra = "";
  if (rec.a) extra += `<p>${esc(rec.a)}</p>`;
  if (rec.t) extra += `<p>Tél. ${esc(rec.t)}</p>`;
  if (extra) extra = `<div class="contact-extra">${extra}</div>`;
  const warn = !email
    ? `<p class="warn">Aucun e-mail de mairie n'est publié dans l'Annuaire de l'administration pour cette commune. Utilisez le formulaire${rec.f ? "" : " ou le courrier"}.</p>`
    : "";

  const local = countsFor(code);
  const ask = CANDIDATS.map((c) => {
    const done = c.parrainages >= PARRAINAGES_REQUIS;
    return `<li class="ask-row">
      <span class="ask-dot" style="background:${c.couleur}"></span>
      <div class="ask-name"><a href="#/candidat/${esc(c.id)}">${esc(c.nom)}</a>
        <div class="tiny muted">${fmtInt(c.parrainages)} / 500 parrainages (démo)</div></div>
      <div class="ask-right">${done
        ? '<span class="badge ok">500 atteints</span>'
        : `<button class="btn btn-small btn-primary" type="button" data-ask="${esc(c.id)}">Demander</button>`}</div>
    </li>`;
  }).join("");

  const localCands = CANDIDATS.filter((c) => (local[c.id] || 0) > 0);
  let localHtml;
  if (localCands.length) {
    localHtml = `<div class="local-box">
      <div class="local-head"><h3>Vos demandes dans ce navigateur</h3><span class="pill">démo locale</span></div>
      ${localCands.map((c) => {
        const n = local[c.id];
        const pct = Math.min(100, (n / SEUIL) * 100);
        const reached = n >= SEUIL;
        return `<div class="local-row">
          <span class="who">${esc(c.nom)}</span>
          <span class="cnt">${n} / ${SEUIL} signatures</span>
          <div class="bar"><i style="width:${pct}%;background:${c.couleur}"></i></div>
          <div style="grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between">
            <button class="btn btn-small" type="button" data-sim="${esc(c.id)}">+1 signature (démo)</button>
            ${reached
              ? `<button class="btn btn-small" type="button" data-letter="${esc(c.id)}" style="border-color:var(--green);color:#0b4f36">Seuil atteint — voir la lettre →</button>`
              : `<span class="tiny muted">Encore ${SEUIL - n} signature${SEUIL - n > 1 ? "s" : ""} avant la lettre (démo).</span>`}
          </div>
        </div>`;
      }).join("")}
    </div>`;
  } else {
    localHtml = `<div class="local-box">
      <div class="local-head"><h3>Vos demandes dans ce navigateur</h3><span class="pill">démo locale</span></div>
      <p class="small muted">Aucune signature enregistrée ici. Le seuil de démonstration est de ${SEUIL} signatures pour déclencher la lettre à la mairie.</p>
    </div>`;
  }

  app.innerHTML = `
  <div class="crumbs"><a href="#/">← Toutes les communes</a></div>
  <header class="commune-head">
    <p class="eyebrow">Commune · ${esc(dep[0])} (${esc(rec.d)})</p>
    <h1>${esc(rec.n)}</h1>
    <div class="meta-chips">
      <span class="chip-static">${fmtInt(rec.p)} habitants</span>
      <span class="chip-static">${esc(dep[0])} · ${esc(region)}</span>
      <span class="chip-static">INSEE ${esc(rec.c)}</span>
      ${rec.z && rec.z.length ? `<span class="chip-static">${esc(rec.z.join(", "))}</span>` : ""}
    </div>
  </header>
  <div class="layout">
    <div>
      <article class="card">
        <h2>Demander le parrainage à ${esc(mayorShort)}</h2>
        <p class="sub">Le parrainage est un acte personnel : votre maire reste libre et ne peut présenter qu'un seul candidat. Une demande citoyenne n'est ni un vote ni une obligation.</p>
        <ul class="ask-list">${ask}</ul>
        ${localHtml}
      </article>
      <article class="card">
        <h2>Ce que dit la loi</h2>
        <p class="small muted" style="margin:0 0 8px">Pour être candidat à la présidentielle, il faut <b>500 parrainages</b> d'élus, venant d'au moins <b>30 départements</b>, avec <b>50 au maximum</b> par département. Un élu ne peut parrainer qu'<b>un seul</b> candidat. Seuls les parrainages reçus par le Conseil constitutionnel comptent.</p>
        <p class="small" style="margin:0"><a href="https://www.conseil-constitutionnel.fr/les-parrainages" target="_blank" rel="noopener">La procédure officielle sur conseil-constitutionnel.fr</a></p>
      </article>
    </div>
    <aside>
      <div class="card mayor">
        <p class="flag">Votre maire</p>
        ${rec.m
          ? `<div class="mayor-name"><div class="avatar">${esc(initials)}</div><h2>${esc(mayorName)}</h2></div><p class="mayor-role">${esc(since)}</p>`
          : `<h2 style="font-size:1.3rem;margin:0 0 8px">Mairie de ${esc(rec.n)}</h2><p class="small muted">Le maire n'est pas renseigné dans le Répertoire national des élus pour cette commune.</p>`}
        <div class="contact-list">${btns}</div>
        ${warn}
        ${extra}
        <p class="tiny muted" style="margin:12px 0 0">Maire : Répertoire national des élus (20/11/2026). Contact : Annuaire de l'administration (service-public.fr).</p>
      </div>
    </aside>
  </div>`;

  app.querySelectorAll("[data-ask]").forEach((b) => {
    b.addEventListener("click", () => {
      const cand = CANDIDATS.find((c) => c.id === b.dataset.ask);
      openSignDialog(rec, cand);
    });
  });
  app.querySelectorAll("[data-sim]").forEach((b) => {
    b.addEventListener("click", () => { simulateSignature(rec.c, b.dataset.sim); refreshKeepScroll(); });
  });
  app.querySelectorAll("[data-letter]").forEach((b) => {
    b.addEventListener("click", () => {
      const cand = CANDIDATS.find((c) => c.id === b.dataset.letter);
      openLetterDialog(rec, cand, (countsFor(rec.c)[cand.id] || SEUIL));
    });
  });
}

/* ------------------------------- Dialogues ------------------------------- */
function showDialog(inner) {
  modalRoot.innerHTML = `<dialog id="dlg">${inner}</dialog>`;
  const dlg = modalRoot.querySelector("dialog");
  const finish = () => {
    if (dlg.dataset.done === "1") return;
    dlg.dataset.done = "1";
    const changed = dlg.dataset.changed === "1";
    try { dlg.close(); } catch (e) { /* déjà fermé */ }
    modalRoot.innerHTML = "";
    if (changed) refreshKeepScroll();
  };
  dlg.addEventListener("click", (e) => {
    if (e.target.closest("[data-close]") || e.target === dlg) finish();
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); finish(); });
  dlg.showModal();
  return dlg;
}

function openSignDialog(rec, cand) {
  if (!cand) return;
  const civ = rec.s === "F" ? "Mme" : rec.s === "M" ? "M." : "";
  const mayorShort = rec.m ? (civ ? `${civ} ${rec.m}` : rec.m) : "votre maire";
  const dlg = showDialog(`
    <div class="dlg-head">
      <div><p class="kicker">Demande citoyenne · démonstration</p><h3>Demander à ${esc(mayorShort)} de parrainer ${esc(cand.nom)}</h3></div>
      <button type="button" class="dlg-close" data-close aria-label="Fermer">×</button>
    </div>
    <div class="dlg-body">
      <p class="small muted" style="margin-top:0">Vous signez une demande adressée à la mairie de ${esc(rec.n)}. Le parrainage est un acte personnel et libre : votre maire peut refuser. Ce site n'est ni un vote ni un parrainage officiel.</p>
      <form id="signform" novalidate>
        <div class="field">
          <label for="sig-email">Votre e-mail</label>
          <input id="sig-email" name="email" type="email" required autocomplete="email" inputmode="email" placeholder="prenom.nom@exemple.fr">
        </div>
        <label class="check"><input type="checkbox" id="sig-ok" required> Je déclare habiter ${esc(rec.n)} et je demande à mon maire de parrainer ${esc(cand.nom)}.</label>
        <p class="warn" id="sig-err" hidden></p>
        <p class="dlg-note">Démonstration : la signature reste dans votre navigateur ; aucun e-mail n'est envoyé et votre adresse n'est pas conservée. En production, un e-mail de confirmation (double opt-in) serait envoyé.</p>
      </form>
    </div>
    <div class="dlg-actions">
      <button type="button" class="btn" data-close>Annuler</button>
      <button type="submit" class="btn btn-primary" form="signform">Signer la demande</button>
    </div>`);
  const form = dlg.querySelector("#signform");
  const err = dlg.querySelector("#sig-err");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = form.querySelector("#sig-email").value.trim();
    const ok = form.querySelector("#sig-ok").checked;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ok) {
      err.hidden = false;
      err.textContent = !ok ? "Cochez la déclaration pour signer." : "Entrez une adresse e-mail valide.";
      return;
    }
    const res = await addSignature(rec.c, cand.id, email);
    if (!res.ok) {
      err.hidden = false;
      err.textContent = "Cet e-mail a déjà signé pour ce candidat sur cette commune (dans ce navigateur).";
      return;
    }
    dlg.dataset.changed = "1";
    dlg.querySelector(".dlg-body").innerHTML = `<p style="margin:0"><b>✓ Signature enregistrée (démo).</b></p>
      <p class="small muted" style="margin:8px 0 0">Vous êtes maintenant ${res.count} ${res.count > 1 ? "signataires" : "signataire"} à demander ${esc(cand.nom)} pour ${esc(rec.n)}.
      ${res.count >= SEUIL ? "Seuil atteint : la lettre à la mairie est prête." : `Il manque ${SEUIL - res.count} signature${SEUIL - res.count > 1 ? "s" : ""} pour déclencher la lettre.`}</p>`;
    dlg.querySelector(".dlg-actions").innerHTML = `<button type="button" class="btn btn-primary" data-close>Fermer</button>`;
  });
}

function openLetterDialog(rec, cand, count) {
  if (!cand) return;
  const civ = rec.s === "F" ? "Madame la Maire" : rec.s === "M" ? "Monsieur le Maire" : "Madame, Monsieur";
  const text = `Objet : demande de parrainage citoyen — élection présidentielle 2027 — ${rec.n}

${civ},

${count} habitants de ${rec.n} (code INSEE ${rec.c}) vous demandent de bien vouloir accorder votre parrainage à ${cand.nom} en vue de l'élection présidentielle de 2027.

Cette demande est portée par le site citoyen Parain2027. Elle ne crée aucune obligation : le parrainage est un acte personnel et libre, et un élu ne peut présenter qu'un seul candidat.

Nous vous serions reconnaissants de nous indiquer votre réponse ; elle sera publiée sur la page de la commune, ou son absence y sera mentionnée.

Avec nos remerciements et nos salutations respectueuses,

Les habitants signataires de ${rec.n}

— Lettre de démonstration générée localement par Parain2027 (aucun envoi réel) —`;
  const subject = encodeURIComponent("Demande de parrainage citoyen — " + rec.n);
  const body = encodeURIComponent(text);
  const mailHref = rec.e ? `mailto:${esc(rec.e)}?subject=${subject}&body=${body}` : "";
  const action = mailHref
    ? `<a class="btn btn-primary" href="${mailHref}">Ouvrir dans mon e-mail</a>`
    : (rec.f ? `<a class="btn btn-primary" href="${esc(rec.f)}" target="_blank" rel="noopener">Formulaire de contact</a>` : "");
  const dlg = showDialog(`
    <div class="dlg-head">
      <div><p class="kicker">Lettre à la mairie · démonstration</p><h3>Demande de parrainage — ${esc(rec.n)}</h3></div>
      <button type="button" class="dlg-close" data-close aria-label="Fermer">×</button>
    </div>
    <div class="dlg-body">
      <p class="letter-note">Démonstration : aperçu de la lettre qui serait envoyée à la mairie. Aucun envoi réel n'est effectué par ce POC.</p>
      <pre class="letter" id="letter-text">${esc(text)}</pre>
    </div>
    <div class="dlg-actions">
      <button type="button" class="btn" id="copy-letter">Copier la lettre</button>
      ${action}
    </div>`);
  const cp = dlg.querySelector("#copy-letter");
  if (cp) cp.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(text);
      cp.textContent = "Copié ✓";
      setTimeout(() => { cp.textContent = "Copier la lettre"; }, 1800);
    } catch (e) { cp.textContent = "Copie impossible — sélectionnez le texte"; }
  });
}

/* ------------------------------- Candidat ------------------------------- */
async function renderCandidat(id, seq) {
  await loadMeta();
  if (seq !== aliveSeq) return;
  const c = CANDIDATS.find((x) => x.id === id);
  if (!c) {
    setTitle("Candidat introuvable");
    app.innerHTML = `${crumbs()}<div class="empty" style="margin-top:24px"><h2 style="margin-bottom:8px">Candidat introuvable</h2><p><a href="#/">Retour à l'accueil</a></p></div>`;
    return;
  }
  setTitle(c.nom);
  const pct = Math.min(100, (c.parrainages / PARRAINAGES_REQUIS) * 100);
  const done = c.parrainages >= PARRAINAGES_REQUIS;
  app.innerHTML = `
  <div class="crumbs"><a href="#/">← Accueil</a></div>
  <header class="commune-head">
    <p class="eyebrow">Candidat · démonstration</p>
    <h1>${esc(c.nom)}</h1>
    <div class="meta-chips"><span class="chip-static">Fiche fictive (POC)</span><span class="chip-static">Élection présidentielle 2027</span></div>
  </header>
  <div class="layout">
    <div>
      <article class="card">
        <h2>Parrainages (démonstration)</h2>
        <p class="sub">Compteur fictif utilisé pour le POC. La version réelle reprendra les chiffres publiés par le Conseil constitutionnel.</p>
        <div style="display:flex;align-items:baseline;gap:10px;margin-bottom:8px"><b style="font-family:var(--serif);font-size:2.6rem;line-height:1">${fmtInt(c.parrainages)}</b><span class="muted">/ 500</span></div>
        <div class="bar" style="height:10px"><i style="width:${pct}%;background:${c.couleur}"></i></div>
        <p class="small muted" style="margin:10px 0 0">${done ? "Seuil de 500 parrainages atteint (démo)." : `Il manque ${fmtInt(500 - c.parrainages)} parrainages (démo).`}</p>
      </article>
      <article class="card">
        <h2>Les règles du parrainage</h2>
        <div class="tiles">
          <div class="tile"><b>500</b><span>présentations valides</span></div>
          <div class="tile"><b>30</b><span>départements au moins</span></div>
          <div class="tile"><b>50</b><span>maximum par département</span></div>
        </div>
        <p class="small" style="margin:0 0 8px">Un élu ne peut présenter qu'<b>un seul</b> candidat. Les parrainages sont envoyés au Conseil constitutionnel, qui publie la liste officielle.</p>
        <p class="small" style="margin:0"><a href="https://www.conseil-constitutionnel.fr/les-parrainages" target="_blank" rel="noopener">La procédure officielle sur conseil-constitutionnel.fr →</a></p>
      </article>
    </div>
    <aside>
      <div class="card mayor">
        <p class="flag">Passer à l'action</p>
        <h2 style="font-size:1.35rem;margin:0 0 8px">Demandez à votre maire</h2>
        <p class="small muted" style="margin:0 0 12px">Cherchez votre commune, puis demandez à votre maire de parrainer ${esc(c.nom)}.</p>
        <a class="btn btn-primary btn-block" href="#/">Chercher ma commune</a>
        <p class="tiny muted" style="margin:12px 0 0">Le parrainage reste la décision personnelle de votre maire.</p>
      </div>
    </aside>
  </div>`;
}

/* ------------------------------- Comprendre ------------------------------- */
async function renderComprendre(seq) {
  await loadMeta();
  if (seq !== aliveSeq) return;
  setTitle("Comprendre");
  app.innerHTML = `
  <div class="crumbs"><a href="#/">← Accueil</a></div>
  <article class="prose">
    <p class="eyebrow">Le projet</p>
    <h1>Comment ça marche</h1>
    <p class="lede">Parain2027 est un site citoyen, amateur et gratuit : les habitants d'une commune demandent à leur maire de parrainer un candidat à l'élection présidentielle de 2027. Une page par commune, un maire, une demande.</p>

    <h2>Le parrainage, trois règles</h2>
    <ul>
      <li><b>500</b> parrainages d'élus sont nécessaires pour être candidat.</li>
      <li>Ils doivent venir d'au moins <b>30 départements</b>, avec <b>50 au maximum</b> par département.</li>
      <li>Un élu ne peut parrainer qu'<b>un seul</b> candidat. Le maire reste libre : la demande citoyenne ne l'oblige à rien.</li>
    </ul>
    <p>Seuls les parrainages adressés au <b>Conseil constitutionnel</b> comptent ; la liste officielle est publiée par l'institution. <a href="https://www.conseil-constitutionnel.fr/les-parrainages" target="_blank" rel="noopener">Voir la procédure officielle</a>.</p>

    <h2>Le parcours</h2>
    <ol>
      <li>Vous cherchez votre commune (nom, code postal ou code INSEE).</li>
      <li>Vous choisissez un candidat et vous signez une demande nominative (e-mail), réservée aux habitants de la commune.</li>
      <li>À ${SEUIL} signatures, une lettre récapitulative est adressée à la mairie — une seule lettre par commune et par candidat.</li>
      <li>La réponse du maire, ou son absence, est publiée sur la page de la commune.</li>
    </ol>

    <h2>Ce que ce site fait — et ne fait pas</h2>
    <div class="card">
      <h3 style="margin-top:0">Il fait :</h3>
      <ul>
        <li>afficher les ${fmtInt(state.meta ? state.meta.totals.communes : 34969)} communes, leur maire et le contact de la mairie, à partir des données ouvertes officielles ;</li>
        <li>recueillir votre demande dans votre navigateur et vous montrer la lettre qui serait envoyée ;</li>
        <li>rappeler ce que la loi permet et interdit.</li>
      </ul>
      <h3>Il ne fait pas :</h3>
      <ul>
        <li>ce n'est pas un vote ni un référendum ;</li>
        <li>il ne présente, ne soutient et ne finance aucun candidat ;</li>
        <li>il ne remplace pas le Conseil constitutionnel : seuls les parrainages officiels comptent ;</li>
        <li>il n'envoie aucun e-mail et n'enregistre aucune donnée sur un serveur.</li>
      </ul>
    </div>

    <h2>Le POC (démonstration)</h2>
    <p>Ce site est une <b>démonstration technique</b> : les candidats, leurs compteurs de parrainages et les signatures sont <b>fictifs</b>. Les signatures restent dans le <em>localStorage</em> de votre navigateur (clé <code>parain2027.v1</code>) et votre adresse e-mail n'est pas conservée : seule une empreinte sert à éviter les doublons. Le bouton « +1 signature (démo) » sert à atteindre le seuil sans créer de faux comptes.</p>
    <p>Les données réelles utilisées : les communes et leur population (INSEE / <a href="https://geo.api.gouv.fr/" target="_blank" rel="noopener">geo.api.gouv.fr</a>), les maires (<a href="https://www.data.gouv.fr/datasets/repertoire-national-des-elus-1" target="_blank" rel="noopener">Répertoire national des élus</a>, 20/11/2026), les contacts et adresses des mairies (<a href="https://lannuaire.service-public.fr/" target="_blank" rel="noopener">Annuaire de l'administration</a>).</p>

    <div class="legal">
      <h2>Mentions légales &amp; données personnelles</h2>
      <p><b>Éditeur :</b> Hassine Achour, particulier — site amateur de démonstration, sans soutien à un candidat et sans financement de parti. <b>Hébergeur :</b> Vercel Inc., 340 S Lemon Ave #4133, Walnut, CA 91789, États-Unis.</p>
      <p><b>Données :</b> ce POC ne collecte rien côté serveur : aucune donnée n'est envoyée. Les signatures de démonstration et les empreintes d'e-mail restent dans votre navigateur ; videz le stockage du site pour les effacer. Aucun cookie publicitaire, aucun traceur.</p>
      <p><b>Code source :</b> <a href="https://github.com/hermespromox/parain2027" target="_blank" rel="noopener">github.com/hermespromox/parain2027</a>.</p>
      <p>Les candidats et les compteurs sont fictifs. Pour la version réelle : données officielles du Conseil constitutionnel, double opt-in e-mail et hébergement associatif ou personnel.</p>
    </div>
  </article>`;
}

/* ------------------------------- Boot ------------------------------- */
document.addEventListener("click", (e) => {
  const s = document.getElementById("suggest");
  const i = document.getElementById("q");
  if (s && !s.hidden && i && e.target !== i && !s.contains(e.target)) s.hidden = true;
});
window.addEventListener("hashchange", () => route());
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => route());
else route();