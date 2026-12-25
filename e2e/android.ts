/**
 * Les situations de tous les jours sur un téléphone Android simulé et relié par « adb » (données fictives) : dans l'application Android,
 * ou dans Chrome avec NAVIGATEUR=chrome.
 * L'écran est lu et commandé par le lien de débogage de la version de test. Siloto tourne sur l'ordinateur, par « e2e/porte.sh ».
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as attendreMs } from 'node:timers/promises';
import { LIGNE_CONFIANCE } from '../src/web/verrou/chiffrement.ts';

const CHROME = process.env.NAVIGATEUR === 'chrome', PAQUET = CHROME ? 'com.android.chrome' : 'fr.siloto.app', APK = process.env.APK!;
const PORT = process.env.PORT_HTTPS ?? '8793', ADRESSE = `https://localhost:${PORT}`, 
  PHOTOS = process.env.PHOTOS, LIEN = '9223', CODE = '1234';
const MOT = 'quatre mots sans lien', TEMOIN = 'Etageres du salon', HORS_LIGNE = 'Note prise sans reseau', PRENOM = 'Camille';

const brut = (...a: string[]) => execFileSync('adb', a, { maxBuffer: 1e9, stdio: ['ignore', 'pipe', 'pipe'] });
const adb = (...a: string[]) => brut(...a).toString().trim();
const shell = (c: string) => adb('shell', c);
const essai = (f: () => string) => { try { return f(); } catch { return ''; } };

async function jusqua<T>(quoi: string, f: () => T | Promise<T>, secondes = 40): Promise<NonNullable<T>> {
  const fin = Date.now() + secondes * 1000;
  let derniere: unknown;
  while (Date.now() < fin) {
    try { const v = await f(); if (v) return v; } catch (e) { derniere = e; }
    await attendreMs(400);
  }
  throw new Error(`Attendu en vain : ${quoi}${derniere instanceof Error ? ` (${derniere.message})` : ''}`);
}

/* ---- La page, par le lien de débogage ---- */
let prise: WebSocket | null = null, numero = 0;
const reponses = new Map<number, (r: { result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } }; error?: { message: string } }) => void>();
/** Valeurs de 32 octets que la page a mises en texte : la dernière est la clé des données, confiée à Android. */
const vues: string[] = [];
async function brancher() {
  prise?.close();
  let vu = '';
  prise = await jusqua('la page de Siloto', async () => {
    const pid = essai(() => shell(`pidof ${PAQUET}`));
    if (!pid) return null;
    adb('forward', `tcp:${LIEN}`, `localabstract:${CHROME ? 'chrome_devtools_remote' : `webview_devtools_remote_${pid}`}`);
    const pages = await (await fetch(`http://127.0.0.1:${LIEN}/json`)).json() as { type: string; url: string; webSocketDebuggerUrl: string }[];
    vu = pages.map((x) => `${x.type} ${x.url}`).join(' | ');
    // Chrome garde aussi les onglets d'avant, cachés : seul celui qui est à l'écran compte.
    let w: WebSocket | null = null;
    for (const p of pages.filter((x) => x.type === 'page' && x.url.startsWith(ADRESSE))) {
      const essaye = new WebSocket(p.webSocketDebuggerUrl);
      const visible = await new Promise<boolean>((oui) => {
        const t = setTimeout(() => oui(false), 3_000), fini = (v: boolean) => { clearTimeout(t); oui(v); };
        essaye.onerror = () => fini(false);
        essaye.onopen = () => essaye.send(JSON.stringify({ id: 0, method: 'Runtime.evaluate', params: { expression: 'document.visibilityState' } }));
        essaye.onmessage = (e) => fini(String(e.data).includes('"visible"'));
      });
      if (visible) { w = essaye; break; }
      essaye.close();
    }
    if (!w) return null;
    w.onmessage = (e) => { const r = JSON.parse(String(e.data)) as { id?: number; method?: string; params?: { payload?: string } }; if (r.method === 'Runtime.bindingCalled') vues.push(r.params!.payload!); if (r.id) { reponses.get(r.id)?.(r as never); reponses.delete(r.id); } };
    return w;
  }, 90).catch((e) => { console.log('Onglets :', vu || 'aucun'); throw e; });
}
async function commande(method: string, params: object) {
  const id = ++numero;
  const r = await new Promise<Parameters<NonNullable<ReturnType<typeof reponses.get>>>[0]>((oui, non) => {
    const t = setTimeout(() => { reponses.delete(id); non(new Error(`Sans réponse : ${method}`)); }, 15_000);
    reponses.set(id, (x) => { clearTimeout(t); oui(x); });
    prise!.send(JSON.stringify({ id, method, params }));
  });
  if (r.error) throw new Error(r.error.message);
  return r;
}
async function dans<T>(expression: string): Promise<T> {
  const r = await commande('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'erreur dans la page');
  return r.result?.result?.value as T;
}
const j = JSON.stringify;
const texte = () => dans<string>('document.body.innerText');
const voir = (t: string, secondes?: number) => jusqua(`« ${t} » à l'écran`, async () => (await texte()).includes(t), secondes);
const cliquer = (nom: string) => jusqua(`le bouton « ${nom} »`, () => dans<boolean>(`(() => {
  const b = [...document.querySelectorAll('button, a, summary')].find((x) => (x.innerText.trim() === ${j(nom)} || x.getAttribute('aria-label') === ${j(nom)}) && !x.disabled && x.checkVisibility());
  b?.click(); return !!b; })()`));
/** Saisie réelle, au clavier, dans le champ qui porte ce libellé. */
async function saisir(libelle: string, valeur: string, bouton?: string) {
  await jusqua(`le champ « ${libelle} »`, () => dans<boolean>(`(() => {
    const racine = ${bouton ? `[...document.querySelectorAll('form')].find((f) => [...f.querySelectorAll('button')].some((b) => b.innerText.trim() === ${j(bouton)}))` : 'document'};
    const l = [...(racine?.querySelectorAll('label') ?? [])].find((x) => x.innerText.trim().startsWith(${j(libelle)}));
    const c = l?.control; if (!c) return false; c.focus(); c.select?.(); return document.activeElement === c; })()`));
  await commande('Input.insertText', { text: valeur });
}
const mdpDemande = () => dans<boolean>(`!!document.querySelector('input[type=password]')`);
const aller = (ecran: string) => dans(`location.hash = ${j(`#/${ecran}`)}`);

async function noter(nom: string) {
  await aller('projets');
  await cliquer('Nouveau projet');
  await saisir('Nom du projet', nom);
  await cliquer('Enregistrer');
  await voir(nom);
}

/* ---- Le téléphone ---- */
/** Dans Chrome, l'adresse est rouverte dans le même onglet. */
const lancer = () => shell(CHROME ? `am start -W -a android.intent.action.VIEW -d ${ADRESSE}/ --es com.android.browser.application_id fr.siloto.essai ${PAQUET}` : `am start -W -n ${PAQUET}/.Principale`);
const arreter = () => { shell('input keyevent 3'); shell('sleep 2'); shell(`am force-stop ${PAQUET}`); };
const reseau = (oui: boolean) => {
  shell(`cmd connectivity airplane-mode ${oui ? 'disable' : 'enable'}`);
  if (oui) adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`); else adb('reverse', '--remove-all');
};
function photo(nom: string) {
  if (!PHOTOS) return;
  mkdirSync(PHOTOS, { recursive: true });
  writeFileSync(`${PHOTOS}/android-${nom}.png`, brut('exec-out', 'screencap', '-p'));
}
/** Boutons d'Android lui-même, hors de la page. */
const toucherAndroid = (nom: RegExp) => jusqua(`la commande Android ${nom}`, () => {
  shell('uiautomator dump /data/local/tmp/ecran.xml');
  for (const n of shell('cat /data/local/tmp/ecran.xml').match(/<node [^>]*>/g) ?? []) {
    if (![/ text="([^"]*)"/, / content-desc="([^"]*)"/].some((r) => { const t = r.exec(n)?.[1]; return t && nom.test(t); })) continue;
    const [, a, b, c, d] = /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n)!.map(Number);
    shell(`input tap ${(a! + c!) / 2} ${(b! + d!) / 2}`);
    return true;
  }
  return false;
}, 60);
/** Tant qu'Android n'affiche pas l'adresse entière, elle est effacée et retapée : l'émulateur perd parfois des touches. */
const saisirAdresse = () => jusqua('l’adresse saisie en entier', async () => {
  shell('input keyevent 123; input keyevent $(for i in $(seq 40); do echo 67; done)');
  await toucherAndroid(/^https:\/\/…$/);
  shell(`input text ${ADRESSE}`);
  await attendreMs(1500);
  shell('uiautomator dump /data/local/tmp/ecran.xml');
  return shell('cat /data/local/tmp/ecran.xml').includes(`text="${ADRESSE}"`);
}, 120);
/** Première ouverture : l'application demande l'adresse, Chrome la reçoit par un lien. */
async function ouvrirAdresse() {
  lancer();
  if (!CHROME) {
    await saisirAdresse();
    photo('adresse');
    shell('input keyevent 111');
    await toucherAndroid(/^Continuer$/);
  }
  await brancher();
}
const verrouEcran = () => /(mDreamingLockscreen|isKeyguardShowing|mKeyguardShowing|showing)=true/.test(shell('dumpsys window policy; dumpsys window | grep -i keyguard'));
async function deverrouillerEcran() {
  await jusqua('le téléphone déverrouillé', async () => {
    shell('input keyevent 224; wm dismiss-keyguard');
    await attendreMs(1500);
    shell(`input text ${CODE}; input keyevent 66`);
    await attendreMs(2000);
    return !verrouEcran();
  }, 90);
}
const pret = () => jusqua('Android démarré', () => essai(() => shell('getprop sys.boot_completed')) === '1', 400);

/** Les droits du système, pour changer l'horloge et lire le dossier de l'application. « adb » se coupe un instant à chaque fois. */
const droits = () => jusqua('les droits du système', async () => {
  if (essai(() => shell('id -u')) === '0') return true;
  essai(() => adb('reconnect', 'offline'));
  essai(() => adb('root'));
  await attendreMs(3000);
  return false;
}, 120);

/** Les noms des cookies gardés par Chrome, sans leur valeur. */
const biscuits = async () => ((await commande('Network.getCookies', {})) as unknown as { result: { cookies: { name: string }[] } }).result.cookies.map((c) => c.name).join(', ');

/** Siloto doit s'ouvrir seul, avec ses données. */
async function accesDirect(situation: string, attendu = TEMOIN) {
  await brancher();
  try { await voir('Accueil', 60); } catch (e) { if (CHROME) console.log('Cookies :', await biscuits()); throw e; }
  if (await mdpDemande()) throw new Error(`${situation} : mot de passe redemandé.`);
  await aller('projets');
  await voir(attendu);
  if (await mdpDemande()) throw new Error(`${situation} : mot de passe redemandé.`);
}

/** Tout ce que l'application a écrit sur le téléphone, lu avec les droits du système. */
function chercher(aiguilles: Record<string, Buffer>) {
  const tout = brut('exec-out', `tar c -C /data/data ${PAQUET} 2>/dev/null`);
  if (tout.length < 100_000) throw new Error(`Dossier de l'application illisible (${tout.length} octets).`);
  return Object.entries(aiguilles).filter(([, b]) => tout.includes(b)).map(([n]) => n);
}

/** Trois parties, chacune sur un téléphone neuf : l'émulateur ne tient pas toujours le parcours entier. Sans PARTIE, tout s'enchaîne. */
const PARTIE = process.env.PARTIE ?? '';
const resultats: string[] = [];
async function situation(nom: string, f: () => Promise<void>, partie = '') {
  if (partie && PARTIE && partie !== PARTIE) return;
  const debut = Date.now();
  try {
    await f();
    resultats.push(`RÉUSSI  ${nom} (${Math.round((Date.now() - debut) / 1000)} s)`);
    console.log(resultats.at(-1));
  } catch (e) {
    essai(() => { photo('echec'); return ''; });
    console.log(`ÉCHEC   ${nom}\n${essai(() => shell(`logcat -d -t 80 | grep -iE "siloto|chromium|AndroidRuntime"`))}`);
    if (prise) console.log('Écran :', (await texte().catch(() => '')).slice(0, 800));
    throw e;
  }
}

adb('wait-for-device');
await pret();
await droits();
console.log(`Android ${shell('getprop ro.build.version.release')}, ${CHROME ? 'Chrome' : 'WebView'} ${/versionName=(\S+)/.exec(shell(`dumpsys package ${CHROME ? PAQUET : 'com.google.android.webview'}`))?.[1]}, SELinux ${shell('getenforce')}`);
if (CHROME) {
  // Sans les écrans d'accueil de Chrome, et avec le certificat jetable de cette machine.
  shell(`echo 'chrome --disable-fre --no-default-browser-check --no-first-run --ignore-certificate-errors' > /data/local/tmp/chrome-command-line; chmod 644 /data/local/tmp/chrome-command-line; am set-debug-app --persistent ${PAQUET}; pm clear ${PAQUET}; pm grant ${PAQUET} android.permission.POST_NOTIFICATIONS || true`);
} else {
  essai(() => adb('uninstall', PAQUET));
  adb('install', '-r', APK);
}
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);

let cle = Buffer.alloc(0);
await situation('Première connexion, adresse et mot de passe saisis une fois', async () => {
  await ouvrirAdresse();
  await voir('Créer votre compte', 60);
  // Retient la clé des données au passage, pour vérifier ensuite qu'elle n'est écrite nulle part.
  await commande('Runtime.enable', {});
  await commande('Runtime.addBinding', { name: 'temoin' });
  await dans(CHROME ? `(() => { const c = crypto.subtle.encrypt.bind(crypto.subtle); crypto.subtle.encrypt = (a, k, d) => { if (d.byteLength === 32) temoin(btoa(String.fromCharCode(...new Uint8Array(d)))); return c(a, k, d); }; })()`
    : `(() => { const b = btoa; window.btoa = (t) => { if (t.length === 32) temoin(b(t)); return b(t); }; })()`);
  await saisir("Code d'installation", process.env.CODE_INSTALLATION ?? 'installation-de-test');
  await saisir('Votre mot de passe', MOT);
  await saisir('Le même, encore une fois', MOT);
  photo('creation');
  await cliquer('Créer mon compte');
  await voir('Vos codes de secours', 90);
  await dans(`document.querySelector('input[type=checkbox]').click()`);
  await cliquer('Continuer');
  await voir('Bienvenue', 90);
  // Android rend la clé qu'il protège : c'est bien celle qui a été vue passer. Dans Chrome, elle est chiffrée deux fois : par le mot de passe, puis pour l'appareil.
  const rendue = CHROME ? vues.filter((v) => v === vues[0]).length > 1 && vues[0] : await dans<string>(`(async () => {
    const d = await new Promise((oui) => { const r = indexedDB.open('siloto'); r.onsuccess = () => oui(r.result); });
    const c = await new Promise((oui) => { const r = d.transaction('meta').objectStore('meta').get(${j(LIGNE_CONFIANCE)}); r.onsuccess = () => oui(r.result); });
    d.close();
    return new Promise((oui) => { SilotoAndroid.onmessage = (e) => oui(JSON.parse(e.data).valeur); SilotoAndroid.postMessage(JSON.stringify({ n: 9999, action: 'ouvrir', donnees: c.valeur.android })); });
  })()`);
  if (!rendue || !vues.includes(rendue)) throw new Error('La clé témoin n’est pas celle des données.');
  cle = Buffer.from(rendue, 'base64');
  if (await mdpDemande()) throw new Error('Mot de passe demandé une seconde fois.');
  await saisir('Votre prénom', PRENOM);
  await cliquer('Commencer');
  await voir(PRENOM);
  await noter(TEMOIN);
  await dans(`navigator.serviceWorker.ready.then(() => true)`);
  photo('projets');
  // Chrome écrit la session sur le disque au plus tard après une demi-minute. Tué avant, il redemande le mot de passe une fois.
  if (CHROME) await attendreMs(35_000);
});

await situation('Fermeture complète, puis réouverture (deux fois)', async () => {
  for (let i = 0; i < 2; i++) { arreter(); lancer(); await accesDirect('Réouverture'); }
}, '1');

await situation('Verrouillage du téléphone avec un code, puis déverrouillage', async () => {
  shell(`locksettings set-pin ${CODE}`);
  for (const ferme of [false, true]) {
    if (ferme) arreter();
    shell('input keyevent 223');
    await jusqua('le téléphone verrouillé', verrouEcran);
    if (!ferme) photo('verrouille');
    await attendreMs(8000);
    await deverrouillerEcran();
    if (ferme) lancer();
    await accesDirect('Déverrouillage');
  }
}, '1');

await situation('Redémarrage réel du téléphone', async () => {
  const avant = shell('cat /proc/sys/kernel/random/boot_id');
  essai(() => adb('reboot'));
  await jusqua('le nouveau démarrage', async () => { essai(() => adb('reconnect', 'offline')); await attendreMs(2000); const b = essai(() => shell('cat /proc/sys/kernel/random/boot_id')); return b && b !== avant; }, 240);
  await pret();
  await droits();
  if (shell('cat /proc/sys/kernel/random/boot_id') === avant) throw new Error('Le téléphone n’a pas redémarré.');
  adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
  await attendreMs(10_000);
  await deverrouillerEcran();
  lancer();
  await accesDirect('Redémarrage');
}, '1');

await situation('Dix jours sans ouverture (horloge du téléphone avancée)', async () => {
  arreter();
  shell('settings put global auto_time 0');
  const avant = Number(shell('date +%s'));
  shell(`date @${avant + 10 * 86_400}`);
  if (Number(shell('date +%s')) < avant + 9 * 86_400) throw new Error('L’horloge n’a pas avancé.');
  shell('input keyevent 224');
  if (verrouEcran()) await deverrouillerEcran();
  lancer();
  await accesDirect('Dix jours');
}, '1');

await situation('Hors ligne : réouverture, lecture et saisie', async () => {
  arreter();
  reseau(false);
  lancer();
  await accesDirect('Hors ligne');
  if (await dans<boolean>(`fetch('/api/etat', { cache: 'no-store' }).then(() => true, () => false)`)) throw new Error('Le réseau répond encore.');
  await noter(HORS_LIGNE);
  photo('hors-ligne');
  arreter();
  lancer();
  await accesDirect('Hors ligne', HORS_LIGNE);
  reseau(true);
  arreter();
  lancer();
  await accesDirect('Retour du réseau', HORS_LIGNE);
}, '1');

// En dernier : sur Android 16 simulé, Chrome ne répond plus au lien de débogage après ce menu, une fois relancé.
if (CHROME) await situation('Le menu de Chrome propose d’installer Siloto', async () => {
  const erreurs = (await commande('Page.getInstallabilityErrors', {})) as unknown as { result: { installabilityErrors: unknown[] } };
  if (erreurs.result.installabilityErrors.length) throw new Error(`Non installable : ${JSON.stringify(erreurs.result)}`);
  await toucherAndroid(/^(Customize and control Google Chrome|More options)$/);
  await attendreMs(2000);
  photo('installer-menu');
  await toucherAndroid(/^(Install app|Add to Home screen|Install and add to Home screen)/i);
  await attendreMs(2500);
  photo('installer');
  // La suite passe par un service de Google, qui doit joindre l'adresse : impossible avec une adresse de cette machine.
  await toucherAndroid(/^Cancel$/);
}, '1');

await situation('Copie chiffrée enregistrée dans Téléchargements', async () => {
  await aller('reglages/copie');
  await saisir('Phrase secrète', 'phrase de la copie', 'Créer la copie');
  await saisir('La même phrase, encore une fois', 'phrase de la copie', 'Créer la copie');
  await cliquer('Créer la copie');
  if (!CHROME) await toucherAndroid(/^(Save|SAVE|Enregistrer|ENREGISTRER)$/);
  const fichier = await jusqua('le fichier de copie', () => essai(() => shell('ls /sdcard/Download/*siloto* /sdcard/Documents/*siloto* 2>/dev/null || true')).split('\n')[0]);
  await attendreMs(3000);
  const copie = JSON.parse(brut('exec-out', `cat '${fichier}'`).toString()) as { format: string };
  if (copie.format !== 'siloto-copie' || JSON.stringify(copie).includes(TEMOIN)) throw new Error('Copie incorrecte.');
  photo('copie');
}, '2');

await situation('Rien de lisible dans le dossier de l’application', async () => {
  // Un texte témoin, volontairement en clair, prouve que la recherche voit bien ce dossier.
  await dans(`localStorage.setItem('temoin-visible', 'texte-visible-expres')`);
  await attendreMs(8000);
  arreter();
  const vus = chercher({
    temoin: Buffer.from('texte-visible-expres'), 'clé des données': cle, 'clé des données (base64)': Buffer.from(cle.toString('base64')), 'clé des données (hexa)': Buffer.from(cle.toString('hex')),
    'mot de passe': Buffer.from(MOT), fiche: Buffer.from(TEMOIN), prénom: Buffer.from(PRENOM),
    'mot de passe (utf-16)': Buffer.from(MOT, 'utf16le'), 'fiche (utf-16)': Buffer.from(TEMOIN, 'utf16le'),
  });
  if (vus.join() !== 'temoin') throw new Error(`Trouvé en clair : ${vus.join(', ') || 'pas même le témoin'}.`);
  lancer();
  await accesDirect('Après la recherche');
}, '2');

await situation('Déconnexion volontaire : mot de passe exigé, puis données retrouvées', async () => {
  await aller('reglages/deconnexion');
  await cliquer('Se déconnecter');
  await voir('Mot de passe oublié');
  arreter();
  lancer();
  await brancher();
  await voir('Mot de passe oublié', 60);
  photo('deconnexion');
  await saisir('Mot de passe', MOT);
  await cliquer('Se connecter');
  await voir('Accueil', 60);
  // Fermée net, à peine ouverte : la session toute neuve doit déjà être écrite. Chrome, lui, décide seul du moment, au plus tard après une demi-minute.
  if (CHROME) { console.log('Avant :', await biscuits()); await attendreMs(Number(process.env.ATTENTE ?? 35_000)); arreter(); } else shell(`am force-stop ${PAQUET}`);
  lancer();
  await accesDirect('Après reconnexion');
}, '3');

await situation(CHROME ? 'Données de Chrome effacées : nouvelle authentification, puis données du compte retrouvées' : 'Désinstallation, réinstallation : nouvelle authentification, puis données du compte retrouvées', async () => {
  if (CHROME) shell(`pm clear ${PAQUET}`);
  else { adb('uninstall', PAQUET); adb('install', APK); }
  await ouvrirAdresse();
  await voir('Mot de passe oublié', 60);
  await saisir('Mot de passe', MOT);
  await cliquer('Se connecter');
  await voir(PRENOM, 60);
  await accesDirect('Données du compte');
  photo('compte-retrouve');
}, '3');

prise!.close();
console.log(`\n${resultats.join('\n')}`);
